/* ============================================================
 * main.js —— 入口：大厅 → 战场主循环 → 结算；商店/设置/存档/齿轮菜单
 * ============================================================ */
(function () {
  'use strict';
  var M = root.M, clamp = M.clamp;
  /* pool.js 未加载/加载顺序异常时的兜底，避免 Geo/Mat 未定义导致整局崩掉 */
  var Geo = (root.RPool && root.RPool.Geo) || {
    sphere: function (r, w, h) { return new THREE.SphereGeometry(r, w, h); },
    box: function (w, h, d) { return new THREE.BoxGeometry(w, h, d); },
    plane: function (w, h) { return new THREE.PlaneGeometry(w, h); },
    oct: function (r) { return new THREE.OctahedronGeometry(r); }
  };
  var Mat = (root.RPool && root.RPool.Mat) || {
    basic: function (c) { return new THREE.MeshBasicMaterial({ color: c }); },
    basicTrans: function (c, o) { return new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }); },
    lambert: function (c) { return new THREE.MeshLambertMaterial({ color: c }); },
    standard: function (c, r, m) { return new THREE.MeshStandardMaterial({ color: c, roughness: r == null ? 0.9 : r, metalness: m == null ? 0.1 : m }); }
  };
  var $=function(id){return document.getElementById(id);};
  var isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

  var renderer, scene, camera, clock;
  var state = 'lobby';    // lobby | play | pause | over
  var cfg = root.CONFIG;
  var P = {
    x: 0, z: 0, y: 1.7, yaw: 0, pitch: 0, vx: 0, vz: 0, vy: 0, onGround: true,
    hp: 100, armor: 50, st: 100, crouch: false, ads: false, adsT: 0,
    burnT: 0, freezeT: 0, fireCd: 0, reloadT: 0, combo: 0, comboT: 0, recoilV: 0, bob: 0
  };
  var wave = 1, kills = 0, headshots = 0, score = 0, maxCombo = 0, shotsFired = 0, shotsHit = 0;
  var core = 0, gold = 0, mode = 0, survivalTime = 0, normalCleared = false;
  var enemies = [], pBullets = [], eBullets = [], bosses = [], turrets = [], traps = [], pickups = [], cores = [], golds = [], grenades = [];
  var toSpawn = 0, spawnCd = 0, alive = 0, stationHits = 0;
  var character = null, curSkin = 'default';
  var _pfStart = 0, _pfEnd = 0;
  var inventory = [0], ownedSkins = {};
  var lastSaveAt = 0;

  /* ================= 初始化 ================= */
  function init() {
    var cv = $('c');
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true });
    if (renderer.outputEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    window.PostFX && window.PostFX.init(renderer);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(cfg.render.fov, innerWidth / innerHeight, 0.1, cfg.render.viewDist);
    root.sceneFog = new THREE.FogExp2(0x1a0608, 0.016); scene.fog = root.sceneFog;
    scene.background = new THREE.Color(0x1a0608);
    addEventListener('resize', onResize); onResize();
    root.Input.init();
    if (root.LoreBook) { try { root.LoreBook.init(); } catch (e) {} }
    /* 五级升级枪：桥接层会在 init 里自动劫持特效与存档，失败不影响主流程 */
    if (root.GlowUpgrade) { try { root.GlowUpgrade.init(scene, camera); } catch (e) {} }
    /* 兑换中心：绑定大厅右下角输入框（bindRedeemBar 定义在本文件内，_redeemBound 防重复绑定） */
    if (!root._redeemBound) { try { bindRedeemBar(); } catch (e) {} }
    root.Audio2 && root.Audio2.init();
    root.Blood.init(scene);
    root.Weather.init(scene);
    character = new Character.Player(camera);
  window.__scene = scene; window.__camera = camera; window.__cfg = function(){ return (window.CONFIG&&CONFIG.render)||{}; };
window.GLOW_SCENE = scene; window.GLOW_PLAYER = P; window.GLOW_HP = function(){return P.hp;}; window.GLOW_SCORE = function(){return score;}; window.GLOW_WEAPON = function(){ try{return (GUNS[cur]&&GUNS[cur].name)||cur||'';}catch(e){return '';} };

    scene.add(camera);   // 相机进场景，挂在相机上的双手/枪模才会被渲染
    buildLobby();
    bindUI();
    clock = { t: 0 };
    requestAnimationFrame(loop);
  }

  function onResize() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    window.PostFX && window.PostFX.resize(innerWidth, innerHeight);
  }

  /* ================= 大厅 ================= */
  var lbZombies = [];
  function buildLobby() {
    var bg = $('lbBg'); if (!bg) return;
    // 血月 + 剪影僵尸（Canvas2D，省 GPU）
    bg.width = innerWidth; bg.height = innerHeight;
    var g = bg.getContext('2d');
    var t0 = Date.now();
    for (var i = 0; i < 9; i++) lbZombies.push({ x: Math.random(), sp: M.rnd(0.004, 0.014) * (Math.random() < .5 ? 1 : -1), h: M.rnd(.7, 1.3), ph: Math.random() * 6.28, layer: Math.random() < .5 ? 1 : 2 });
    (function drawLb() {
      if (state !== 'lobby') { requestAnimationFrame(drawLb); return; }
      var t = (Date.now() - t0) / 1000;
      var W = bg.width = innerWidth, H = bg.height = innerHeight;
      // 流动红色渐变
      var grd = g.createLinearGradient(0, 0, W * Math.abs(Math.sin(t * 0.12)), H);
      var a = 0.5 + 0.5 * Math.sin(t * 0.7), b = 0.5 + 0.5 * Math.sin(t * 0.45 + 2);
      grd.addColorStop(0, 'rgb(' + (60 + 60 * a | 0) + ',0,12)');
      grd.addColorStop(0.5, 'rgb(' + (120 + 70 * b | 0) + ',10,20)');
      grd.addColorStop(1, 'rgb(' + (30 + 30 * a | 0) + ',0,6)');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      // 血月
      var mx = W * 0.72, my = H * 0.3, r = Math.min(W, H) * 0.16;
      var mg = g.createRadialGradient(mx, my, r * 0.5, mx, my, r * 2.6);
      mg.addColorStop(0, 'rgba(255,60,50,.95)'); mg.addColorStop(0.4, 'rgba(220,20,30,.5)'); mg.addColorStop(1, 'rgba(120,0,10,0)');
      g.fillStyle = mg; g.beginPath(); g.arc(mx, my, r * 2.6, 0, 7); g.fill();
      g.fillStyle = '#ff2a30'; g.beginPath(); g.arc(mx, my, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(150,10,15,.35)';
      g.beginPath(); g.arc(mx - r * .3, my + r * .2, r * .25, 0, 7); g.fill();
      g.beginPath(); g.arc(mx + r * .35, my - r * .1, r * .18, 0, 7); g.fill();
      // 僵尸剪影
      lbZombies.forEach(function (z) {
        z.x += z.sp * 0.01; if (z.x < -0.1) z.x = 1.1; if (z.x > 1.1) z.x = -0.1;
        var h = H * 0.16 * z.h, x = z.x * W, y = H * 0.78 + Math.sin(t * 2 + z.ph) * 4 * z.layer;
        g.fillStyle = z.layer > 1 ? 'rgba(20,0,4,.85)' : 'rgba(45,0,8,.95)';
        g.fillRect(x - h * 0.18, y - h, h * 0.36, h);              // 身
        g.fillRect(x - h * 0.13, y - h - h * 0.22, h * 0.26, h * 0.24); // 头
        g.fillRect(x - h * 0.3, y - h * 0.8, h * 0.1, h * 0.45);   // 臂
        g.fillRect(x + h * 0.2, y - h * 0.78, h * 0.1, h * 0.4);
      });
      // 地面雾
      var fg = g.createLinearGradient(0, H * 0.7, 0, H);
      fg.addColorStop(0, 'rgba(60,0,10,0)'); fg.addColorStop(1, 'rgba(90,0,14,.6)');
      g.fillStyle = fg; g.fillRect(0, H * 0.7, W, H * 0.3);
      requestAnimationFrame(drawLb);
    })();
  function saveSettings() {
    var s = { sens: parseFloat(($('sSens') || {}).value || 1), quality: (document.querySelector('#sQual .tag.sel') || {}).dataset };
    if (s.quality) s.quality = s.quality.q;
    var old = root.Save.loadSettings() || {};
    s.codes = old.codes || {};
    root.Save.saveSettings(s);
  }
  function applySettings(s) { root.Input.setSens(s.sens || 1); if (root.Quality && s.quality) root.Quality.set(s.quality, renderer, camera); }

  /* ================= 游戏流程 ================= */
  function startGame(keepWave) {
  try{ console.log('[startGame] enter'); }catch(e){}
    _$E('lobby').classList.add('hidden');
    ['overMenu', 'shop', 'pauseMenu', 'settingsMenu'].forEach(function (id) { $(id).classList.add('hidden'); });
    _$E('hud').classList.remove('hidden');
    if (isTouch) _$E('touch').classList.remove('hidden');
    try{ root.Blood.init(scene); root.Weather.init(scene); root.Arena.build(scene, (function(){ try{ var v=root.Storage&&root.Storage.get&&root.Storage.get('mapIdx'); if(v!==null&&v!==undefined){root.CONFIG.mapIdx=v|0; return root.CONFIG.mapIdx;} }catch(e){} return root.CONFIG.mapIdx||0; })()); }
    catch(err){ console.error('Arena.build失败:', err && err.message, err&&err.stack); window.__arenaErr=err&&err.message; toast('场景构建失败，请看控制台'); }
    root.Weather.clear();
    root.Blood.clear();
    enemies.forEach(function (e) { scene.remove(e.mesh); }); enemies.length = 0;
    bosses.forEach(function (b) { scene.remove(b.mesh); }); bosses.length = 0;
    pBullets.forEach(function (b) { scene.remove(b.mesh); }); pBullets.length = 0;
    eBullets.forEach(function (b) { scene.remove(b.mesh); }); eBullets.length = 0;
    pickups.forEach(function (b) { scene.remove(b.mesh); }); pickups.length = 0;
    cores.forEach(function (b) { scene.remove(b.mesh); }); cores.length = 0;
    golds.forEach(function (b) { scene.remove(b.mesh); }); golds.length = 0;
    grenades.forEach(function (b) { scene.remove(b.mesh); }); grenades.length = 0;
    turrets.forEach(function (b) { scene.remove(b.mesh); }); turrets.length = 0;
    traps.forEach(function (b) { scene.remove(b.mesh); }); traps.length = 0;
    if (!keepWave) { wave = 0; score = 0; kills = 0; headshots = 0; maxCombo = 0; shotsFired = 0; shotsHit = 0; core = 0; gold = 0; survivalTime = 0; }
    P.x = 0; P.z = 4; P.y = 1.7; P.yaw = 0; P.pitch = 0; P.vx = P.vz = P.vy = 0;
    P.hp = 100; P.armor = 50; P.st = 100; P.onGround = true; P.burnT = P.freezeT = 0; P.combo = 0;
    if (character) character.setWeapon(root.GUNS[inventory[0] || 0].cls, curSkin);
    loadRedeemState();
    bindRedeemBar();
    maybeShowGodGun();
    state = 'play';
    nextWave();
    if (!isTouch && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
  }

  function toLobby() {
    state = 'lobby';
    _$E('lobby').classList.remove('hidden');
    ['hud', 'touch', 'pauseMenu', 'shop', 'overMenu', 'settingsMenu'].forEach(function (id) { $(id).classList.add('hidden'); });
    if (document.exitPointerLock) document.exitPointerLock();
    root.Weather.clear(); root.Blood.clear();
  }

  function togglePause(force) {
    if (state === 'play') {
      state = 'pause'; _$E('pauseMenu').classList.remove('hidden');
      if (document.exitPointerLock) document.exitPointerLock();
      buildSaveSlots();
    } else if (state === 'pause' && force !== true) {
      state = 'play'; _$E('pauseMenu').classList.add('hidden');
      if (!isTouch && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock();
    }
  }

  function nextWave() {
    wave++;
    var total = mode ? 9999 : cfg.wave.normalTotal;
    if (wave > total) { onNormalClear(); return; }
    toSpawn = 3 + Math.floor(wave * 2.2) + (root.CONFIG.diff || 1);
    alive = 0; spawnCd = 1;
    _$E('wave').textContent = mode ? ('第 ' + wave + ' 波 · 无尽') : ('第 ' + wave + ' / ' + total + ' 波');
    banner('— 第 ' + wave + ' 波 —');
    root.Audio2 && root.Audio2.play('wave');
    if (wave === 10 || wave === 20 || wave === 30 || wave === 40) spawnBoss(wave / 10);
    if (wave === cfg.wave.ultimateWave) spawnBoss(5);
    if (!mode && wave === total) setTimeout(function () { spawnBoss(5); }, 3000);
  }
  function onNormalClear() {
    normalCleared = true;
    banner('普通模式通关！');
    toast('普通模式通关：皮肤商店已解锁');
    if (root.LoreBook) {
      root.LoreBook.onCampaignClear();
      var pr = root.Lore.killReward('boss_prime');
      if (pr) { core += pr.core; gold += pr.gold; feed('档案奖励 晶核+' + pr.core + ' 金+' + pr.gold); }
    }
    state = 'over';
  }

  /* 丧尸材质缓存：同 tier 共用材质 */
  var _zombieMats = {}, _zhead = null;
  function zombieMat(tier) {
    var t = (tier >= 4 ? 4 : tier) | 0;
    if (!_zombieMats[t]) _zombieMats[t] = Mat.standard([0x5a8f3c, 0x8f8f3c, 0x9c3b3b, 0x5a3b6e, 0x701010][Math.min(t, 4)], 0.95, 0.0);
    return _zombieMats[t];
  }
  function zombieHeadMat() {
    if (!_zhead) _zhead = Mat.standard(0xffab00, 0.6, 0.0);
    return _zhead;
  }
  function spawnEnemy(x, z, tier) {
    var built = root.ZombieTypes ? root.ZombieTypes.build(tier) : null;
    var grp, body, head;
    if (built) { grp = built.group; body = built.body; head = built.head; }
    else {
      grp = new THREE.Group();
      body = new THREE.Mesh(Geo.box(0.8, 1.5, 0.5), zombieMat(tier));
      body.position.y = 0.95; body.castShadow = true; grp.add(body);
      head = new THREE.Mesh(Geo.box(0.4, 0.4, 0.4), zombieHeadMat());
      head.position.y = 1.85; head.castShadow = true; grp.add(head);
    }
    grp.position.set(x, 0, z); scene.add(grp);
    enemies.push({
      mesh: grp, head: head, body: body, x: x, z: z, y: 0, hp: (30 + tier * 18) * (1 + wave * 0.12), tier: tier,
      type: built ? built.type : null, weaponHead: 2,
      cd: M.rnd(0.5, 1.2), speed: 2 + tier * 0.5 + (root.CONFIG.diff || 1) * 0.4, dead: false, deathT: 0, flash: 0,
      burnT: 0, freezeT: 0, poisonT: 0, animT: M.rnd(0, 6), vx: 0, vz: 0, vy: 0
    });
  }
  function spawnBoss(idx) {
    var ult = idx === 5;
    var d = ult ? { n: 'NEON PRIME 终焉融合体', c: 0xffd54f, hp: 16000, tier: 5, ph: 4, shape: 'prime', shield: 1 }
      : [{ n: '狂暴者', c: 0xff1744, hp: 2600, tier: 3, ph: 3, shape: 'brute' },
         { n: '炮手', c: 0xff6f00, hp: 3400, tier: 3, ph: 3, shape: 'gunner' },
         { n: '幽灵', c: 0xb388ff, hp: 3000, tier: 3, ph: 4, shape: 'phantom' },
         { n: '壁垒', c: 0x00bfff, hp: 4200, tier: 3, ph: 3, shape: 'warden', shield: 1 }][idx - 1];
    var a = Math.random() * Math.PI * 2, R = root.Arena.size - 6, sc = ult ? 2.4 : 1.7;
    var _bp = root.Arena.spawnPoint ? root.Arena.spawnPoint(P.x, P.z, 22) : null;
    if (_bp) { a = Math.atan2(_bp.z, _bp.x); R = Math.max(8, Math.hypot(_bp.x, _bp.z)); }
    var grp = new THREE.Group();
    var body = new THREE.Mesh(new THREE.BoxGeometry(0.8 * sc, 1.8 * sc, 0.6 * sc), new THREE.MeshStandardMaterial({ color: d.c, emissive: d.c, emissiveIntensity: 0.15, roughness: 0.7 }));
    body.position.y = 0.9 * sc; body.castShadow = true; grp.add(body);
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.5 * sc, 0.5 * sc, 0.5 * sc), new THREE.MeshStandardMaterial({ color: 0xffab00 }));
    head.position.y = 1.2 * sc + 0.3 * sc; grp.add(head);
    grp.position.set(Math.cos(a) * R, 0, Math.sin(a) * R); scene.add(grp);
    bosses.push({
      mesh: grp, head: head, body: body, x: grp.position.x, z: grp.position.z, hp: d.hp, maxhp: d.hp, name: d.n, color: d.c,
      tier: d.tier, phase: 1, maxphase: d.ph, shape: d.shape, shield: d.shield || 0, shieldMax: d.shield || 0,
      cd: 1, atkT: 0, formT: 0, form: 0, sc: sc, dead: false, flash: 0, y: 0.9 * sc, summonT: 0, enraged: false
    });
    warn(ult ? '⚠ 终极 BOSS 降临 ⚠' : '⚠ BOSS 来袭：' + d.n + ' ⚠');
    addShake(30, 0.6);
    root.Audio2 && root.Audio2.play('boss');
  }
  function bossDamage(b, dmg) {
    if (b.shield > 0) { var a = Math.min(b.shield, dmg * 0.5); b.shield -= a; dmg -= a; }
    b.hp -= dmg; b.flash = 0.1;
    var ratio = b.hp / b.maxhp;
    var enrageAt = (b.shape === 'prime' || ratio <= cfg.boss.enrage);
    var newPhase = Math.max(1, Math.ceil(ratio * b.maxphase));
    if (!b.enraged && ratio <= cfg.boss.enrage) {
      b.enraged = true; b.phase = b.maxphase;
      b.body.material.color.setHex(0xff0018); b.body.material.emissive.setHex(0x8a0008);
      b.mesh.scale.setScalar(1.25);
      warn('☠ ' + b.name + ' 进入狂暴阶段！'); addShake(35, 0.7);
      root.Audio2 && root.Audio2.play('enrage');
      for (var i = 0; i < 3; i++) spawnEnemy(b.x + M.rnd(-3, 3), b.z + M.rnd(-3, 3), 2);
      return;
    }
    if (newPhase > b.phase) {
      b.phase = newPhase; addShake(24, 0.4);
      warn(b.name + ' 进入第 ' + b.phase + ' 阶段');
      root.Audio2 && root.Audio2.play('bossPhase');
      if (b.shape === 'warden' || b.shape === 'prime') b.shield = b.shieldMax * 0.6;
    }
    /* 血色之书：击倒强化体 → 解锁档案 + 一次性晶核/金奖励 */
    if (b.hp <= 0 && !b.dead && root.LoreBook) {
      var bkey = b.shape === 'prime' ? 'boss_prime' : 'boss_' + b.shape;
      var bfirst = !root.LoreBook.unlocked(bkey);
      b.dead = true;
      root.LoreBook.recordKill({ boss: true, shape: b.shape });
      if (bfirst) {
        var br = root.Lore.killReward(bkey);
        if (br) {
          core += br.core; gold += br.gold;
          feed('档案奖励 晶核+' + br.core + ' 金+' + br.gold);
          updateBars();
        }
      }
    }
  }

  /* ================= 主循环 ================= */
  var Shake = { t: 0, mag: 0, hitStop: 0 };
  function addShake(m, d) { Shake.mag = Math.max(Shake.mag, m); Shake.t = Math.max(Shake.t, d || 0.15); }
  var acc = 0, STEP = 1 / 60, fpsC = 0, fpsT = 0, frameN = 0;
  function loop(tMs) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (tMs - (loop.last || tMs)) / 1000); loop.last = tMs;
    fpsC++; fpsT += dt; if (fpsT >= 0.5) { _$E('fps').textContent = Math.round(fpsC / fpsT) + ' FPS'; fpsC = 0; fpsT = 0; }
    if (root.Quality && state === 'play') root.Quality.tick(dt, (_pfEnd&&_pfStart)?(_pfEnd-_pfStart):0);
    if (state === 'play') {
      acc += dt;
      while (acc >= STEP) { if (Shake.hitStop > 0) Shake.hitStop -= STEP; else update(STEP); acc -= STEP; }
      renderWorld(acc);
    } else if (state === 'lobby') {
      root.Arena.update(dt, tMs / 1000);
    }
    root.Blood.update(dt);
    _pfStart = performance.now();
    if (window.PostFX) window.PostFX.render(renderer, scene, camera, dt);
    _pfEnd = performance.now();
    root.Input.endFrame();
  }

  function update(dt) {
    var inp = root.Input, map = root.Arena, diff = root.CONFIG.diff || 1;
    frameN++;
    P.fireCd -= dt; if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) finishReload(); }
    if (P.comboT > 0) { P.comboT -= dt; if (P.comboT <= 0) P.combo = 0; }
    if (P.st < 100) P.st = Math.min(100, P.st + 8 * dt);
    if (P.burnT > 0) { P.burnT -= dt; P.hp -= 4 * dt; _$E('burn').style.opacity = '0.4'; if (P.burnT <= 0) _$E('burn').style.opacity = '0'; }
    if (P.freezeT > 0) { P.freezeT -= dt; _$E('freeze').style.opacity = '0.4'; if (P.freezeT <= 0) _$E('freeze').style.opacity = '0'; }
    P.recoilV += (0 - P.recoilV) * 14 * dt;
    P.adsT = M.damp(P.adsT, P.ads ? 1 : 0, 12, dt);
    // 视角
    var lk = inp.getLook();
    P.yaw -= lk.x * 0.0022; P.pitch -= lk.y * 0.0022;
    P.pitch = clamp(P.pitch, -1.2, 1.2);
    if (inp.down('crouchToggle')) P.crouch = !P.crouch, inp.setAct && 0;
    // 移动
    var mv = inp.updateMove();
    var sp = P.crouch ? 2.4 : (mv.len > 1.2 ? cfg.player.speedSprint : 5.2);
    if (inp.down('sprint') && mv.len > 0.5 && !P.crouch) sp = cfg.player.speedSprint;
    if (P.freezeT > 0) sp *= 0.5;
    if (P.ads) sp *= 0.55;
    var cos = Math.cos(P.yaw), sin = Math.sin(P.yaw);
    var mx = mv.fx * cos - mv.fz * sin, mz = mv.fx * sin + mv.fz * cos, ln = Math.hypot(mx, mz);
    if (ln > 0.01) { mx /= ln; mz /= ln; mx *= Math.min(ln, 1); mz *= Math.min(ln, 1); }
    var tx = mx * sp, tz = mz * sp;
    P.vx = M.damp(P.vx, tx, 12, dt); P.vz = M.damp(P.vz, tz, 12, dt);
    var nx = P.x + P.vx * dt, nz = P.z + P.vz * dt;
    if (!map.hitSolid(nx, P.z)) P.x = nx; else P.vx = 0;
    if (!map.hitSolid(P.x, nz)) P.z = nz; else P.vz = 0;
    var S = map.size; P.x = clamp(P.x, -S + 2, S - 2); P.z = clamp(P.z, -S + 2, S - 2);
    if (inp.down('jump') && P.onGround) { P.vy = 7; P.onGround = false; root.Audio2 && root.Audio2.play('jump'); }
    P.vy -= 18 * dt; P.y += P.vy * dt;
    if (P.y <= 1.7) { P.y = 1.7; P.vy = 0; P.onGround = true; }
    P.bob += (P.onGround && ln > 0.1) ? dt * sp * 1.6 : 0;
    // 开火
    var w = curW();
    if (inp.down('adsToggle')) { if (!P._adsHeld) { P.ads = !P.ads; P._adsHeld = true; } } else P._adsHeld = false;
    if (w.auto ? inp.down('fire') : (inp.down('fire') && !P._fireHeld)) tryFire();
    P._fireHeld = inp.down('fire');
    if (inp.down('reload')) reload();
    if (inp.down('dash') && !P._dashHeld && P.st >= 30) {
      P.st -= 30; P.vx += mx * 14; P.vz += mz * 14; addShake(6, 0.1);
      root.Audio2 && root.Audio2.play('dash'); feed('战术冲刺');
    }
    P._dashHeld = inp.down('dash');
    if (inp.down('grenade') && !P._nadeHeld) throwGrenade();
    P._nadeHeld = inp.down('grenade');
    if (inp.down('inspect') && !P._inspHeld && character) character.startInspect(M.pick(['spin', 'tactical', 'flip', 'spinFlip', 'slide', 'snake', 'bolt', 'toss']));
    P._inspHeld = inp.down('inspect');
    // 武器槽
    '12345'.split('').forEach(function (k, i) { if (inp.down('w' + (i + 1)) && P.weaps && P.weaps[i]) switchSlot(i); });
    // 回收站交互
    var sd = Math.hypot(P.x - map.station.x, P.z - map.station.z);
    if (sd < 5 && inp.down('use') && !P._useHeld) { if (map.station.dead) toast('回收站损毁：需金修补'); else openShop(); }
    P._useHeld = inp.down('use');
    _$E('pickup').style.opacity = (sd < 4 ? (map.station.dead ? '0.8' : '0.8') : '0');
    _$E('pickup').textContent = map.station.dead ? '回收站损毁 · 商店可修补' : '按 F / 使用键 打开回收站';
    _$E('stationwrap').style.display = map.station.dead ? 'none' : 'block';
    _$E('stationbar').style.width = Math.max(0, map.station.hp / map.station.maxhp * 100) + '%';

    updateBullets(dt);
    trySpawn();
    root.Weather.update(dt, { diff: diff, px: P.x, pz: P.z, size: map.size, mapIdx: root.CONFIG.mapIdx || 0, freeze: P.freezeT, onHail: onHail });
    map.update(dt, frameN * STEP);
    updateEnemies(dt); updateBosses(dt); updateTurrets(dt); updateTraps(dt); updateGrenades(dt);
    updatePickups(dt);
    survivalTime += dt;
    if (toSpawn <= 0 && enemiesLive() === 0 && bosses.length === 0) nextWave();
    if (core > 0 || gold > 0) { updateBars(); }
    if (M.now() - lastSaveAt > 20000) doSave();
    // 角色
    if (character && character.group) { character.group.position.set(0,0,0); }
    if (character) {
      character.update(dt, { speed: ln * sp, ads: P.ads, sprint: sp > 6 && ln > 0.5, crouch: P.crouch, onGround: P.onGround, reload: P.reloadT > 0 });
    }
  }

  function renderWorld(dt) {
    var sh = Shake.t > 0 ? Shake.mag * Shake.t : 0;
    Shake.t -= dt; if (Shake.t < 0) Shake.mag = 0;
    var bobY = (P.onGround ? Math.sin(P.bob) * 0.04 : 0) - (P.crouch ? 0.45 : 0);
    camera.position.set(P.x + (Math.random() - .5) * sh * .1, P.y + bobY + (Math.random() - .5) * sh * .1, P.z + (Math.random() - .5) * sh * .1);
    camera.rotation.set(P.pitch + P.recoilV * 0.02, P.yaw, 0, 'YXZ');
    camera.fov = M.lerp(cfg.render.fov, cfg.render.fovAds, P.adsT);
    camera.updateProjectionMatrix();
    _$E('cross').style.opacity = 1 - P.adsT * 0.6;
    drawMini();
    // BOSS 血条
    if (bosses.length) {
      var b = bosses[0];
      _$E('bosswrap').style.display = 'block';
      _$E('bossName').textContent = b.name + '  [' + (b.enraged ? '☠狂暴' : '阶段 ' + b.phase + '/' + b.maxphase) + ']';
      _$E('bossbar').style.width = Math.max(0, b.hp / b.maxhp * 100) + '%';
      _$E('bossshield').style.width = (b.shieldMax > 0 ? Math.max(0, b.shield / b.shieldMax * 100) : 0) + '%';
    } else _$E('bosswrap').style.display = 'none';
  }

  /* ---- 武器 ---- */
  var WEAP_SLOTS = [];
  function curW() {
    var g = root.GUNS[inventory[0] || 0];
    return g || { id: 0, name: '制式手枪', cls: 'pistol', clsName: '手枪', rarName: '制式', color: '#ff5252', dmg: 30, rate: 0.16, mag: 15, spread: 0.006, spd: 52, head: 2, auto: false, pellets: 1, ench: null, reserve: 120 };
  }
  function tryFire() {
    var w = curW(), s = P.weaps && P.weaps[0];
    if (P.fireCd > 0) return;
    if (s && s.ammo <= 0) { reload(); return; }
    if (s) s.ammo--;
    P.fireCd = w.rate;
    var spread = w.spread * (P.ads ? 0.4 : 1) * (P.onGround ? 1 : 1.6);
    for (var p = 0; p < (w.pellets || 1); p++) {
      var dv = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      dv.x += M.rnd(-spread, spread); dv.y += M.rnd(-spread, spread); dv.z += M.rnd(-spread, spread); dv.normalize();
      var m = new THREE.Mesh(pBg, pBm);
      m.position.copy(camera.position).add(dv.clone().multiplyScalar(0.7)); scene.add(m);
      pBullets.push({ m: m, dx: dv.x, dy: dv.y, dz: dv.z, life: 2, dmg: w.dmg, head: w.head, ench: w.ench });
    }
    shotsFired += (w.pellets || 1);
    P.recoilV += w.rec * 6 * (P.ads ? 0.65 : 1);
    addShake(w.cls === 'sniper' ? 26 : 10, w.cls === 'sniper' ? 0.2 : 0.08);
    if (character && character.group) { character.group.position.set(0,0,0); }
    if (character) { character.fire(1); }
    root.Blood.shell(camera.position.clone().add(new THREE.Vector3(0.2, -0.2, 0)), true);
    root.Audio2 && root.Audio2.play('gun_' + w.cls, w.auto ? 0.9 : 1);
    if (navigator.vibrate) navigator.vibrate(w.cls === 'sniper' ? 30 : 8);
    syncAmmo();
  }
  function reload() {
    var w = curW();
    if (P.reloadT > 0 || !P.weaps || !P.weaps[0]) return;
    var s = P.weaps[0];
    if (s.ammo >= w.mag || s.reserve <= 0) return;
    P.reloadT = w.rate * 8 + 0.6;
    if (character) character.startReload(P.reloadT);
    root.Audio2 && root.Audio2.play('reload');
  }
  function finishReload() {
    var w = curW(), s = P.weaps[0], need = w.mag - s.ammo, take = Math.min(need, s.reserve);
    s.ammo += take; s.reserve -= take; syncAmmo();
  }

  /* ---------- 兑换码入口（设置→兑换码 未接通，这里在右下角补一个） ---------- */

  /* 兑换状态存进设置区（ Save.saveSettings/loadSettings 可用） */
  function saveRedeemState() {
    try {
      var st = (root.Save && root.Save.loadSettings) ? (root.Save.loadSettings() || {}) : {};
      st.redeemCodes = root._usedCodes || {};
      st.ownedSkins = root.ownedSkins || {};
      st.godGunOwned = root._godGunOwned ? 1 : 0;
      st.godGunSkin = (root.RedeemState && root.RedeemState.godGunSkin) || curSkin || 'default';
      if (root.Save && root.Save.saveSettings) root.Save.saveSettings(st);
    } catch (e) {}
  }
  function loadRedeemState() {
    try {
      var st = (root.Save && root.Save.loadSettings) ? (root.Save.loadSettings() || {}) : {};
      root._usedCodes = st.redeemCodes || {};
      if (st.ownedSkins) { root.ownedSkins = st.ownedSkins; }
      root._godGunOwned = st.godGunOwned ? 1 : 0;
      root.RedeemState = { godGunSkin: st.godGunSkin || 'default' };
    } catch (e) {}
  }
  root.saveRedeemState = saveRedeemState;
  function bindRedeemBar() {
    if (root._redeemBound) return;
    var btn = document.getElementById('redeemBtn'), inp = document.getElementById('redeemInput');
    if (!btn || !inp) return;
    root._redeemBound = 1;
    function doRedeem() {
      var v = (inp.value || '').trim();
      if (!v) { toastMsg('请输入兑换码'); return; }
      var def = root.Redeem && root.Redeem.getCode && root.Redeem.getCode(v);
      if (!def) { toastMsg('兑换码无效'); return; }
      var used = (saveData && saveData.codes && saveData.codes[v]) || (root._usedCodes && root._usedCodes[v]);
      if (def.once && used) { toastMsg('该兑换码已使用过'); return; }
      if (root.Redeem && root.Redeem.openPicker) {
        root.Redeem.openPicker(def, v, function (res) {
          if (!res) return;
          if (saveData) root.Redeem.markUsed(saveData, v);
          root._usedCodes = root._usedCodes || {}; root._usedCodes[v] = 1;
          if (res.allSkins) { try { saveRedeemState(); } catch (e) {} maybeShowGodGun(); }
          else { try { saveRedeemState(); } catch (e) {} if (typeof renderShop === 'function') renderShop(); }
        });
      }
    }
    btn.onclick = doRedeem;
    inp.onkeydown = function (e) { if (e.key === 'Enter') doRedeem(); };
  }

  /* ---------- 开局自选全附魔神枪 ---------- */
  var GOD_SKIN_ORDER = ['__god__','blood_moon','crimson_gold','void_reaper','neon','abyss','goldfoil','ice','toxic','plasma','lava','jade','fox','carbon','sand','camo','storm','rose','hunter','tiger','pixel','shadow','sunset','marble','rust'];
  function maybeShowGodGun() {
    if (root._godGunShown) return;
    if (root._godGunOwned) return;
    var pend = root._godGunPending;
    if (!pend) return;
    root._godGunShown = 1;
    var mask = document.getElementById('godGunPick');
    if (!mask) { root._godGunPending = null; return; }
    var list = mask.querySelector('#ggList');
    list.innerHTML = '';
    var cur = pend.skin || 'blood_moon';
    GOD_SKIN_ORDER.forEach(function (pid) {
      var god = pid === '__god__';
      var s2 = (!god && root.SKIN_BY_ID) ? root.SKIN_BY_ID[pid] : null;
      if (!god && !s2) return;
      var on = (cur === pid);
      var d = document.createElement('div');
      d.style.cssText = 'padding:7px;border-radius:6px;cursor:pointer;text-align:center;font-size:11px;' +
        'border:1px solid ' + (on ? 'rgba(255,213,79,.95)' : 'rgba(255,82,82,.3)') + ';' +
        'background:' + (on ? 'rgba(255,213,79,.18)' : 'rgba(255,255,255,.03)') + ';color:' + (on ? '#ffd54f' : '#e8c0c4');
      d.innerHTML = god
        ? '<div style="font-weight:700">✦ 专属·万象</div><div style="opacity:.7;margin-top:2px">神枪原色</div>'
        : '<div style="font-weight:700">' + String(s2.n || pid).replace(/</g,'') + '</div><div style="opacity:.7;margin-top:2px">' + String(s2.rar || '').replace(/</g,'') + '</div>';
      d.onclick = function () { root._godGunPending.skin = pid; maybeShowGodGun(); };
      list.appendChild(d);
    });
    mask.style.display = 'flex';
    mask.querySelector('#ggOk').onclick = function () {
      var skin = root._godGunPending.skin || 'blood_moon';
      equipGodGun(skin);
      mask.style.display = 'none';
      root._godGunPending = null;
      root._godGunOwned = 1;
      try { saveRedeemState(); } catch (e) {}
      toastMsg('神枪已装备：' + (root.GUNS[inventory[0]] ? root.GUNS[inventory[0]].name : '辉光·万象裁决'));
    };
    mask.querySelector('#ggNo').onclick = function () {
      mask.style.display = 'none'; root._godGunPending = null; root._godGunOwned = 1;
      try { saveRedeemState(); } catch (e) {}
      toastMsg('已跳过，皮肤仍已全部解锁');
    };
  }

  /* 把神枪放进 1 号槽并装备 */
  function equipGodGun(skin) {
    var g = (root.Redeem && root.Redeem.GOD_GUN) || null;
    if (!g) return;
    var id = root.GUNS.length;
    var gun = {
      id: id, name: g.name, cls: g.cls, clsName: g.clsName, rar: 4, rarName: g.rarName || '传说金武',
      color: g.color || '#ffd54f', cost: 0, auto: true, rate: g.rate, mag: g.mag, spread: g.spread,
      spd: g.spd, dmg: g.dmg, head: g.head, rec: g.rec, pellets: 1,
      ench: g.ench, clench: g.clench, allEnch: (g.allEnch || []).slice(), god: 1,
      reserve: 999, att: {}
    };
    root.GUNS.push(gun);
    if (inventory.indexOf(id) < 0) inventory.unshift(id);
    if (skin && skin !== '__god__') { curSkin = skin; }
    else { curSkin = (root.ownedSkins && root.ownedSkins.blood_moon) ? 'blood_moon' : curSkin; }
    P.slot = 0;
    P.weaps = [{ gid: id, ammo: gun.mag, reserve: gun.reserve }];
    P.reloadT = 0; P.fireCd = 0.2;
    if (character) { try { character.setWeapon(gun.cls, curSkin); } catch (e) {} if (character.setSkin) { try { character.setSkin(curSkin); } catch (e) {} } }
    syncAmmo();
  }
  root.equipGodGun = equipGodGun;
  root.maybeShowGodGun = maybeShowGodGun;

  function syncAmmo() {
    var w = curW();
    if (!P.weaps) P.weaps = [];
    if (!P.weaps[0]) P.weaps[0] = { gid: w.id, ammo: w.mag, reserve: w.reserve || 120 };
    var s = P.weaps[0];
    _$E('wname').textContent = w.name; _$E('wname').style.color = w.color || '#ff5252';
    _$E('ammoT').textContent = s.ammo; _$E('ammoM').textContent = s.reserve;
    _$E('enchname').textContent = (w.clsName || '') + ' · ' + (w.rarName || '');
    var bar = $('weapbar'); bar.innerHTML = '';
    inventory.slice(0, 5).forEach(function (id, i) {
      var g = root.GUNS[id]; if (!g) return;
      var d = document.createElement('div'); d.className = 'slot' + (i === (P.slot || 0) ? ' on' : '');
      d.textContent = (i + 1) + ' '; d.textContent = (i + 1) + ' ' + g.name.slice(0, 2);
      if (i === (P.slot || 0)) d.style.borderColor = g.color || '#ff2a2a';
      bar.appendChild(d);
    });
  }
  function switchSlot(i) {
    if (!inventory[i] || i === P.slot) return;
    P.slot = i; P.weaps = [{ gid: inventory[i], ammo: root.GUNS[inventory[i]].mag, reserve: root.GUNS[inventory[i]].reserve || 120 }];
    P.reloadT = 0; P.fireCd = 0.2;
    if (character && character.group) { character.group.position.set(0,0,0); }
    if (character) { character.setWeapon(root.GUNS[inventory[i]].cls, curSkin); }
    syncAmmo();
  }

  function updateBullets(dt) {
    var w = curW();
    for (var i = pBullets.length - 1; i >= 0; i--) {
      var b = pBullets[i], spd = w.spd * dt;
      b.m.position.x += b.dx * spd; b.m.position.y += b.dy * spd; b.m.position.z += b.dz * spd; b.life -= dt;
      var hit = false;
      for (var j = 0; j < enemies.length; j++) {
        var e = enemies[j]; if (e.dead) continue;
        if (b.m.position.distanceTo(e.mesh.position) < 1.35) {
          var ly = b.m.position.y - e.mesh.position.y - (e.y || 0);
          var hp2 = root.ZombieTypes ? root.ZombieTypes.hitPart(e, ly) : { part: b.m.position.y > e.mesh.position.y + 1.3 ? 'head' : 'body', mult: b.m.position.y > e.mesh.position.y + 1.3 ? b.head : 1, label: '爆头' };
          var isHead = hp2.part === 'head';
          var dmg = b.dmg * hp2.mult;
          e.hp -= dmg; e.flash = 0.1; hit = true; shotsHit++;
          root.Blood.splash(b.m.position, { x: b.dx, y: b.dy, z: b.dz }, isHead);
          showHit(isHead); addShake(4, 0.05);
          /* 神枪：allEnch 里列的全附魔同时生效；普通枪走原来的单附魔分支 */
          var _al = (w.allEnch && w.allEnch.length) ? w.allEnch : null;
          if (_al) {
            if (_al.indexOf('burn') >= 0) e.burnT = Math.max(e.burnT, 4);
            if (_al.indexOf('poison') >= 0) e.poisonT = Math.max(e.poisonT, 4);
            if (_al.indexOf('frost') >= 0) e.freezeT = Math.max(e.freezeT, 3);
            if (_al.indexOf('vampire') >= 0) P.hp = clamp(P.hp + 3, 0, 100);
            if (_al.indexOf('burst') >= 0) explode(b.m.position, 40);
            if (_al.indexOf('chain') >= 0 && root.WeaponFX && root.WeaponFX.chain) { try { root.WeaponFX.chain(b.m.position, e); } catch (_ce) {} }
          } else {
            if (w.ench === 'burn') e.burnT = Math.max(e.burnT, 4);
            else if (w.ench === 'poison') e.poisonT = Math.max(e.poisonT, 4);
            else if (w.ench === 'frost') e.freezeT = Math.max(e.freezeT, 3);
            else if (w.ench === 'vampire') P.hp = clamp(P.hp + 3, 0, 100);
            else if (w.ench === 'burst') explode(b.m.position, 40);
          }
          if (isHead) { headshots++; }
          if (hp2.label) { feed((hp2.part === 'head' ? '爆头!' : hp2.label + ' ×' + hp2.mult.toFixed(1)), hp2.part === 'head' ? '#ff5252' : (e.type && e.type.weak ? '#' + e.type.weak.color.toString(16).padStart(6, '0') : '#ffd54f')); }
          if (isHead) { root.Audio2 && root.Audio2.play('headshot'); }
          else { root.WeaponFX && root.WeaponFX.weakHit && root.WeaponFX.weakHit(b.m.position, hp2.part === 'weak'); }
          if (e.hp <= 0) killEnemy(e);
          break;
        }
      }
      if (!hit) for (var bb = 0; bb < bosses.length; bb++) {
        var bs = bosses[bb]; if (bs.dead) continue;
        if (b.m.position.distanceTo(bs.mesh.position) < 1.3 * bs.sc) {
          var hd = b.m.position.y > bs.mesh.position.y + 0.9 * bs.sc;
          var dmgm = hd ? b.head : 1;
          /* 部位破坏：打中发光部位 → 额外倍率，伤害够了直接打掉 */
          try {
            if (root.GlowPatch && root.GlowPatch.bossHitPart) {
              var bp = root.GlowPatch.bossHitPart(bs, b.m.position.y - bs.mesh.position.y);
              if (bp && !bp.dead) {
                dmgm = Math.max(dmgm, bp.def.mult);
                bp.hp -= b.dmg * (hd ? b.head : 1);
                if (bp.hp <= 0) root.GlowPatch.breakPart(bs, bp);
                else { feed(bp.def.n + ' ×' + bp.def.mult.toFixed(2), '#ffd54f'); bp.mesh.visible = !(bs.flash > 0 && Math.floor(bs.flash * 30) % 2 === 0); }
              }
            }
          } catch (_pe) {}
          bossDamage(bs, b.dmg * dmgm); hit = true; shotsHit++;
          root.Blood.splash(b.m.position, { x: b.dx, y: b.dy, z: b.dz }, hd); showHit(hd); addShake(5, 0.06); break;
        }
      }
      if (!hit && root.Arena.hitSolid(b.m.position.x, b.m.position.z) && b.m.position.y < 3.5) hit = true;
      if (hit || b.life <= 0) { scene.remove(b.m); pBullets.splice(i, 1); }
    }
    for (var m = eBullets.length - 1; m >= 0; m--) {
      var eb = eBullets[m];
      eb.m.position.x += eb.dx * 20 * dt; eb.m.position.y += eb.dy * 20 * dt; eb.m.position.z += eb.dz * 20 * dt; eb.life -= dt;
      if (eb.m.position.distanceTo(camera.position) < 0.7) { hurt(eb.dmg); scene.remove(eb.m); eBullets.splice(m, 1); continue; }
      if ((root.Arena.hitSolid(eb.m.position.x, eb.m.position.z) && eb.m.position.y < 3.5) || eb.life <= 0) { scene.remove(eb.m); eBullets.splice(m, 1); }
    }
  }

  function trySpawn() {
    if (toSpawn <= 0) return;
    if (spawnCd > 0) { spawnCd -= STEP; return; }
    var tier = wave >= 5 ? (Math.random() < .4 ? 3 : 2) : wave >= 3 ? (Math.random() < .4 ? 2 : 1) : 1;
    var _sp = root.Arena.spawnPoint ? root.Arena.spawnPoint(P.x, P.z, 15) : { x: Math.cos(Math.random() * 6.28) * (root.Arena.size - 4), z: Math.sin(Math.random() * 6.28) * (root.Arena.size - 4) };
    spawnEnemy(_sp.x, _sp.z, tier);
    toSpawn--; alive++; spawnCd = Math.max(0.25, 0.6 - wave * 0.03);
  }
  function enemiesLive() { var c = 0; for (var i = 0; i < enemies.length; i++) if (!enemies[i].dead) c++; return c; }

  function updateEnemies(dt) {
    var map = root.Arena;
    for (var k = 0; k < enemies.length; k++) {
      var en = enemies[k];
      if (en.dead) {
        en.deathT -= dt; en.vy -= 18 * dt; en.y += en.vy * dt;
        if (en.y < 0) { en.y = 0; en.vy *= -0.3; }
        en.mesh.position.set(en.x + en.vx * dt, en.y - en.deathT * 0.5, en.z + en.vz * dt);
        en.mesh.rotation.x += dt * 4;
        if (en.deathT <= 0) { scene.remove(en.mesh); enemies.splice(k, 1); k--; } continue;
      }
      if (en._roarCd > 0) en._roarCd -= dt;
      if (en.type === 'brute' && Math.random() < dt * 0.25) bruteRoar(en);
      if (en.flash > 0) { en.flash -= dt; en.mesh.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive && !o.material._wk) { o.material.emissive.setHex(0xffffff); o.material.emissiveIntensity = 1; } }); }
      else if (en._flashed) { en.mesh.traverse(function (o) { if (o.isMesh && o.material && o.material.emissive && !o.material._wk) { o.material.emissive.setHex(0x000000); o.material.emissiveIntensity = 1; } }); }
      en._flashed = en.flash > 0;
      if (en.burnT > 0) { en.burnT -= dt; en.hp -= 5 * dt; if (en.hp <= 0) { killEnemy(en); continue; } }
      if (en.poisonT > 0) { en.poisonT -= dt; en.hp -= 2 * dt; if (en.hp <= 0) { killEnemy(en); continue; } }
      var slow = en.freezeT > 0 ? 0.45 : 1; if (en.freezeT > 0) en.freezeT -= dt;
      var dx = P.x - en.x, dz = P.z - en.z, dist = Math.hypot(dx, dz);
      en.mesh.lookAt(P.x, en.mesh.position.y, P.z);
      en.animT += dt * 6 * (en.type ? (en.type.key === 'runner' ? 1.5 : en.type.key === 'crawler' ? 0.7 : 1) : 1);
      var T = en.type || {};
      en.mesh.position.y = en.y + Math.abs(Math.sin(en.animT)) * (T.bob != null ? T.bob : 0.12);
      en.mesh.rotation.z = Math.sin(en.animT * 0.5) * (T.swing != null ? T.swing : 0.12);
      if (T.crouch) en.mesh.position.y = en.y;
      en.head.rotation.z = Math.sin(en.animT * 0.3) * 0.3;
      var tgt = { x: P.x, z: P.z };
      if (en.tier >= 2 && !map.station.dead && Math.hypot(map.station.x - en.x, map.station.z - en.z) < Math.min(14, dist + 4)) tgt = { x: map.station.x, z: map.station.z };
      var tx = tgt.x - en.x, tz = tgt.z - en.z, td = Math.hypot(tx, tz);
      if (td > 2.2) {
        en.strafe = (en.strafe || 0) + dt * 2;
        var nx = en.x + (tx / td + Math.cos(en.strafe) * 0.4) * en.speed * slow * dt;
        var nz = en.z + (tz / td + Math.sin(en.strafe) * 0.4) * en.speed * slow * dt;
        if (!map.hitSolid(nx, en.z)) en.x = nx;
        if (!map.hitSolid(en.x, nz)) en.z = nz;
        en.mesh.position.x = en.x; en.mesh.position.z = en.z;
        en.cd = 0.6;
      } else {
        en.cd -= dt;
        if (en.cd <= 0) {
          if (tgt.x === map.station.x) map.damageStation(4 + en.tier * 2);
          else { enemyShoot(en); }
          en.cd = Math.max(0.4, (1 - en.tier * 0.12 - (diff || 1) * 0.1) * (en.type ? en.type.rate : 1));
        }
      }
    }
  }
  function enemyShoot(e) {
    var d = new THREE.Vector3(P.x - e.x, 1.2 - 1.5, P.z - e.z).normalize();
    d.x += (Math.random() - .5) * .06; d.y += (Math.random() - .5) * .06;
    var m = new THREE.Mesh(Geo.sphere(0.1,4,4), Mat.basic(0xff5252));
    m.position.set(e.x, 1.4, e.z); scene.add(m);
    eBullets.push({ m: m, dx: d.x, dy: d.y, dz: d.z, life: 3, dmg: (5 + e.tier * 2) * (e.type ? e.type.dmg : 1) });
    root.Audio2 && root.Audio2.play('zombie_attack', 0.5, e.x, e.z);
  }
  /* 装甲暴徒吼叫：档案写了“招来低阶丧尸”，以前只有描述没有效果 */
  function bruteRoar(e) {
    if (!e || (e._roarCd && e._roarCd > 0)) return;
    e._roarCd = 12;
    try { root.Audio2 && root.Audio2.play('explode', 0.4, e.mesh.position.x, e.mesh.position.z); } catch (_) {}
    try { fxRing(e.mesh.position, 0xff2020, 5, 0.35); } catch (_) {}
    for (var q = 0; q < enemies.length && q < 3; q++) if (enemies[q] && enemies[q].tier <= 2 && !enemies[q].dead) { enemies[q].x = e.x + M.rnd(-2, 2); enemies[q].z = e.z + M.rnd(-2, 2); enemies[q].mesh.position.set(enemies[q].x, 0, enemies[q].z); } }
    toSpawn += 2; if (spawnCd > 0.6) spawnCd = 0.6;
    feed('装甲暴徒吼叫：低阶丧尸被吸引', '#ff5252');
  }
  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true; e.deathT = 0.5; e.vx = M.rnd(-3, 3); e.vz = M.rnd(-3, 3); e.vy = 3;
    kills++; P.combo++; P.comboT = 2.5;
    if (P.combo > maxCombo) maxCombo = P.combo;
    var pts = (10 + e.tier * 5) * P.combo; score += pts;
    root.Blood.splash(e.mesh.position, null, false);
    if (cfg.fx.gore) { root.Blood.gib(e.mesh.position, 'limb', { x: e.vx, y: 1, z: e.vz }); }
    feed('击杀 +' + pts + (P.combo > 1 ? ' x' + P.combo : ''));
    if (Math.random() < 0.3) mkPickup(e.x, e.z, 'core');
    else if (Math.random() < 0.15) mkPickup(e.x, e.z, 'health');
    if (Math.random() < 0.12) mkPickup(e.x, e.z, 'gold');
    /* 血色之书：登记击杀 → 解锁生物档案；档案奖励额外析出晶核/金 */
    if (root.LoreBook) {
      var first = !root.LoreBook.unlocked((root.Lore.beastByTier(e.tier | 0) || {}).key);
      root.LoreBook.recordKill({ tier: e.tier | 0, boss: false });
      var rw = root.Lore.killReward((root.Lore.beastByTier(e.tier | 0) || {}).key);
      var nCore = first ? (rw ? rw.core : 0) : 1;
      for (var q = 0; q < nCore; q++) mkPickup(e.x + M.rnd(-.5, .5), e.z + M.rnd(-.5, .5), 'core');
      if (rw && rw.gold && first) for (var g2 = 0; g2 < rw.gold; g2++) mkPickup(e.x + M.rnd(-.6, .6), e.z + M.rnd(-.6, .6), 'gold');
    }
    updateBars();
    root.Audio2 && root.Audio2.play('zombie_death', 1, e.x, e.z);
    if (navigator.vibrate) navigator.vibrate(20);
  }

  function updateBosses(dt) {
    var map = root.Arena;
    for (var bi = 0; bi < bosses.length; bi++) {
      var b = bosses[bi]; if (b.dead) continue;
      if (b.flash > 0) { b.flash -= dt; }
      var dx = P.x - b.x, dz = P.z - b.z, dist = Math.hypot(dx, dz);
      b.mesh.lookAt(P.x, b.mesh.position.y, P.z);
      b.mesh.position.y = b.y + Math.abs(Math.sin(frameN * 0.1)) * 0.1;
      var spd = 2.2 + (b.enraged ? 2.2 : b.phase * 0.5) + (b.shape === 'brute' ? 1.5 : 0);
      if (dist > 3) { b.x += dx / dist * spd * dt; b.z += dz / dist * spd * dt; b.mesh.position.x = b.x; b.mesh.position.z = b.z; }
      b.cd -= dt; b.atkT -= dt;
      if (b.shape === 'prime') { b.formT -= dt; if (b.formT <= 0) { b.form = (b.form + 1) % 4; b.formT = 3; warn('终焉切换形态：' + ['狂暴', '炮击', '幽灵', '壁垒'][b.form]); } }
      var shape = b.shape === 'prime' ? ['brute', 'gunner', 'phantom', 'warden'][b.form] : b.shape;
      if (b.cd <= 0 && dist < 28) {
        if (shape === 'gunner') {
          for (var s = 0; s < (b.enraged ? 7 : 5); s++) {
            var ang = Math.atan2(dz, dx) + (s - 2) * 0.2;
            var m = new THREE.Mesh(Geo.sphere(0.1,4,4), Mat.basic(0xff6f00));
            m.position.set(b.x, 1.4, b.z); scene.add(m);
            eBullets.push({ m: m, dx: Math.cos(ang), dy: 0.02, dz: Math.sin(ang), life: 3, dmg: 8 + b.phase * 2 });
          }
          b.cd = Math.max(0.35, 1.2 - b.phase * 0.15);
        } else if (shape === 'phantom') {
          if (Math.random() < 0.4) { b.x += M.rnd(-6, 6); b.z += M.rnd(-6, 6); b.mesh.position.set(b.x, b.y, b.z); spawnEnemy(b.x + M.rnd(-2, 2), b.z + M.rnd(-2, 2), 2); }
          enemyShoot(b); b.cd = 0.8;
        } else if (shape === 'warden') {
          b.summonT--; if (b.summonT <= 0) { for (var q = 0; q < 3; q++) spawnEnemy(b.x + M.rnd(-3, 3), b.z + M.rnd(-3, 3), 2); b.summonT = b.enraged ? 3 : 6; }
          enemyShoot(b); b.cd = 1.0;
        } else { enemyShoot(b); b.cd = Math.max(0.35, 0.9 - b.phase * 0.1); }
        if (dist < 3.2 && b.atkT <= 0) { hurt(10 + b.phase * 3); b.atkT = 0.8; addShake(10, 0.2); }
      }
      if (map.station.mesh && !map.station.dead && Math.hypot(map.station.x - b.x, map.station.z - b.z) < 4) map.damageStation(8 * dt);
    }
  }

  /* ---- 手雷/爆炸/陷阱/炮塔 ---- */
  function throwGrenade() {
    if (grenades.length >= 2) return;
    var m = new THREE.Mesh(Geo.sphere(0.16,6,6), Mat.lambert(0xff5252));
    var dv = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    m.position.copy(camera.position); scene.add(m);
    grenades.push({ m: m, x: m.position.x, y: m.position.y, z: m.position.z, vx: dv.x * 14, vy: dv.y * 14 + 4, vz: dv.z * 14, t: 1.3 });
    root.Audio2 && root.Audio2.play('throw');
  }
  function updateGrenades(dt) {
    for (var i = grenades.length - 1; i >= 0; i--) {
      var g = grenades[i];
      g.vx *= 0.99; g.vz *= 0.99; g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; g.vy -= 18 * dt; g.t -= dt;
      g.m.position.set(g.x, g.y, g.z);
      if (g.y < 0.16) { g.vy *= -0.42; g.y = 0.16; }
      if (g.t <= 0) { explode(g.m.position, 60); scene.remove(g.m); grenades.splice(i, 1); }
    }
  }
  /* 冲击波环：统一列表驱动。原实现每条环自建 requestAnimationFrame 链，
     暂停/换局后仍在跑，累积起来持续掉帧 */
  var fxRings = [];
  function fxRing(pos, color, maxR, life) {
    var m = new THREE.Mesh(Geo.sphere(1, 8, 8), Mat.basicTrans(color, 0.5));
    m.position.copy(pos); m.scale.setScalar(0.4); scene.add(m);
    fxRings.push({ m: m, life: life || 0.3, max: maxR || 3.2 });
  }
  function updateFxRings(dt) {
    for (var i = fxRings.length - 1; i >= 0; i--) {
      var r = fxRings[i]; r.life -= dt;
      if (r.life <= 0) { scene.remove(r.m); fxRings.splice(i, 1); continue; }
      var t = 1 - r.life / 0.3;
      r.m.scale.setScalar(0.4 + Math.max(0, t) * r.max * 0.5);
      r.m.material.opacity = Math.max(0, 0.5 * (r.life / 0.3));
    }
  }

  function explode(pos, dmgv) {
    fxRing(pos, 0xffab00, 3.6, 0.3);
    root.Blood.decal(pos, 2); addShake(20, 0.3);
    root.Audio2 && root.Audio2.play('explode', 1, pos.x, pos.z);
    var dmg = dmgv || 60;
    for (var i = enemies.length - 1; i >= 0; i--) {
      var e = enemies[i]; if (e.dead) continue;
      if (e.mesh.position.distanceTo(pos) < 3.6) { e.hp -= dmg; e.flash = 0.1; if (e.hp <= 0) killEnemy(e); }
    }
    for (var b = 0; b < bosses.length; b++) if (bosses[b].mesh.position.distanceTo(pos) < 4) bossDamage(bosses[b], dmg * 0.8);
    if (pos.distanceTo(camera.position) < 3.4) hurt(18);
    if (root.Arena.station.mesh && root.Arena.station.mesh.position.distanceTo(pos) < 3.4) root.Arena.damageStation(20);
  }
  function onHail(x, z) {
    var m = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff8800, transparent: true, opacity: 0.5 }));
    m.position.set(x, 0.4, z); scene.add(m);
    var life = 0.25;
    (function anim() { life -= 0.04; m.scale.multiplyScalar(1.2); if (life <= 0) scene.remove(m); else requestAnimationFrame(anim); })();
    if (Math.hypot(P.x - x, P.z - z) < 2.4) { hurt(8); P.burnT = Math.max(P.burnT, 4); P.freezeT = Math.max(P.freezeT, 3); }
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i]; if (e.dead) continue;
      if (Math.hypot(e.x - x, e.z - z) < 2.6) { e.hp -= 35; e.burnT = Math.max(e.burnT, 4); e.freezeT = Math.max(e.freezeT, 3); e.flash = 0.1; if (e.hp <= 0) killEnemy(e); }
    }
    for (var b = 0; b < bosses.length; b++) if (Math.hypot(bosses[b].x - x, bosses[b].z - z) < 3) bossDamage(bosses[b], 22);
    if (Math.hypot(root.Arena.station.x - x, root.Arena.station.z - z) < 3) root.Arena.damageStation(6);
    addShake(8, 0.15);
  }
  function updateTurrets(dt) {
    for (var i = 0; i < turrets.length; i++) {
      var t = turrets[i]; t.cd -= dt;
      var best = null, bd = t.cfg.rng;
      for (var j = 0; j < enemies.length; j++) { var e = enemies[j]; if (e.dead) continue; var d = Math.hypot(e.x - t.x, e.z - t.z); if (d < bd) { bd = d; best = e; } }
      if (!best) for (var b = 0; b < bosses.length; b++) { if (!bosses[b].dead && Math.hypot(bosses[b].x - t.x, bosses[b].z - t.z) < t.cfg.rng) { best = bosses[b]; break; } }
      if (best && t.cd <= 0) {
        t.cd = t.cfg.cd; t.head.lookAt(best.mesh.position);
        if (t.cfg.spl) explode(best.mesh.position, 30);
        else if (t.cfg.froz) { best.hp -= t.cfg.dmg; best.flash = 0.1; best.freezeT = Math.max(best.freezeT, 2); if (best.hp <= 0 && best.deathT !== undefined) killEnemy(best); }
        else if (t.cfg.chain) {
          best.hp -= t.cfg.dmg; best.flash = 0.1;
          for (var k = 0; k < enemies.length; k++) { var o = enemies[k]; if (o !== best && !o.dead && o.mesh.position.distanceTo(best.mesh.position) < 3.5) o.hp -= t.cfg.dmg * 0.6; }
          if (best.hp <= 0 && best.deathT !== undefined) killEnemy(best);
        } else { if (bosses.indexOf(best) >= 0) bossDamage(best, t.cfg.dmg); else { best.hp -= t.cfg.dmg; best.flash = 0.1; if (best.hp <= 0) killEnemy(best); } }
        root.Audio2 && root.Audio2.play('turret', 0.4, t.x, t.z);
      }
    }
    for (var j2 = 0; j2 < enemies.length; j2++) {
      var en = enemies[j2]; if (en.dead) continue;
      for (var i2 = turrets.length - 1; i2 >= 0; i2--) {
        if (Math.hypot(en.x - turrets[i2].x, en.z - turrets[i2].z) < 2) {
          turrets[i2].hp -= 3 * dt;
          if (turrets[i2].hp <= 0) { scene.remove(turrets[i2].mesh); turrets.splice(i2, 1); feed('炮塔被摧毁'); }
        }
      }
    }
  }
  function updateTraps(dt) {
    for (var i = traps.length - 1; i >= 0; i--) {
      var tp = traps[i]; tp.cd -= dt; tp.dur -= dt;
      if (tp.mesh.material) tp.mesh.material.opacity = clamp(tp.dur, 0, 1);
      var hit = false;
      if (tp.cd <= 0) {
        for (var j = 0; j < enemies.length; j++) {
          var e = enemies[j]; if (e.dead) continue;
          if (Math.hypot(e.x - tp.x, e.z - tp.z) < 0.9) {
            e.hp -= tp.cfg.dmg; e.flash = 0.1;
            if (tp.cfg.burn) e.burnT = Math.max(e.burnT, 3);
            if (tp.cfg.slow) e.freezeT = Math.max(e.freezeT, 2);
            if (tp.cfg.spl) explode(tp.mesh.position, 45);
            if (e.hp <= 0) killEnemy(e); hit = true;
          }
        }
        for (var b = 0; b < bosses.length; b++) if (Math.hypot(bosses[b].x - tp.x, bosses[b].z - tp.z) < 1.2) { bossDamage(bosses[b], tp.cfg.dmg); hit = true; }
        if (hit) tp.cd = 0.6;
      }
      if (tp.dur <= 0) { scene.remove(tp.mesh); traps.splice(i, 1); }
    }
  }

  /* ---- 掉落 ---- */
  function mkPickup(x, z, type) {
    var c = type === 'health' ? 0xff3355 : type === 'armor' ? 0xffab00 : type === 'core' ? 0xff77ff : 0xffd54f;
    var m = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, roughness: 0.3 }));
    m.position.set(x, 0.5, z); scene.add(m); pickups.push({ m: m, x: x, z: z, type: type, t: 0 });
  }
  function updatePickups(dt) {
    for (var i = pickups.length - 1; i >= 0; i--) {
      var p = pickups[i]; p.t += dt; p.m.rotation.y += dt * 3; p.m.position.y = 0.5 + Math.sin(p.t * 3) * 0.15;
      if (Math.hypot(P.x - p.x, P.z - p.z) < 1.3) {
        if (p.type === 'health') { P.hp = clamp(P.hp + 30, 0, 100); flash('heal'); feed('+30 生命'); root.Audio2 && root.Audio2.play('heal'); }
        else if (p.type === 'armor') P.armor = clamp(P.armor + 25, 0, 100), feed('+25 护甲');
        else if (p.type === 'core') core += 2;
        else if (p.type === 'gold') gold += 3;
        else { if (P.weaps && P.weaps[0]) P.weaps[0].reserve += curW().mag; feed('弹药补充'); }
        updateBars(); scene.remove(p.m); pickups.splice(i, 1);
      }
    }
  }
  function hurt(d) {
    if (!P.hp || P.hp <= 0) return;
    if (P.armor > 0) { var a = Math.min(P.armor, d * 0.6); P.armor -= a; d -= a; }
    P.hp -= d; P.combo = 0;
    flash('dmg'); addShake(8, 0.15);
    root.Audio2 && root.Audio2.play('hurt');
    if (navigator.vibrate) navigator.vibrate(35);
    updateBars();
    if (P.hp <= 0) gameOver();
  }
  function gameOver() {
    state = 'over';
    if (document.exitPointerLock) document.exitPointerLock();
    _$E('oS').textContent = wave; _$E('oK').textContent = kills; _$E('oH').textContent = headshots;
    _$E('oC').textContent = maxCombo; _$E('oScore').textContent = score;
    _$E('oAcc').textContent = shotsFired ? Math.round(shotsHit / shotsFired * 100) + '%' : '-';
    _$E('hud').classList.add('hidden'); _$E('touch').classList.add('hidden'); _$E('overMenu').classList.remove('hidden');
    root.Audio2 && root.Audio2.play('dead');
    doSave();
  }
  function updateBars() {
    _$E('hp').style.width = Math.max(0, P.hp) + '%';
    _$E('armor').style.width = Math.max(0, P.armor) + '%';
    _$E('st').style.width = Math.max(0, P.st) + '%';
    _$E('coreN').textContent = core; _$E('goldN').textContent = gold;
  }
  function flash(id) { var e = $(id); if (!e) return; e.style.opacity = '1'; setTimeout(function () { e.style.opacity = '0'; }, 120); }
  function showHit(hs) {
    var el = hs ? $('hsmark') : $('hitmark');
    el.style.transition = 'none'; el.style.opacity = '1';
    requestAnimationFrame(function () { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; });
  }
  function banner(t) {
    var el = $('wavebanner'); el.textContent = t;
    el.style.transition = 'none'; el.style.opacity = '1'; el.style.transform = 'translate(-50%,-50%) scale(1.2)';
    requestAnimationFrame(function () { el.style.transition = 'all 1.6s'; el.style.opacity = '0'; el.style.transform = 'translate(-50%,-50%) scale(1)'; });
  }
  function warn(t) {
    var el = $('warn'); el.textContent = t;
    el.style.transition = 'none'; el.style.opacity = '1';
    requestAnimationFrame(function () { el.style.transition = 'opacity 1.2s'; el.style.opacity = '0'; });
  }
  function toast(t) { var e = $('saveMsg'); if (e) e.textContent = t; }
  var feedArr = [];
  function feed(t, c) { feedArr.push(c ? '<span style="color:' + c + '">' + t + '</span>' : t); if (feedArr.length > 4) feedArr.shift(); _$E('killfeed').innerHTML = feedArr.map(function (x) { return '<div>' + x + '</div>'; }).join(''); }

  function drawMini() {
    var mc = $('minimap'); if (!mc) return;
    var g = mc.getContext('2d'); if (!g) return;
    var W = mc.width = 120, H = mc.height = 120;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(20,0,4,0.55)'; g.fillRect(0, 0, W, H);
    var _ms = (root.Arena.baseSize || root.Arena.size) * 2;
    var sc = W / _ms, cx = W / 2, cz = H / 2;
    g.save(); g.translate(cx, cz); g.rotate(-P.yaw);
    g.fillStyle = '#ff2a2a'; g.beginPath(); g.arc(0, 0, 3.5, 0, 7); g.fill();
    g.moveTo(0, -5); g.lineTo(-2.5, 2); g.lineTo(2.5, 2); g.closePath(); g.fill();
    g.restore();
    var st = root.Arena.station;
    if (st.mesh) {
      var ex = (st.x - P.x) * sc, ez = (st.z - P.z) * sc;
      g.fillStyle = st.dead ? '#ff1744' : '#00ff88'; g.fillRect(cx + ex - 2.5, cz + ez - 2.5, 5, 5);
    }
    for (var t = 0; t < turrets.length; t++) { g.fillStyle = '#ff5252'; g.fillRect(cx + (turrets[t].x - P.x) * sc - 1.5, cz + (turrets[t].z - P.z) * sc - 1.5, 3, 3); }
    for (var tp = 0; tp < traps.length; tp++) { g.fillStyle = '#ffab00'; g.fillRect(cx + (traps[tp].x - P.x) * sc - 1, cz + (traps[tp].z - P.z) * sc - 1, 2, 2); }
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i]; if (e.dead) continue;
      var x2 = (e.x - P.x) * sc, z2 = (e.z - P.z) * sc;
      if (Math.hypot(x2, z2) < W / 2) { g.fillStyle = e.tier >= 3 ? '#ff1744' : e.tier >= 2 ? '#ff7043' : '#ffab00'; g.fillRect(cx + x2 - 1.5, cz + z2 - 1.5, 3, 3); }
    }
    for (var b = 0; b < bosses.length; b++) { g.fillStyle = '#ffd54f'; g.fillRect(cx + (bosses[b].x - P.x) * sc - 3.5, cz + (bosses[b].z - P.z) * sc - 3.5, 7, 7); }
    g.strokeStyle = 'rgba(255,42,42,0.4)'; g.strokeRect(1, 1, W - 2, H - 2);
  }

  /* ---- 商店（回收站） ---- */
  var shopTab = 'gun';
  var TABS = [['gun', '枪械'], ['ammo', '弹药商店'], ['ench', '附魔'], ['turret', '炮塔'], ['trap', '陷阱'], ['att', '配件'], ['skin', '皮肤'], ['sup', '补给']];
  function openShop() { state = 'pause'; _$E('shop').style.display = 'flex'; renderShop(); }
  function renderShop() {
    _$E('shopCore').textContent = core; _$E('shopGold').textContent = gold;
    var tabs = $('shopTabs'); tabs.innerHTML = '';
    TABS.forEach(function (t) {
      var d = document.createElement('div'); d.className = 'tab' + (shopTab === t[0] ? ' on' : ''); d.textContent = t[1];
      d.onclick = function () { shopTab = t[0]; renderShop(); }; tabs.appendChild(d);
    });
    var list = $('shopList'); list.innerHTML = '';
    var item, btn;
    function mk(name, ds, cost, cur, act, currency) {
      item = document.createElement('div'); item.className = 'item' + (cur ? ' owned' : '');
      item.innerHTML = '<div class="info"><div class="nm">' + name + '</div><div class="ds">' + ds + '</div></div>';
      btn = document.createElement('div');
      var v = currency === 'g' ? gold : core;
      if (cur) { btn.className = 'buy'; btn.style.color = '#ff5252'; btn.textContent = '已拥有'; }
      else { btn.className = v >= cost ? 'buy' : 'buy no'; btn.textContent = cost + (currency === 'g' ? ' 金' : ' 晶核'); btn.onclick = act; }
      item.appendChild(btn); list.appendChild(item);
    }
    if (shopTab === 'gun') {
      if (!normalCleared) {
        var w = document.createElement('div'); w.className = 'item';
        w.innerHTML = '<div class="info"><div class="nm" style="color:#ff5252">普通模式未通关</div><div class="ds">通关普通模式（10波+终极BOSS）后开放皮肤/高级武器购买；兑换码不受限</div></div>';
        list.appendChild(w);
      }
      root.GUNS.forEach(function (g) {
        var owned = inventory.indexOf(g.id) >= 0;
        mk('<span style="color:' + g.color + '">' + g.name + '</span>', g.clsName + '·' + g.rarName + ' 伤' + g.dmg + ' 射' + (1 / g.rate).toFixed(1) + '/s', g.cost, owned, function () {
          if (core >= g.cost) { core -= g.cost; inventory.push(g.id); equip(g.id); root.Audio2 && root.Audio2.play('buy'); renderShop(); }
        });
      });
    } else if (shopTab === 'skin') {
      if (!normalCleared) {
        var w2 = document.createElement('div'); w2.className = 'item';
        w2.innerHTML = '<div class="info"><div class="nm" style="color:#ff5252">普通模式未通关</div><div class="ds">通关普通模式后可用晶核购买皮肤；或使用设置→兑换码</div></div>';
        list.appendChild(w2);
      }
      Object.keys(root.SKINS || {}).forEach(function (k) {
        var s = root.SKINS[k];
        mk(s.n || k, '稀有度：' + (s.rar || '普通'), s.cost || 0, curSkin === k || ownedSkins[k], function () {
          if ((ownedSkins[k] || curSkin === k)) { curSkin = k; if (character) character.setSkin(k); renderShop(); }
          else if (core >= (s.cost || 0)) { core -= s.cost || 0; ownedSkins[k] = 1; curSkin = k; if (character) character.setSkin(k); root.Audio2 && root.Audio2.play('buy'); renderShop(); }
        });
      });
    } else if (shopTab === 'turret') {
      [['mg', '机枪塔', 60], ['can', '加农塔', 110], ['frost', '冰霜塔', 90], ['tesla', '特斯拉塔', 140]].forEach(function (t) {
        mk(t[1], '自动攻击范围敌人', t[2], false, function () { if (core >= t[2]) { core -= t[2]; startBuild('turret', t[0]); _$E('shop').style.display = 'none'; } });
      });
    } else if (shopTab === 'trap') {
      [['spike', '尖刺陷阱', 30], ['fire', '火焰陷阱', 50], ['shock', '电击陷阱', 45], ['boom', '爆弹陷阱', 70]].forEach(function (t) {
        mk(t[1], '踩中触发', t[2], false, function () { if (core >= t[2]) { core -= t[2]; startBuild('trap', t[0]); _$E('shop').style.display = 'none'; } });
      });
    } else if (shopTab === 'ammo') {
      var w0 = curW(), s0 = P.weaps && P.weaps[0];
      mk('弹匣填充', '当前武器备弹补满', 12, false, function () {
        if (gold >= 12 && s0) { gold -= 12; s0.reserve = Math.max(s0.reserve, (w0.mag || 30) * 4); syncAmmo(); root.Audio2 && root.Audio2.play('buy'); renderShop(); }
      }, 'g');
      mk('全武器弹药', '所有武器备弹+2弹匣', 20, false, function () {
        if (gold >= 20) { gold -= 20; inventory.forEach(function (id) { var g = root.GUNS[id]; if (g) g.reserve = (g.reserve || 120) + g.mag * 2; }); syncAmmo(); root.Audio2 && root.Audio2.play('buy'); renderShop(); }
      }, 'g');
      mk('立即换弹', '弹匣立刻装满', 4, false, function () {
        if (gold >= 4 && s0) { gold -= 4; s0.ammo = w0.mag; syncAmmo(); root.Audio2 && root.Audio2.play('buy'); renderShop(); }
      }, 'g');
    } else if (shopTab === 'sup') {
      mk('修补包', '回收站+400耐久', 20, false, function () { if (gold >= 20) { gold -= 20; root.Arena.repairStation(false); renderShop(); } }, 'g');
      mk('完全修补', '修满1000耐久', 45, false, function () { if (gold >= 45) { gold -= 45; root.Arena.repairStation(true); renderShop(); } }, 'g');
      mk('生命包', '+50生命', 8, false, function () { if (gold >= 8) { gold -= 8; P.hp = clamp(P.hp + 50, 0, 100); flash('heal'); renderShop(); } }, 'g');
      mk('护甲包', '+50护甲', 8, false, function () { if (gold >= 8) { gold -= 8; P.armor = clamp(P.armor + 50, 0, 100); renderShop(); } }, 'g');
      mk('弹药补给', '备弹+3弹匣', 10, false, function () { if (gold >= 10) { gold -= 10; if (P.weaps && P.weaps[0]) P.weaps[0].reserve += curW().mag * 3; syncAmmo(); renderShop(); } }, 'g');
      mk('💾 保存进度', '存到当前槽位', 0, false, function () { doSave(function () { toast('已保存'); }); });
    }
  }
  function equip(id) {
    P.slot = inventory.indexOf(id);
    P.weaps = [{ gid: id, ammo: root.GUNS[id].mag, reserve: root.GUNS[id].reserve || 120 }];
    if (character) character.setWeapon(root.GUNS[id].cls, curSkin);
    syncAmmo();
  }
  function openLobbyShop() { openShop(); }

  /* ---- 建造模式 ---- */
  var buildMode = null, buildType = null, ghost = null;
  function startBuild(kind, type) { buildMode = kind; buildType = type; state = 'play';
    if (!ghost) { ghost = new THREE.Mesh(new THREE.BoxGeometry(0.7, .9, .7), new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.5 })); scene.add(ghost); }
    ghost.visible = true; feed('点击确认放置'); }
  function updateBuild() {
    if (!buildMode) return;
    var dv = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    var px = P.x + dv.x * 3, pz = P.z + dv.z * 3;
    var ok = !root.Arena.hitSolid(px, pz) && Math.hypot(px - root.Arena.station.x, pz - root.Arena.station.z) > 2.4;
    ghost.position.set(px, buildMode === 'turret' ? 0.45 : 0.05, pz);
    ghost.material.color.setHex(ok ? 0x00ff88 : 0xff1744);
    return { x: px, z: pz, ok: ok };
  }
  function confirmBuild() {
    var p = updateBuild(); if (!p || !p.ok) { feed('无法放置'); return; }
    if (buildMode === 'turret') {
      var cfg = { mg: { c: 0xff5252, hp: 120, dmg: 9, cd: 0.12, rng: 24 }, can: { c: 0xffab00, hp: 150, dmg: 30, cd: 0.7, rng: 20, spl: 1 }, frost: { c: 0x00bfff, hp: 100, dmg: 6, cd: 0.3, rng: 22, froz: 1 }, tesla: { c: 0xb388ff, hp: 110, dmg: 10, cd: 0.45, rng: 16, chain: 3 } }[buildType];
      var m = new THREE.Mesh(Geo.box(0.7,0.9,0.7), Mat.standard(cfg.c,0.7,0.2));
      m.position.set(p.x, 0.45, p.z); m.castShadow = true; scene.add(m);
      var hd = new THREE.Mesh(Geo.box(0.5,0.3,0.5), Mat.standard(0x222222,0.5,0.4));
      hd.position.y = 0.55; m.add(hd);
      turrets.push({ mesh: m, head: hd, x: p.x, z: p.z, type: buildType, hp: cfg.hp, cfg: cfg, cd: 0 });
    } else {
      var cfg2 = { spike: { dmg: 22, dur: 6, slow: 1 }, fire: { dmg: 10, dur: 5, burn: 1 }, shock: { dmg: 14, dur: 5, slow: 1 }, boom: { dmg: 45, dur: 3, spl: 1 } }[buildType];
      var mm = new THREE.Mesh(Geo.plane(0.9,0.9), Mat.basicTrans(0xffab00,0.8));
      mm.rotation.x = -Math.PI / 2; mm.position.set(p.x, 0.03, p.z); scene.add(mm);
      traps.push({ mesh: mm, x: p.x, z: p.z, type: buildType, dur: cfg2.dur, cd: 0, cfg: cfg2 });
    }
    buildMode = null; ghost.visible = false; feed('放置成功');
  }

  /* 建造模式/商店下开火键 */
  var _fire = tryFire;
  tryFire = function () { if (buildMode) { confirmBuild(); return; } _fire(); };

  document.addEventListener('keydown', function (e) {
    if (e.key.toLowerCase() === 'f' && state === 'play' && Math.hypot(P.x - root.Arena.station.x, P.z - root.Arena.station.z) < 5) openShop();
    if (e.key.toLowerCase() === 'k' && state === 'play' && character) character.startInspect('spin');
    if (e.key.toLowerCase() === 'escape' && (state === 'play' || state === 'pause')) togglePause();
  });
  THREE.__dbg=function(){return {renderer:renderer,scene:scene,camera:camera,PostFX:window.PostFX,Quality:window.Quality,state:state};};
  THREE.__rend=function(){renderer.setRenderTarget(null);renderer.render(scene,camera);};
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (state === 'play') togglePause(true); doSave(); } });
  addEventListener('beforeunload', function () { if (state === 'play' || state === 'pause') doSave(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  /* 暴露给 lobbyFix 补丁使用（只新增，不改原逻辑） */
  try { root.startGame = function () { startGame(false); }; root.openLobbyShop = openLobbyShop;
        root.getMode = function () { return mode; }; root.setMode = function (v) { mode = v ? 1 : 0; }; } catch (e) {}
})();
/* __DBG__ */

