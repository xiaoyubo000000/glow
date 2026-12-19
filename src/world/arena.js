/* ============================================================
 * arena.js —— 场景：地面/墙体/掩体/回收站/血月/边界，碰撞查询
 *   v2 大地图：scale 缩放 + 分区建筑群 + 地标 + 路灯 + POI + 路网
 * ============================================================ */
(function (root) {
  'use strict';
  var M = root.M;
  var MAPS = [
    { name: '疫变街区', sky: 0x1a0608, fog: 0.016, grid: 0xff2a30, wall: 0x2a2226, boxes: 16, size: 46, edge: 0xff3040, ground: 'asphalt',
      scale: 1.55, districts: 4, landmark: 'tower', lights: 14, desc: '崩塌的城区主干道，掩体密集，适合巷战' },
    { name: '沦陷医院', sky: 0x140806, sky2: 0x0d0a08, fog: 0.02, grid: 0xff6f00, wall: 0x2e2118, boxes: 22, size: 42, edge: 0xff8a30, ground: 'concrete',
      scale: 1.45, districts: 3, landmark: 'helipad', lights: 10, desc: '封闭走廊与病房，视野受限，近战绞肉' },
    { name: '荒芜 checkpoint', sky: 0x0a1014, fog: 0.013, grid: 0x00bfff, wall: 0x16242c, boxes: 18, size: 44, edge: 0x00ffcc, ground: 'concrete',
      scale: 1.7, districts: 3, landmark: 'radar', lights: 8, desc: '开阔的检查站与公路，远程狙击天堂' },
    { name: '血月广场', sky: 0x1e0508, fog: 0.022, grid: 0xff1744, wall: 0x2c0d12, boxes: 10, size: 36, edge: 0xff1744, ground: 'bloodAsphalt',
      scale: 1.35, districts: 2, landmark: 'altar', lights: 12, desc: '血月下的仪式广场，空旷无掩体，地狱难度' }
  ];

  /* 简易确定性随机（同 seed 同结果，保证同一张图布局稳定） */
  function makeRng(seed) {
    var s = (seed | 0) || 1;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  }

  var Arena = {
    MAPS: MAPS, boxes: [], lights: [], pois: [], statics: [],
    station: { x: 0, z: -6, hp: 1000, maxhp: 1000, dead: false },
    size: 46, scale: 1, baseSize: 46,

    build: function (scene, mapIdx) {
      var ground, grid;
      var self = this;
      this.scene = scene;
      this.mapIdx = mapIdx || 0;
      var M0 = MAPS[this.mapIdx];
      this.baseSize = M0.size;
      this.scale = M0.scale || 1;
      this.size = M0.size * this.scale;          // ← 实际世界半径
      var S = this.size, BS = M0.size;
      var rnd = makeRng(this.mapIdx * 7919 + 13);
      var rr = function (a, b) { return a + rnd() * (b - a); };
      this.dispose();
      this.lights = []; this.pois = []; this.statics = [];

      if (root.Surface && root.Surface.apply) {
        var _surf = (M0.ground === 'blood' || M0.ground === 'bloodAsphalt') ? 'bloodAsphalt'
                  : (M0.name && M0.name.indexOf('医院') >= 0 ? 'concrete' : 'asphalt');
        var _GM = (root.Quality && root.Quality.cfg && root.Quality.cfg.shadow === false) ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial;
        this.groundMat = root.Surface.apply(new _GM({ color: 0x3a3436, roughness: 0.92, metalness: 0.04 }), _surf, [24, 24], 0.35);
      } else {
        this.groundMat = new (root.Quality && root.Quality.cfg && root.Quality.cfg.shadow === false ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ color: 0x2a2224, roughness: 0.95 });
      }
      // 地面/网格：随地图放大，避免扩大后出现"网格外空白"
      var gsize = Math.max(200, S * 3.2);
      ground = new THREE.Mesh(new THREE.PlaneGeometry(gsize, gsize), this.groundMat);
      ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
      scene.add(ground); this.ground = ground;
      grid = new THREE.GridHelper(Math.max(160, S * 2.6), Math.max(80, Math.round(S * 2.6 / 2)), M0.grid, M0.edge);
      grid.material.opacity = 0.13; grid.material.transparent = true;
      scene.add(grid); this.grid = grid;

      this.boxMat = new (root.Quality && root.Quality.cfg && root.Quality.cfg.shadow === false ? THREE.MeshLambertMaterial : THREE.MeshStandardMaterial)({ color: M0.wall, roughness: 0.85, metalness: 0.15 });
      if (root.Surface && root.Surface.apply) {
        var _ws = (M0.name && M0.name.indexOf('医院') >= 0) ? 'concrete' : 'rustMetal';
        root.Surface.apply(this.boxMat, _ws, [2, 2], 0.1);
      }
      this.edgeMat = new THREE.LineBasicMaterial({ color: M0.edge, transparent: true, opacity: 0.4 });

      function addBox(x, z, w, d, h) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), self.boxMat);
        m.position.set(x, h / 2, z); m.castShadow = true; m.receiveShadow = true;
        scene.add(m);
        var e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), self.edgeMat);
        e.position.copy(m.position); scene.add(e);
        self.boxes.push({ x: x, z: z, w: w, d: d, h: h, mesh: m, edge: e });
        return self.boxes[self.boxes.length - 1];
      }
      this._addBox = addBox;

      /* ---- 1) 散布掩体：数量随面积增长，但设上限保护性能 ---- */
      var areaK = (S * S) / (BS * BS);
      var boxN = Math.min(70, Math.round(M0.boxes * Math.max(1, areaK * 0.72)));
      for (var i = 0; i < boxN; i++) {
        var a = rnd() * Math.PI * 2, rad = rr(7, S - 5);
        addBox(Math.cos(a) * rad, Math.sin(a) * rad, rr(2, 5.5), rr(2, 5.5), rr(1.6, 3.8));
      }

      /* ---- 2) 分区建筑群：大地图才有，形成街区走廊感 ---- */
      var dn = M0.districts || 0;
      for (var d = 0; d < dn; d++) {
        var da = (d / Math.max(1, dn)) * Math.PI * 2 + 0.6;
        var dr = S * rr(0.42, 0.66);
        var cx = Math.cos(da) * dr, cz = Math.sin(da) * dr;
        var bw = rr(9, 15), bd = rr(8, 13), bh = rr(4.5, 8);
        addBox(cx, cz, bw, bd, bh);
        // 建筑外围小掩体（形成可绕后的街角）
        var corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
        for (var c = 0; c < corners.length; c++) {
          if (rnd() < 0.55) continue;
          var px = cx + corners[c][0] * (bw / 2 + rr(2.5, 4.5));
          var pz = cz + corners[c][1] * (bd / 2 + rr(2.5, 4.5));
          if (Math.abs(px) < S - 4 && Math.abs(pz) < S - 4) addBox(px, pz, rr(1.8, 3.4), rr(1.8, 3.4), rr(1.4, 2.8));
        }
        this.pois.push({ x: cx, z: cz, name: ['废弃公寓', '检疫楼', '军需仓库', '地下入口'][d % 4], kind: 'building' });
      }

      /* ---- 3) 路网：几条长条矮墙当街廓，视觉上把大地图"连起来" ---- */
      var roadN = Math.max(2, Math.round(S / 34));
      for (var r = 0; r < roadN; r++) {
        if (rnd() < 0.35) continue;
        var horiz = rnd() < 0.5;
        var off = rr(-S * 0.62, S * 0.62);
        var len = rr(S * 0.34, S * 0.6);
        var t = rr(2.4, 4);
        if (horiz) addBox(off, rr(-S * 0.5, S * 0.5), len, t, rr(2, 3.4));
        else addBox(rr(-S * 0.5, S * 0.5), off, t, len, rr(2, 3.4));
      }

      /* ---- 4) 地标：大地图远处的视觉锚点，避免"空旷无参照" ---- */
      this.buildLandmark(scene, M0.landmark, S, rnd);

      /* ---- 5) 外墙（4 面）---- */
      addBox(0, -S, S * 2 + 4, 2, 6); addBox(0, S, S * 2 + 4, 2, 6);
      addBox(-S, 0, 2, S * 2 + 4, 6); addBox(S, 0, 2, S * 2 + 4, 6);

      /* ---- 6) 路灯：大地图夜间导航，兼做视觉节奏 ---- */
      this.buildLights(scene, M0, S, rnd);

      this.buildStation(scene);
      if (root.BloodMoon) root.BloodMoon.apply(scene, M0);
      return this.station;
    },

    buildLandmark: function (scene, kind, S, rnd) {
      var g = new THREE.Group();
      var mat = new THREE.MeshStandardMaterial({ color: 0x2b2326, roughness: 0.9, metalness: 0.2 });
      var glow = new THREE.MeshBasicMaterial({ color: 0xff3040 });
      var lx = S * 0.62, lz = -S * 0.6;
      if (kind === 'tower') {
        var h = Math.min(34, S * 0.42);
        var trunk = new THREE.Mesh(new THREE.BoxGeometry(3.4, h, 3.4), mat);
        trunk.position.y = h / 2; trunk.castShadow = true; g.add(trunk);
        var top = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.2, 5.2), glow);
        top.position.y = h + 0.7; g.add(top);
        var blip = new THREE.PointLight(0xff3040, 1.4, 26); blip.position.set(0, h + 2, 0); g.add(blip);
        this.pois.push({ x: lx, z: lz, name: '信号塔', kind: 'landmark' });
      } else if (kind === 'helipad') {
        var pad = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 0.5, 16), mat);
        pad.position.y = 0.25; g.add(pad);
        var ring = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.22, 6, 24), glow);
        ring.rotation.x = Math.PI / 2; ring.position.y = 0.6; g.add(ring);
        var hb = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 2.4), mat);
        hb.position.y = 1.6; g.add(hb);
        this.pois.push({ x: lx, z: lz, name: '停机坪', kind: 'landmark' });
      } else if (kind === 'radar') {
        var base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 3, 10), mat);
        base.position.y = 1.5; g.add(base);
        var dish = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 8, 0, Math.PI * 1.2, 0, Math.PI * 0.5), mat);
        dish.position.y = 4.2; dish.rotation.x = -0.7; g.add(dish);
        var rl = new THREE.PointLight(0x00ffcc, 1.2, 22); rl.position.set(0, 5, 0); g.add(rl);
        this.pois.push({ x: lx, z: lz, name: '雷达站', kind: 'landmark' });
      } else {
        var st = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.5, 1.2, 12), mat);
        st.position.y = 0.6; g.add(st);
        var ob = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), glow);
        ob.position.y = 3.2; g.add(ob);
        var al = new THREE.PointLight(0xff1744, 1.8, 28); al.position.set(0, 3.4, 0); g.add(al);
        this.landmarkOrb = ob;
        this.pois.push({ x: lx, z: lz, name: '血祭坛', kind: 'landmark' });
      }
      g.position.set(lx, 0, lz);
      scene.add(g);
      this.landmark = g; this.landmarkKind = kind;
      g.blocks = (function (kind, lx, lz, S) {
        var B = [];
        function push(cx, cz, hw, hd) { B.push({ x: cx, z: cz, hw: hw, hd: hd }); }
        if (kind === 'tower') { push(lx, lz, 2.2, 2.2); }
        else if (kind === 'helipad') { push(lx, lz, 7, 7); }
        else if (kind === 'radar') { push(lx, lz, 3.2, 3.2); for (var i = 0; i < 4; i++) { var a = i * Math.PI / 2; push(lx + Math.cos(a) * 5.5, lz + Math.sin(a) * 5.5, 1.2, 1.2); } }
        else if (kind === 'altar') { push(lx, lz, 3.5, 3.5); for (var k = 0; k < 4; k++) { var b = k * Math.PI / 2 + Math.PI / 4; push(lx + Math.cos(b) * 5.5, lz + Math.sin(b) * 5.5, 0.7, 0.7); } }
        return B;
      })(kind, lx, lz, S);
      this.statics.push(g);
    },

    buildLights: function (scene, M0, S, rnd) {
      var rr = function (a, b) { return a + rnd() * (b - a); };
      var n = M0.lights || 0;
      var poleMat = new THREE.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.8, metalness: 0.5 });
      var bulbMat = new THREE.MeshBasicMaterial({ color: M0.edge });
      var lowQ = root.Quality && root.Quality.cfg && root.Quality.cfg.shadow === false;
      for (var i = 0; i < n; i++) {
        var a = (i / Math.max(1, n)) * Math.PI * 2 + rnd() * 0.7;
        var rad = rr(S * 0.22, S * 0.82);
        var x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        var grp = new THREE.Group();
        var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 5.2, 6), poleMat);
        pole.position.y = 2.6; grp.add(pole);
        var arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.12), poleMat);
        arm.position.set(0.5, 5.1, 0); grp.add(arm);
        var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.19, 6, 5), bulbMat);
        bulb.position.set(1.0, 5.0, 0); grp.add(bulb);
        grp.position.set(x, 0, z);
        grp.rotation.y = rnd() * Math.PI * 2;
        scene.add(grp);
        this.statics.push(grp);
        // 低画质少开点光源，避免移动端掉帧
        if (!lowQ || i % 3 === 0) {
          var pl = new THREE.PointLight(M0.edge, 0.55, 13);
          pl.position.set(x + 1.0, 5.0, z);
          scene.add(pl);
          this.lights.push(pl);
        }
      }
    },

    buildStation: function (scene) {
      var st = this.station;
      st.hp = st.maxhp; st.dead = false;
      var g = new THREE.Group();
      var body = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 2.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x0e3a2a, emissive: 0x00ff88, emissiveIntensity: 0.22, roughness: 0.6, metalness: 0.4 }));
      body.position.y = 1.2; body.castShadow = true; g.add(body);
      var orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 1),
        new THREE.MeshStandardMaterial({ color: 0x00ffcc, emissive: 0x00ffaa, emissiveIntensity: 0.8, roughness: 0.2 }));
      orb.position.y = 2.95; g.add(orb);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 20), new THREE.MeshBasicMaterial({ color: 0x00ffaa }));
      ring.rotation.x = Math.PI / 2.4; ring.position.y = 2.95; g.add(ring);
      // 回收站光柱：大地图里远远就能看见回家路
      var beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 1.5, 26, 10, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x00ffcc, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.y = 13; g.add(beam);
      this.stBeam = beam;
      g.position.set(st.x, 0, st.z);
      scene.add(g);
      this.stMesh = g; this.stOrb = orb; this.stRing = ring; this.stBody = body;
      var lit = new THREE.PointLight(0x00ffaa, 1.2, 10); lit.position.set(st.x, 3, st.z); scene.add(lit);
      this.stLight = lit;
    },

    damageStation: function (d) {
      var st = this.station;
      if (st.dead) return;
      st.hp -= d;
      if (st.hp <= 0) {
        st.hp = 0; st.dead = true;
        if (this.stBody) this.stBody.material.emissive.setHex(0x222222);
        if (this.stOrb) this.stOrb.material.color.setHex(0x444444);
        if (this.stRing) this.stRing.material.color.setHex(0x444444);
        if (this.stLight) this.stLight.color.setHex(0x444444);
        if (this.stBeam) this.stBeam.visible = false;
        root.Bus && root.Bus.emit('station:dead');
      }
    },
    repairStation: function (full) {
      var st = this.station;
      st.dead = false; st.hp = full ? st.maxhp : Math.max(st.hp, 400);
      if (this.stBody) this.stBody.material.emissive.setHex(0x00ff88);
      if (this.stOrb) this.stOrb.material.color.setHex(0x00ffcc);
      if (this.stRing) this.stRing.material.color.setHex(0x00ffaa);
      if (this.stLight) this.stLight.color.setHex(0x00ffaa);
      if (this.stBeam) this.stBeam.visible = true;
      root.Bus && root.Bus.emit('station:repair');
    },

    hitSolid: function (x, z, pr) {
      pr = pr || 0.42;
      var b = this.boxes;
      for (var i = 0; i < b.length; i++) {
        if (Math.abs(x - b[i].x) < b[i].w / 2 + pr && Math.abs(z - b[i].z) < b[i].d / 2 + pr) return b[i];
      }
      var S = this.size;
      if (Math.abs(x) > S - 2 || Math.abs(z) > S - 2) return true;
      return null;
    },

    /* 刷怪安全点：远离玩家、不在墙里、在边界内 */
    /* 刷怪安全点：远离玩家、不在墙里、在边界内 */
    spawnPoint: function (px, pz, minDist) {
      var r = 0.9, A = this, best = null;
      for (var t = 0; t < 14; t++) {
        var p = A._rawSpawn(px, pz, minDist);
        if (A._clear(p.x, p.z, r)) return p;
        if (!best) best = p;
      }
      var S = A.size;
      for (var k = 0; k < 24; k++) {
        var ang = Math.random() * Math.PI * 2, rr2 = Math.min(S - 4, Math.max(4, minDist || 12) + Math.random() * 10);
        var q = { x: Math.cos(ang) * rr2, z: Math.sin(ang) * rr2 };
        if (A._clear(q.x, q.z, r)) return q;
      }
      return best || { x: 0, z: 0 };
    },
    _clear: function (x, z, r) {
      if (Math.abs(x) > this.size - 3 || Math.abs(z) > this.size - 3) return false;
      var L = this.landmark && this.landmark.blocks;
      if (L) { for (var i = 0; i < L.length; i++) if (Math.abs(x - L[i].x) < L[i].hw + r && Math.abs(z - L[i].z) < L[i].hd + r) return false; }
      return !this.hitSolid(x, z, r || 0.8);
    },
    _rawSpawn: function (px, pz, minDist) {
      var S = this.size, md = minDist || 16;
      for (var t = 0; t < 24; t++) {
        var a = Math.random() * Math.PI * 2, rad = Math.min(S - 5, md + Math.random() * 18);
        var x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        if (!this.hitSolid(x, z, 0.9) && Math.hypot(x - px, z - pz) > md * 0.7) return { x: x, z: z };
      }
      return { x: Math.cos(Math.random() * 6.28) * (S - 6), z: Math.sin(Math.random() * 6.28) * (S - 6) };
    },

    update: function (dt, t) {
      if (this.stOrb) { this.stOrb.rotation.y += dt * 1.4; this.stOrb.position.y = 2.95 + Math.sin(t * 2) * 0.08; }
      if (this.stRing) { this.stRing.rotation.z += dt * 0.9; this.stRing.rotation.y += dt * 0.5; }
      if (this.stLight && !this.station.dead) this.stLight.intensity = 1.0 + Math.sin(t * 5) * 0.25;
      if (this.stBeam && !this.station.dead) this.stBeam.rotation.y += dt * 0.6;
      if (this.landmarkKind === 'radar' && this.landmark) {
        var d = this.landmark.children[1];
        if (d) d.rotation.y += dt * 0.8;
      }
      if (this.landmarkOrb) this.landmarkOrb.position.y = 3.2 + Math.sin(t * 1.6) * 0.35;
    },

    dispose: function () {
      var s = this.scene;
      var i;
      if (this.boxes) for (i = 0; i < this.boxes.length; i++) { s && s.remove(this.boxes[i].mesh); s && s.remove(this.boxes[i].edge); }
      this.boxes.length = 0;
      if (this.statics) for (i = 0; i < this.statics.length; i++) s && s.remove(this.statics[i]);
      this.statics.length = 0;
      if (this.lights) for (i = 0; i < this.lights.length; i++) s && s.remove(this.lights[i]);
      this.lights.length = 0;
      if (this.landmark) s && s.remove(this.landmark);
      this.landmark = null; this.landmarkOrb = null;
      this.pois.length = 0;
      if (this.ground) s.remove(this.ground);
      if (this.grid) s.remove(this.grid);
      if (this.stMesh) s.remove(this.stMesh);
      if (this.stLight) s.remove(this.stLight);
      if (root.Surface && this.groundMat) root.Surface.dispose(this.groundMat);
      this.ground = this.grid = this.stMesh = null;
    }
  };
  root.Arena = Arena;
})(window);
