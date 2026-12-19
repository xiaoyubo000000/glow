/* ============================================================
 * storage.js —— 存档系统：4 槽位 + CRC32 校验 + 轮转备份 + 内存兜底
 * 目标：绝不丢档。坏档不会被写回好档上。
 * ============================================================ */
(function (root) {
  'use strict';

  var PREFIX = 'glow_save_v2';
  var SLOTS = 4;
  var memFallback = {};      // localStorage 不可用时的内存兜底
  var available = (function () {
    try { var k = '__t__'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; }
    catch (e) { return false; }
  })();

  /* ---- CRC32 ---- */
  var CRC_T = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(str) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < str.length; i++) c = CRC_T[(c ^ str.charCodeAt(i)) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function key(slot, bak) { return PREFIX + '_s' + slot + (bak ? '_b' + bak : ''); }

  function rawGet(k) { try { return available ? localStorage.getItem(k) : (memFallback[k] || null); } catch (e) { return memFallback[k] || null; } }
  function rawSet(k, v) {
    memFallback[k] = v;
    try { if (available) localStorage.setItem(k, v); } catch (e) { available = false; }
  }
  function rawDel(k) { delete memFallback[k]; try { if (available) localStorage.removeItem(k); } catch (e) {} }

  /* 封装：{d:数据, c:校验和, t:时间} */
  function wrap(data) {
    var json = JSON.stringify(data);
    return JSON.stringify({ d: json, c: crc32(json), t: Date.now(), v: 2 });
  }
  function unwrap(txt) {
    if (!txt) return null;
    try {
      var o = JSON.parse(txt);
      if (!o || typeof o.d === 'undefined') return null;
      if (typeof o.c !== 'number' || o.c !== crc32(o.d)) return null;   // 校验失败 = 坏档
      var d = JSON.parse(o.d);
      d.__savedAt = o.t || 0;
      return d;
    } catch (e) { return null; }
  }

  /* 脏数据钳制：读档后再脏也进不了游戏崩溃 */
  function sanitize(d) {
    if (!d || typeof d !== 'object') return null;
    var o = {};
    o.core = Math.max(0, Math.min(99999999, d.core | 0));
    o.gold = Math.max(0, Math.min(99999999, d.gold | 0));
    o.wave = Math.max(1, Math.min(9999, d.wave | 0));
    o.score = Math.max(0, d.score | 0);
    o.kills = Math.max(0, d.kills | 0);
    o.headshots = Math.max(0, d.headshots | 0);
    o.mode = (d.mode === 1) ? 1 : 0;
    o.hp = Math.max(1, Math.min(100, d.hp == null ? 100 : d.hp));
    o.armor = Math.max(0, Math.min(100, d.armor | 0));
    // 武器库：过滤非法 id
    var inv = [];
    if (d.inventory && d.inventory.length) {
      var maxId = root.GUNS ? root.GUNS.length : 99999;
      for (var i = 0; i < d.inventory.length; i++) {
        var id = d.inventory[i] | 0;
        if (id >= 0 && id < maxId && inv.indexOf(id) < 0) inv.push(id);
      }
    }
    o.inventory = inv.length ? inv : [0];
    o.slot = Math.max(0, Math.min(o.inventory.length - 1, d.slot | 0));
    o.skins = (d.skins && typeof d.skins === 'object') ? d.skins : {};
    o.ownedSkins = (d.ownedSkins && typeof d.ownedSkins === 'object') ? d.ownedSkins : {};
    o.stationHP = Math.max(0, Math.min(1000, d.stationHP == null ? 1000 : d.stationHP));
    o.normalCleared = !!d.normalCleared;
    o.unlockedCodes = (d.unlockedCodes && typeof d.unlockedCodes === 'object') ? d.unlockedCodes : {};
    o.settings = (d.settings && typeof d.settings === 'object') ? d.settings : null;
    return o;
  }

  var Save = {
    available: function () { return available; },

    /* 写入：轮转 主→备份2→备份1，永远留旧档 */
    write: function (slot, data) {
      slot = Math.max(0, Math.min(SLOTS - 1, slot | 0));
      var txt = wrap(data);
      // 轮转：b1 ← 主；b2 ← b1
      var main = rawGet(key(slot));
      if (main) { rawSet(key(slot, 2), rawGet(key(slot, 1)) || ''); rawSet(key(slot, 1), main); }
      rawSet(key(slot), txt);
      return true;
    },

    /* 读取：主 → b1 → b2，返回 {data, from} */
    read: function (slot) {
      slot = Math.max(0, Math.min(SLOTS - 1, slot | 0));
      var chain = [['主档', key(slot)], ['备份1', key(slot, 1)], ['备份2', key(slot, 2)]];
      for (var i = 0; i < chain.length; i++) {
        var d = unwrap(rawGet(chain[i][1]));
        if (d) {
          var clean = sanitize(d);
          if (clean) return { data: clean, from: chain[i][0], savedAt: d.__savedAt };
        }
      }
      return null;
    },

    /* 找一个最新可用档 */
    latest: function () {
      var best = null, bs = -1, bfrom = null, bt = 0;
      for (var s = 0; s < SLOTS; s++) {
        var r = this.read(s);
        if (r && r.savedAt && r.savedAt > bt) { best = r.data; bs = s; bfrom = r.from; bt = r.savedAt; }
      }
      return best ? { data: best, slot: bs, from: bfrom, savedAt: bt } : null;
    },

    list: function () {
      var out = [];
      for (var s = 0; s < SLOTS; s++) {
        var r = this.read(s);
        out.push(r ? { slot: s, from: r.from, savedAt: r.savedAt, wave: r.data.wave, mode: r.data.mode, score: r.data.score, core: r.data.core } : { slot: s, empty: true });
      }
      return out;
    },

    del: function (slot) {
      [key(slot), key(slot, 1), key(slot, 2)].forEach(rawDel);
    },
    delAll: function () { for (var s = 0; s < SLOTS; s++) this.del(s); },

    /* 设置单独存，不占存档槽 */
    saveSettings: function (s) { rawSet(PREFIX + '_settings', wrap(s)); },
    loadSettings: function () { var d = unwrap(rawGet(PREFIX + '_settings')); return d && d.settings ? d.settings : null; },

    exportCode: function (slot) {
      var t = rawGet(key(slot));
      if (!t) return '';
      try { return btoa(encodeURIComponent(t)); } catch (e) { return ''; }
    },
    importCode: function (code) {
      try {
        var t = decodeURIComponent(atob(code));
        var d = unwrap(t);
        if (!d) return false;
        this.write(0, sanitize(d));
        return true;
      } catch (e) { return false; }
    }
  };

  root.Save = Save;
})(window);
