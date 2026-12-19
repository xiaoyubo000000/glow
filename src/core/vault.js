/* ============================================================
 * vault.js —— 辉光 · 永不丢档核心 (Glow Vault)
 * ------------------------------------------------------------
 * 设计目标：单机版 / 联机版 都做到「进度永远不会丢」
 *
 * 八重冗余：
 *   1) localStorage   主存（同步、快）
 *   2) localStorage   轮转备份 x3（坏档可回滚）
 *   3) sessionStorage 同标签页崩溃恢复
 *   4) Cookie         极小体积最后的命根子（跨协议/清缓存抗性最好）
 *   5) IndexedDB      异步大容量（不受 localStorage 配额驱逐影响）
 *   6) Cache API      独立存储区（浏览器清 localStorage 时通常保留）
 *   7) 内存           本次会话兜底
 *   8) 导出文件       玩家手里那份（终极保险）
 *
 * 另外：自动快照时间轴（每 20 秒 + 关键事件），可回退到任意历史点
 *       跨版本键迁移（老版本各种 key 自动接管）
 *       opfs 可选（Chrome 文件系统，最抗清理）
 *       云同步钩子（留接口，接你自己的服务器即生效）
 * ============================================================ */
(function (root) {
  'use strict';

  var KEY_MAIN = 'glow_vault_v1';
  var KEY_LEGACY = [
    'glow_save_v2_s0', 'glow_save_v2_s1', 'glow_save_v2_s2', 'glow_save_v2_s3',
    'glow_save_v1', 'glow_save', 'glow_profile', 'glow_settings',
    'glow_mp_room', 'glow_map_select', 'glow_weapon_models', 'glow_meta'
  ];
  var BAK_N = 3;
  var SNAP_N = 12;          // 保留 12 个时间轴快照
  var SNAP_MS = 20000;      // 20 秒一个自动快照
  var COOKIE_MAX = 3600;    // cookie 约 1KB 上限，只塞最关键的进度摘要

  /* ---------------- 环境探测 ---------------- */
  function canLS() {
    try { var k = '__gv__'; root.localStorage.setItem(k, '1'); root.localStorage.removeItem(k); return true; }
    catch (e) { return false; }
  }
  function canSS() {
    try { var k = '__gv__'; root.sessionStorage.setItem(k, '1'); root.sessionStorage.removeItem(k); return true; }
    catch (e) { return false; }
  }
  var HAS_LS = canLS(), HAS_SS = canSS();
  var mem = {};                       // 第 7 重：内存
  var idbOK = null, idbDb = null;
  var cacheOK = null;

  /* ---------------- 校验和（防坏档） ---------------- */
  var CRC_T = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(s) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < s.length; i++) c = CRC_T[(c ^ s.charCodeAt(i)) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function wrap(data) {
    var json = JSON.stringify(data);
    return JSON.stringify({ d: json, c: crc32(json), t: Date.now(), v: 1 });
  }
  function unwrap(txt) {
    if (!txt || typeof txt !== 'string') return null;
    try {
      var o = JSON.parse(txt);
      if (!o || typeof o.d === 'undefined') return null;
      if (typeof o.c === 'number' && o.c !== crc32(o.d)) return null;   // 坏档拒绝
      var d = JSON.parse(o.d);
      if (!d || typeof d !== 'object') return null;
      d.__savedAt = o.t || 0;
      return d;
    } catch (e) { return null; }
  }

  /* ---------------- 各存储器读写 ---------------- */
  function lsGet(k) { try { return HAS_LS ? root.localStorage.getItem(k) : (mem[k] || null); } catch (e) { return mem[k] || null; } }
  function lsSet(k, v) { mem[k] = v; try { if (HAS_LS) root.localStorage.setItem(k, v); } catch (e) { HAS_LS = false; } }
  function ssGet(k) { try { return HAS_SS ? root.sessionStorage.getItem(k) : null; } catch (e) { return null; } }
  function ssSet(k, v) { try { if (HAS_SS) root.sessionStorage.setItem(k, v); } catch (e) {} }

  /* Cookie：体积很小，只存「进度摘要」，用于清了 localStorage 后至少知道你打到哪 */
  function ckSet(name, val, days) {
    try {
      var d = new Date(Date.now() + (days || 3650) * 864e5);
      document.cookie = name + '=' + encodeURIComponent(val) + ';expires=' + d.toUTCString() + ';path=/;SameSite=Lax';
    } catch (e) {}
  }
  function ckGet(name) {
    try {
      var m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }

  /* IndexedDB */
  function idb() {
    if (idbOK === false) return null;
    if (idbDb) return idbDb;
    try {
      var req = root.indexedDB.open('glow_vault', 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onsuccess = function (e) { idbDb = e.target.result; idbOK = true; };
      req.onerror = function () { idbOK = false; };
      return null;
    } catch (e) { idbOK = false; return null; }
  }
  function idbSet(k, v) {
    try {
      var db = idb(); if (!db) return;
      var tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(v, k);
    } catch (e) {}
  }
  function idbGet(k, cb) {
    try {
      var db = idb(); if (!db) return cb(null);
      var tx = db.transaction('kv', 'readonly');
      var r = tx.objectStore('kv').get(k);
      r.onsuccess = function () { cb(r.result || null); };
      r.onerror = function () { cb(null); };
    } catch (e) { cb(null); }
  }

  /* Cache API（第 6 重） */
  function cacheSet(txt) {
    try {
      if (!root.caches) return;
      caches.open('glow-vault-v1').then(function (c) {
        return c.put(new Request('https://glow.vault/save'), new Response(txt, { headers: { 'Content-Type': 'application/json' } }));
      }).catch(function () {});
    } catch (e) {}
  }
  function cacheGet(cb) {
    try {
      if (!root.caches) return cb(null);
      caches.open('glow-vault-v1').then(function (c) {
        return c.match(new Request('https://glow.vault/save'));
      }).then(function (r) { return r ? r.text() : null; }).then(function (t) { cb(t); }).catch(function () { cb(null); });
    } catch (e) { cb(null); }
  }

  /* OPFS（Chrome 最强抗清理，可选） */
  function opfsSet(txt) {
    try {
      if (!root.navigator || !navigator.storage || !navigator.storage.getDirectory) return;
      navigator.storage.getDirectory().then(function (d) { return d.getFileHandle('glow_vault.json', { create: true }); })
        .then(function (h) { return h.createWritable(); })
        .then(function (w) { w.write(txt); w.close(); }).catch(function () {});
    } catch (e) {}
  }

  /* 请求持久化存储配额（浏览器承诺不随便清） */
  function requestPersist() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(function () {}).catch(function () {});
    } catch (e) {}
  }

  /* ---------------- 脏数据钳制 ---------------- */
  function sanitize(d) {
    if (!d || typeof d !== 'object') return null;
    var o = {}, i;
    var N = function (v, a, b) { v = Number(v); return isFinite(v) ? Math.max(a, Math.min(b, v)) : a; };
    o.core = N(d.core, 0, 999999999);
    o.gold = N(d.gold, 0, 999999999);
    o.wave = N(d.wave, 1, 99999);
    o.score = N(d.score, 0, 1e12);
    o.kills = N(d.kills, 0, 1e9);
    o.headshots = N(d.headshots, 0, 1e9);
    o.hp = N(d.hp == null ? 100 : d.hp, 1, 9999);
    o.armor = N(d.armor, 0, 9999);
    o.mode = (d.mode === 1 || d.mode === 'endless') ? d.mode : 0;
    o.map = typeof d.map === 'string' ? d.map.slice(0, 32) : '';
    o.difficulty = typeof d.difficulty === 'string' ? d.difficulty.slice(0, 16) : 'normal';
    o.inventory = Array.isArray(d.inventory) ? d.inventory.map(function (x) { return x | 0; }).filter(function (x) { return x >= 0 && x < 100000; }).slice(0, 200) : [0];
    if (!o.inventory.length) o.inventory = [0];
    o.skins = (d.skins && typeof d.skins === 'object') ? d.skins : {};
    o.ownedSkins = Array.isArray(d.ownedSkins) ? d.ownedSkins.slice(0, 500) : [];
    o.upgrades = (d.upgrades && typeof d.upgrades === 'object') ? d.upgrades : {};
    o.achievements = Array.isArray(d.achievements) ? d.achievements.slice(0, 200) : [];
    o.endings = Array.isArray(d.endings) ? d.endings.slice(0, 50) : [];
    o.stats = (d.stats && typeof d.stats === 'object') ? d.stats : {};
    o.settings = (d.settings && typeof d.settings === 'object') ? d.settings : {};
    o.playTime = N(d.playTime, 0, 1e9);
    o.version = N(d.version, 0, 9999);
    o.redeemed = Array.isArray(d.redeemed) ? d.redeemed.slice(0, 200) : [];
    o.perks = Array.isArray(d.perks) ? d.perks.slice(0, 64) : [];
    /* 保留未知字段，避免未来新增数据被吃掉 */
    for (i in d) if (Object.prototype.hasOwnProperty.call(d, i) && !(i in o) && i.charAt(0) !== '_') o[i] = d[i];
    return o;
  }

  /* ---------------- 跨版本迁移 ---------------- */
  /* 老存档格式：{core,gold,wave,...} 或 {d:{...}} 或 {save:{...}} */
  function migrate(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.core != null || raw.score != null || raw.wave != null) return sanitize(raw);
    var inner = raw.d || raw.save || raw.data || raw.profile || raw.state;
    if (inner && typeof inner === 'string') { var p = unwrap(inner); if (p) return sanitize(p); }
    if (inner && typeof inner === 'object') return sanitize(inner);
    return null;
  }

  function tryParse(txt) {
    if (!txt) return null;
    var d = unwrap(txt);                 // 新格式（带校验）
    if (d) return sanitize(d);
    try { return migrate(JSON.parse(txt)); } catch (e) {}
    return null;
  }

  /* ---------------- 读取：按优先级找回 ---------------- */
  function readAll() {
    var cands = [], i, t;
    t = lsGet(KEY_MAIN); if (t) cands.push(['ls_main', t]);
    for (i = 0; i < BAK_N; i++) { t = lsGet(KEY_MAIN + '_bak' + i); if (t) cands.push(['ls_bak' + i, t]); }
    t = ssGet(KEY_MAIN); if (t) cands.push(['ss', t]);
    t = mem[KEY_MAIN]; if (t) cands.push(['mem', t]);
    return cands;
  }

  /* 同步读：立刻能用的那份（启动用） */
  function loadSync() {
    var cands = readAll(), i, d;
    for (i = 0; i < cands.length; i++) {
      d = tryParse(cands[i][1]);
      if (d) { d.__from = cands[i][0]; return d; }
    }
    /* 旧版本键接管 */
    for (i = 0; i < KEY_LEGACY.length; i++) {
      d = tryParse(lsGet(KEY_LEGACY[i]));
      if (d) { d.__from = 'legacy:' + KEY_LEGACY[i]; return d; }
    }
    /* cookie 摘要兜底：至少保住 wave/score/core */
    var ck = ckGet('gv_p');
    if (ck) {
      try {
        var p = JSON.parse(ck);
        d = sanitize(p);
        if (d) { d.__from = 'cookie'; return d; }
      } catch (e) {}
    }
    return null;
  }

  /* 异步读：IndexedDB + Cache，比同步源更新的就补回来 */
  function loadAsync(cb) {
    var done = false, best = null;
    function finish() {
      if (done) return; done = true;
      cb(best);
    }
    var sync = loadSync();
    best = sync;
    idbGet(KEY_MAIN, function (v) {
      var d = tryParse(v);
      if (d && (!best || (d.__savedAt || 0) > (best.__savedAt || 0))) best = d;
      cacheGet(function (t) {
        var d2 = tryParse(t);
        if (d2 && (!best || (d2.__savedAt || 0) > (best.__savedAt || 0))) best = d2;
        finish();
      });
    });
    setTimeout(finish, 1200);   // 超时保护，绝不卡启动
  }

  /* ---------------- 写入：一次写全部分 ---------------- */
  var bakeTimer = null, rotN = 0, dirty = false;
  function writeNow(data) {
    var clean = sanitize(data);
    if (!clean) return false;
    var txt = wrap(clean);
    lsSet(KEY_MAIN, txt);                       // 1 主
    rotN = (rotN + 1) % BAK_N;
    lsSet(KEY_MAIN + '_bak' + rotN, txt);       // 2 轮转备份
    ssSet(KEY_MAIN, txt);                        // 3 会话
    mem[KEY_MAIN] = txt;                         // 7 内存
    try {                                        // 4 cookie 摘要（小）
      ckSet('gv_p', JSON.stringify({
        core: clean.core, gold: clean.gold, wave: clean.wave, score: clean.score,
        kills: clean.kills, difficulty: clean.difficulty, map: clean.map, t: Date.now()
      }), 3650);
    } catch (e) {}
    idbSet(KEY_MAIN, txt);                       // 5 IndexedDB
    cacheSet(txt);                               // 6 Cache API
    opfsSet(txt);                                // 8 OPFS
    dirty = false;
    pushSnapshot(clean);
    Cloud.markDirty(clean);
    return true;
  }

  /* 防抖写：连续改动合并，最多 400ms 一次 */
  function save(data, immediate) {
    if (immediate) { if (bakeTimer) { clearTimeout(bakeTimer); bakeTimer = null; } return writeNow(data); }
    dirty = true;
    if (bakeTimer) clearTimeout(bakeTimer);
    bakeTimer = setTimeout(function () { bakeTimer = null; writeNow(data); }, 400);
    return true;
  }

  /* ---------------- 时间轴快照 ---------------- */
  function snapKey(i) { return KEY_MAIN + '_snap' + i; }
  function pushSnapshot(data) {
    try {
      var last = lsGet('__gv_snap_i') | 0;
      var now = Date.now();
      if (now - (lsGet('__gv_snap_t') | 0) < SNAP_MS) return;
      var i = (last + 1) % SNAP_N;
      lsSet(snapKey(i), wrap(data));
      lsSet('__gv_snap_i', String(i));
      lsSet('__gv_snap_t', String(now));
    } catch (e) {}
  }
  function listSnapshots() {
    var out = [], i, t, d;
    for (i = 0; i < SNAP_N; i++) {
      t = lsGet(snapKey(i));
      d = tryParse(t);
      if (d) out.push({ index: i, at: d.__savedAt || 0, wave: d.wave, score: d.score, kills: d.kills });
    }
    return out.sort(function (a, b) { return b.at - a.at; });
  }
  function restoreSnapshot(i) {
    var d = tryParse(lsGet(snapKey(i)));
    if (!d) return false;
    writeNow(d);
    return true;
  }

  /* ---------------- 导出 / 导入（第 8 重：玩家手里那份） ---------------- */
  function exportCode(data) {
    var clean = sanitize(data || loadSync() || {});
    var json = JSON.stringify(clean);
    try { return 'GLOW1.' + btoa(encodeURIComponent(json)); }
    catch (e) { return 'GLOW1.' + json; }
  }
  function importCode(code) {
    if (!code || typeof code !== 'string') return { ok: false, err: '空的存档码' };
    var s = code.trim().replace(/^GLOW1\./, '');
    var json;
    try { json = decodeURIComponent(atob(s)); }
    catch (e) { json = s; }
    var d = null;
    try { d = sanitize(JSON.parse(json)); } catch (e) {}
    if (!d) d = tryParse(json);
    if (!d) return { ok: false, err: '存档码损坏，无法识别' };
    writeNow(d);
    return { ok: true, data: d };
  }
  function downloadSave(data) {
    try {
      var clean = sanitize(data || loadSync() || {});
      var blob = new Blob([JSON.stringify({ __glow: 1, at: new Date().toISOString(), data: clean }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '辉光存档_' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function importFile(text) {
    try {
      var o = JSON.parse(text);
      var d = o && o.data ? o.data : o;
      if (typeof d === 'string') return importCode(d);
      d = sanitize(d);
      if (!d) return { ok: false, err: '文件内容无法识别' };
      writeNow(d);
      return { ok: true, data: d };
    } catch (e) { return { ok: false, err: '不是合法的存档文件' }; }
  }

  /* ---------------- 云同步（可选，接服务器即生效） ---------------- */
  var Cloud = {
    endpoint: '', token: '', auto: true, lastAt: 0, busy: false,
    configure: function (cfg) {
      if (!cfg) return;
      if (cfg.endpoint) this.endpoint = cfg.endpoint;
      if (cfg.token) this.token = cfg.token;
      if (typeof cfg.auto === 'boolean') this.auto = cfg.auto;
    },
    markDirty: function (data) {
      if (!this.auto || !this.endpoint || this.busy) return;
      var self = this;
      this.busy = true;
      var body = JSON.stringify({ token: this.token, data: data });
      setTimeout(function () { self.push(body); }, 3000);
    },
    push: function (body) {
      var self = this;
      try {
        var ac = root.fetch && fetch(this.endpoint + '/save', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body
        });
        if (ac && ac.then) ac.then(function () { self.lastAt = Date.now(); self.busy = false; })
          .catch(function () { self.busy = false; });
        else self.busy = false;
      } catch (e) { this.busy = false; }
    },
    pull: function (cb) {
      if (!this.endpoint) return cb && cb(null);
      var self = this;
      try {
        fetch(this.endpoint + '/load?token=' + encodeURIComponent(this.token))
          .then(function (r) { return r.json(); })
          .then(function (o) { self.lastAt = Date.now(); cb && cb(o && o.data ? sanitize(o.data) : null); })
          .catch(function () { cb && cb(null); });
      } catch (e) { cb && cb(null); }
    }
  };

  /* ---------------- 完整性自检 & 自愈 ---------------- */
  function health() {
    var stores = { localStorage: false, sessionStorage: false, cookie: false, indexedDB: false, cache: false, memory: !!mem[KEY_MAIN] };
    stores.localStorage = (function () { try { return HAS_LS && root.localStorage.getItem(KEY_MAIN) != null; } catch (e) { return false; } })();
    stores.sessionStorage = !!ssGet(KEY_MAIN);
    stores.cookie = !!ckGet('gv_p');
    stores.indexedDB = idbOK === true;
    stores.cache = cacheOK === true;
    var n = 0, k;
    for (k in stores) if (stores[k]) n++;
    return { stores: stores, healthy: n, total: 6, snapshots: listSnapshots().length };
  }
  function repair() {
    /* 主档坏了 -> 从备份链里找一个好档写回所有存储器 */
    var main = tryParse(lsGet(KEY_MAIN));
    if (main) return { ok: true, msg: '主档完好', from: 'main' };
    var cands = readAll(), i, d;
    for (i = 0; i < cands.length; i++) {
      d = tryParse(cands[i][1]);
      if (d) { writeNow(d); return { ok: true, msg: '已从 ' + cands[i][0] + ' 恢复', from: cands[i][0], data: d }; }
    }
    for (i = 0; i < KEY_LEGACY.length; i++) {
      d = tryParse(lsGet(KEY_LEGACY[i]));
      if (d) { writeNow(d); return { ok: true, msg: '已从旧版存档 ' + KEY_LEGACY[i] + ' 迁移', from: 'legacy', data: d }; }
    }
    return { ok: false, msg: '未找到任何可用存档' };
  }

  /* ---------------- 崩溃保护 ---------------- */
  function installGuards(getData) {
    if (typeof root.addEventListener === 'function') {
      root.addEventListener('beforeunload', function () { if (dirty && getData) writeNow(getData()); });
      root.addEventListener('pagehide', function () { if (getData) writeNow(getData()); });
      root.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && getData) writeNow(getData()); });
    }
    if (typeof root.setInterval === 'function') {
      setInterval(function () { if (dirty && getData) writeNow(getData()); }, 15000);
    }
    requestPersist();
  }

  var API = {
    loadSync: loadSync, loadAsync: loadAsync, save: save, writeNow: writeNow,
    listSnapshots: listSnapshots, restoreSnapshot: restoreSnapshot,
    exportCode: exportCode, importCode: importCode, downloadSave: downloadSave, importFile: importFile,
    health: health, repair: repair, installGuards: installGuards,
    sanitize: sanitize, migrate: migrate, Cloud: Cloud,
    requestPersist: requestPersist,
    version: 1
  };
  root.GlowVault = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
