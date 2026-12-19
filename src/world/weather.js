/* ============================================================
 * weather.js —— 天气：晴朗/酸雨/浓雾/焰火冰雹/暴风雪/陨火流星（仅困难）
 * ============================================================ */
(function (root) {
  'use strict';
  var M = root.M;
  var NAMES = { clear: '☀ 晴朗', rain: '🌧 酸雨', fog: '🌫 浓雾', hailfire: '🔥❄ 焰火冰雹', blizzard: '❄ 暴风雪', meteor: '☄ 陨火流星' };
  var POOL = ['clear', 'clear', 'rain', 'fog', 'hailfire', 'blizzard', 'meteor', 'clear'];
  var Weather = {
    type: 'clear', next: 18, t: 0, hail: [], rain: null, _density: 0.016,

    init: function (scene) {
      this.scene = scene;
      this.hailMat = new THREE.MeshStandardMaterial({ color: 0x66ccff, emissive: 0xff4400, emissiveIntensity: 0.4, roughness: 0.3 });
      this.hailGeo = new THREE.IcosahedronGeometry(0.45, 0);
      this.mkRain();
    },
    mkRain: function () {
      var N = 900, g = new THREE.BufferGeometry();
      var pos = new Float32Array(N * 3);
      for (var i = 0; i < N; i++) { pos[i * 3] = M.rnd(-60, 60); pos[i * 3 + 1] = M.rnd(0, 40); pos[i * 3 + 2] = M.rnd(-60, 60); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      var m = new THREE.PointsMaterial({ color: 0x88bbff, size: 0.12, transparent: true, opacity: 0.45 });
      var p = new THREE.Points(g, m);
      this.scene.add(p); this.rain = p; this.rainN = N;
    },

    set: function (tp) {
      this.type = tp; this.t = 0;
      root.Bus && root.Bus.emit('weather', tp);
      return NAMES[tp] || '';
    },
    maybe: function (diff) {
      if (diff < 2) { if (this.type !== 'clear') this.set('clear'); return; }
      this.next -= 1;
      if (this.next <= 0) { this.set(M.pick(POOL)); this.next = M.rnd(20, 40); }
    },

    spawnHail: function (px, pz, size) {
      var a = Math.random() * Math.PI * 2, r = M.rnd(0, size + 6);
      var m = new THREE.Mesh(this.hailGeo, this.hailMat);
      m.position.set(px + Math.cos(a) * r, 24, pz + Math.sin(a) * r);
      m.castShadow = true;
      this.scene.add(m);
      this.hail.push({ mesh: m, x: m.position.x, y: 24, z: m.position.z, vy: -14, vx: M.rnd(-2, 2), vz: M.rnd(-2, 2), spin: M.rnd(-6, 6), groundY: 0.4 });
    },

    update: function (dt, ctx) {
      var diff = ctx.diff || 0;
      this.maybe(diff);
      var tp = this.type, fog = root.sceneFog;
      var base = (root.MAPS && root.MAPS[(ctx.mapIdx | 0)] && root.MAPS[ctx.mapIdx | 0].fog) || 0.016;
      var _sc = (root.Arena && root.Arena.scale) ? root.Arena.scale : 1;
      if (_sc > 1) base = base / Math.sqrt(_sc);   // 大地图雾衰减，避免远距全白
      this._density = base;
      if (tp === 'rain') { this._density = base * 1.6; }
      else if (tp === 'fog') { this._density = base * 3.2; }
      else if (tp === 'blizzard') { this._density = base * 2.6; ctx.freeze = Math.max(ctx.freeze || 0, 0.5); if (Math.random() < 0.3) this.spawnHail(ctx.px, ctx.pz, ctx.size); }
      else if (tp === 'hailfire') { this._density = base * 1.8; if (Math.random() < 0.5) this.spawnHail(ctx.px, ctx.pz, ctx.size); }
      else if (tp === 'meteor') { this._density = base * 1.4; if (Math.random() < 0.4) this.spawnHail(ctx.px, ctx.pz, ctx.size); }
      if (fog) fog.density = this._density;

      // 雨/雪粒子
      if (this.rain) {
        this.rain.visible = (tp === 'rain' || tp === 'blizzard');
        if (this.rain.visible) {
          var arr = this.rain.geometry.attributes.position.array;
          var win = (tp === 'blizzard');
          for (var i = 0; i < this.rainN; i++) {
            arr[i * 3 + 1] -= (win ? 8 : 26) * dt;
            arr[i * 3] += (win ? Math.sin(this.t + i) * 3 : 0) * dt;
            if (arr[i * 3 + 1] < 0) { arr[i * 3 + 1] = 35 + Math.random() * 5; arr[i * 3] = ctx.px + M.rnd(-60, 60); arr[i * 3 + 2] = ctx.pz + M.rnd(-60, 60); }
          }
          this.rain.geometry.attributes.position.needsUpdate = true;
          this.rain.material.color.setHex(win ? 0xffffff : 0x88bbff);
        }
      }

      // 冰雹
      for (var h = this.hail.length - 1; h >= 0; h--) {
        var o = this.hail[h];
        o.vy -= 20 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
        o.mesh.rotation.x += o.spin * dt; o.mesh.position.set(o.x, o.y, o.z);
        if (o.y <= o.groundY) { ctx.onHail(o.x, o.z); o.y = -99; }
        if (o.y < -5) { this.scene.remove(o.mesh); this.hail.splice(h, 1); }
      }
      this.t += dt;
    },

    clear: function () {
      for (var i = 0; i < this.hail.length; i++) this.scene.remove(this.hail[i].mesh);
      this.hail.length = 0;
      if (this.rain) this.rain.visible = false;
    }
  };
  root.Weather = Weather;
  root.WEATHER_NAMES = NAMES;
})(window);
