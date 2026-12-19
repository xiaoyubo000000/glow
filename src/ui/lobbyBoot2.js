/* ============================================================
   辉光·丧尸末日 —— 启动加固 + 自愈 + 体验优化补丁 v2
   目标：无论游戏内部哪一步抛错，都能真正进到可玩状态
   ============================================================ */
(function (W, D) {
  'use strict';
  var LOG = [];
  function L(m) { try { LOG.push(m); console.log('%c[boot2] ' + m, 'color:#0f0;background:#200;padding:1px 6px'); } catch (e) {} }
  function $(id) { return D.getElementById(id); }
  function safe(fn, tag) { try { return fn(); } catch (e) { L('⚠ ' + tag + ' 失败: ' + (e && e.message)); return undefined; } }

  /* ---------- 1. 场景构建兜底：Arena 缺地图也不至于空场景 ---------- */
  function ensureArena() {
    var ok = false;
    safe(function () {
      var A = W.Arena || (W.root && W.root.Arena);
      if (!A || typeof A.build !== 'function') return;
      if (!A.MAPS || !A.MAPS.length) {
        L('Arena.MAPS 为空，注入应急地图');
        A.MAPS = [{
          name: '应急街区', sky: 0x0a0d12, fog: 0x0a0d12, fogNear: 8, fogFar: 70,
          ground: 0x1a1d22, box: function () { return { x: 0, z: 0, w: 60, d: 60 }; },
          build: function () { return []; }
        }];
      }
      ok = true;
    }, 'Arena检查');
    return ok;
  }

  /* ---------- 2. 硬启动：分阶段，任一步崩了继续往下走 ---------- */
  function hardStart() {
    L('=== hardStart 开始 ===');
    var lobby = $('lobby'), hud = $('hud');

    // 阶段1：先切界面，保证玩家看得见"有反应"
    safe(function () { lobby && lobby.classList.add('hidden'); }, '隐藏大厅');
    safe(function () {
      ['overMenu', 'shop', 'pauseMenu', 'settingsMenu', 'setting'].forEach(function (id) {
        var e = $(id); e && e.classList.add('hidden');
      });
    }, '隐藏其他菜单');
    safe(function () { hud && hud.classList.remove('hidden'); }, '显示HUD');
    safe(function () { if (W.isTouch) { var t = $('touch'); t && t.classList.remove('hidden'); } }, '显示触控');

    // 阶段2：场景（最易崩，单独隔离）
    ensureArena();
    safe(function () { W.Blood && W.Blood.init && W.Blood.init(W.GLOW_SCENE || W.scene); }, 'Blood.init');
    safe(function () { W.Weather && W.Weather.init && W.Weather.init(W.GLOW_SCENE || W.scene); }, 'Weather.init');
    safe(function () {
      if (W.Arena && W.Arena.build) {
        var idx = (W.CONFIG && W.CONFIG.mapIdx) || 0;
        W.Arena.build(W.GLOW_SCENE || W.scene, idx);
      }
    }, 'Arena.build');

    // 阶段3：清场
    ['enemies', 'bosses', 'pBullets', 'eBullets', 'pickups', 'cores', 'golds', 'grenades', 'turrets', 'traps']
      .forEach(function (k) {
        safe(function () {
          var arr = W[k]; if (!arr || !arr.length) return;
          var sc = W.GLOW_SCENE || W.scene;
          while (arr.length) { var m = arr.pop(); try { sc && sc.remove(m.mesh || m); } catch (e) {} }
        }, '清场' + k);
      });

    // 阶段4：重置玩家与计分
    safe(function () {
      var P = W.P || (W.GLOW_PLAYER);
      if (P) {
        P.x = 0; P.z = 4; P.y = 1.7; P.yaw = 0; P.pitch = 0;
        P.vx = P.vz = P.vy = 0; P.hp = 100; P.armor = 50; P.st = 100;
        P.onGround = true; P.burnT = P.freezeT = 0; P.combo = 0;
      }
    }, '重置玩家');
    safe(function () {
      ['wave', 'score', 'kills', 'headshots', 'maxCombo', 'shotsFired', 'shotsHit', 'core', 'gold', 'survivalTime']
        .forEach(function (k) { W[k] = 0; });
    }, '重置计分');

    // 阶段5：进关
    safe(function () { W.loadRedeemState && W.loadRedeemState(); }, 'loadRedeemState');
    safe(function () { W.bindRedeemBar && W.bindRedeemBar(); }, 'bindRedeemBar');
    W.state = 'play';

    var started = false;
    safe(function () { W.nextWave && (W.nextWave(), started = true); }, 'nextWave');

    // 阶段6：指针锁（放进互动才触发，避免被浏览器拦）
    safe(function () {
      var cv = D.querySelector('canvas');
      if (cv && cv.requestPointerLock && !W.isTouch) W.__needLock = true;
    }, '指针锁标记');

    L(started ? '✅ nextWave 成功，已进关' : '⚠ nextWave 未成功，进入待机可玩态');
    W.__boot2Done = true;
    return started;
  }

  /* ---------- 3. 点击指针锁：玩家点画布才锁，符合浏览器策略 ---------- */
  D.addEventListener('click', function () {
    if (!W.__needLock || W.state !== 'play') return;
    var cv = D.querySelector('canvas');
    if (cv && cv.requestPointerLock) { try { cv.requestPointerLock(); } catch (e) {} }
    W.__needLock = false;
  }, true);

  /* ---------- 4. 自愈看门狗：大厅开着却长时间不玩 → 自动再启动 ---------- */
  var healTimer = null, autoTry = 0;
  function watchdog() {
    try {
      var lobby = $('lobby');
      var lobbyOpen = lobby && !lobby.classList.contains('hidden');
      if (lobbyOpen && W.__wantStart && autoTry < 3) {
        autoTry++;
        L('看门狗第' + autoTry + '次尝试启动');
        hardStart();
      }
    } catch (e) {}
  }
  W.__boot2 = { start: hardStart, log: LOG, ensureArena: ensureArena };

  /* ---------- 5. 接管开始按钮：一次点击 = 标记意图 + 双路启动 ---------- */
  function takeStart() {
    var btn = $('lbStart'); if (!btn) return false;
    W.__wantStart = true;
    autoTry = 0;
    // 优先：游戏自己的入口（链路最完整）
    if (typeof W.startGame === 'function') {
      L('调用 window.startGame');
      var r = safe(function () { return W.startGame(false); }, 'startGame');
      if (W.state === 'play') { L('✅ startGame 后 state=play'); return true; }
      L('startGame 后 state=' + W.state + '，转硬启动');
    }
    // 兜底：自己的硬启动
    hardStart();
    // 延迟再补一次（防止游戏内部异步把它改回大厅）
    setTimeout(function () {
      if (W.state !== 'play' && W.__wantStart) { L('延迟补启'); hardStart(); }
    }, 500);
    return true;
  }

  /* 捕获阶段抢在游戏监听器之前，冒泡阶段再兜一次 */
  D.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var el = t.closest('.lbtn'); if (!el || el.id !== 'lbStart') return;
    e.preventDefault(); e.stopPropagation();
    takeStart();
  }, true);
  D.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var el = t.closest('.lbtn'); if (!el || el.id !== 'lbStart') return;
    if (W.state !== 'play') takeStart();
  }, false);
  // 触摸
  D.addEventListener('touchend', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var el = t.closest('.lbtn'); if (!el || el.id !== 'lbStart') return;
    e.preventDefault(); takeStart();
  }, { capture: true, passive: false });

  /* ---------- 6. 补齐战场切换（游戏 ACT 漏了 lbMap） ---------- */
  D.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var el = t.closest('.lbtn'); if (!el || el.id !== 'lbMap') return;
    safe(function () {
      var MAPS = (W.Arena && W.Arena.MAPS) || [];
      if (!MAPS.length) return;
      var i = ((W.CONFIG && W.CONFIG.mapIdx) || 0) % MAPS.length;
      W.CONFIG.mapIdx = i;
      try { W.Storage && W.Storage.set && W.Storage.set('mapIdx', i); } catch (e) {}
      var txt = $('mapTxt'); if (txt) txt.textContent = MAPS[i].name || ('战场' + (i + 1));
      L('战场→' + (MAPS[i].name || i));
    }, '切战场');
  }, true);


  /* ---------- 9. startGame 就绪重试：init() 未完成时的兜底 ----------
     实测：window.startGame 要等游戏 init() 跑完才挂上。
     若玩家点得太早（首屏还没初始化完），这里会等它就绪后自动补调。 */
  var waitTimer = null;
  function waitStartGame(cb) {
    if (typeof W.startGame === 'function') return cb(true);
    var n = 0;
    clearInterval(waitTimer);
    waitTimer = setInterval(function () {
      n++;
      if (typeof W.startGame === 'function') { clearInterval(waitTimer); cb(true); }
      else if (n > 40) { clearInterval(waitTimer); cb(false); }   // 最多等 8 秒
    }, 200);
  }
  var _takeStart = takeStart;
  takeStart = function () {
    if (typeof W.startGame === 'function') return _takeStart();
    L('startGame 尚未就绪，进入等待');
    waitStartGame(function (ok) {
      if (ok && W.__wantStart && W.state !== 'play') { L('startGame 已就绪，补调'); _takeStart(); }
      else if (!ok) { L('等待超时，硬启动'); hardStart(); }
    });
    // 等待期间先给玩家反馈：直接硬启动不冲突（幂等）
    hardStart();
    return true;
  };
  W.__boot2.start = function () { return takeStart(); };

  healTimer = setInterval(watchdog, 1200);
  setTimeout(watchdog, 3000);

  /* ---------- 7. 体验优化 ---------- */
  // 7.1 ESC 一键回大厅（卡住时的逃生门）
  D.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (W.state !== 'play') return;
    if (D.pointerLockElement) { try { D.exitPointerLock(); } catch (x) {} return; }
    safe(function () { W.toLobby && W.toLobby(); }, 'ESC回大厅');
  });
  // 7.2 失焦自动暂停，避免切出去被丧尸打死
  W.addEventListener('blur', function () {
    if (W.state === 'play') safe(function () { W.state = 'pause'; }, '失焦暂停');
  });
  // 7.3 新手提示：进关后首 6 秒显示操作说明
  function tip() {
    if (W.state !== 'play') { setTimeout(tip, 500); return; }
    var t = D.createElement('div');
    t.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:9999;' +
      'background:rgba(10,12,16,.88);border:1px solid rgba(200,30,40,.5);color:#e8e8e8;' +
      'padding:12px 18px;border-radius:6px;font:13px/1.9 system-ui;text-align:center;pointer-events:none;' +
      'box-shadow:0 0 24px rgba(180,20,30,.35)';
    t.innerHTML = '<b style="color:#ff5a5a">WASD</b> 移动　<b style="color:#ff5a5a">鼠标</b> 瞄准　' +
      '<b style="color:#ff5a5a">左键</b> 射击　<b style="color:#ff5a5a">R</b> 换弹　<b style="color:#ff5a5a">Shift</b> 冲刺<br>' +
      '<span style="opacity:.7">ESC 释放鼠标 / 回大厅</span>';
    D.body.appendChild(t);
    setTimeout(function () { t.style.transition = 'opacity .8s'; t.style.opacity = '0'; }, 5200);
    setTimeout(function () { try { t.remove(); } catch (e) {} }, 6200);
  }
  setTimeout(tip, 1500);

  /* ---------- 8. 诊断（控制台敲 __boot2Diag()） ---------- */
  W.__boot2Diag = function () {
    var s = {
      state: W.state,
      boot2Done: !!W.__boot2Done,
      wantStart: !!W.__wantStart,
      lobbyHidden: $('lobby') ? $('lobby').classList.contains('hidden') : null,
      hudHidden: $('hud') ? $('hud').classList.contains('hidden') : null,
      canvas: !!D.querySelector('canvas'),
      scene: !!W.GLOW_SCENE,
      startGame: typeof W.startGame,
      nextWave: typeof W.nextWave,
      arenaMaps: (W.Arena && W.Arena.MAPS && W.Arena.MAPS.length) || 0,
      enemies: (W.enemies && W.enemies.length) || 0,
      THREE: typeof W.THREE,
      err: W.__arenaErr || null,
      log: LOG.slice(-14)
    };
    console.table ? console.table(s) : console.log(s);
    console.log('完整日志:', LOG);
    return s;
  };

  L('boot2 就绪 → 控制台敲 __boot2Diag() 自查');
})(window, document);
