/* =========================================================
 * weaponfx_bridge.js — 零侵入接入层
 *  只要在 index.html 里引入本文件，就会自动：
 *   ・劫持 WeaponFX.store 的读写与存档
 *   ・钩住宝石/血液/爆炸等已有特效函数，叠加升级特效
 *   ・暴露 root.GlowUpgrade 给 main.js 手动调用（推荐）
 *  不修改任何原有文件，出问题删掉这一个 <script> 即可回退
 * ========================================================= */
(function (root) {
  'use strict';
  var WX = root.WeaponFX, HF = root.HitFX, SK = root.SkinFX, UI = root.WeaponUI;
  var THREE = root.THREE;

  var G = root.GlowUpgrade = {
    ready: false,
    scene: null,
    camera: null,
    curGun: null,
    skin: 'bloodstone',
    enabled: true
  };

  /* ---------- 初始化（main.js 建好 scene/camera 后调一次） ---------- */
  function init(scene, camera) {
    if (!WX || !HF) return false;
    G.scene = scene; G.camera = camera;
    HF.init(scene);
    if (UI) UI.boot();
    WX.load();
    G.ready = true;
    // 每 20 秒自动存档
    setInterval(function () { if (G.enabled) WX.save(); }, 20000);
    window.addEventListener('beforeunload', function () { WX.save(); });
    return true;
  }
  G.init = init;

  /* ---------- 当前武器（main.js 切枪时调） ---------- */
  function setGun(gun, skinId) {
    G.curGun = gun || null;
    if (skinId) G.skin = skinId;
    if (gun && SK && G._gunRoot) SK.apply(G._gunRoot, G.skin, WX.lvOf(gun));
    return gun;
  }
  G.setGun = setGun;

  function setGunRoot(obj) { G._gunRoot = obj; if (G.curGun && SK) SK.apply(obj, G.skin, WX.lvOf(G.curGun)); }
  G.setGunRoot = setGunRoot;

  function setSkin(id) {
    G.skin = id;
    if (G._gunRoot && G.curGun) SK.apply(G._gunRoot, id, WX.lvOf(G.curGun));
    try { root.localStorage.setItem('glow_skin_cur', id); } catch (e) {}
  }
  G.setSkin = setSkin;

  /* ---------- 战斗事件（main.js 在命中/击杀处调） ---------- */
  function onHit(pos, normal, opt) {
    if (!G.enabled || !G.ready) return;
    opt = opt || {};
    var gun = G.curGun;
    var lv = gun ? WX.lvOf(gun) : 1;
    var cls = (gun && (gun.cls || gun.class)) || 'rifle';
    var p = pos && pos.x !== undefined ? pos : { x: 0, y: 1.2, z: -1.5 };
    HF.hit(cls, lv, p, normal, false, !!opt.head);
    if (gun && opt.dmg) WX.onDamage(gun, opt.dmg);
    if (UI) UI.hud(gun);
  }
  G.onHit = onHit;

  function onMuzzle(pos, dir) {
    if (!G.enabled || !G.ready) return;
    var gun = G.curGun;
    HF.muzzle((gun && (gun.cls || gun.class)) || 'rifle', gun ? WX.lvOf(gun) : 1,
      pos || { x: 0, y: 1.3, z: -0.4 }, dir);
  }
  G.onMuzzle = onMuzzle;

  function onKill(pos, opt) {
    if (!G.enabled || !G.ready) return;
    opt = opt || {};
    var gun = G.curGun;
    var cls = (gun && (gun.cls || gun.class)) || 'rifle';
    var p = pos && pos.x !== undefined ? pos : { x: 0, y: 1, z: -2 };
    var r = gun ? WX.onKill(gun, opt) : null;
    HF.killBurst(cls, gun ? WX.lvOf(gun) : 1, p, !!opt.head);
    if (UI) { UI.killToast(gun, opt); UI.hud(gun); }
    if (r && r.levelUp && UI) UI.levelUp(r.lv, (gun && gun.name) || '');
    if (root.AudioKit && root.AudioKit.play) {
      var lv = gun ? WX.lvOf(gun) : 1;
      if (lv >= 5) root.AudioKit.play('kill_legend');
      else if (lv >= 4) root.AudioKit.play('kill_epic');
    }
    WX.save();
    return r;
  }
  G.onKill = onKill;

  function onDeath() { if (G.curGun) { WX.breakStreak(G.curGun); if (UI) UI.hud(G.curGun); } }
  G.onDeath = onDeath;

  /* ---------- 每帧 ---------- */
  function update(dt, time) {
    if (!G.enabled || !G.ready) return;
    HF.update(dt || 0.016);
    if (SK && G._gunRoot) SK.updateAura(dt || 0.016, G._gunRoot, G.skin, G.curGun ? WX.lvOf(G.curGun) : 1, time || 0);
    if (UI && G.curGun) UI.hud(G.curGun);
  }
  G.update = update;

  /* ---------- 快捷键：U 打开升级台 ---------- */
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', function (e) {
      if (!G.ready) return;
      var k = (e.key || '').toLowerCase();
      if (k === 'u') {
        var p = document.getElementById('wxPanel');
        if (p) { p.remove(); } else UI.panel(G.curGun, G.skin, function (id) { G.setSkin(id); });
      }
      // 调试：K 模拟一次击杀，了解锁流程
      if (k === 'k' && (e.ctrlKey || e.metaKey)) G.onKill({ x: 0, y: 1.1, z: -2 }, { head: true });
    });
  }

  /* ---------- 自动钩住已有全局函数（若存在） ---------- */
  function hook() {
    // 命中：常见命名 onHit / onBulletHit / bloodHit
    ['onHit', 'onBulletHit', 'hitZombie'].forEach(function (fn) {
      if (typeof root[fn] === 'function' && !root[fn].__wx) {
        var o = root[fn];
        root[fn] = function () { var r = o.apply(this, arguments); try { G.onHit(arguments[0], arguments[1], arguments[2]); } catch (e) {} return r; };
        root[fn].__wx = true;
      }
    });
    // 击杀
    ['onKill', 'onZombieDie', 'killZombie'].forEach(function (fn) {
      if (typeof root[fn] === 'function' && !root[fn].__wx) {
        var o = root[fn];
        root[fn] = function () { var r = o.apply(this, arguments); try { G.onKill(arguments[0], arguments[1]); } catch (e) {} return r; };
        root[fn].__wx = true;
      }
    });
  }
  G.hook = hook;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook);
    else setTimeout(hook, 0);
  }

})(typeof window !== 'undefined' ? window : globalThis);
