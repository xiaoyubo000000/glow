/* ============================================================
 * input.js —— 统一输入：键鼠 + 触屏摇杆 + 陀螺仪视角
 * 对外：Input.move{x,y} 归一化移动；Input.look{dx,dy} 本帧视角增量
 *       Input.down('fire')/('reload')... 动作映射
 * ============================================================ */
(function (root) {
  'use strict';
  var M = root.M;

  var keys = {};
  var acts = {};           // 动作名 -> 按下数
  var look = { x: 0, y: 0 };
  var move = { x: 0, y: 0 };
  var stickOn = false, stickCX = 0, stickCY = 0, stickId = null;
  var lookT = {};          // 触屏视角
  var sens = 1, gyroOn = false, gyroZero = null;
  var pointerLocked = false;

  var KEYMAP = {
    w: 'fwd', s: 'back', a: 'left', d: 'right',
    ' ': 'jump', shift: 'sprint', control: 'crouch', c: 'crouch',
    r: 'reload', q: 'dash', e: 'ads', f: 'use', k: 'inspect',
    '1': 'w1', '2': 'w2', '3': 'w3', '4': 'w4', '5': 'w5'
  };

  function setAct(n, v) { acts[n] = v; }
  function down(n) { return !!acts[n]; }

  function init() {
    /* ---- 键盘 ---- */
    addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      keys[k] = true;
      var a = KEYMAP[k]; if (a) setAct(a, true);
      if (k === 'tab') e.preventDefault();
    });
    addEventListener('keyup', function (e) {
      var k = (e.key || '').toLowerCase();
      keys[k] = false;
      var a = KEYMAP[k]; if (a) setAct(a, false);
    });
    addEventListener('blur', function () { keys = {}; acts = {}; move.x = move.y = 0; stickOn = false; });

    /* ---- 鼠标视角（指针锁定） ---- */
    var canvas = document.getElementById('c');
    if (canvas) {
      canvas.addEventListener('click', function () {
        if (!root.isTouch && !pointerLocked && canvas.requestPointerLock) canvas.requestPointerLock();
      });
      mousemove = function (e) {
        if (pointerLocked) { look.x += e.movementX || 0; look.y += e.movementY || 0; }
      };
      document.addEventListener('mousemove', mousemove);
      document.addEventListener('pointerlockchange', function () {
        pointerLocked = document.pointerLockElement === canvas;
      });
      document.addEventListener('mousedown', function (e) { if (pointerLocked) setAct(e.button === 2 ? 'ads' : 'fire', true); });
      document.addEventListener('mouseup', function (e) { if (pointerLocked) setAct(e.button === 2 ? 'ads' : 'fire', false); });
      document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }

    /* ---- 触屏 ---- */
    var lookEl = document.getElementById('look');
    var stickEl = document.getElementById('stick'), knob = document.getElementById('knob');
    if (stickEl && knob) {
      stickEl.addEventListener('touchstart', function (e) {
        e.preventDefault(); e.stopPropagation();
        var t = e.changedTouches[0], r = stickEl.getBoundingClientRect();
        stickCX = r.left + r.width / 2; stickCY = r.top + r.height / 2;
        stickOn = true; stickId = t.identifier; moveKnob(t.clientX, t.clientY, knob);
      }, { passive: false });
      stickEl.addEventListener('touchmove', function (e) {
        e.preventDefault(); e.stopPropagation();
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.identifier === stickId) moveKnob(t.clientX, t.clientY, knob);
        }
      }, { passive: false });
      function stickEnd(e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === stickId) { stickOn = false; stickId = null; move.x = move.y = 0; knob.style.left = '40px'; knob.style.bottom = '40px'; }
        }
      }
      stickEl.addEventListener('touchend', stickEnd); stickEl.addEventListener('touchcancel', stickEnd);
    }

    if (lookEl) {
      lookEl.addEventListener('touchstart', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.clientX < innerWidth * 0.42 && t.clientY > innerHeight * 0.4) continue;   // 摇杆区
          lookT[t.identifier] = { x: t.clientX, y: t.clientY };
        }
      }, { passive: true });
      lookEl.addEventListener('touchmove', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i], tr = lookT[t.identifier];
          if (!tr) continue;
          look.x += (t.clientX - tr.x) * sens; look.y += (t.clientY - tr.y) * sens;
          tr.x = t.clientX; tr.y = t.clientY;
        }
      }, { passive: true });
      function lEnd(e) { for (var i = 0; i < e.changedTouches.length; i++) delete lookT[e.changedTouches[i].identifier]; }
      lookEl.addEventListener('touchend', lEnd); lookEl.addEventListener('touchcancel', lEnd);
    }

    /* ---- 按钮绑定 ---- */
    function bindBtn(id, name) {
      var el = document.getElementById(id); if (!el) return;
      el.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); setAct(name, true); }, { passive: false });
      el.addEventListener('touchend', function (e) { e.preventDefault(); e.stopPropagation(); setAct(name, false); }, { passive: false });
      el.addEventListener('touchcancel', function () { setAct(name, false); });
      el.addEventListener('mousedown', function (e) { e.preventDefault(); setAct(name, true); });
      el.addEventListener('mouseup', function () { setAct(name, false); });
    }
    bindBtn('fireBtn', 'fire'); bindBtn('reloadBtn', 'reload'); bindBtn('jumpBtn', 'jump');
    bindBtn('crouchBtn', 'crouchToggle'); bindBtn('grenadeBtn', 'grenade'); bindBtn('skillBtn', 'dash');
    bindBtn('adsBtn', 'adsToggle');

    /* ---- 陀螺仪 ---- */
    if (typeof DeviceOrientationEvent !== 'undefined') {
      root.addEventListener('deviceorientation', function (e) {
        if (!gyroOn || e.beta == null) return;
        var b = e.beta, g = e.gamma;
        if (!gyroZero) gyroZero = { b: b, g: g };
        look.x += (g - gyroZero.g) * 0.006 * sens;
        look.y += (b - gyroZero.b) * 0.004 * sens;
        gyroZero.b = b; gyroZero.g = g;
      });
    }
  }

  function moveKnob(cx, cy, knob) {
    var dx = cx - stickCX, dy = cy - stickCY, d = Math.min(38, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
    move.x = Math.cos(a) * d / 38; move.y = Math.sin(a) * d / 38;
    knob.style.left = (40 + Math.cos(a) * d) + 'px';
    knob.style.bottom = (40 - Math.sin(a) * d) + 'px';
  }

  function setSens(s) { sens = s || 1; }
  function setGyro(on) { gyroOn = !!on; gyroZero = null; }
  function requestGyro() {
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      return DeviceOrientationEvent.requestPermission().then(function (r) { gyroOn = (r === 'granted'); return gyroOn; });
    }
    gyroOn = true; return Promise.resolve(true);
  }

  /* 每帧末清增量 */
  function endFrame() { look.x = look.y = 0; }

  function updateMove() {
    var fx = 0, fz = 0;
    if (down('fwd')) fz += 1; if (down('back')) fz -= 1;
    if (down('left')) fx -= 1; if (down('right')) fx += 1;
    fx += move.x; fz += -move.y;
    var len = Math.hypot(fx, fz);
    if (len > 1) { fx /= len; fz /= len; }
    return { fx: fx, fz: fz, len: Math.min(1, len) };
  }

  var mousemove = null;
  root.Input = {
    init: init, down: down, updateMove: updateMove, endFrame: endFrame,
    getLook: function () { return look; },
    setSens: setSens, setGyro: setGyro, requestGyro: requestGyro,
    isPointerLocked: function () { return pointerLocked; },
    exitPointerLock: function () { if (document.exitPointerLock) document.exitPointerLock(); }
  };
})(window);
