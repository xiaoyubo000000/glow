/* ============================================================
 * 辉光·丧尸末日 —— 大厅末日氛围增强模块 (lobbyAtmos)
 * ------------------------------------------------------------
 * 目标：在不改动任何原有代码的前提下，为大厅追加
 *   1) 背景丧尸剪影群（远景缓行 / 中景徘徊 / 近景撞墙）
 *   2) 末日环境演出（血雨、闪电、飘灰、探照灯、火光、鸟群、血月）
 *   3) 标题「血滴流动」特效（沿字形下缘凝结→拉长→滴落→溅开）
 *   4) 按钮血滴点缀 + 随机血字闪现 + 低频心跳
 *
 * 设计原则：
 *   - 纯追加。只读取 lobbyBg 画布，接管其绘制；原 ticker/按钮逻辑不动
 *   - 全部特效可开关，低配/晕动症玩家自动降级
 *   - 任何异常都被吞掉，绝不影响大厅按钮可用性
 * ============================================================ */
(function () {
  'use strict';

  if (window.__GLOW_LOBBY_ATMOS__) return;
  window.__GLOW_LOBBY_ATMOS__ = true;

  var CFG = {
    zombieMax: 14,          // 丧尸上限（自动按屏宽缩放）
    rainMax: 90,            // 血雨滴数
    ashMax: 46,             // 飘灰
    bloodDropMax: 22,       // 标题血滴并发数
    lightningMin: 5000,     // 闪电间隔(ms)
    lightningMax: 13000,
    heartbeat: true,        // 低频心跳音（无外部资源，WebAudio 合成）
    heartbeatMs: 4200,
    reducedMotionAuto: true // 跟随系统「减少动态效果」
  };

  var reduced = false;
  try {
    reduced = CFG.reducedMotionAuto &&
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {}

  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0, H = 0, cv = null, ctx = null, raf = 0, t0 = Date.now();
  var last = 0, running = false;

  /* ---------------- 工具 ---------------- */
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var irnd = function (a, b) { return Math.floor(rnd(a, b + 1)); };
  var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  function rgba(r, g, b, a) { return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + a + ')'; }

  /* ---------------- 画布接管 ---------------- */
  function initCanvas() {
    cv = document.getElementById('lobbyBg');
    if (!cv) return false;
    ctx = cv.getContext('2d');
    if (!ctx) return false;
    resize();
    window.addEventListener('resize', resize, { passive: true });
    return true;
  }
  function resize() {
    if (!cv) return;
    W = cv.clientWidth || window.innerWidth;
    H = cv.clientHeight || window.innerHeight;
    cv.width = Math.floor(W * DPR);
    cv.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  /* ============================================================
   * 一、丧尸剪影群
   * ============================================================ */
  var zombies = [], ZLAYER = [
    { sc: 0.42, sp: 0.10, al: 0.16, y: 0.66 },  // 远景：缓行
    { sc: 0.62, sp: 0.20, al: 0.26, y: 0.74 },  // 中景：徘徊
    { sc: 0.92, sp: 0.34, al: 0.40, y: 0.84 },  // 近景：扑墙
    { sc: 1.25, sp: 0.50, al: 0.52, y: 0.93 }   // 贴脸：撞墙
  ];
  function spawnZombie(initial) {
    var L = pick(ZLAYER);
    var dir = Math.random() < 0.5 ? 1 : -1;
    var z = {
      layer: L, dir: dir,
      x: initial ? rnd(-100, W + 100) : (dir > 0 ? -70 : W + 70),
      yBase: H * L.y,
      sc: L.sc * rnd(0.88, 1.14),
      sp: L.sp * rnd(0.75, 1.3),
      phase: rnd(0, Math.PI * 2),
      sway: rnd(0.5, 1.6),
      lean: rnd(0.04, 0.16) * (Math.random() < 0.5 ? 1 : -1),
      arm: rnd(0, Math.PI * 2),
      hue: rnd(-8, 10),
      dead: 0, hitFlash: 0
    };
    return z;
  }
  function initZombies() {
    zombies.length = 0;
    var n = Math.max(6, Math.min(CFG.zombieMax, Math.floor(W / 90)));
    for (var i = 0; i < n; i++) zombies.push(spawnZombie(true));
  }
  // 丧尸剪影（程序化绘制：头/躯干/双臂前伸/拖步）
  function drawZombie(c, z, t) {
    var s = z.sc, bob = Math.sin(t * 2.2 * z.sp * 3 + z.phase);
    var x = z.x, y = z.yBase + bob * 2.2 * s;
    c.save();
    c.translate(x, y);
    c.scale(s * z.dir, s);
    c.rotate(z.lean * 0.35 + bob * 0.02);
    var A = z.layer.al;
    // 拖影
    c.globalAlpha = A * 0.35;
    c.fillStyle = '#000';
    c.beginPath(); c.ellipse(0, 4, 15, 5, 0, 0, 6.3); c.fill();
    c.globalAlpha = A;
    var body = z.hitFlash > 0 ? '255,90,70' : (z.hue > 0 ? '168,176,160' : '150,160,148');
    c.fillStyle = 'rgba(' + body + ',' + A + ')';
    // 躯干（佝偻）
    c.beginPath();
    c.moveTo(-7, -30); c.quadraticCurveTo(-10, -12, -8, 0);
    c.lineTo(7, 0); c.quadraticCurveTo(9, -14, 6, -30);
    c.closePath(); c.fill();
    // 头（前倾）
    c.beginPath(); c.ellipse(1, -35, 6.2, 7.2, 0.34, 0, 6.3); c.fill();
    // 前伸双臂
    var armSwing = Math.sin(t * 1.6 + z.arm) * 5;
    c.lineWidth = 3.4; c.lineCap = 'round';
    c.strokeStyle = 'rgba(' + body + ',' + (A * 0.92) + ')';
    c.beginPath(); c.moveTo(4, -26); c.quadraticCurveTo(16, -24 + armSwing * .4, 24, -19 + armSwing); c.stroke();
    c.beginPath(); c.moveTo(3, -23); c.quadraticCurveTo(15, -20 + armSwing * .4, 23, -13 + armSwing); c.stroke();
    // 腿（拖步）
    c.lineWidth = 4;
    var lg = Math.sin(t * 2.2 + z.phase);
    c.beginPath(); c.moveTo(-2, 0); c.lineTo(-4 - lg * 3, 13); c.stroke();
    c.beginPath(); c.moveTo(3, 0); c.lineTo(5 + lg * 3, 13); c.stroke();
    // 眼部微光（近景才看得见）
    if (z.layer.sc > 0.55) {
      c.globalAlpha = A * 0.85;
      c.fillStyle = 'rgba(255,60,40,1)';
      c.beginPath(); c.arc(5.4, -36.4, 0.9, 0, 6.3); c.fill();
      c.fillStyle = 'rgba(255,190,90,1)';
      c.beginPath(); c.arc(5.7, -36.6, 0.5, 0, 6.3); c.fill();
    }
    c.restore();
  }

  /* ============================================================
   * 二、末日环境：血雨 / 闪电 / 飘灰 / 探照灯 / 火光 / 鸟群 / 血月
   * ============================================================ */
  var rain = [], ash = [], birds = [], flashes = [];
  var moon = { x: 0, y: 0, r: 62, pulse: 0 };
  var lightningAt = 0, nextLightning = 3500;
  var fireGlow = [], search = [];

  function initEnv() {
    rain.length = 0; ash.length = 0; birds.length = 0; flashes.length = 0;
    fireGlow.length = 0; search.length = 0;
    var rn = reduced ? 0 : Math.min(CFG.rainMax, Math.floor(W / 16));
    for (var i = 0; i < rn; i++) rain.push({
      x: rnd(0, W), y: rnd(0, H), l: rnd(9, 20), v: rnd(520, 980), a: rnd(.08, .26)
    });
    var an = reduced ? 14 : Math.min(CFG.ashMax, Math.floor(W / 30));
    for (var j = 0; j < an; j++) ash.push({
      x: rnd(0, W), y: rnd(0, H), r: rnd(.7, 2.4), vx: rnd(-9, 9), vy: rnd(8, 26),
      a: rnd(.10, .34), ph: rnd(0, 6.3)
    });
    for (var k = 0; k < 3; k++) birds.push(newBird(true));
    fireGlow.push({ x: W * .12, y: H * .88, r: 90, ph: 0 });
    fireGlow.push({ x: W * .86, y: H * .92, r: 70, ph: 2.1 });
    search.push({ x: W * .3, a: -0.5, dir: 1, sp: 0.16 });
    search.push({ x: W * .72, a: 0.6, dir: -1, sp: 0.12 });
    moon.x = W * 0.78; moon.y = H * 0.2; moon.r = Math.max(38, Math.min(70, W * 0.05));
    lightningAt = Date.now(); nextLightning = rnd(CFG.lightningMin, CFG.lightningMax);
  }
  function newBird(initial) {
    var dir = Math.random() < .5 ? 1 : -1;
    return {
      x: initial ? rnd(0, W) : (dir > 0 ? -30 : W + 30),
      y: rnd(H * .12, H * .42), dir: dir, v: rnd(26, 52),
      ph: rnd(0, 6.3), sc: rnd(.6, 1.2)
    };
  }

  function drawEnv(c, t, dt, now) {
    // —— 血月
    var mp = 1 + Math.sin(t * 0.8) * 0.03 + moon.pulse;
    var g = c.createRadialGradient(moon.x, moon.y, moon.r * .3, moon.x, moon.y, moon.r * 3.4);
    g.addColorStop(0, 'rgba(255,58,42,' + (0.16 * mp) + ')');
    g.addColorStop(.4, 'rgba(190,20,20,' + (0.07 * mp) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(moon.x, moon.y, moon.r * 3.4, 0, 6.3); c.fill();
    c.fillStyle = 'rgba(255,120,90,' + (0.5 * mp) + ')';
    c.beginPath(); c.arc(moon.x, moon.y, moon.r, 0, 6.3); c.fill();
    c.fillStyle = 'rgba(120,10,10,.30)';
    c.beginPath(); c.arc(moon.x - moon.r * .22, moon.y + moon.r * .12, moon.r * .84, 0, 6.3); c.fill();
    moon.pulse *= 0.92;

    // —— 探照灯光柱
    search.forEach(function (s) {
      s.x += s.dir * s.sp * dt * 60;
      if (s.x < -120 || s.x > W + 120) s.dir *= -1;
      var a = s.a + Math.sin(t * .5 + s.x * .01) * .18;
      c.save();
      c.translate(s.x, 0); c.rotate(a);
      var lg = c.createLinearGradient(0, 0, 0, H * 1.1);
      lg.addColorStop(0, 'rgba(255,240,200,.10)');
      lg.addColorStop(1, 'rgba(255,230,180,0)');
      c.fillStyle = lg;
      c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.lineTo(90, H * 1.1); c.lineTo(-50, H * 1.1);
      c.closePath(); c.fill();
      c.restore();
    });

    // —— 远处火光
    fireGlow.forEach(function (f) {
      var p = 1 + Math.sin(t * 7.3 + f.ph) * .18 + Math.sin(t * 3.1 + f.ph) * .12;
      var g2 = c.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r * p);
      g2.addColorStop(0, 'rgba(255,150,40,.20)');
      g2.addColorStop(.5, 'rgba(200,50,10,.08)');
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g2;
      c.beginPath(); c.arc(f.x, f.y, f.r * p, 0, 6.3); c.fill();
    });

    // —— 闪电
    if (now - lightningAt > nextLightning) {
      lightningAt = now;
      nextLightning = rnd(CFG.lightningMin, CFG.lightningMax);
      flashes.push({ life: 1, kind: Math.random() < .3 ? 2 : 1 });
      if (flashes.length > 4) flashes.shift();
    }
    for (var i = flashes.length - 1; i >= 0; i--) {
      var f2 = flashes[i];
      f2.life -= dt * (f2.kind === 2 ? 3.2 : 5.5);
      if (f2.life <= 0) { flashes.splice(i, 1); continue; }
      var a2 = Math.max(0, f2.life) * (f2.kind === 2 ? .30 : .17);
      c.fillStyle = 'rgba(200,220,255,' + a2 + ')';
      c.fillRect(0, 0, W, H);
      if (f2.kind === 2 && f2.life > .55) {
        c.strokeStyle = 'rgba(220,235,255,' + (a2 * 1.6) + ')';
        c.lineWidth = 1.4;
        var bx = rnd(W * .2, W * .8), by = H * .42;
        c.beginPath(); c.moveTo(bx, 0);
        var cx = bx;
        for (var yy = 0; yy < by; yy += 26) { cx += rnd(-16, 16); c.lineTo(cx, yy); }
        c.stroke();
      }
    }

    // —— 乌鸦群
    birds.forEach(function (b) {
      b.x += b.dir * b.v * dt; b.y += Math.sin(t * 1.3 + b.ph) * .3;
      if (b.dir > 0 && b.x > W + 40) { b.x = -40; b.y = rnd(H * .12, H * .42); }
      else if (b.dir < 0 && b.x < -40) { b.x = W + 40; b.y = rnd(H * .12, H * .42); }
      var w = Math.sin(t * 9 + b.ph) * 4 * b.sc;
      c.strokeStyle = 'rgba(10,6,8,.5)'; c.lineWidth = 1.3 * b.sc;
      c.beginPath();
      c.moveTo(b.x - 5 * b.sc, b.y - w * .4);
      c.lineTo(b.x, b.y);
      c.lineTo(b.x + 5 * b.sc, b.y - w * .4);
      c.stroke();
    });

    // —— 血雨
    c.strokeStyle = 'rgba(190,30,26,.5)'; c.lineWidth = 1;
    c.beginPath();
    rain.forEach(function (r) {
      r.y += r.v * dt; r.x -= r.v * dt * .16;
      if (r.y > H) { r.y = -12; r.x = rnd(0, W + 60); }
      if (r.x < -20) r.x = W + 20;
      c.moveTo(r.x, r.y); c.lineTo(r.x - r.l * .16, r.y + r.l);
    });
    c.stroke();

    // —— 飘灰
    ash.forEach(function (p) {
      p.x += (p.vx + Math.sin(t * .8 + p.ph) * 5) * dt;
      p.y += p.vy * dt;
      if (p.y > H + 6) { p.y = -6; p.x = rnd(0, W); }
      if (p.x < -6) p.x = W + 6; else if (p.x > W + 6) p.x = -6;
      c.fillStyle = 'rgba(200,196,188,' + p.a + ')';
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill();
    });
  }

  /* ============================================================
   * 三、标题「血滴流动」
   * ------------------------------------------------------------
   * 原理：
   *  - 离屏画布把标题文字画出来，取像素得到字形不透明掩码
   *  - 逐列扫描算出「字形下缘」，血滴只从字脚生成 → 真的像从字上流下来
   *  - 血滴：凝结(鼓包) → 拉丝(细颈) → 脱离下落(拉长+摆动) → 溅开(放射小滴)
   *  - 字形上叠加一层向下流动的血光（渐变 offset 随时间推进）
   * ============================================================ */
  var TITLE_TEXT = '辉光 · 丧尸末日';
  var maskCv = null, maskCtx = null, maskW = 0, maskH = 0, maskReady = false;
  var bottomY = null, colStep = 4;
  var drops = [], splats = [], flowPhase = 0, lastTitleSig = '';

  function buildMask(text, font, w, h) {
    if (!maskCv) { maskCv = document.createElement('canvas'); maskCtx = maskCv.getContext('2d', { willReadFrequently: true }); }
    maskW = Math.max(2, Math.floor(w)); maskH = Math.max(2, Math.floor(h));
    maskCv.width = maskW; maskCv.height = maskH;
    var c = maskCtx;
    c.clearRect(0, 0, maskW, maskH);
    c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    c.fillText(text, maskW / 2, maskH / 2);
    // 采样列步长随宽度自适应，兼顾性能与精度
    colStep = maskW > 700 ? 3 : 4;
    bottomY = new Int16Array(Math.ceil(maskW / colStep));
    try {
      var d = c.getImageData(0, 0, maskW, maskH).data;
      for (var x = 0; x < maskW; x += colStep) {
        var by = -1;
        for (var y = 0; y < maskH; y++) {
          if (d[(y * maskW + x) * 4 + 3] > 130) by = y;
        }
        bottomY[Math.floor(x / colStep)] = by;
      }
      maskReady = true;
    } catch (e) { maskReady = false; }
  }

  function titleRect() {
    var el = document.getElementById('lobbyTitle');
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, el: el };
  }
  function titleFont(el) {
    var s = window.getComputedStyle(el);
    return s.fontWeight + ' ' + s.fontSize + ' ' + (s.fontFamily || 'serif');
  }

  function spawnDrop(fromTitle) {
    var tr = titleRect(); if (!tr) return;
    var x, y;
    if (fromTitle && maskReady && bottomY) {
      // 从字形下缘随机取一个「有墨」的列
      var tries = 0, cx = 0, cy = -1;
      while (tries++ < 24) {
        var i = irnd(0, bottomY.length - 1);
        if (bottomY[i] >= 0) { cx = i * colStep; cy = bottomY[i]; break; }
      }
      if (cy < 0) return;
      x = tr.x + cx; y = tr.y + cy - 2;
    } else {
      x = tr.x + rnd(0, tr.w); y = tr.y + tr.h * rnd(.4, .9);
    }
    drops.push({
      x: x, y: y, sx: x, r: rnd(2.0, 4.2),
      v: 0, st: 0, t: rnd(0, 6.3),
      neck: rnd(6, 15), swing: rnd(.4, 1.2),
      tone: irnd(0, 2)
    });
    if (drops.length > CFG.bloodDropMax) drops.splice(0, drops.length - CFG.bloodDropMax);
  }

  var TONES = ['150,8,10', '178,14,16', '120,4,8'];
  function drawTitleFx(c, t, dt) {
    var tr = titleRect(); if (!tr) return;
    var el = tr.el;
    // 文字样式变化时重建掩码
    var sig = Math.round(tr.w) + 'x' + Math.round(tr.h) + '|' + titleFont(el);
    if (sig !== lastTitleSig) {
      lastTitleSig = sig;
      try { buildMask(TITLE_TEXT, titleFont(el), tr.w * 1.1, tr.h * 1.5); } catch (e) {}
    }

    flowPhase = (flowPhase + dt * 0.55) % 1;

    // —— 字形血光流动：沿文字下缘一层向下渗的光带
    if (maskReady && maskCv) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      var bandH = tr.h * 0.5;
      var yy = tr.y + tr.h * 0.35 + flowPhase * bandH;
      var g = c.createLinearGradient(0, yy - bandH * .5, 0, yy + bandH * .5);
      g.addColorStop(0, 'rgba(255,20,20,0)');
      g.addColorStop(.5, 'rgba(230,25,25,.16)');
      g.addColorStop(1, 'rgba(255,60,40,0)');
      c.fillStyle = g;
      c.fillRect(tr.x - 10, yy - bandH * .5, tr.w + 20, bandH);
      c.restore();
    }

    // —— 生成血滴
    if (!reduced && Math.random() < dt * 3.1) spawnDrop(true);
    if (!reduced && Math.random() < dt * 0.7) spawnDrop(false);

    // —— 更新 & 绘制血滴
    for (var i = drops.length - 1; i >= 0; i--) {
      var d = drops[i];
      d.t += dt * 3;
      var col = 'rgba(' + TONES[d.tone] + ',';
      if (d.st === 0) {
        // 凝结：鼓包逐渐变大
        d.r += dt * 5.5;
        if (d.r > d.neck * 0.42) d.st = 1;
        c.fillStyle = col + '.85)';
        c.beginPath(); c.arc(d.x, d.y + d.r * .5, d.r * .8, 0, 6.3); c.fill();
      } else if (d.st === 1) {
        // 拉丝：细颈拉长
        d.r += dt * 3.0;
        d.y += dt * 5;
        var nk = d.neck * Math.min(1, (d.r - d.neck * .42) / (d.neck * .5));
        c.fillStyle = col + '.8)';
        c.beginPath();
        c.moveTo(d.x - d.r * .72, d.y - nk);
        c.quadraticCurveTo(d.x, d.y - nk * .3, d.x, d.y + d.r * .5);
        c.quadraticCurveTo(d.x, d.y - nk * .3, d.x + d.r * .72, d.y - nk);
        c.closePath(); c.fill();
        if (nk >= d.neck * 0.92) { d.st = 2; d.v = 12; }
      } else if (d.st === 2) {
        // 脱离下落：拉长 + 左右摆
        d.v += 620 * dt;
        d.y += d.v * dt;
        d.x += Math.sin(d.t * d.swing) * 9 * dt;
        var L = Math.min(d.r * 2.6, d.v * 0.05);
        c.fillStyle = col + '.82)';
        c.beginPath(); c.ellipse(d.x, d.y + L * .4, d.r * .82, d.r * .95 + L * .4, 0, 0, 6.3); c.fill();
        c.fillStyle = col + '.35)';
        c.beginPath(); c.ellipse(d.x, d.y + L * .9, d.r * .5, L * .5, 0, 0, 6.3); c.fill();
        // 拖丝
        c.strokeStyle = col + '.28)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(d.x, d.y - L * .5); c.lineTo(d.x, d.y - L * 1.5); c.stroke();
        if (d.y > tr.y + tr.h + rnd(20, 130)) {
          splats.push({ x: d.x, y: Math.min(d.y, H - 4), r: d.r, t: 0, life: rnd(.5, 1.1), tone: d.tone });
          drops.splice(i, 1);
        }
      }
    }

    // —— 溅开
    for (var s = splats.length - 1; s >= 0; s--) {
      var p = splats[s];
      p.t += dt;
      var k = p.t / p.life;
      if (k >= 1) { splats.splice(s, 1); continue; }
      var sc = 1 + k * 2.4, al = (1 - k) * 0.5;
      c.strokeStyle = 'rgba(' + TONES[p.tone] + ',' + al + ')';
      c.lineWidth = Math.max(.5, p.r * .34 * (1 - k));
      c.beginPath(); c.ellipse(p.x, p.y, p.r * sc * 1.5, p.r * sc * .42, 0, 0, 6.3); c.stroke();
      for (var n = 0; n < 4; n++) {
        var a2 = (n / 4) * 6.3 + p.t;
        var rr = p.r * sc * 1.9;
        c.fillStyle = 'rgba(' + TONES[p.tone] + ',' + (al * .8) + ')';
        c.beginPath(); c.arc(p.x + Math.cos(a2) * rr, p.y + Math.sin(a2) * rr * .4, p.r * .3 * (1 - k), 0, 6.3); c.fill();
      }
    }
  }

  /* ============================================================
   * 四、按钮血滴点缀 + 血字闪现
   * ============================================================ */
  function initButtonDrips() {
    var menu = document.getElementById('lobbyMenu');
    if (!menu) return;
    var btns = menu.querySelectorAll('.lbtn');
    Array.prototype.forEach.call(btns, function (b) {
      if (b.querySelector('.atmos-drip')) return;
      var s = document.createElement('span');
      s.className = 'atmos-drip';
      s.style.cssText =
        'position:absolute;left:14%;top:100%;width:2px;height:0;pointer-events:none;' +
        'background:linear-gradient(to bottom,rgba(178,14,16,.85),rgba(120,4,8,.15));' +
        'transition:height .5s ease-out;border-radius:0 0 2px 2px;';
      var cur = window.getComputedStyle(b).position;
      if (cur === 'static') b.style.position = 'relative';
      b.appendChild(s);
      b.addEventListener('mouseenter', function () {
        s.style.height = irnd(8, 22) + 'px';
      });
      b.addEventListener('mouseleave', function () {
        setTimeout(function () { s.style.height = '0'; }, 260);
      });
    });
  }

  var BLOOD_WORDS = ['他们还活着', '别回头', '血色将至', '跑', '它们闻到了你', '天亮不回来了', '剩你一个'];
  var wordEl = null, wordAt = 0, wordNext = 6000;
  function tickWord(now) {
    if (reduced) return;
    if (now - wordAt < wordNext) return;
    wordAt = now; wordNext = rnd(7000, 15000);
    if (!wordEl) {
      wordEl = document.createElement('div');
      wordEl.style.cssText =
        'position:fixed;z-index:5;pointer-events:none;font-size:13px;letter-spacing:.32em;' +
        'color:rgba(190,26,26,.5);text-shadow:0 0 10px rgba(180,10,10,.5);' +
        'transition:opacity 1.6s ease;opacity:0;font-weight:700;';
      document.body.appendChild(wordEl);
    }
    wordEl.textContent = pick(BLOOD_WORDS);
    wordEl.style.left = irnd(4, 72) + 'vw';
    wordEl.style.top = irnd(14, 74) + 'vh';
    wordEl.style.opacity = '1';
    setTimeout(function () { if (wordEl) wordEl.style.opacity = '0'; }, rnd(1400, 2600));
  }

  /* ============================================================
   * 五、低频心跳（WebAudio 合成，无外部资源）
   * ============================================================ */
  var actx = null, heartAt = 0;
  function heartbeat(now) {
    if (!CFG.heartbeat || reduced) return;
    if (now - heartAt < CFG.heartbeatMs) return;
    heartAt = now;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') return;
      thud(actx.currentTime, .5, 46);
      thud(actx.currentTime + .26, .34, 38);
    } catch (e) {}
  }
  function thud(at, gain, freq) {
    try {
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(freq, at);
      o.frequency.exponentialRampToValueAtTime(freq * .5, at + .18);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain * .16, at + .03);
      g.gain.exponentialRampToValueAtTime(.001, at + .3);
      o.connect(g); g.connect(actx.destination);
      o.start(at); o.stop(at + .34);
    } catch (e) {}
  }

  /* ============================================================
   * 主循环
   * ============================================================ */
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    var dt = Math.min(.05, (now - last) / 1000) || .016;
    last = now;
    var t = (now - t0) / 1000;
    try {
      if (ctx && W > 0) {
        ctx.clearRect(0, 0, W, H);
        drawEnv(cv.getContext('2d'), t, dt, now);
        // 丧尸：按层绘制（远→近）
        var order = [0, 1, 2, 3];
        order.forEach(function (li) {
          zombies.forEach(function (z) {
            if (z.layer !== ZLAYER[li]) return;
            z.x += z.dir * z.sp * 60 * dt;
            if (z.dir > 0 && z.x > W + 90) Object.assign(z, spawnZombie(false));
            else if (z.dir < 0 && z.x < -90) Object.assign(z, spawnZombie(false));
            if (z.hitFlash > 0) z.hitFlash -= dt;
            drawZombie(ctx, z, t);
          });
        });
        drawTitleFx(ctx, t, dt);
      }
      tickWord(now);
      heartbeat(now);
    } catch (e) {
      /* 静默：绝不因为特效影响大厅可用性 */
    }
  }

  function start() {
    if (running) return;
    if (!initCanvas()) return;
    initZombies(); initEnv();
    running = true; last = performance.now();
    t0 = Date.now() - 0;
    raf = requestAnimationFrame(frame);
    try {
      var m = document.getElementById('lobbyMenu');
      if (m) m.addEventListener('mouseenter', function () {
        if (actx && actx.state === 'suspended') actx.resume();
      }, { once: true });
    } catch (e) {}
    console.log('[lobbyAtmos] 末日氛围已启动 丧尸=' + zombies.length + ' 血雨=' + rain.length);
  }
  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function boot() {
    try { initButtonDrips(); } catch (e) {}
    var lobby = document.getElementById('lobby');
    if (!lobby) return;
    var vis = function () {
      var s = window.getComputedStyle(lobby).display;
      var hidden = lobby.classList.contains('hidden') || s === 'none';
      if (!hidden && !running) start();
      else if (hidden && running) stop();
    };
    try {
      new MutationObserver(vis).observe(lobby, { attributes: true, attributeFilter: ['class', 'style'] });
    } catch (e) {}
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
  }
  boot();

  // 对外：可手动调参
  window.LOBBY_ATMOS = {
    start: start, stop: stop,
    splash: function () { if (ctx) moon.pulse = .5; },
    swarm: function (n) { for (var i = 0; i < (n || 5); i++) zombies.push(spawnZombie(true)); },
    drip: function () { spawnDrop(true); },
    cfg: CFG
  };
})();
