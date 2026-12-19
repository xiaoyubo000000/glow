/* ============================================================
 * blood.js —— 血腥特效：血液粒子、血柱、血泊贴花、断肢、弹壳
 * 全部用简单几何+对象池，尽量省绘制调用
 * ============================================================ */
(function (root) {
  'use strict';
  var M = root.M;
  var MAX_PART = 220, MAX_DECAL = 26, MAX_GIB = 14;

  var Blood = {
    init: function (scene) {
      this.scene = scene;
      this.parts = []; this.decals = []; this.gibs = [];
      this.geo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
      this.mat = new THREE.MeshBasicMaterial({ color: 0xc8102e });
      this.matDark = new THREE.MeshBasicMaterial({ color: 0x7a0a1e });
      this.splatGeo = new THREE.PlaneGeometry(1, 1);
      this.shellGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.04, 5);
      this.shellMat = new THREE.MeshLambertMaterial({ color: 0xd9b25a });
      // 血泊贴图（程序化）
      this.splatTex = this._splatTexture();
      // 血泊材质共享（原来每滩血新建一个材质 → 显存泄漏+批次暴涨）
      this.splatMat = new THREE.MeshBasicMaterial({
        map: this.splatTex, transparent: true, opacity: 0.85,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
      });
      this.shells = [];
      this._t = 0;
    },

    _splatTexture: function () {
      var s = 128, cv = document.createElement('canvas'); cv.width = cv.height = s;
      var g = cv.getContext('2d');
      g.clearRect(0, 0, s, s);
      var cx = s / 2, cy = s / 2;
      var grd = g.createRadialGradient(cx, cy, 2, cx, cy, s / 2);
      grd.addColorStop(0, 'rgba(150,8,24,0.95)');
      grd.addColorStop(0.55, 'rgba(110,5,18,0.6)');
      grd.addColorStop(1, 'rgba(60,0,8,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, s / 2, 0, 7); g.fill();
      // 飞溅小点
      for (var i = 0; i < 26; i++) {
        var a = Math.random() * 6.28, r = s * 0.3 + Math.random() * s * 0.22;
        g.fillStyle = 'rgba(120,4,18,' + (0.3 + Math.random() * 0.4) + ')';
        g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.random() * 5 + 1, 0, 7); g.fill();
      }
      var tx = new THREE.CanvasTexture(cv);
      return tx;
    },

    /* 命中喷血 */
    splash: function (pos, dir, head) {
      var n = head ? 16 : 7;
      for (var i = 0; i < n; i++) {
        if (this.parts.length >= MAX_PART) { var old = this.parts.shift(); this.scene.remove(old.m); }
        var m = new THREE.Mesh(this.geo, head ? this.mat : (i % 3 ? this.mat : this.matDark));
        m.position.copy(pos);
        var sp = head ? 5 + Math.random() * 6 : 2 + Math.random() * 4;
        m.scale.setScalar(head ? 0.8 + Math.random() * 1.2 : 0.6 + Math.random());
        this.scene.add(m);
        this.parts.push({
          m: m, life: 0.35 + Math.random() * 0.4,
          vx: (dir ? dir.x : 0) * sp + M.rnd(-3.5, 3.5),
          vy: (dir ? (dir.y || 0) * sp : 0) + M.rnd(1, 6),
          vz: (dir ? dir.z : 0) * sp + M.rnd(-3.5, 3.5)
        });
      }
      this.decal(pos, head ? 1.5 : 0.9);
    },

    /* 血柱 */
    jet: function (pos, dir) {
      for (var i = 0; i < 22; i++) {
        var m = new THREE.Mesh(this.geo, this.mat);
        m.position.copy(pos); m.scale.setScalar(0.7 + Math.random() * 1.4);
        this.scene.add(m);
        this.parts.push({
          m: m, life: 0.5 + Math.random() * 0.4,
          vx: (dir ? dir.x : 0) * 8 + M.rnd(-2.5, 2.5),
          vy: (dir ? Math.max(0.5, dir.y || 0) * 8 : 0) + M.rnd(2, 8),
          vz: (dir ? dir.z : 0) * 8 + M.rnd(-2.5, 2.5)
        });
      }
      this.decal(pos, 1.8);
    },

    decal: function (pos, size) {
      if (this.decals.length >= MAX_DECAL) {
        var o = this.decals.shift();
        this.scene.remove(o.m);
      }
      var m = new THREE.Mesh(this.splatGeo, this.splatMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.random() * 6.28;
      m.position.set(pos.x, 0.02 + this.decals.length * 0.001, pos.z);
      m.scale.setScalar((size || 1) * (0.8 + Math.random() * 0.6));
      this.scene.add(m);
      this.decals.push({ m: m, life: 14 + Math.random() * 8 });
    },

    /* 换局清理：血泊/断肢/弹壳全部回收（不释放共享材质） */
    clear: function () {
      var i;
      for (i = 0; i < this.decals.length; i++) this.scene.remove(this.decals[i].m);
      this.decals.length = 0;
      for (i = 0; i < this.gibs.length; i++) this.scene.remove(this.gibs[i].m);
      this.gibs.length = 0;
      for (i = 0; i < this.shells.length; i++) this.scene.remove(this.shells[i].m);
      this.shells.length = 0;
      for (i = 0; i < this.parts.length; i++) this.scene.remove(this.parts[i].m);
      this.parts.length = 0;
    },

    /* 断肢/飞头（极致血腥） */
    gib: function (pos, type, dir) {
      var m;
      if (type === 'head') {
        m = new THREE.Group();
        var skull = new THREE.Mesh(this._gibSkullGeo || (this._gibSkullGeo = new THREE.BoxGeometry(0.2, 0.22, 0.2)),
                                  this._gibSkullMat || (this._gibSkullMat = new THREE.MeshLambertMaterial({ color: 0xd8c8a8 })));
        m.add(skull);
        var jaw = new THREE.Mesh(this._gibJawGeo || (this._gibJawGeo = new THREE.BoxGeometry(0.14, 0.06, 0.14)),
                                 this._gibJawMat || (this._gibJawMat = new THREE.MeshLambertMaterial({ color: 0x8a1010 })));
        jaw.position.set(0, -0.12, 0.02); m.add(jaw);
      } else {
        m = new THREE.Mesh(this._gibLimbGeo || (this._gibLimbGeo = new THREE.BoxGeometry(0.12, 0.34, 0.12)),
                           this._gibLimbMat || (this._gibLimbMat = new THREE.MeshLambertMaterial({ color: 0x4a5a30 })));
      }
      m.position.copy(pos);
      this.scene.add(m);
      this.gibs.push({
        m: m, life: 5,
        vx: (dir ? dir.x : 0) * 3 + M.rnd(-2, 2), vy: M.rnd(3, 6), vz: (dir ? dir.z : 0) * 3 + M.rnd(-2, 2),
        rx: M.rnd(-8, 8), rz: M.rnd(-8, 8)
      });
      this.jet(pos, dir);
    },

    shell: function (pos, right) {
      if (this.shells.length > 24) { var o = this.shells.shift(); this.scene.remove(o.m); }
      var m = new THREE.Mesh(this.shellGeo, this.shellMat);
      m.position.copy(pos);
      this.scene.add(m);
      this.shells.push({ m: m, life: 1.6, vx: (right ? 1 : -1) * M.rnd(1, 2.2), vy: M.rnd(1.5, 3), vz: M.rnd(-1, 1), rx: M.rnd(-15, 15) });
    },

    update: function (dt) {
      this._t += dt;
      var i, p;
      for (i = this.parts.length - 1; i >= 0; i--) {
        p = this.parts[i];
        p.vy -= 16 * dt;
        p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
        if (p.m.position.y < 0.05) { p.m.position.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
        p.life -= dt;
        p.m.scale.multiplyScalar(1 - dt * 1.4);
        if (p.life <= 0) { this.scene.remove(p.m); this.parts.splice(i, 1); }
      }
      for (i = this.decals.length - 1; i >= 0; i--) {
        this.decals[i].life -= dt;
        this.decals[i].m.material.opacity = Math.max(0, 0.85 * (this.decals[i].life / 16));
        if (this.decals[i].life <= 0) { this.scene.remove(this.decals[i].m); this.decals.splice(i, 1); }
      }
      for (i = this.gibs.length - 1; i >= 0; i--) {
        p = this.gibs[i];
        p.vy -= 18 * dt;
        p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
        p.m.rotation.x += (p.rx || 0) * dt; p.m.rotation.z += (p.rz || 0) * dt;
        if (p.m.position.y < 0.15) { p.m.position.y = 0.15; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; p.rx = p.rz = 0; }
        p.life -= dt;
        if (p.life <= 0) { this.scene.remove(p.m); this.gibs.splice(i, 1); }
      }
      for (i = this.shells.length - 1; i >= 0; i--) {
        p = this.shells[i];
        p.vy -= 16 * dt;
        p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
        if (p.m.position.y < 0.02) { p.m.position.y = 0.02; p.vy *= -0.4; p.vx *= 0.6; p.rx = 0; }
        p.m.rotation.x += (p.rx || 0) * dt;
        p.life -= dt;
        if (p.life <= 0) { this.scene.remove(p.m); this.shells.splice(i, 1); }
      }
    },

    clear: function () {
      var i;
      for (i = 0; i < this.parts.length; i++) this.scene.remove(this.parts[i].m); this.parts.length = 0;
      for (i = 0; i < this.decals.length; i++) this.scene.remove(this.decals[i].m); this.decals.length = 0;
      for (i = 0; i < this.gibs.length; i++) this.scene.remove(this.gibs[i].m); this.gibs.length = 0;
      for (i = 0; i < this.shells.length; i++) this.scene.remove(this.shells[i].m); this.shells.length = 0;
    }
  };
  root.Blood = Blood;
})(window);
