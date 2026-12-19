/* ============================================================
 * hud2_bridge.js — COD级 HUD2  ←→  游戏真实数据（只读镜像）
 * ------------------------------------------------------------
 * 零侵入：不改 main.js，不劫持原型，不覆盖游戏函数。
 *   1) 每帧读原版 HUD 的 DOM 数值 → 派发给 HUD2
 *   2) MutationObserver 把原版事件转成 hud2:* 自定义事件
 *   window.GLOWBRIDGE.off() 关闭 / on() 恢复 / diag() 诊断
 * ============================================================ */
(function () {
  'use strict';

  var W = window;
  var off = false;

  function $(id) { return document.getElementById(id); }

  function txt(id) {
    var e = $(id);
    return e ? (e.textContent || '').trim() : '';
  }
  function num(id, dflt) {
    var t = txt(id).replace(/[^\d.\-]/g, '');
    if (t === '' || t === '-' || t === '.') return dflt;
    var n = parseFloat(t);
    return isNaN(n) ? dflt : n;
  }
  /* 读宽度：优先内联 style.width，退化到 offsetWidth 百分比 */
  function wOf(id, max) {
    var e = $(id);
    if (!e) return 0;
    var w = e.style && e.style.width;
    if (w && /%$/.test(w)) return Math.max(0, Math.min(100, parseFloat(w) || 0));
    if (w && /px$/.test(w) && max) return Math.max(0, Math.min(100, (parseFloat(w) || 0) / max * 100));
    var p = e.parentElement;
    if (p && p.offsetWidth) return Math.max(0, Math.min(100, e.offsetWidth / p.offsetWidth * 100));
    return 0;
  }

  var S = {
    hp: 100, armor: 0, st: 100,
    ammo: 0, mag: 0, wname: '',
    score: 0, wave: 0, waveMax: 0,
    boss: null, core: 0, gold: 0
  };
  var last = {};

  function fire(name, detail) {
    try { W.dispatchEvent(new CustomEvent('hud2:' + name, { detail: detail || {} })); } catch (e) {}
  }

  /* ---------- 每帧镜像数值 ---------- */
  function readState() {
    /* 血量：兼容 hp / hpTxt / health 等常见 id */
    var hp = num('hp', -1);
    if (hp < 0) hp = num('hpTxt', num('health', 100));
    S.hp = hp;

    S.armor = num('armor', num('armorTxt', 0));
    S.st = num('st', num('stamina', num('stTxt', 100)));

    S.ammo = num('ammoT', num('ammo', 0));
    S.mag = num('ammoM', num('mag', 0));
    S.wname = txt('wname') || txt('weapName') || '';

    S.score = num('score', num('scoreTxt', 0));
    S.wave = num('wave', num('waveNow', 0));
    S.waveMax = num('waveMax', num('wavemax', 0));
    S.core = num('coreN', 0);
    S.gold = num('goldN', 0);

    /* BOSS 血条：存在才报 */
    var bn = txt('bossName');
    var bw = wOf('bossHp', 100);
    if (bn && $('bossHp')) S.boss = { name: bn, pct: bw };
    else S.boss = null;
  }

  function emitChanges() {
    if (S.hp !== last.hp) { fire('hp', { v: S.hp }); last.hp = S.hp; }
    if (S.armor !== last.armor) { fire('armor', { v: S.armor }); last.armor = S.armor; }
    if (S.st !== last.st) { fire('st', { v: S.st }); last.st = S.st; }
    if (S.ammo !== last.ammo || S.mag !== last.mag) {
      fire('ammo', { v: S.ammo, mag: S.mag });
      last.ammo = S.ammo; last.mag = S.mag;
    }
    if (S.wname !== last.wname) { fire('weapon', { name: S.wname }); last.wname = S.wname; }
    if (S.score !== last.score) { fire('score', { v: S.score }); last.score = S.score; }
    if (S.wave !== last.wave) { fire('wave', { v: S.wave, max: S.waveMax }); last.wave = S.wave; }
    if (!!S.boss !== !!last.boss || (S.boss && last.boss && S.boss.pct !== last.boss.pct)) {
      fire('boss', S.boss); last.boss = S.boss ? { name: S.boss.name, pct: S.boss.pct } : null;
    }
  }

  var raf = 0, tick = 0;
  function loop() {
    if (off) { raf = 0; return; }
    try {
      readState();
      emitChanges();
      if (++tick % 6 === 0) fire('state', S);   /* ~10Hz 全量推送 */
      if (W.HUD2 && typeof W.HUD2.render === 'function') W.HUD2.render(S);
    } catch (e) {}
    raf = requestAnimationFrame(loop);
  }

  /* ---------- 事件钩子（击杀/命中/特效/横幅） ---------- */
  function obs(id, cb, cfg) {
    var e = $(id);
    if (!e || !W.MutationObserver) return null;
    try {
      var o = new MutationObserver(function () { try { cb(e); } catch (_) {} });
      o.observe(e, cfg);
      return o;
    } catch (_) { return null; }
  }

  function hookEvents() {
    if (!W.MutationObserver) return;

    /* 击杀流 */
    obs('killfeed', function (e) {
      var last2 = e.lastElementChild;
      if (last2) fire('kill', { text: (last2.textContent || '').trim() });
    }, { childList: true });

    /* 命中 / 爆头标记 */
    [['hitmark', 'hit'], ['hsmark', 'headshot']].forEach(function (p) {
      obs(p[0], function (e) {
        var op = e.style.opacity || '';
        if (op === '1' || /on|active|show/.test(e.className || '')) fire('mark', { kind: p[1] });
      }, { attributes: true, attributeFilter: ['style', 'class'] });
    });

    /* 全屏特效 */
    [['fxDamage', 'dmg'], ['fxBurn', 'burn'], ['fxFreeze', 'freeze'], ['heal', 'heal']].forEach(function (p) {
      obs(p[0], function (e) {
        var op = e.style.opacity || '';
        if (op === '1' || /on|active|show/.test(e.className || '')) fire('fx', { kind: p[1] });
      }, { attributes: true, attributeFilter: ['style', 'class'] });
    });

    /* 波次横幅 / 警告 */
    [['wavebanner', 'wave'], ['warn', 'warn']].forEach(function (p) {
      obs(p[0], function (e) {
        var t = (e.textContent || '').trim();
        if (t) fire('toast', { msg: t, kind: p[1] });
      }, { childList: true, characterData: true, subtree: true });
    });

    /* 武器栏切换 */
    obs('weapbar', function () { fire('slots', {}); }, { childList: true, subtree: true, attributes: true });
  }

  /* ---------- 小地图镜像 ---------- */
  function hookMinimap() {
    var src = $('minimap');
    var dst = $('cdMinimap');
    if (!src || !dst) return;
    function sync() {
      try {
        dst.style.background = src.style.background || '';
        dst.style.backgroundImage = src.style.backgroundImage || '';
      } catch (e) {}
    }
    sync();
    if (W.MutationObserver) {
      try { new MutationObserver(sync).observe(src, { attributes: true, attributeFilter: ['style', 'class'] }); } catch (e) {}
    }
  }

  /* ---------- 隐藏原版 HUD，避免双层 ---------- */
  function hideLegacy() {
    try {
      document.documentElement.classList.add('cd-hud2-on');
      var h = $('hud');
      if (h) h.classList.add('cd-legacy-hide');
    } catch (e) {}
  }

  /* ---------- 大厅时隐藏 HUD2 ---------- */
  function lobbyAware() {
    var hud = $('hud');
    function apply() {
      var inGame = hud && !/(^|\s)(hide|hidden|off)(\s|$)/.test(hud.className || '');
      try { document.documentElement.classList.toggle('cd-ingame', !!inGame); } catch (e) {}
      fire('phase', { inGame: !!inGame });
    }
    apply();
    if (hud && W.MutationObserver) {
      try { new MutationObserver(apply).observe(hud, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    }
  }

  function boot() {
    hookEvents();
    hookMinimap();
    hideLegacy();
    lobbyAware();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  var GB = {
    ready: true,
    state: S,
    off: function () { off = true; if (raf) { try { cancelAnimationFrame(raf); } catch (e) {} raf = 0; } },
    on: function () {
      if (!off) return;
      off = false;
      if (!raf) raf = requestAnimationFrame(loop);
    },
    isOff: function () { return off; },
    diag: function () {
      var r = { state: S, dom: {}, nodes: {} };
      ['score', 'wave', 'hp', 'armor', 'st', 'ammoT', 'ammoM', 'wname', 'coreN', 'goldN', 'bossName'].forEach(function (k) {
        r.dom[k] = txt(k);
      });
      r.dom.hpW = wOf('hp'); r.dom.armorW = wOf('armor'); r.dom.stW = wOf('st');
      ['cdHud', 'cdHpFill', 'cdArmorFill', 'cdStamFill', 'cdAmmo', 'cdMag', 'cdWave', 'cdScore', 'cdBoss'].forEach(function (k) {
        r.nodes[k] = !!$(k);
      });
      return r;
    }
  };

  W.GLOWBRIDGE = GB;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
