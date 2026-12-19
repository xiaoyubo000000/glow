/* ============================================================
 * lobbyFix.js —— 大厅按钮绑定补丁
 *
 * 【重要】本游戏的真实按钮 ID 是 lb* 系列：
 *   lbStart 开始游戏 / lbMode 模式 / lbMap 战场 / lbShop 皮肤商店
 *   lbSettings 设置 / lbSave 存档 / lbDex 军械库 / lbLore 血色之书
 * 早期版本曾误用 btnStart / lobbyStart 等 ID，导致补丁完全空转。
 *
 * 策略：直接按 lb* 绑定 click（冒泡），外加 document 级委托兜底，
 *       并在前 10 秒做多次补绑，抵御脚本加载顺序问题。
 * ============================================================ */
(function (root) {
  'use strict';

  var MODES = ['普通', '无尽', '困难', '噩梦'];
  var MAPS = ['疫变街区', '废墟车站', '血色医院', '荒芜高速'];
  var bound = {};
  var log = [];

  function L(m) { try { log.push(m); console.log('%c[lobbyFix] ' + m, 'color:#ff5252'); } catch (e) {} }
  function $(id) { return document.getElementById(id); }

  /* ---------- 开始游戏 ---------- */
  function doStart() {
    L('点击 开始游戏');
    try {
      if (typeof root.startGame === 'function') { root.startGame(false); return true; }
    } catch (e) { L('startGame 调用异常: ' + e.message); }
    try {
      var ev = document.createEvent('MouseEvent');
      ev.initMouseEvent('click', true, true, window, 0, 0, 0, 0, 0, false, false, false, false, 0, null);
    } catch (e) {}
    return false;
  }

  /* ---------- 模式循环切换 ---------- */
  var modeIdx = 0;
  function doMode() {
    modeIdx = (modeIdx + 1) % MODES.length;
    var t = $('lbMode');
    if (t) { t.innerHTML = '模式：' + MODES[modeIdx]; L('模式 → ' + MODES[modeIdx]); }
    try { root.GLOW_MODE = MODES[modeIdx]; } catch (e) {}
    try {
      var s = root.loadSettings ? root.loadSettings() : {};
      s.mode = modeIdx; root.saveSettings && root.saveSettings(s);
    } catch (e) {}
    return true;
  }

  /* ---------- 战场循环切换 ---------- */
  var mapIdx = 0;
  function doMap() {
    mapIdx = (mapIdx + 1) % MAPS.length;
    var t = $('lbMap');
    if (t) { t.innerHTML = '⚙ 战场：' + MAPS[mapIdx]; L('战场 → ' + MAPS[mapIdx]); }
    try { root.GLOW_MAP = mapIdx; } catch (e) {}
    return true;
  }

  /* ---------- 皮肤商店 ---------- */
  function doShop() {
    L('点击 皮肤商店');
    try {
      if (typeof root.openLobbyShop === 'function') { root.openLobbyShop(); return true; }
    } catch (e) {}
    var p = $('skinPick');
    if (p) { p.classList.remove('hidden'); return true; }
    L('皮肤商店：无可用入口');
    return false;
  }

  /* ---------- 设置 ---------- */
  function doSettings() {
    L('点击 设置');
    var p = $('settingsMenu') || $('setMenu');
    if (p) { p.classList.remove('hidden'); return true; }
    try { if (typeof root.openSettings === 'function') { root.openSettings(); return true; } } catch (e) {}
    L('设置面板：未找到 #settingsMenu');
    return false;
  }

  /* 真实 ID → 处理函数（存档/军械库/血色之书 由原逻辑自行处理，这里不抢） */
  var HANDLERS = {
    lbStart: doStart,
    lbMode: function () { return doMode(); },
    lbMap: function () { return doMap(); },
    lbShop: doShop,
    lbSettings: doSettings
  };

  function handle(id) {
    var fn = HANDLERS[id];
    if (!fn) return false;
    try { return fn(); } catch (e) { L(id + ' 执行异常: ' + e.message); return false; }
  }

  /* ---------- 直接绑定 ---------- */
  function bindDirect() {
    var n = 0;
    for (var id in HANDLERS) {
      if (!HANDLERS.hasOwnProperty(id) || bound[id]) continue;
      var el = $(id);
      if (!el) continue;
      el.addEventListener('click', function (e) {
        var myId = this.getAttribute('data-lbid');
        if (handle(myId)) { e.stopPropagation(); }
      });
      el.setAttribute('data-lbid', id);
      bound[id] = 1;
      n++;
    }
    if (n) L('直接绑定 ' + n + ' 个: ' + Object.keys(bound).join(','));
    return n;
  }

  /* ---------- document 级委托兜底（点子元素也能命中） ---------- */
  function bindDelegate() {
    if (root.__lobbyFixDelegated) return;
    root.__lobbyFixDelegated = 1;
    document.addEventListener('click', function (e) {
      var p = e.target;
      for (var i = 0; p && i < 6; i++) {
        var id = p.getAttribute && p.getAttribute('data-lbid');
        if (id && HANDLERS[id]) { if (handle(id)) { e.stopPropagation(); return; } }
        p = p.parentNode;
      }
      // 再按 ID 认一次（应对被 clone / 重建的按钮）
      p = e.target;
      for (var j = 0; p && j < 6; j++) {
        var pid = p.id;
        if (pid && HANDLERS[pid] && !bound[pid]) { if (handle(pid)) { e.stopPropagation(); return; } }
        p = p.parentNode;
      }
    }, true);
    L('委托兜底已装');
  }

  /* ---------- 启动：多次补绑 ---------- */
  function boot() {
    bindDelegate();
    bindDirect();
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      bindDirect();
      if (tries >= 20) clearInterval(t);
    }, 500);
    L('lobbyFix 就绪 startGame=' + (typeof root.startGame));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else { boot(); }

  root.lobbyFix = { bind: bindDirect, handlers: HANDLERS, log: function () { return log.slice(); } };
})(window);
