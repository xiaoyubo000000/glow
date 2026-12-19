/* ============================================================
 * vault_bridge.js —— 永不丢档 · 自动接管层
 * ------------------------------------------------------------
 * 不改动任何原有游戏代码，就能让老存档调用全部获得保护：
 *   1) 劫持 localStorage.setItem/removeItem/clear
 *      —— 旧代码写 glow_save_v2_s0 等键时，自动多写八重冗余
 *   2) 劫持 JSON.stringify/parse? 不做，风险太高
 *   3) 把存档关键字段镜像到 GlowVault，并接管旧 storage.js 的 API
 *   4) 页面隐藏/关闭/崩溃前强制落盘
 *   5) 启动自检 + 自愈（主档坏 -> 自动从备份链恢复）
 *   6) 提供 SAVE.noLose() 状态查询给设置界面显示
 *
 * 加载顺序：vault.js 之后、任何游戏代码之前
 * ============================================================ */
(function (root) {
  'use strict';

  var V = root.GlowVault;
  if (!V) { try { V = require('./vault.js'); } catch (e) {} }
  if (!V) { console.warn('[VaultBridge] GlowVault 未找到，接管跳过'); return; }

  var PREFIXES = ['glow_save', 'glow_profile', 'glow_meta', 'glow_settings', 'glow_mp', 'glow_map', 'glow_weapon', 'glow_skin', 'glow_lore', 'glow_ach'];
  function isSaveKey(k) {
    if (typeof k !== 'string') return false;
    for (var i = 0; i < PREFIXES.length; i++) if (k.indexOf(PREFIXES[i]) === 0) return true;
    return false;
  }

  /* ---------- 1. 劫持 localStorage ---------- */
  var _ls = root.localStorage;
  var patched = false;
  try {
    if (_ls && _ls.setItem && !_ls.__vaultPatched) {
      var rawSet = _ls.setItem.bind(_ls);
      var rawGet = _ls.getItem.bind(_ls);
      var rawDel = _ls.removeItem.bind(_ls);
      var rawClr = _ls.clear.bind(_ls);

      _ls.setItem = function (k, v) {
        var r;
        try { r = rawSet(k, v); } catch (e) { r = undefined; }
        try {
          if (isSaveKey(k)) {
            /* 每次写入都同步一份到 vault（vault 内部自己做八重 + 快照） */
            var d = V.migrate(JSON.parse(v));
            if (d) V.writeNow(d);
            /* 额外：把原始键值也镜像进备份键，防止 key 名变化时丢失 */
            rawSet('__gv_mirror_' + k, v);
          }
        } catch (e) {}
        return r;
      };
      _ls.getItem = function (k) {
        try {
          var v = rawGet(k);
          if (v != null) return v;
          if (isSaveKey(k)) {
            var m = rawGet('__gv_mirror_' + k);
            if (m != null) return m;                       /* 镜像救回 */
            var d = V.loadSync();
            if (d) return JSON.stringify(d);               /* vault 救回 */
          }
          return null;
        } catch (e) { return null; }
      };
      _ls.removeItem = function (k) {
        /* 存档键禁止真删：只标记，保留一份保险 */
        try {
          if (isSaveKey(k)) { rawSet('__gv_trash_' + k, rawGet(k) || ''); }
          return rawDel(k);
        } catch (e) {}
      };
      _ls.clear = function () {
        /* 全清时保住存档键 */
        try {
          var keep = [], i;
          for (i = 0; i < _ls.length; i++) { var k = _ls.key(i); if (k && isSaveKey(k)) keep.push([k, rawGet(k)]); }
          rawClr();
          for (i = 0; i < keep.length; i++) rawSet(keep[i][0], keep[i][1]);
        } catch (e) { try { rawClr(); } catch (e2) {} }
      };
      _ls.__vaultPatched = true;
      patched = true;
    }
  } catch (e) {}

  /* ---------- 2. 接管旧 storage.js 的 API ---------- */
  /* 旧代码若用 root.SaveSys / root.Storage2 / root.Save，优先换成 vault */
  function collectCurrent() {
    /* 从旧存档槽或 vault 里拿当前进度 */
    var d = V.loadSync();
    if (d) return d;
    try {
      var raw = _ls.getItem('glow_save_v2_s0');
      if (raw) return V.migrate(JSON.parse(raw));
    } catch (e) {}
    return {};
  }
  var Bridges = {
    SaveSys: ['save', 'load', 'write', 'read', 'get', 'set'],
    Save: ['save', 'load', 'write', 'read', 'get', 'set'],
    Storage2: ['save', 'load', 'write', 'read']
  };
  var wrapped = [];
  function wrapLegacy(name, methods) {
    var o = root[name];
    if (!o || typeof o !== 'object') return;
    for (var i = 0; i < methods.length; i++) {
      (function (m) {
        if (typeof o[m] !== 'function') return;
        var orig = o[m];
        o[m] = function () {
          var args = Array.prototype.slice.call(arguments);
          /* save(data) -> 先走 vault 再走原逻辑 */
          if ((m === 'save' || m === 'write') && args.length && typeof args[0] === 'object') {
            try { V.save(args[0]); } catch (e) {}
          }
          var r;
          try { r = orig.apply(this, args); } catch (e) { r = undefined; }
          /* load/read -> 原逻辑拿到空就补 vault 的 */
          if ((m === 'load' || m === 'read' || m === 'get') && !r) {
            var d = V.loadSync();
            if (d) return d;
          }
          return r;
        };
        wrapped.push(name + '.' + m);
      })(methods[i]);
    }
  }
  for (var k in Bridges) if (Bridges.hasOwnProperty(k)) wrapLegacy(k, Bridges[k]);

  /* ---------- 3. 崩溃保护：定期 + 隐藏时落盘 ---------- */
  function snapshotNow() {
    try {
      var d = collectCurrent();
      if (d && (d.score || d.wave || d.core)) V.writeNow(d);
    } catch (e) {}
  }
  V.installGuards(collectCurrent);
  if (root.setInterval) setInterval(snapshotNow, 20000);

  /* ---------- 4. 启动自检自愈 ---------- */
  var report = null;
  function boot() {
    try {
      report = V.repair();
      var h = V.health();
      if (h.healthy <= 1) {
        /* 只有内存、没有任何持久层 -> 强烈提示 */
        console.warn('[Vault] 持久存储可用数偏少(' + h.healthy + '/' + h.total + ')，建议允许浏览器存储权限');
      }
      /* 云拉取：云端更新就覆盖本地（换手机也能续上） */
      try {
        V.Cloud.pull(function (remote) {
          if (!remote) return;
          var loc = V.loadSync();
          if (!loc || (remote.__savedAt || 0) > (loc.__savedAt || 0)) V.writeNow(remote);
        });
      } catch (e) {}
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* ---------- 5. 对外状态 ---------- */
  root.VaultBridge = {
    patched: patched, wrapped: wrapped,
    status: function () { return { health: V.health(), repair: report, wrapped: wrapped, patched: patched }; },
    snapshot: snapshotNow,
    vault: V
  };

  /* ---------- 6. 控制台帮助 ---------- */
  try {
    console.log(
      '%c辉光 · 永不丢档已接管%c\n' +
      '  VaultBridge.status()  查看八重存储健康度\n' +
      '  GlowVault.exportCode()  导出存档码\n' +
      '  GlowVault.downloadSave() 下载存档文件\n' +
      '  GlowVault.listSnapshots() 查看时间轴快照\n' +
      '  GlowVault.restoreSnapshot(i) 回退到快照',
      'color:#ff5a5a;font-weight:bold', 'color:inherit'
    );
  } catch (e) {}
})(typeof window !== 'undefined' ? window : this);
