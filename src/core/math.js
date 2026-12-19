/* math.js —— 数学与工具 */
(function (root) {
  'use strict';
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rint(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  // 帧率无关的指数平滑
  function damp(a, b, lambda, dt) { return lerp(a, b, 1 - Math.exp(-lambda * (dt || 0.016))); }
  function angLerp(a, b, t) {
    var d = ((b - a) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
    return a + d * t;
  }
  function dist2(x1, z1, x2, z2) { return Math.hypot(x1 - x2, z1 - z2); }
  function now() { return (root.performance || Date).now(); }
  root.M = { clamp: clamp, lerp: lerp, rnd: rnd, rint: rint, pick: pick, smooth: smooth, damp: damp, angLerp: angLerp, dist2: dist2, now: now };
  root.clamp = clamp; root.rnd = rnd; root.rint = rint; root.pick = pick;
})(window);
