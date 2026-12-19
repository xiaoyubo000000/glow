/* ============================================================
 *  audioPro.js —— 独占音效层（不改原 audio.js，});
     * 在 Audio2.play 之前调用，返回 true 表示已接管（跳过旧实现）   // 占位注释避免误格式化
 * ========================================================== */
(function (root) {
  'use strict';

  function AC() { return root.AudioEngine && root.AudioEngine.ctx; }
  function eng() { return root.AudioEngine; }

  /* ---------- 工具：低通/高通/带通噪声 ---------- */
  function noiseBuf() { var e = eng(); return e && e._noiseBuf; }
  function noise(dur, type, freq, q, gain, slideTo, pan) {
    var e = eng(); if (!e || !e.ctx || !e.enabled) return;
    var t = e.ctx.currentTime, s = e.ctx.createBufferSource(), nb = noiseBuf();
    if (!nb) return;
    s.buffer = nb; s.loop = true;
    var f = e.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    var g = e.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0005, gain), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    var dest = e.sfx;
    if (pan != null && e.ctx.createStereoPanner) { var p = e.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(dest); dest = p; }
    s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t + dur + 0.02);
  }
  function tone(freq, dur, type, gain, slideTo, pan, detune) {
    var e = eng(); if (!e || !e.ctx || !e.enabled) return;
    var t = e.ctx.currentTime, o = e.ctx.createOscillator(), g = e.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (detune) o.detune.value = detune;
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(Math.max(0.0005, gain), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    var dest = e.sfx;
    if (pan != null && e.ctx.createStereoPanner) { var p = e.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(dest); dest = p; }
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
  }
  /* FM 复合音：用于质感更复杂的枪声（调制体→载波） */
  function fm(car, mod, dur, idx, gain, decay, pan) {
    var e = eng(); if (!e || !e.ctx || !e.enabled) return;
    var t = e.ctx.currentTime;
    var carO = e.ctx.createOscillator(), modO = e.ctx.createOscillator();
    var modG = e.ctx.createGain(), g = e.ctx.createGain();
    carO.type = 'sawtooth'; modO.type = 'square';
    carO.frequency.setValueAtTime(car, t);
    modO.frequency.setValueAtTime(mod, t);
    modG.gain.setValueAtTime(idx, t);
    modG.gain.exponentialRampToValueAtTime(0.01, t + dur * (decay || 0.5));
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    modO.connect(modG); modG.connect(carO.frequency); carO.connect(g);
    var dest = e.sfx;
    if (pan != null && e.ctx.createStereoPanner) { var p = e.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(dest); dest = p; }
    g.connect(dest); modO.start(t); carO.start(t); modO.stop(t + dur); carO.stop(t + dur);
  }
  /* 简易混响（程序生成脉冲），让枪声有空间感 */
  var _verb = null;
  function verb() {
    var e = eng(); if (!e || !e.ctx) return null;
    if (_verb) return _verb;
    var len = Math.floor(e.ctx.sampleRate * 0.5), b = e.ctx.createBuffer(2, len, e.ctx.sampleRate);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c);
      for (var i = 0; i < len; i++) { d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    }
    var c1 = e.ctx.createConvolver(); c1.buffer = b;
    var g = e.ctx.createGain(); g.gain.value = 0.16;
    c1.connect(g); g.connect(e.sfx);
    _verb = c1; return c1;
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  /* ============================================================
   *  一、30 个型号独占枪声（型号 id → 配置）
   *    body : 主爆声（噪声）
   *    crack: 枪口脆响（tone）
   *    tail : 余音（噪声滑音，模拟反射/膛内回响）
   *    mech : 枪机声（半自动/拉栓/泵动）
   *    v    : 音量总倍率
   * ========================================================== */
  var GUN = {
    /* —— 手枪 —— */
    p92:    { body: [1100, .13, .46], crack: [190, 'square', .26, 62], tail: [2400, .16, .07], mech: 'semi', v: 1 },
    p18c:   { body: [1500, .08, .30], crack: [250, 'square', .16, 95], tail: [2800, .09, .04], mech: 'semi', v: .8 },
    r45:    { body: [820, .18, .60], crack: [130, 'square', .34, 42], tail: [1500, .22, .10], mech: 'semi', v: 1.15 },
    de:     { body: [680, .24, .72], crack: [100, 'sawtooth', .40, 34], tail: [1200, .3, .13], mech: 'semi', v: 1.3, fm: [150, 60] },
    /* —— 冲锋枪 —— */
    uzi:    { body: [1600, .07, .30], crack: [230, 'square', .16, 80], tail: [2600, .07, .03], mech: 'none', v: .75 },
    vector: { body: [1800, .06, .26], crack: [260, 'square', .13, 95], tail: [3000, .06, .03], mech: 'none', v: .68 },
    ump45:  { body: [1200, .09, .38], crack: [160, 'square', .2, 60], tail: [1900, .1, .05], mech: 'none', v: .9 },
    mp5:    { body: [1400, .08, .32], crack: [200, 'square', .17, 70], tail: [2200, .09, .04], mech: 'none', v: .8 },
    /* —— 突击步枪 —— */
    m416:   { body: [1350, .10, .40], crack: [165, 'sawtooth', .22, 58], tail: [2100, .12, .06], mech: 'semi', v: .95 },
    akm:    { body: [950, .14, .54], crack: [120, 'sawtooth', .32, 40], tail: [1500, .18, .10], mech: 'semi', v: 1.15, fm: [130, 55] },
    scar:   { body: [1300, .10, .38], crack: [170, 'square', .2, 60], tail: [2000, .12, .05], mech: 'semi', v: .9 },
    m16a4:  { body: [1450, .09, .34], crack: [190, 'square', .18, 68], tail: [2300, .1, .04], mech: 'semi', v: .85 },
    groza:  { body: [1050, .12, .48], crack: [135, 'sawtooth', .28, 46], tail: [1700, .15, .08], mech: 'semi', v: 1.05 },
    /* —— 霰弹枪 —— */
    s686:   { body: [700, .28, .62], crack: [85, 'square', .36, 30], tail: [900, .3, .12], mech: 'break', v: 1.2 },
    s1897:  { body: [760, .26, .58], crack: [92, 'square', .34, 32], tail: [1000, .28, .11], mech: 'pump', v: 1.15 },
    s12k:   { body: [820, .24, .56], crack: [96, 'square', .34, 32], tail: [1050, .26, .10], mech: 'semi', v: 1.1 },
    dbs:    { body: [640, .3, .68], crack: [78, 'sawtooth', .4, 26], tail: [860, .34, .14], mech: 'none', v: 1.25, fm: [90, 40] },
    /* —— 狙击枪 —— */
    kar98k: { body: [900, .34, .60], crack: [110, 'sawtooth', .38, 36], tail: [1200, .4, .12], mech: 'bolt', v: 1.15 },
    m24:    { body: [1000, .3, .54], crack: [120, 'sawtooth', .34, 40], tail: [1300, .36, .11], mech: 'bolt', v: 1.05 },
    awm:    { body: [620, .42, .74], crack: [80, 'sawtooth', .46, 26], tail: [900, .5, .16], mech: 'bolt', v: 1.35, fm: [85, 35] },
    mosin:  { body: [860, .36, .64], crack: [104, 'sawtooth', .4, 34], tail: [1150, .42, .13], mech: 'bolt', v: 1.2 },
    /* —— 重机枪 —— */
    dp28:   { body: [1000, .13, .46], crack: [140, 'sawtooth', .26, 50], tail: [1500, .16, .07], mech: 'none', v: .95 },
    m249:   { body: [1080, .12, .44], crack: [150, 'sawtooth', .24, 54], tail: [1600, .15, .06], mech: 'none', v: .92 },
    mg3:    { body: [1150, .10, .42], crack: [160, 'sawtooth', .22, 58], tail: [1700, .12, .05], mech: 'none', v: .9 },
    /* —— 精确射手 —— */
    mini14: { body: [1200, .16, .44], crack: [180, 'square', .24, 62], tail: [1900, .2, .07], mech: 'semi', v: .92 },
    slr:    { body: [980, .2, .54], crack: [128, 'sawtooth', .32, 44], tail: [1500, .24, .1], mech: 'semi', v: 1.08 },
    sks:    { body: [1050, .18, .5], crack: [140, 'square', .3, 48], tail: [1600, .22, .09], mech: 'semi', v: 1.0 },
    mk14:   { body: [1020, .17, .48], crack: [135, 'sawtooth', .28, 46], tail: [1550, .2, .08], mech: 'semi', v: .98 },
    /* —— 能量 —— */
    glowray:{ energy: true, body: [2400, .16, .22], crack: [880, 'sawtooth', .2, 1700], tail: [3200, .2, .08], mech: 'none', v: .8 },
    plasma: { energy: true, body: [500, .4, .4], crack: [300, 'sawtooth', .26, 1400], tail: [700, .5, .14], mech: 'charge', v: 1.0, fm: [220, 90] }
  };

  var MECH = {
    semi:   function () { setTimeout(function () { noise(.04, 'highpass', 2600, 1, .1, null); tone(900, .03, 'square', .06, 600); }, 55); },
    bolt:   function () { setTimeout(function () { noise(.07, 'highpass', 1800, 1, .12); tone(500, .06, 'square', .07, 300); }, 170);
                          setTimeout(function () { noise(.05, 'lowpass', 900, 1, .09); }, 300); },
    pump:   function () { setTimeout(function () { noise(.08, 'lowpass', 1100, 1, .14); tone(380, .06, 'square', .08, 240); }, 220); },
    break:  function () { setTimeout(function () { noise(.1, 'bandpass', 1500, 2, .12); }, 200); },
    charge: function () { tone(200, .3, 'sine', .1, 800); }
  };

  function gunShot(id, cls) {
    var c = GUN[id] || GUN[cls] || GUN.m416;
    var v = c.v || 1, pp = (Math.random() * 2 - 1) * .04;
    if (c.energy) {
      tone(c.crack[0], c.crack[2] || .14, c.crack[1], c.crack[2 + 0] || .2, c.crack[3], pp);
      noise(c.body[1], 'bandpass', c.body[0], 3, c.body[2] * v, c.body[0] * 1.6, pp);
      noise(c.tail[1] || .2, 'highpass', c.tail[0], 1, c.tail[2] * v, null, pp);
    } else {
      noise(c.body[1], 'lowpass', c.body[0], .9, c.body[2] * v, 300, pp);
      tone(c.crack[0], .07, c.crack[1], (c.crack[2] || .2) * v, c.crack[3], pp);
      noise(c.tail[1], 'bandpass', c.tail[0], 1.6, c.tail[2] * v, null, pp);
      if (c.fm) fm(c.fm[0], c.fm[1], c.body[1] * 1.6, 220, .12 * v, .5, pp);
    }
    if (c.mech && c.mech !== 'none' && MECH[c.mech]) { try { MECH[c.mech](); } catch (_) {} }
  }

  /* ---------------- 换弹：按型号分段 ---------------- */
  function gunReload(id, cls, dur) {
    dur = dur || 1.6;
    var c = GUN[id] || {};
    var steps = c.mech === 'bolt' ? ['mag', 'bolt'] : c.mech === 'pump' ? ['mag', 'pump'] : c.mech === 'break' ? ['break', 'mag'] : c.mech === 'charge' ? ['charge'] : ['mag'];
    var each = Math.max(.12, dur * .5 / steps.length);
    steps.forEach(function (s, i) {
      setTimeout(function () {
        if (s === 'mag') { noise(.07, 'highpass', 2800, 1, .12); setTimeout(function () { noise(.06, 'lowpass', 1100, 1, .1); }, 90); }
        else if (s === 'bolt') { noise(.06, 'highpass', 2000, 1, .1); tone(460, .05, 'square', .06, 300); }
        else if (s === 'pump') { noise(.07, 'lowpass', 1000, 1, .12); }
        else if (s === 'break') { noise(.08, 'bandpass', 1600, 2, .1); }
        else if (s === 'charge') { tone(180, .25, 'sine', .08, 900); }
      }, Math.min(dur * 1000 - 60, (120 + each * 1000 * i)));
    });
  }

  /* ============================================================
   *  二、丧尸独占嘶吼 / 暴走 / 攻击
   * ========================================================== */
  var Z = {
    crawler: { base: 95,  span: 18, dur: [.35, .5],  type: 'sawtooth', form: 420, q: 2.5, wet: .05, atk: 'scratch' },
    walker:  { base: 72,  span: 14, dur: [.5, .7],   type: 'sawtooth', form: 500, q: 2,   wet: .06, atk: 'bite' },
    runner:  { base: 130, span: 26, dur: [.3, .42],  type: 'square',   form: 700, q: 3,   wet: .04, atk: 'lunge' },
    spitter: { base: 60,  span: 12, dur: [.45, .6],  type: 'sawtooth', form: 900, q: 4,   wet: .09, atk: 'spit' },
    brute:   { base: 48,  span: 10, dur: [.7, .95],  type: 'sawtooth', form: 320, q: 1.6, wet: .1,  atk: 'smash' }
  };
  function zc(e) { return (e && e.type && Z[e.type.key]) ? e.type.key : 'walker'; }
  function zpan(e) { var px = root.__playerPos; return px ? Math.max(-1, Math.min(1, (e.x - px.x) / 30)) : 0; }

  function growl(e) {
    var k = zc(e), c = Z[k], p = zpan(e), g = Math.max(.05, 1 - ((e._d || 0) / 45));
    var f = c.base + rnd(-c.span, c.span) * .5;
    tone(f, rnd(c.dur[0], c.dur[1]), c.type, .14 * g, f * .62, p, rnd(-12, 12));
    noise(rnd(.3, .45), 'bandpass', c.form, c.q, c.wet * g, c.form * .7, p);
    if (k === 'spitter') setTimeout(function () { noise(.2, 'bandpass', 1300, 4, .05 * g, 700, p); }, 120);
    if (k === 'brute') tone(c.base * .7, .5, 'sawtooth', .08 * g, c.base * .5, p);
  }
  function scream(e) {
    var k = zc(e), c = Z[k], p = zpan(e), g = Math.max(.05, 1 - ((e._d || 0) / 50));
    var f0 = c.base * 1.7, f1 = c.base * (k === 'runner' ? 4.2 : k === 'spitter' ? 5.0 : 3.2);
    tone(f0, rnd(.34, .46), 'sawtooth', .17 * g, f1, p, rnd(-20, 20));
    noise(.34, 'bandpass', c.form * 1.4, 3, .1 * g, c.form * 2.2, p);
    if (k === 'spitter') noise(.3, 'highpass', 2200, 1, .07 * g, null, p);
  }
  function attack(e) {
    var k = zc(e), c = Z[k], p = zpan(e);
    if (c.atk === 'scratch') { noise(.12, 'highpass', 2600, 1, .14, null, p); noise(.1, 'bandpass', 1600, 3, .08, null, p); }
    else if (c.atk === 'bite') { noise(.12, 'lowpass', 900, 1, .2, 500, p); tone(150, .07, 'square', .1, 70, p); }
    else if (c.atk === 'lunge') { noise(.16, 'bandpass', 1200, 1.4, .18, 500, p); tone(220, .1, 'square', .12, 500, p); }
    else if (c.atk === 'spit') { noise(.2, 'bandpass', 800, 2, .16, 2000, p); tone(400, .16, 'sawtooth', .1, 120, p); }
    else if (c.atk === 'smash') { noise(.2, 'lowpass', 700, 1, .3, 200, p); tone(90, .14, 'square', .2, 45, p); fm(110, 50, .25, 140, .12, .5, p); }
  }
  function death(e) {
    var k = zc(e), p = zpan(e), c = Z[k];
    tone(c.base * 1.5, .5, 'sawtooth', .14, c.base * .5, p);
    noise(.4, 'lowpass', 800, 1, .14, 300, p);
    if (k === 'spitter') noise(.35, 'bandpass', 600, 2, .1, 200, p);
    if (k === 'brute') { tone(60, .7, 'sawtooth', .16, 35, p); noise(.6, 'lowpass', 500, 1, .14, 150, p); }
  }
  /* 暴走：分三段升级，越吼越尖越密 */
  function enrage(level) {
    level = level || 1;
    tone(90, .9, 'sawtooth', .34, 45);
    noise(.9, 'lowpass', 800, 1, .3, 300);
    setTimeout(function () { tone(150 + level * 30, .7, 'square', .26, 60 + level * 20); }, 380);
    setTimeout(function () { noise(.6, 'bandpass', 1200 + level * 200, 2, .18, 400); fm(120, 60, .8, 180, .16, .5); }, 700);
    if (level >= 2) setTimeout(function () { tone(70, 1.0, 'sawtooth', .22, 40); }, 1100);
  }
  function bossRoar(big) {
    tone(50, 1.3, 'sawtooth', .42, 34); noise(1.1, 'lowpass', 600, 1, .3, 180);
    fm(80, 35, 1.2, 200, .18, .4);
    setTimeout(function () { tone(110, .8, 'square', .2, 50); noise(.7, 'bandpass', 900, 2, .14, 300); }, 500);
  }

  /* ---------------- 玩家动作 ---------------- */
  var stepT = 0;
  function foot(surface, sprint) {
    var now = (eng() && eng().ctx) ? eng().ctx.currentTime : 0;
    if (now && now - stepT < .12) return; stepT = now;
    var v = sprint ? .14 : .09;
    if (surface === 'metal') { tone(340, .05, 'square', v * .6, 190); noise(.05, 'highpass', 2700, 1, v * .5); }
    else if (surface === 'water') { noise(.09, 'bandpass', 950, 1.4, v); }
    else if (surface === 'crouch') { noise(.06, 'lowpass', 700, 1, v * .6); }
    else { noise(.07, 'lowpass', 1050, 1, v); tone(70, .04, 'sine', v * .3, 50); }
  }
  function playerAct(kind) {
    if (kind === 'jump') { noise(.05, 'lowpass', 850, 1, .1); tone(220, .07, 'sine', .05, 340); }
    else if (kind === 'land') { noise(.12, 'lowpass', 600, 1, .2); tone(80, .09, 'sine', .12, 40); }
    else if (kind === 'landBig') { noise(.18, 'lowpass', 500, 1, .32); tone(60, .14, 'sine', .2, 32); noise(.1, 'highpass', 2500, 1, .08); }
    else if (kind === 'dash') { noise(.2, 'bandpass', 1300, 1.2, .2, 900); tone(300, .16, 'sine', .1, 950); }
    else if (kind === 'hurt') { noise(.16, 'lowpass', 950, 1, .3); tone(150, .12, 'sawtooth', .16, 70); tone(90, .16, 'sine', .1, 55); }
    else if (kind === 'hurtHeavy') { noise(.22, 'lowpass', 800, 1, .4); tone(120, .18, 'sawtooth', .22, 50); fm(100, 45, .3, 160, .12, .5); }
    else if (kind === 'heal') { tone(660, .18, 'sine', .16, 990); setTimeout(function () { tone(990, .2, 'sine', .14, 1320); }, 110); }
    else if (kind === 'melee') { noise(.08, 'highpass', 2000, 1, .14); tone(400, .06, 'square', .08, 900); }
    else if (kind === 'meleeHit') { noise(.1, 'lowpass', 800, 1, .26); tone(110, .09, 'square', .16, 60); }
    else if (kind === 'adsIn') { noise(.05, 'highpass', 2400, 1, .07); }
    else if (kind === 'adsOut') { noise(.05, 'highpass', 1800, 1, .06); }
    else if (kind === 'dead') { tone(110, 1.0, 'sawtooth', .24, 45); noise(.9, 'lowpass', 600, 1, .2, 150); }
  }

  /* ---------------- 命中反馈独占 ---------------- */
  function hit(kind) {
    if (kind === 'head') { tone(2600, .07, 'sine', .18, 1300); noise(.06, 'highpass', 3200, 1, .16); tone(3400, .05, 'sine', .1, 2000); }
    else if (kind === 'crit') { tone(3000, .09, 'sine', .2, 1200); noise(.06, 'bandpass', 2400, 2, .14); }
    else if (kind === 'flesh') { noise(.05, 'bandpass', 1500, 2, .12); }
    else if (kind === 'armor') { noise(.05, 'highpass', 3000, 1, .1); tone(1700, .04, 'square', .07, 1200); }
    else if (kind === 'shield') { tone(900, .12, 'sine', .1, 1500); noise(.08, 'bandpass', 2000, 3, .08); }
  }

  root.AudioPro = {
    gunShot: gunShot, gunReload: gunReload, GUN: GUN,
    growl: growl, scream: scream, attack: attack, death: death, enrage: enrage, bossRoar: bossRoar, ZT: Z,
    foot: foot, player: playerAct, hit: hit
  };
})(typeof window !== 'undefined' ? window : globalThis);
