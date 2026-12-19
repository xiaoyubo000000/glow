/* =============================================================
 *  feelPro.js —— 手感 / 暴走 / 近战 / 地图 升级补丁
 *  原则：不改原文件，运行期包装（幂等）。任何一步失败都静默降级。
 *  依赖：AudioPro（可选）、WeaponModels（可选）
 * =========================================================== */
(function (root) {
  'use strict';
  if (root.FEELPRO) return; root.FEELPRO = 1;

  function wrap(obj, key, fn) {
    if (!obj || !obj[key] || obj[key].__p) return false;
    var orig = obj[key];
    var n = function () { return fn(orig, this, arguments); };
    n.__p = 1; obj[key] = n; return true;
  }
  function tryCatch(f) { try { return f(); } catch (_) { return undefined; } }

  /* ---------------- 音效接管 ---------------- */
  function patchAudio() {
    var A = root.Audio2, P = root.AudioPro;
    if (!A || !P || A.__p) return;
    A.__p = 1;
    var lastGun = 0;
    wrap(A, 'play', function (orig, ctx, args) {
      var name = args[0], vol = args[1], x = args[2], z = args[3];
      var px = root.__playerPos, d = (px != null && x != null) ? Math.hypot(px.x - x, px.z - (z || 0)) : 0;
      var e = ctx._e; if (e && d == null) e._d = d;
      if (name === 'hurt') { var now = performance.now(); if (now - lastGun < 120) { P.player('hurtHeavy'); return; } P.player('hurt'); return; }
      if (name === 'dead') { P.player('dead'); return; }
      if (name === 'jump') { P.player('jump'); return; }
      if (name === 'dash') { P.player('dash'); return; }
      if (name === 'heal') { P.player('heal'); return; }
      if (name === 'reload') { var w = root.curW && root.curW(); P.gunReload(w && (w.id || w.modelId), w && w.cls, 1.6); return; }
      if (name === 'headshot') { P.hit('head'); return; }
      if (name === 'zombie_growl') { if (e) { e._d = d; P.growl(e); } return; }
      if (name === 'zombie_scream') { if (e) { e._d = d; P.scream(e); } return; }
      if (name === 'zombie_attack') { if (e) { e._d = d; P.attack(e); } else P.attack({}); return; }
      if (name === 'zombie_death') { P.death(e || { x: x, z: z }); return; }
      if (name === 'enrage') { P.enrage(1); return; }
      if (name === 'boss') { P.bossRoar(true); return; }
      if (name && name.indexOf('gun_') === 0) {
        var w2 = root.curW && root.curW(); lastGun = performance.now();
        P.gunShot(w2 && (w2.id || w2.modelId), name.slice(4)); return;
      }
      return orig.apply(ctx, args);
    });
  }

  /* ---------------- 开火手感：后坐模式 / 连发上升 / 散热 ---------------- */
  var RECOIL = {   // 型号 → [纵向, 横向随机, 恢复速度, 模式]  模式: burst=连发上扬 pistol=快抬快落 lmg=渐增
    p92: [1, .5, 1.2, 'pistol'], p18c: [.8, .7, 1.1, 'burst'], r45: [1.8, .4, 1.4, 'pistol'], de: [2.4, .6, 1.5, 'pistol'],
    uzi: [.6, .9, 1.0, 'burst'], vector: [.5, .5, 1.1, 'lmg'], ump45: [.75, .6, 1.1, 'lmg'], mp5: [.65, .55, 1.1, 'lmg'],
    m416: [1, .6, 1.1, 'lmg'], akm: [1.5, .9, .95, 'burst'], scar: [.8, .45, 1.2, 'lmg'], m16a4: [.9, .4, 1.3, 'burst'], groza: [1.3, .8, 1.0, 'lmg'],
    s686: [1.6, .3, 1.3, 'shot'], s1897: [1.4, .3, 1.3, 'shot'], s12k: [1.2, .4, 1.2, 'shot'], dbs: [1.3, .5, 1.2, 'shot'],
    kar98k: [2.2, .3, 1.4, 'sniper'], m24: [2.0, .3, 1.4, 'sniper'], awm: [2.8, .4, 1.5, 'sniper'], mosin: [2.3, .35, 1.4, 'sniper'],
    dp28: [1.1, .8, .95, 'lmg'], m249: [1.2, .9, .9, 'lmg'], mg3: [1.3, 1.1, .85, 'lmg'],
    mini14: [.9, .5, 1.3, 'pistol'], slr: [1.4, .6, 1.2, 'pistol'], sks: [1.15, .55, 1.2, 'pistol'], mk14: [1.25, .6, 1.15, 'lmg'],
    glowray: [.2, .2, 1.6, 'lmg'], plasma: [.6, .2, 1.3, 'sniper']
  };
  function patchFeel() {
    var wm = root.WeaponModels;
    if (wm && typeof wm.applyModel === 'function' && !wm.applyModel.__p) {
      var origAM = wm.applyModel;
      wm.applyModel = function (id, opts) {
        var r = origAM.call(this, id, opts) || {};
        var rc = RECOIL[r.id] || [1, .5, 1.1, 'lmg'];
        r.rec = (r.rec || .02) * rc[0];
        r.feel = { vx: rc[1], rec: rc[2], mode: rc[3], id: r.id };
        return r;
      };
      wm.applyModel.__p = 1;
    }
    /* 包装玩家开火后坐：记录连发数、横向摆动 */
    var Ch = root.Character && (root.Character.Player || root.Player);
    if (Ch && Ch.prototype && !Ch.prototype.__fp) {
      var p = Ch.prototype; p.__fp = 1;
      if (p.fire) {
        var fire0 = p.fire;
        p.fire = function (a) {
          var r = fire0.apply(this, arguments);
          var w = root.curW && root.curW(), f = w && w.feel;
          this._burst = (this._burst || 0) + 1; this._burstT = 0.4;
          if (f) {
            var k = f.mode === 'lmg' ? Math.min(1.6, 1 + this._burst * .04) : f.mode === 'burst' ? Math.min(1.5, 1 + this._burst * .1) : 1;
            this.recoilV += (w.rec || .02) * 5 * k * (this.ads ? .65 : 1);
            this._recYaw = (this._recYaw || 0) + (Math.random() < .5 ? -1 : 1) * f.vx * (w.rec || .02) * 3;
            this._recoilBack = f.mode === 'sniper' ? .12 : f.mode === 'shot' ? .08 : .04;
          }
          return r;
        };
      }
      if (p.update) {
        var up0 = p.update;
        p.update = function (dt) {
          if (this._burstT != null) { this._burstT -= dt; if (this._burstT <= 0) this._burst = 0; }
          if (this._recYaw) this._recYaw *= Math.pow(.001, dt);
          return up0.apply(this, arguments);
        };
      }
    }
  }

  /* ---------------- 丧尸暴走：血量门槛 × 类型个性 ---------------- */
  var FT = {
    crawler: { mult: 1.45, scale: 1.12, color: 0xff3030, name: '狂抓' },
    walker:  { mult: 1.5,  scale: 1.15, color: 0xff5020, name: '暴走' },
    runner:  { mult: 1.6,  scale: 1.1,  color: 0xff2020, name: '狂奔' },
    spitter: { mult: 1.35, scale: 1.12, color: 0xc060ff, name: '酸涌' },
    brute:   { mult: 1.7,  scale: 1.22, color: 0xff1010, name: '狂暴' }
  };
  function patchFrenzy() {
    var seen = (root.__enemies && (root.__enemies.enemies || root.__enemies.list)) || null;
    setInterval(function () {
      tryCatch(function () {
        var L = (root.__enemies && (root.__enemies.enemies || root.__enemies.list)) || seen;
        if (!L || !L.length) return;
        var px = root.__playerPos; if (!px) return;
        for (var i = 0; i < L.length; i++) {
          var e = L[i]; if (!e || e.dead || !e.mesh) continue;
          var hpR = e.hp != null && e.maxhp ? e.hp / e.maxhp : 1;
          var d = Math.hypot(e.x - px.x, e.z - px.z);
          if (!e.frenzy && hpR > 0 && hpR <= (e.type && e.type.key === 'brute' ? .5 : .35) && d < 40) {
            var t = (e.type && FT[e.type.key]) || FT.walker;
            e.frenzy = 1; e.speed = (e.speed || 2) * t.mult;
            e.baseRate = e.cd; if (e.cd != null) e.cd = Math.max(.3, e.cd * .6);
            try {
              e.mesh.scale.setScalar((e.sc || 1) * t.scale);
              e.mesh.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive && !o.material._wk) { o.material.emissive = o.material.emissive.clone(); o.material.emissive.setHex(t.color); o.material.emissiveIntensity = .5; } });
            } catch (_) {}
            if (root.AudioPro) { root.AudioPro.scream(e); }
            if (root.feed) tryCatch(function () { root.feed('丧尸进入' + t.name + '！', '#ff5252'); });
            e._fxT = 1.2;
          }
          if (e.frenzy && e._fxT > 0) { e._fxT -= .1; if (e.mesh && e.mesh.position) e.mesh.position.y = e.y + Math.abs(Math.sin(Date.now() * .02)) * .3; }
        }
      });
    }, 300);
  }

  /* ---------------- 近战：三连段 + 判定 ---------------- */
  function patchMelee() {
    var Ch = root.Character && (root.Character.Player || root.Player);
    if (!Ch || !Ch.prototype || Ch.prototype.__mp) return;
    Ch.prototype.__mp = 1;
    var p = Ch.prototype, COMBO = [
      { t: .34, dmg: 1.0, arc: 2.6, range: 2.6, shake: .12, up: .10 },
      { t: .30, dmg: 1.1, arc: 2.8, range: 2.7, shake: .13, up: .12 },
      { t: .52, dmg: 2.0, arc: 3.2, range: 3.1, shake: .26, up: .2 }
    ];
    if (p.melee) {
      p.melee = function () {
        if (this.meleeT > 0) return;
        this._ci = ((this._ci || 0) % 3) + 1;
        var c = COMBO[this._ci - 1];
        this.meleeT = c.t; this._cdmg = c.dmg; this._carc = c.arc; this._crange = c.range;
        if (root.AudioPro) root.AudioPro.player('melee');
      };
    }
    if (p.update) {
      var mu = p.update;
      p.update = function (dt) {
        var r = mu.apply(this, arguments);
        try {
          if (this.meleeT > 0) {
            var was = this.meleeT; this.meleeT -= dt;
            if (was > 0 && this.meleeT <= 0 && this._hitDone !== this._ci) {
              this._hitDone = this._ci;
              var c = COMBO[this._ci - 1], cam = root.__camera, n = 0;
              if (cam) {
                var L = (root.__enemies && (root.__enemies.enemies || root.__enemies.list)) || [];
                var f = new root.THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); f.y = 0; f.normalize();
                for (var i = 0; i < L.length; i++) {
                  var e = L[i]; if (!e || e.dead) continue;
                  var dx = e.x - cam.position.x, dz = e.z - cam.position.z, dist = Math.hypot(dx, dz);
                  if (dist > c.range) continue;
                  if (f.x * dx / dist + f.z * dz / dist < Math.cos(c.arc / 2)) continue;
                  if (root.damageEnemy) root.damageEnemy(e, 34 * c.dmg, false, this._ci === 3);
                  else e.hp -= 34 * c.dmg;
                  n++;
                }
              }
              if (root.addShake) root.addShake(c.shake * 14, c.shake);
              this.recoilV += c.up;
              if (n > 0 && root.AudioPro) root.AudioPro.player('meleeHit');
              if (this._ci === 3) this.meleeT = 0;
            }
          }
          if (this.meleeT <= 0 && this._ci > 1 && this._hitDone === this._ci) { this._ci = 0; this._hitDone = 0; }
        } catch (_) {}
        return r;
      };
    }
  }

  /* ---------------- 地图继续扩大 ---------------- */
  function patchArena() {
    var A = root.Arena; if (!A || A.__sp) return; A.__sp = 1;
    var SCALE = 1.35;                       // 在上一版基础上再 ×1.35（半径）
    var baseBuild = A.build.bind(A);
    A.build = function (idx) {
      var r = baseBuild(idx);
      try {
        this.scale = (this.scale || 1) * SCALE;
        this.size = Math.round(this.baseSize * this.scale);
        var g = this.landmarkGrid || Math.max(1, Math.round(this.size / 32));
        this.landmarkGrid = g;
        this.covers = []; this.decos = []; this.poi = []; this.landmarks = []; this.blocks = []; this.lamps = [];
        if (typeof this.buildLayout === 'function') this.buildLayout(g, g, 0);
        else if (typeof this._buildLayout === 'function') this._buildLayout(g, g, 0);
      } catch (_) {}
      return r;
    };
  }

  function init() { patchAudio(); patchFeel(); patchFrenzy(); patchMelee(); patchArena(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  root.FeelPro = { RECOIL: RECOIL, FT: FT };
})(typeof window !== 'undefined' ? window : globalThis);
