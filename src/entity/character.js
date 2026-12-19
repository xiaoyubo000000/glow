/* ============================================================
 * character.js — 第一人称主角（手臂 + 武器模型 + 动画）
 * 纯代码建模，无外部素材。挂在相机下，随视角移动。
 * ============================================================ */
(function (global) {
  'use strict';

  var THREE = global.THREE;
  if (!THREE) { console.warn('[character] THREE 未加载'); return; }

  /* ---------- 小工具 ---------- */
  function mat(color, opt) {
    opt = opt || {};
    return new THREE.MeshLambertMaterial({
      color: color,
      emissive: opt.emissive || 0x000000,
      emissiveIntensity: opt.ei || 0,
      transparent: !!opt.t,
      opacity: opt.o != null ? opt.o : 1,
      side: opt.side || THREE.FrontSide
    });
  }
  function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); }
  function cyl(rt, rb, h, seg, m) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 8), m); }
  function sph(r, m, seg) { return new THREE.Mesh(new THREE.SphereGeometry(r, seg || 8, seg || 8), m); }

  /* ---------- 配色（红色血腥末日基调） ---------- */
  var SKIN = 0xb98a6a;        // 皮肤
  var SKIN_D = 0x8f6547;      // 皮肤暗部（指节）
  var GLOVE = 0x1d1d22;       // 战术手套
  var GLOVE_HL = 0x2e2e37;    // 手套高光面
  var SLEEVE = 0x4a1013;      // 袖子（暗红）
  var SLEEVE_TRIM = 0x8a1c1c; // 袖口红边
  var METAL = 0x2b2b31;       // 枪身金属
  var METAL_D = 0x16161a;     // 深色金属
  var WOOD = 0x4a2f18;        // 木托
  var GLOW = 0xff2a2a;        // 红色辉光（瞄具/指示灯）

  /* ============================================================
   * 手臂：一段上臂 + 前臂 + 手掌 + 四指 + 拇指
   * ============================================================ */
  function buildArm(side) {
    // side: 1 = 右手, -1 = 左手
    var g = new THREE.Group();

    var sleeveM = mat(SLEEVE);
    var trimM = mat(SLEEVE_TRIM, { emissive: 0x330606, ei: 0.35 });
    var gloveM = mat(GLOVE);
    var gloveH = mat(GLOVE_HL);
    var skinM = mat(SKIN);
    var knuckleM = mat(SKIN_D);

    // 上臂（袖子）
    var upper = cyl(0.062, 0.072, 0.20, 10, sleeveM);
    upper.position.set(0, 0, 0.10);
    upper.rotation.x = Math.PI / 2;
    g.add(upper);

    // 袖口红边
    var trim = cyl(0.066, 0.066, 0.016, 10, trimM);
    trim.position.set(0, 0, 0.205);
    trim.rotation.x = Math.PI / 2;
    g.add(trim);

    // 前臂（手套上段）
    var fore = cyl(0.052, 0.062, 0.17, 10, gloveM);
    fore.position.set(0, 0, 0.30);
    fore.rotation.x = Math.PI / 2;
    g.add(fore);

    // 前臂护板（高光面，增加层次）
    var pad = box(0.075, 0.03, 0.11, gloveH);
    pad.position.set(0, 0.045, 0.30);
    pad.rotation.x = -0.12;
    g.add(pad);

    // 腕带
    var wrist = cyl(0.05, 0.05, 0.014, 10, trimM);
    wrist.position.set(0, 0, 0.388);
    wrist.rotation.x = Math.PI / 2;
    g.add(wrist);

    // 手掌
    var palm = box(0.072, 0.036, 0.085, gloveM);
    palm.position.set(0, 0, 0.44);
    g.add(palm);

    // 手背加固块
    var back = box(0.062, 0.014, 0.062, gloveH);
    back.position.set(0, 0.026, 0.44);
    g.add(back);

    /* 四指：每指两段（可弯曲） */
    var fingers = [];
    var fx = [-0.028, -0.009, 0.010, 0.028];
    var flen = [0.030, 0.034, 0.032, 0.026];
    for (var i = 0; i < 4; i++) {
      var fRoot = new THREE.Group();
      fRoot.position.set(fx[i], -0.012, 0.483);
      var seg1 = box(0.015, 0.015, flen[i], gloveM);
      seg1.position.set(0, 0, flen[i] / 2);
      fRoot.add(seg1);
      var j1 = new THREE.Group();
      j1.position.set(0, 0, flen[i]);
      var seg2 = box(0.013, 0.013, flen[i] * 0.72, skinM);
      seg2.position.set(0, 0, flen[i] * 0.36);
      j1.add(seg2);
      // 指节暗色环
      var kn = box(0.0145, 0.0145, 0.005, knuckleM);
      kn.position.set(0, 0, flen[i] * 0.72 + 0.002);
      j1.add(kn);
      fRoot.add(j1);
      g.add(fRoot);
      fingers.push({ root: fRoot, tip: j1, baseX: fx[i] });
    }

    // 拇指（侧向）
    var thumb = new THREE.Group();
    thumb.position.set(side * 0.038, -0.008, 0.435);
    var t1 = box(0.015, 0.015, 0.032, gloveM);
    t1.position.set(0, 0, 0.016);
    thumb.add(t1);
    var tj = new THREE.Group();
    tj.position.set(0, 0, 0.032);
    var t2 = box(0.014, 0.014, 0.028, skinM);
    t2.position.set(0, 0, 0.014);
    tj.add(t2);
    thumb.add(tj);
    thumb.rotation.y = side * -0.7;
    g.add(thumb);

    return {
      group: g,
      fingers: fingers,
      thumb: thumb,
      thumbTip: tj,
      // 握拳程度 0=张开 1=握紧
      setGrip: function (v) {
        var c = Math.max(0, Math.min(1, v));
        for (var i = 0; i < this.fingers.length; i++) {
          this.fingers[i].root.rotation.x = -1.35 * c;
          this.fingers[i].tip.rotation.x = -0.95 * c;
        }
        this.thumb.rotation.z = side * 0.35 * c;
        this.thumbTip.rotation.x = -0.5 * c;
      }
    };
  }

  /* ============================================================
   * 武器模型：按枪类拼装，支持皮肤配色
   * ============================================================ */
  var SKIN_MAP = {
    blood:   { body: 0x3a0d10, accent: 0xff2a2a, metal: 0x1a1a1e, glow: 0xff2a2a },
    camo:    { body: 0x3d4a2a, accent: 0x6b7a3a, metal: 0x22261c, glow: 0x9ac632 },
    carbon:  { body: 0x141418, accent: 0x2e2e38, metal: 0x0d0d10, glow: 0x5ac8fa },
    gold:    { body: 0xc9971f, accent: 0xffe08a, metal: 0x8a6310, glow: 0xffd54f },
    neon:    { body: 0x1b1030, accent: 0xb388ff, metal: 0x120b20, glow: 0xb388ff },
    rust:    { body: 0x4a2f18, accent: 0x8a5a2a, metal: 0x2a1c10, glow: 0xff8a3a },
    default: { body: METAL, accent: METAL_D, metal: METAL_D, glow: GLOW }
  };

  function buildWeapon(cls, skinId) {
    var s = SKIN_MAP[skinId] || SKIN_MAP.default;
    var bodyM = mat(s.body);
    var accM = mat(s.accent);
    var mtlM = mat(s.metal);
    var glowM = mat(s.glow, { emissive: s.glow, ei: 0.7 });
    var woodM = mat(WOOD);

    var g = new THREE.Group();
    var parts = { muzzle: null, mag: null, stock: null, sight: null, trigger: null };

    function P(w, h, d, m, x, y, z) {
      var o = box(w, h, d, m); o.position.set(x, y, z); g.add(o); return o;
    }
    function C(r, h, m, x, y, z, rot) {
      var o = cyl(r, r, h, 10, m); o.position.set(x, y, z);
      if (rot) o.rotation[rot.axis] = rot.v; g.add(o); return o;
    }

    // 机匣（通用）
    var receiver = P(0.036, 0.042, 0.13, bodyM, 0, 0, -0.02);
    // 握把
    var grip = P(0.028, 0.062, 0.032, accM, 0, -0.046, 0.028);
    grip.rotation.x = 0.28;
    // 扳机护圈
    var tg = new THREE.Group();
    tg.position.set(0, -0.022, 0.012);
    var tgF = box(0.008, 0.018, 0.004, mtlM); tgF.position.set(0, -0.006, 0.016);
    var tgB = box(0.008, 0.014, 0.004, mtlM); tgB.position.set(0, -0.004, -0.004);
    var tgT = box(0.008, 0.004, 0.022, mtlM); tgT.position.set(0, -0.014, 0.006);
    tg.add(tgF); tg.add(tgB); tg.add(tgT);
    g.add(tg);
    parts.trigger = tg;
    // 扳机
    parts.triggerReal = P(0.005, 0.012, 0.004, mtlM, 0, -0.020, 0.008);

    // 瞄具（红点发光）
    var sight = new THREE.Group();
    sight.position.set(0, 0.028, -0.03);
    var sBase = box(0.012, 0.008, 0.034, mtlM); sight.add(sBase);
    var sDot = box(0.006, 0.006, 0.006, glowM); sDot.position.set(0, 0.008, 0.0); sight.add(sDot);
    g.add(sight); parts.sight = sight;

    // 弹匣
    var mag = new THREE.Group();
    mag.position.set(0, -0.024, -0.03);
    var magBody = box(0.022, 0.05, 0.03, accM); magBody.position.y = -0.022; mag.add(magBody);
    g.add(mag); parts.mag = mag;

    /* 按枪类加装部件 */
    if (cls === 'pistol') {
      C(0.011, 0.10, mtlM, 0, 0.004, -0.10, { axis: 'x', v: Math.PI / 2 });
      parts.muzzle = new THREE.Vector3(0, 0.004, -0.15);
      P(0.020, 0.020, 0.012, glowM, 0, 0.016, -0.095); // 准星
    } else if (cls === 'smg') {
      C(0.010, 0.13, mtlM, 0, 0.004, -0.13, { axis: 'x', v: Math.PI / 2 });
      P(0.014, 0.05, 0.012, mtlM, 0, 0.028, -0.09);   // 照门柱
      P(0.05, 0.012, 0.05, accM, 0, -0.03, -0.06);    // 前握把座
      parts.muzzle = new THREE.Vector3(0, 0.004, -0.20);
    } else if (cls === 'rifle') {
      C(0.010, 0.26, mtlM, 0, 0.004, -0.22, { axis: 'x', v: Math.PI / 2 });
      // 护木
      P(0.036, 0.034, 0.10, accM, 0, -0.004, -0.14);
      // 枪托
      var st = P(0.030, 0.048, 0.13, bodyM, 0, -0.004, 0.11);
      st.rotation.x = -0.06;
      parts.stock = st;
      parts.muzzle = new THREE.Vector3(0, 0.004, -0.36);
    } else if (cls === 'shotgun') {
      C(0.016, 0.28, mtlM, 0, 0.006, -0.20, { axis: 'x', v: Math.PI / 2 });
      C(0.014, 0.26, mtlM, 0.014, 0.006, -0.20, { axis: 'x', v: Math.PI / 2 }); // 双管
      P(0.040, 0.030, 0.14, woodM, 0, -0.010, 0.10);   // 木托
      P(0.030, 0.020, 0.10, woodM, 0, -0.016, -0.12);  // 下护木
      parts.muzzle = new THREE.Vector3(0, 0.006, -0.35);
    } else if (cls === 'sniper') {
      C(0.011, 0.34, mtlM, 0, 0.006, -0.26, { axis: 'x', v: Math.PI / 2 });
      P(0.034, 0.030, 0.16, accM, 0, -0.006, -0.16);
      P(0.028, 0.042, 0.15, bodyM, 0, -0.008, 0.12);
      // 大倍镜
      var sc = new THREE.Group();
      sc.position.set(0, 0.036, -0.05);
      var tube = cyl(0.014, 0.014, 0.10, 10, mtlM); tube.rotation.x = Math.PI / 2; tube.position.z = -0.01;
      var lensF = cyl(0.013, 0.013, 0.004, 10, glowM); lensF.rotation.x = Math.PI / 2; lensF.position.z = -0.058;
      var lensB = cyl(0.013, 0.013, 0.004, 10, mat(0x0a1a1a)); lensB.rotation.x = Math.PI / 2; lensB.position.z = 0.038;
      var mount1 = box(0.008, 0.014, 0.008, mtlM); mount1.position.set(0, -0.010, -0.02);
      var mount2 = box(0.008, 0.014, 0.008, mtlM); mount2.position.set(0, -0.010, 0.03);
      sc.add(tube); sc.add(lensF); sc.add(lensB); sc.add(mount1); sc.add(mount2);
      g.add(sc); parts.scope = sc;
      parts.muzzle = new THREE.Vector3(0, 0.006, -0.44);
      // 脚架
      var b1 = box(0.004, 0.05, 0.004, mtlM); b1.position.set(0.012, -0.03, -0.20); b1.rotation.z = 0.3;
      var b2 = box(0.004, 0.05, 0.004, mtlM); b2.position.set(-0.012, -0.03, -0.20); b2.rotation.z = -0.3;
      g.add(b1); g.add(b2);
    } else if (cls === 'lmg') {
      C(0.014, 0.30, mtlM, 0, 0.006, -0.22, { axis: 'x', v: Math.PI / 2 });
      P(0.044, 0.038, 0.13, accM, 0, -0.006, -0.14);
      P(0.034, 0.05, 0.14, bodyM, 0, -0.008, 0.11);
      // 弹鼓
      var drum = cyl(0.038, 0.038, 0.036, 12, accM);
      drum.rotation.x = Math.PI / 2; drum.position.set(0, -0.036, -0.04);
      g.add(drum); parts.drum = drum;
      // 提把
      var h1 = box(0.008, 0.012, 0.05, mtlM); h1.position.set(0, 0.032, -0.10);
      var h2 = box(0.008, 0.012, 0.05, mtlM); h2.position.set(0, 0.032, -0.16);
      var h3 = box(0.008, 0.008, 0.07, mtlM); h3.position.set(0, 0.040, -0.13);
      g.add(h1); g.add(h2); g.add(h3);
      parts.muzzle = new THREE.Vector3(0, 0.006, -0.38);
    } else if (cls === 'marksman') {
      C(0.011, 0.30, mtlM, 0, 0.005, -0.24, { axis: 'x', v: Math.PI / 2 });
      P(0.036, 0.032, 0.12, accM, 0, -0.005, -0.15);
      P(0.030, 0.044, 0.14, bodyM, 0, -0.007, 0.11);
      var sc2 = new THREE.Group();
      sc2.position.set(0, 0.032, -0.05);
      var t2 = cyl(0.012, 0.012, 0.09, 10, mtlM); t2.rotation.x = Math.PI / 2; t2.position.z = -0.01;
      var l2 = cyl(0.011, 0.011, 0.003, 10, glowM); l2.rotation.x = Math.PI / 2; l2.position.z = -0.052;
      sc2.add(t2); sc2.add(l2); g.add(sc2); parts.scope = sc2;
      parts.muzzle = new THREE.Vector3(0, 0.005, -0.40);
    } else if (cls === 'energy') {
      var barrel = cyl(0.013, 0.016, 0.24, 10, mtlM);
      barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.005, -0.18);
      g.add(barrel);
      // 能量环
      var ring1 = cyl(0.018, 0.018, 0.006, 10, glowM); ring1.rotation.x = Math.PI / 2; ring1.position.set(0, 0.005, -0.10);
      var ring2 = cyl(0.018, 0.018, 0.006, 10, glowM); ring2.rotation.x = Math.PI / 2; ring2.position.set(0, 0.005, -0.20);
      g.add(ring1); g.add(ring2);
      P(0.030, 0.040, 0.10, accM, 0, -0.006, 0.10);
      // 电池
      var cell = box(0.016, 0.030, 0.05, glowM); cell.position.set(0.022, -0.02, -0.02);
      g.add(cell);
      parts.muzzle = new THREE.Vector3(0, 0.005, -0.31);
      parts.rings = [ring1, ring2];
    }

    // 枪口闪光（默认隐藏）
    var flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.9 })
    );
    flash.visible = false;
    if (parts.muzzle) flash.position.copy(parts.muzzle);
    g.add(flash);
    parts.flash = flash;

    // 弹壳抛出点
    parts.eject = new THREE.Vector3(0.02, 0.01, -0.02);

    return { group: g, parts: parts, skin: s, cls: cls };
  }

  /* ============================================================
   * 主角（第一人称）
   * ============================================================ */
  function Player(camera) {
    this.cam = camera;
    this.root = new THREE.Group();
    this.group = this.root;
    if (camera) camera.add(this.root);   // 手和枪跟相机走；相机需由外部 scene.add(camera)

    this.right = buildArm(1);
    this.left = buildArm(-1);
    this.armR = this.right.group;
    this.armL = this.left.group;
    this.root.add(this.armR);
    this.root.add(this.armL);

    this.weapon = null;
    this.weaponCls = null;
    this.weaponSkin = null;
    this.wRoot = new THREE.Group();
    this.root.add(this.wRoot);

    // 姿态
    this.t = 0;
    this.bob = 0;
    this.breath = 0;
    this.recoil = 0;
    this.recoilV = 0;
    this.adsT = 0;          // 0=腰射 1=开镜
    this.sprintT = 0;       // 0=正常 1=冲刺
    this.crouchT = 0;
    this.grip = 1;
    this.zoomK = 1;         // 检视缩放
    this.inspect = null;    // 检视动画状态
    this.reloadT = 0;
    this.meleeT = 0;
    this.speed = 0;
    this.lowReady = false;  // 低姿持枪
    this.layout = {
      hip:   { x: 0.145, y: -0.135, z: -0.30, rx: 0, ry: 0, rz: 0 },
      ads:   { x: 0.0,   y: -0.105, z: -0.16, rx: 0, ry: 0, rz: 0 },
      sprint:{ x: 0.13,  y: -0.20,  z: -0.26, rx: -0.5, ry: 0.3, rz: 0.2 },
      leftHip:   { x: -0.13, y: -0.12, z: -0.28 },
      leftAds:   { x: -0.10, y: -0.10, z: -0.14 },
      leftSprint:{ x: -0.12, y: -0.18, z: -0.24 }
    };
    this._tmpV = new THREE.Vector3();
    this.setWeapon('pistol', 'default');
  }

  Player.prototype.setWeapon = function (cls, skinId) {
    if (this.weapon) { this.wRoot.remove(this.weapon.group); }
    if (this.weaponCls === cls && this.weaponSkin === skinId && this.weapon) {
      this.wRoot.add(this.weapon.group); return this.weapon;
    }
    this.weapon = buildWeapon(cls, skinId);
    this.weaponCls = cls; this.weaponSkin = skinId;
    this.wRoot.add(this.weapon.group);
    return this.weapon;
  };

  Player.prototype.setSkin = function (skinId) {
    if (this.weaponSkin === skinId) return;
    this.setWeapon(this.weaponCls, skinId);
  };

  /* 开火后坐 */
  Player.prototype.fire = function (amount) {
    this.recoilV += (amount || 1) * 0.055;
    this.recoil += (amount || 1) * 0.012;
    if (this.weapon && this.weapon.parts.flash) {
      var f = this.weapon.parts.flash;
      f.visible = true;
      f.scale.setScalar(0.7 + Math.random() * 0.7);
      this._flashT = 0.05;
    }
    // 抛壳
    this._eject = 1;
  };

  Player.prototype.startReload = function (dur) { this.reloadT = dur || 1.1; this._reloadDur = dur || 1.1; };
  Player.prototype.melee = function () { this.meleeT = 0.42; };

  /* 检视：type 见 INSPECT */
  var INSPECT = ['spin', 'tactical', 'flip', 'spinFlip', 'slide', 'snake', 'bolt', 'toss'];
  Player.prototype.startInspect = function (type) {
    this.inspect = { t: 0, type: type != null ? type : INSPECT[Math.floor(Math.random() * INSPECT.length)], dur: 2.6 };
  };
  Player.prototype.stopInspect = function () { this.inspect = null; this.zoomK = 1; };

  /* ---------- 主更新 ---------- */
  Player.prototype.update = function (dt, st) {
    st = st || {};
    this.t += dt;
    var spd = st.speed || 0;
    this.speed = spd;
    var moving = spd > 0.4;
    var grounded = st.onGround !== false;
    var ads = !!st.ads && !this.lowReady;
    var sprint = !!st.sprint && !ads && moving;

    this.adsT += ((ads ? 1 : 0) - this.adsT) * Math.min(1, dt * 11);
    this.sprintT += ((sprint ? 1 : 0) - this.sprintT) * Math.min(1, dt * 8);
    this.crouchT += ((st.crouch ? 1 : 0) - this.crouchT) * Math.min(1, dt * 9);

    // 呼吸 & 走路摇摆
    this.breath = Math.sin(this.t * 1.7) * 0.0035 + Math.sin(this.t * 0.9) * 0.002;
    var bobAmp = moving ? Math.min(spd / 6.5, 1) : 0;
    this.bob += dt * spd * 1.5;
    var bx = Math.sin(this.bob) * 0.009 * bobAmp * (1 - this.adsT * 0.65);
    var by = Math.abs(Math.cos(this.bob)) * 0.011 * bobAmp * (1 - this.adsT * 0.6);
    var roll = Math.sin(this.bob * 0.5) * 0.022 * bobAmp * (1 - this.adsT * 0.7);

    // 后坐恢复
    this.recoilV += (0 - this.recoil) * 26 * dt;
    this.recoil *= 0.80;

    var L = this.layout, cls = this.weaponCls;
    var hip = L.hip, adsp = L.ads, spr = L.sprint;
    // 狙击/精确射手开镜更贴脸
    if (cls === 'sniper' || cls === 'marksman') { adsp = { x: 0.0, y: -0.098, z: -0.10 }; }
    if (cls === 'pistol') { hip = { x: 0.13, y: -0.125, z: -0.26 }; }

    var px = hip.x + (adsp.x - hip.x) * this.adsT;
    var py = hip.y + (adsp.y - hip.y) * this.adsT;
    var pz = hip.z + (adsp.z - hip.z) * this.adsT;
    var prx = hip.rx + (adsp.rx - hip.rx) * this.adsT;
    var pry = hip.ry + (adsp.ry - hip.ry) * this.adsT;
    var prz = hip.rz + (adsp.rz - hip.rz) * this.adsT;

    // 冲刺姿态叠加
    px += (spr.x - hip.x) * this.sprintT * 0.9;
    py += (spr.y - hip.y) * this.sprintT * 0.9;
    pz += (spr.z - hip.z) * this.sprintT * 0.9;
    prx += (spr.rx - hip.rx) * this.sprintT;
    pry += (spr.ry - hip.ry) * this.sprintT;
    prz += (spr.rz - hip.rz) * this.sprintT;

    // 蹲下略降
    py -= this.crouchT * 0.022;

    // 摆动 + 呼吸 + 后坐
    px += bx; py += by + this.breath;
    prz += roll;
    pz += this.recoil * 0.05;
    prx -= this.recoilV * 0.35;
    py += this.recoilV * 0.02;

    // 换弹：枪下沉并侧转
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      var k = 1 - Math.max(0, this.reloadT) / (this._reloadDur || 1.1); // 0→1
      var curve = Math.sin(k * Math.PI);
      py -= curve * 0.075;
      pz += curve * 0.03;
      prx += curve * 0.55;
      prz += curve * 0.35;
      this.grip = 1 - curve * 0.45;
    } else if (this.meleeT > 0) {
      this.meleeT -= dt;
      var mk = Math.sin((1 - this.meleeT / 0.42) * Math.PI);
      pz += mk * 0.16; prx -= mk * 0.9; py -= mk * 0.05;
    } else {
      this.grip += (1 - this.sprintT * 0.25 - this.adsT * 0.1 - this.grip) * Math.min(1, dt * 8);
    }
    this.right.setGrip(this.grip);

    // 检视动画覆盖
    if (this.inspect) {
      var ins = this.inspect;
      ins.t += dt;
      var p = Math.min(1, ins.t / ins.dur);
      var ip = this._inspectPose(ins.type, p);
      px = ip.x; py = ip.y; pz = ip.z; prx = ip.rx; pry = ip.ry; prz = ip.rz;
      this.zoomK = ip.zoom || 1;
      this.grip = ip.grip != null ? ip.grip : 0.55;
      this.right.setGrip(this.grip);
      if (p >= 1) this.stopInspect();
    }

    this.wRoot.position.set(px, py, pz);
    this.wRoot.rotation.set(prx, pry, prz);
    var zk = this.zoomK;
    this.wRoot.scale.setScalar(zk);

    // 左手扶枪（开镜时扶护木/弹匣）
    var L2 = this.layout;
    var lx = L2.leftHip.x, ly = L2.leftHip.y, lz = L2.leftHip.z;
    if (cls === 'sniper' || cls === 'marksman' || cls === 'rifle' || cls === 'lmg') {
      lx = L2.leftHip.x + (L2.leftAds.x - L2.leftHip.x) * this.adsT;
      ly = L2.leftHip.y + (L2.leftAds.y - L2.leftHip.y) * this.adsT;
      lz = L2.leftHip.z + (L2.leftAds.z - L2.leftHip.z) * this.adsT + (cls === 'sniper' ? -0.06 : 0);
    }
    lx += bx * 0.8; ly += by * 0.8;
    ly -= this.crouchT * 0.02;
    if (this.reloadT > 0) {
      var rk = Math.sin(Math.max(0, this.reloadT) / (this._reloadDur || 1.1) * Math.PI);
      ly -= rk * 0.05; lz += rk * 0.04;
      this.left.setGrip(0.25);
    } else if (this.inspect) {
      this.left.setGrip(0.3);
    } else {
      this.left.setGrip(0.75 - this.sprintT * 0.4);
    }
    this.armL.position.set(lx, ly, lz);
    this.armL.rotation.set(-1.15 + this.adsT * 0.25 + this.sprintT * 0.3, 0.35, 0.2);
    // 右手固定握把
    this.armR.position.set(0.005, -0.03, 0.055);
    this.armR.rotation.set(-0.35 + this.recoilV * 0.2, 0.12, -0.06);

    // 枪口闪光
    if (this.weapon && this.weapon.parts.flash) {
      var f = this.weapon.parts.flash;
      if (this._flashT > 0) { this._flashT -= dt; if (this._flashT <= 0) f.visible = false; }
    }
    // 能量枪能量环转动
    if (this.weapon && this.weapon.parts.rings) {
      var rs = this.weapon.parts.rings;
      rs[0].rotation.z += dt * 2.2; rs[1].rotation.z -= dt * 1.7;
    }
  };

  /* ---------- 检视动作库（8 种） ---------- */
  Player.prototype._inspectPose = function (type, p) {
    var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // easeInOut
    var s = Math.sin(p * Math.PI), c = Math.cos(p * Math.PI * 2);
    var base = { x: 0, y: -0.12, z: -0.22, rx: 0, ry: 0, rz: 0, zoom: 1.15, grip: 0.5 };
    function M(o) { var r = {}; for (var k in base) r[k] = base[k]; for (var k2 in o) r[k2] = o[k2]; return r; }
    switch (type) {
      case 'spin': // 慢速旋转展示
        return M({ x: 0.02 * c, y: -0.10 + 0.02 * s, z: -0.20, ry: p * Math.PI * 2, rz: 0.25 * s, zoom: 1.25 });
      case 'tactical': // 战术查看：抬起到眼前，斜看弹匣
        return M({ x: 0.03 * s, y: -0.08 - 0.03 * s, z: -0.15 - 0.03 * s, rx: -0.35 * s, ry: 0.5 * s, rz: 0.3 * s, zoom: 1.2, grip: 0.4 });
      case 'flip': // 翻转看枪底
        return M({ y: -0.10 - 0.05 * s, z: -0.19, rz: Math.PI * s, rx: 0.4 * s, zoom: 1.2 });
      case 'spinFlip': // 旋转 + 翻转
        return M({ y: -0.11 - 0.04 * s, z: -0.20, ry: p * Math.PI * 2, rz: Math.PI * Math.sin(p * Math.PI), zoom: 1.3 });
      case 'slide': // 上下滑动检视
        return M({ y: -0.14 + 0.09 * (0.5 - 0.5 * Math.cos(p * Math.PI * 3)), z: -0.20 - 0.02 * s, rx: 0.2 * Math.sin(p * Math.PI * 3), zoom: 1.2 });
      case 'snake': // 蛇形摆动
        return M({ x: 0.05 * Math.sin(p * Math.PI * 4), y: -0.11 + 0.02 * Math.sin(p * Math.PI * 5), rz: 0.35 * Math.sin(p * Math.PI * 4), ry: 0.3 * Math.sin(p * Math.PI * 2), zoom: 1.22 });
      case 'bolt': // 拉栓检查
        return M({ x: 0.02 * s, y: -0.10, z: -0.17, rx: -0.25 * s, ry: 0.2 * s, zoom: 1.3, grip: 0.35 });
      case 'toss': // 抛起接住
        var up = Math.sin(p * Math.PI);
        return M({ y: -0.10 + up * 0.10, z: -0.20, rx: -0.8 * up, rz: 0.6 * Math.sin(p * Math.PI * 2), zoom: 1.15, grip: p > 0.75 ? 0.9 : 0.3 });
      default:
        return base;
    }
  };

  Player.prototype.dispose = function () {
    if (this.root.parent) this.root.parent.remove(this.root);
  };

  global.Character = {
    Player: Player,
    buildArm: buildArm,
    buildWeapon: buildWeapon,
    INSPECT: INSPECT,
    SKIN_MAP: SKIN_MAP
  };
})(window);

