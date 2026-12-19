/* =========================================================
 * hitfx.js — 打击特效库（按枪类 + 升级阶数区分）
 *  ・8 类枪各有独立命中特效风格
 *  ・Lv1~5 逐级增强：火花 → 血爆 → 曳光 → 爆裂 → 裁决
 *  ・全部用 Sprite + 加性混合实现，走对象池，零GC
 * ========================================================= */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var H = root.HitFX = {};

  var sprites = [];      // 活跃特效
  var pool = [];         // 回收池
  var texCache = {};
  var group = null;
  var MAX = 220;         // 上限，超出直接复用最老的

  /* ---------- 径向渐变贴图（代码生成，缓存复用） ---------- */
  function radial(key, inner, outer, size) {
    if (texCache[key]) return texCache[key];
    size = size || 64;
    var c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d');
    var grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.4, outer);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    var t = new THREE.CanvasTexture(c);
    texCache[key] = t;
    return t;
  }

  /* ---------- 环形（冲击波）贴图 ---------- */
  function ringTex(key, color, size) {
    if (texCache[key]) return texCache[key];
    size = size || 64;
    var c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d');
    g.clearRect(0, 0, size, size);
    g.strokeStyle = color; g.lineWidth = size * 0.09;
    g.beginPath(); g.arc(size / 2, size / 2, size * 0.40, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = size * 0.03;
    g.beginPath(); g.arc(size / 2, size / 2, size * 0.40, 0, Math.PI * 2); g.stroke();
    var t = new THREE.CanvasTexture(c);
    texCache[key] = t;
    return t;
  }

  /* ---------- 星形（狙击/穿甲） ---------- */
  function starTex(key, color, size) {
    if (texCache[key]) return texCache[key];
    size = size || 64;
    var c = document.createElement('canvas'); c.width = c.height = size;
    var g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    var grd = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.25, color); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4, r = (i % 2 ? size * 0.18 : size * 0.5);
      if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.closePath(); g.fill();
    var t = new THREE.CanvasTexture(c);
    texCache[key] = t;
    return t;
  }

  function init(scene) {
    if (group) return;
    group = new THREE.Group();
    group.name = 'HitFX';
    group.renderOrder = 999;
    scene.add(group);
  }
  H.init = init;

  /* ---------- 取一个 Sprite ---------- */
  function spawn(tex, x, y, z, scale, color, life, mode) {
    var s;
    if (pool.length) s = pool.pop();
    else {
      s = new THREE.Sprite(new THREE.SpriteMaterial({
        transparent: true, depthWrite: false, depthTest: true,
        blending: THREE.AdditiveBlending, fog: false
      }));
    }
    s.material.map = tex;
    s.material.color = new THREE.Color(color || 0xffffff);
    s.material.opacity = 1;
    s.material.needsUpdate = true;
    s.position.set(x, y, z);
    s.scale.setScalar(scale);
    group.add(s);
    var o = { s: s, t: 0, life: life || 0.3, s0: scale, mode: mode || 'fade', vx: 0, vy: 0, vz: 0, rot: 0 };
    sprites.push(o);
    if (sprites.length > MAX) recycle(sprites.shift());
    return o;
  }

  function recycle(o) {
    if (!o || !o.s) return;
    group.remove(o.s);
    pool.push(o.s);
  }

  /* ---------- 各枪类命中风格 ----------
   * pistol   : 小而利落的火星
   * smg      : 密集小火花（连射感）
   * rifle    : 标准火花+轻烟
   * shotgun  : 大范围扇形血雾
   * sniper   : 星芒+穿甲冲击环
   * lmg      : 沉闷大团冲击
   * marksman : 精准亮星+环
   * energy   : 等离子弧光（青蓝）
   */
  var STYLE = {
    pistol:   { c1:0xffd54f, c2:0xff6f00, sc:0.55, n:5,  spd:2.4 },
    smg:      { c1:0xfff59d, c2:0xff8f00, sc:0.40, n:4,  spd:3.0 },
    rifle:    { c1:0xffca28, c2:0xff3d00, sc:0.62, n:6,  spd:2.6 },
    shotgun:  { c1:0xff8a65, c2:0xb71c1c, sc:1.05, n:11, spd:3.6 },
    sniper:   { c1:0xffffff, c2:0xff1744, sc:0.95, n:7,  spd:4.2 },
    lmg:      { c1:0xffb74d, c2:0xdd2c00, sc:0.85, n:8,  spd:2.0 },
    marksman: { c1:0xffe082, c2:0xff1f5f, sc:0.75, n:6,  spd:3.4 },
    energy:   { c1:0x00e5ff, c2:0x3d5afe, sc:0.70, n:6,  spd:3.2 }
  };

  /* ---------- 命中特效（按枪类 + 等级） ---------- */
  function hit(cls, lv, pos, normal, isKill, isHead) {
    if (!group) return;
    var st = STYLE[cls] || STYLE.rifle;
    var tier = lv | 0;
    var boost = 1 + (tier - 1) * 0.22;                 // 等级放大系数
    var n = Math.round(st.n * boost) + (isHead ? 3 : 0);
    var sc = st.sc * (1 + (tier - 1) * 0.14);

    // 等级配色：高阶偏血红/金
    var col = st.c1;
    if (tier >= 3) col = 0xff5252;
    if (tier >= 5) col = 0xffd54f;
    if (cls === 'energy' && tier < 3) col = st.c1;

    // 中心闪光
    var tex = tier >= 4 ? starTex('star' + col, '#' + col.toString(16).padStart(6, '0'), 64)
                        : radial('r', 'rgba(255,255,255,1)', 'rgba(255,180,0,0.75)', 64);
    var c = spawn(tex, pos.x, pos.y, pos.z, sc * (isHead ? 1.5 : 1.1), col, 0.16 + tier * 0.02, 'pop');

    // 飞散火花
    var nv = normal || { x: 0, y: 1, z: 0 };
    for (var i = 0; i < n; i++) {
      var s = spawn(radial('spark', 'rgba(255,255,255,1)', 'rgba(255,120,0,0.8)', 32),
        pos.x, pos.y, pos.z,
        sc * (0.22 + Math.random() * 0.3),
        Math.random() < 0.5 ? col : st.c2,
        0.20 + Math.random() * 0.22, 'grav');
      var sp = st.spd * (0.5 + Math.random() * 1.1) * (1 + tier * 0.08);
      s.vx = (nv.x + (Math.random() - 0.5) * 1.5) * sp;
      s.vy = (nv.y + (Math.random() - 0.5) * 1.5) * sp + 0.6;
      s.vz = (nv.z + (Math.random() - 0.5) * 1.5) * sp;
    }

    // Lv3+ 冲击环
    if (tier >= 3) {
      var r = spawn(ringTex('ring', '#' + col.toString(16).padStart(6, '0'), 64),
        pos.x, pos.y, pos.z, sc * 0.7, col, 0.26, 'ring');
      r.ringTo = sc * (2.6 + tier * 0.5);
    }
    // Lv4+ 爆裂粒子团
    if (tier >= 4) {
      for (var j = 0; j < 5; j++) {
        var p = spawn(radial('r', 'rgba(255,255,255,0.9)', 'rgba(255,60,0,0.6)', 32),
          pos.x, pos.y, pos.z, sc * 0.5, 0xffab00, 0.34, 'grav');
        p.vx = (Math.random() - 0.5) * 5; p.vy = Math.random() * 3.4; p.vz = (Math.random() - 0.5) * 5;
      }
    }
    // 击杀额外血爆
    if (isKill) killBurst(cls, tier, pos, isHead);
  }
  H.hit = hit;

  /* ---------- 击杀特效（Lv2 起解锁，逐级升级） ---------- */
  function killBurst(cls, tier, pos, isHead) {
    if (tier < 2) return;
    var col = tier >= 5 ? 0xffd54f : (tier >= 4 ? 0xffab00 : 0xff1744);
    var sc = (isHead ? 1.5 : 1.0) * (1 + tier * 0.25);

    // 血柱
    var b = spawn(radial('rb', 'rgba(255,255,255,0.95)', 'rgba(220,0,20,0.7)', 64),
      pos.x, pos.y + 0.4, pos.z, 1.1 * sc, 0xff0033, 0.42, 'rise');
    b.rise = 2.4 + tier * 0.5;

    // 环形冲击（Lv3+）
    if (tier >= 3) {
      var r = spawn(ringTex('ring2', '#' + col.toString(16).padStart(6, '0'), 64),
        pos.x, pos.y + 0.5, pos.z, 0.8 * sc, col, 0.42, 'ring');
      r.ringTo = 4.2 * sc;
    }
    // 十字火焰（Lv4+）
    if (tier >= 4) {
      for (var i = 0; i < 4; i++) {
        var a = i * Math.PI / 2;
        var f = spawn(starTex('st', '#ffab00', 64),
          pos.x, pos.y + 0.6, pos.z, 0.6 * sc, 0xffab00, 0.36, 'fly');
        f.vx = Math.cos(a) * (4 + tier * 0.6); f.vy = 1.2; f.vz = Math.sin(a) * (4 + tier * 0.6);
      }
    }
    // Lv5 血月裁决：大金环 + 上升光柱
    if (tier >= 5) {
      var g1 = spawn(ringTex('gold', '#ffd54f', 128), pos.x, pos.y + 0.2, pos.z, 1.4, 0xffd54f, 0.6, 'ring');
      g1.ringTo = 7.5;
      var g2 = spawn(radial('pillar', 'rgba(255,245,200,0.9)', 'rgba(255,180,0,0.35)', 64),
        pos.x, pos.y, pos.z, 1.8, 0xffd54f, 0.7, 'pillar');
      g2.rise = 6.0;
      for (var k = 0; k < 10; k++) {
        var em = spawn(radial('r', 'rgba(255,255,255,1)', 'rgba(255,200,50,0.7)', 32),
          pos.x, pos.y + 0.5, pos.z, 0.4, 0xffe082, 0.6, 'grav');
        em.vx = (Math.random() - 0.5) * 6; em.vy = 2 + Math.random() * 4; em.vz = (Math.random() - 0.5) * 6;
      }
    }
  }
  H.killBurst = killBurst;

  /* ---------- 枪口火焰（按枪类 + 等级） ---------- */
  function muzzle(cls, lv, pos, dir) {
    if (!group) return;
    var st = STYLE[cls] || STYLE.rifle;
    var tier = lv | 0;
    var col = tier >= 4 ? 0xffd54f : (tier >= 3 ? 0xff5252 : st.c1);
    var sc = st.sc * (1.5 + tier * 0.16);
    var f = spawn(starTex('ms', '#ffe082', 64), pos.x, pos.y, pos.z, sc, col, 0.07 + tier * 0.006, 'pop');
    if (dir) { f.vx = dir.x * 2.2; f.vy = dir.y * 2.2; f.vz = dir.z * 2.2; }
    if (tier >= 3) {
      var r = spawn(ringTex('mr', '#ff8f00', 64), pos.x, pos.y, pos.z, sc * 0.4, 0xff8f00, 0.13, 'ring');
      r.ringTo = sc * 2.2;
    }
    if (tier >= 5) {
      var a = spawn(radial('r', 'rgba(255,255,255,0.9)', 'rgba(255,200,60,0.5)', 32),
        pos.x, pos.y, pos.z, sc * 0.8, 0xffd54f, 0.2, 'pop');
    }
  }
  H.muzzle = muzzle;

  /* ---------- 曳光弹拖尾（Lv3+ 由子弹调用） ---------- */
  function tracer(cls, lv, pos, prev) {
    if (!group) return;
    var tier = lv | 0;
    if (tier < 3) return;
    var col = tier >= 5 ? 0xffd54f : (cls === 'energy' ? 0x00e5ff : 0xff3040);
    var sc = 0.20 + tier * 0.035;
    var s = spawn(radial('tr', 'rgba(255,255,255,0.95)', 'rgba(255,80,0,0.5)', 32),
      pos.x, pos.y, pos.z, sc, col, 0.16 + tier * 0.02, 'fade');
    if (prev) { s.vx = (pos.x - prev.x) * 1.4; s.vy = (pos.y - prev.y) * 1.4; s.vz = (pos.z - prev.z) * 1.4; }
  }
  H.tracer = tracer;

  /* ---------- 每帧更新 ---------- */
  function update(dt) {
    if (!group || !sprites.length) return;
    dt = Math.min(dt || 0.016, 0.05);
    for (var i = sprites.length - 1; i >= 0; i--) {
      var o = sprites[i], s = o.s;
      o.t += dt;
      var k = o.t / o.life;
      if (k >= 1) { recycle(o); sprites.splice(i, 1); continue; }
      var m = s.material;
      switch (o.mode) {
        case 'pop':
          s.scale.setScalar(o.s0 * (1 + k * 0.7)); m.opacity = 1 - k * k; break;
        case 'fade':
          s.position.x += o.vx * dt; s.position.y += o.vy * dt; s.position.z += o.vz * dt;
          m.opacity = 1 - k; break;
        case 'grav':
          o.vy -= 9.5 * dt;
          s.position.x += o.vx * dt; s.position.y += o.vy * dt; s.position.z += o.vz * dt;
          s.scale.setScalar(o.s0 * (1 - k * 0.4)); m.opacity = 1 - k; break;
        case 'ring':
          s.scale.setScalar(o.s0 + (o.ringTo - o.s0) * (1 - Math.pow(1 - k, 3)));
          m.opacity = (1 - k) * 0.9; break;
        case 'rise':
          s.position.y += (o.rise || 2) * dt;
          s.scale.setScalar(o.s0 * (1 + k * 0.5)); m.opacity = (1 - k) * 0.85; break;
        case 'pillar':
          s.scale.setScalar(o.s0 * (1 + k * 0.3)); m.opacity = Math.sin(k * Math.PI) * 0.8; break;
        case 'fly':
          s.position.x += o.vx * dt; s.position.y += o.vy * dt; s.position.z += o.vz * dt;
          o.vy -= 4 * dt; m.opacity = 1 - k; break;
        default:
          m.opacity = 1 - k;
      }
    }
  }
  H.update = update;

  function clear() {
    for (var i = 0; i < sprites.length; i++) recycle(sprites[i]);
    sprites.length = 0;
    for (var j = 0; j < pool.length; j++) { if (pool[j].material) pool[j].material.map = null; }
  }
  H.clear = clear;
  H.count = function () { return sprites.length; };

})(typeof window !== 'undefined' ? window : globalThis);
