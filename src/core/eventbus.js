/* eventbus.js —— 模块间解耦通信 */
(function (root) {
  'use strict';
  var map = {};
  var Bus = {
    on: function (k, fn) { (map[k] = map[k] || []).push(fn); return fn; },
    off: function (k, fn) {
      var a = map[k]; if (!a) return;
      var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
    },
    emit: function (k, p) {
      var a = map[k]; if (!a) return;
      for (var i = 0; i < a.length; i++) { try { a[i](p); } catch (e) { console.error('[bus]' + k, e); } }
    },
    clear: function () { map = {}; }
  };
  root.Bus = Bus;
})(window);
