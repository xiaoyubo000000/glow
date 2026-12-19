/* ============================================================
   辉光：丧尸末日 — HUD 动态效果增强 (hudfx v2)
   ------------------------------------------------------------
   原则：只读 DOM 数值变化，往节点上「加/去 class」，
        绝不改游戏逻辑、不改任何变量、不覆盖已有事件。
   若某个节点不存在，自动跳过，不会报错。
   ============================================================ */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var hp = $('hp'), hpwrap = $('hpwrap');
  var armor = $('armor'), st = $('st');
  var ammo = $('ammo'), ammoT = $('ammoT');
  var cross = $('cross'), hud = $('hud');
  var boss = $('bosswrap'), bossbar = $('bossbar'), bossshield = $('bossshield');
  var hitmark = $('hitmark'), hsmark = $('hsmark');
  var fxDamage = $('fxDamage'), fxBurn = $('fxBurn'), fxFreeze = $('fxFreeze'), heal = $('heal');
  var lastHp = null, dmgTimer = 0, lastAmmo = null;

  /* ---------- 血条：宽度 → transform（GPU 加速，更顺滑） ---------- */
  function setBar(el, pct) {
    if (!el) return;
    var v = Math.max(0, Math.min(100, pct));
    el.style.transform = 'scaleX(' + (v / 100) + ')';
    el.style.width = '100%';
  }

  /* ---------- 主循环：跟随数值 ---------- */
  function tick() {
    // 血量
    if (hp && hpwrap) {
      var p = parseFloat(hp.style.width || hp.style.transform.replace(/[^\d.]/g, '') || '100');
      if (/scaleX/.test(hp.style.transform || '')) {
        var m = /scaleX\(([\d.]+)\)/.exec(hp.style.transform);
        if (m) p = parseFloat(m[1]) * 100;
      }
      setBar(hp, p);
      hpwrap.classList.toggle('low', p > 0 && p <= 25);
      if (fxDamage) fxDamage.classList.toggle('lowhp', p > 0 && p <= 25);
      // 受伤闪红：血量下降瞬间
      if (lastHp !== null && p < lastHp - 0.5) {
        if (fxDamage) { fxDamage.classList.add('hit'); dmgTimer = Date.now(); }
      }
      lastHp = p;
    }
    if (armor) setBar(armor, parseFloat(armor.style.width || '100'));
    if (st) setBar(st, parseFloat(st.style.width || '100'));
    if (bossbar) setBar(bossbar, parseFloat(bossbar.style.width || '100'));
    if (bossshield) setBar(bossshield, parseFloat(bossshield.style.width || '100'));

    // 弹药低量 / 装填中
    if (ammo && ammoT) {
      var n = parseInt(ammoT.textContent || '0', 10);
      ammo.classList.toggle('low', n > 0 && n <= Math.max(3, (lastAmmo || 0) * 0.25));
      if (lastAmmo !== null && n > lastAmmo) {
        ammo.classList.add('reload');
        setTimeout(function () { ammo.classList.remove('reload'); }, 900);
      }
      lastAmmo = n;
    }
    requestAnimationFrame(tick);
  }

  /* ---------- 受伤闪红：短促后关闭（不加 transition 也能闪） ---------- */
  setInterval(function () {
    if (fxDamage && dmgTimer && Date.now() - dmgTimer > 90) {
      fxDamage.classList.remove('hit'); dmgTimer = 0;
    }
  }, 60);

  /* ---------- 状态特效：读 className / 自定义属性 ---------- */
  function envTick() {
    if (fxBurn) fxBurn.classList.toggle('on', !!document.body.dataset.burn);
    if (fxFreeze) fxFreeze.classList.toggle('on', !!document.body.dataset.freeze);
    if (heal) heal.classList.toggle('on', !!document.body.dataset.heal);
    if (cross && hud) cross.style.opacity = hud.classList.contains('ads') ? '' : '';
    requestAnimationFrame(envTick);
  }

  /* ---------- 命中标记：包一层，支持重复播放动画 ---------- */
  function rep(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;      // 强制重排，让动画能重新播
    el.classList.add(cls);
  }
  var mo = new MutationObserver(function (recs) {
    recs.forEach(function (r) {
      if (r.type === 'attributes' && r.attributeName === 'class') {
        var c = r.target.className || '';
        if (/show|pop|on/.test(c) && (r.target.id === 'hitmark' || r.target.id === 'hsmark')) {
          rep(r.target, 'pop');
        }
      }
      // 拾取提示 / 波次横幅：文本变化时重播
      if (r.type === 'childList' && (r.target.id === 'pickup' || r.target.id === 'wavebanner' || r.target.id === 'warn')) {
        rep(r.target, r.target.id === 'pickup' ? 'show' : r.target.id === 'wavebanner' ? 'show' : 'show');
      }
    });
  });
  ['hitmark', 'hsmark', 'pickup', 'wavebanner', 'warn'].forEach(function (id) {
    var el = $(id); if (el) mo.observe(el, { attributes: true, childList: true, characterData: true, subtree: true });
  });

  /* ---------- 准星扩散：开火时（监听 canvas 点击/按键） ---------- */
  function spread() {
    if (!cross) return;
    cross.classList.add('spread');
    setTimeout(function () { cross.classList.remove('spread'); }, 130);
  }
  document.addEventListener('mousedown', function (e) { if (e.button === 0) spread(); });
  document.addEventListener('keydown', function (e) { if (e.code === 'Space') spread(); });
  document.addEventListener('touchstart', function (e) {
    var t = e.target;
    if (t && t.id === 'fireBtn') spread();
  }, { passive: true });

  /* ---------- 开镜：hud 上加 ads 类（兼容已有逻辑自己加的情况） ---------- */
  document.addEventListener('mousedown', function (e) { if (e.button === 2 && hud) hud.classList.add('ads'); });
  document.addEventListener('mouseup', function (e) { if (e.button === 2 && hud) hud.classList.remove('ads'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Shift' && hud) hud.classList.add('ads'); });
  document.addEventListener('keyup', function (e) { if (e.key === 'Shift' && hud) hud.classList.remove('ads'); });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { requestAnimationFrame(tick); requestAnimationFrame(envTick); });
  } else { requestAnimationFrame(tick); requestAnimationFrame(envTick); }
})();
