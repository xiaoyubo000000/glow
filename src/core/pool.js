/* ============================================================
 * pool.js —— 渲染资源池 / 一次性资源回收
 * 问题背景：
 *   原代码在开火、爆炸、面板显示时频繁 new Mesh/Geometry/Material，
 *   且 scene.remove 后从不 dispose → 显存持续上涨 + GC 卡顿。
 * 提供：
 *   Geo      几何体单例缓存（同参数只建一份）
 *   Mat      材质单例缓存（同颜色只建一份）
 *   Pool     网格对象池（子弹/特效复用）
 *   disposeTree  递归释放一棵子树上的几何体与材质
 *   track    登记需要随对局清理的一次性资源
 * ============================================================ */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) { console.error('[pool] 需要 THREE'); return; }

  /* ---------- 几何体单例 ---------- */
  var geoCache = {};
  var Geo = {
    sphere: function (r, w, h) {
      var k = 's' + r + '_' + w + '_' + h;
      return geoCache[k] || (geoCache[k] = new THREE.SphereGeometry(r, w, h));
    },
    box: function (w, h, d) {
      var k = 'b' + w + '_' + h + '_' + d;
      return geoCache[k] || (geoCache[k] = new THREE.BoxGeometry(w, h, d));
    },
    plane: function (w, h) {
      var k = 'p' + w + '_' + h;
      return geoCache[k] || (geoCache[k] = new THREE.PlaneGeometry(w, h));
    },
    oct: function (r) {
      var k = 'o' + r;
      return geoCache[k] || (geoCache[k] = new THREE.OctahedronGeometry(r));
    },
    stats: function () { return Object.keys(geoCache).length; }
  };

  /* ---------- 材质单例（按颜色/透明度区分） ---------- */
  var matCache = {};
  var Mat = {
    basic: function (color) {
      var k = 'mb' + color;
      return matCache[k] || (matCache[k] = new THREE.MeshBasicMaterial({ color: color }));
    },
    basicTrans: function (color, op) {
      var k = 'mbt' + color + '_' + op;
      return matCache[k] || (matCache[k] = new THREE.MeshBasicMaterial({
        color: color, transparent: true, opacity: op, depthWrite: false
      }));
    },
    lambert: function (color) {
      var k = 'ml' + color;
      return matCache[k] || (matCache[k] = new THREE.MeshLambertMaterial({ color: color }));
    },
    standard: function (color, rough, metal) {
      var k = 'ms' + color + '_' + rough + '_' + metal;
      return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({
        color: color, roughness: rough == null ? 0.9 : rough, metalness: metal == null ? 0.1 : metal
      }));
    },
    stats: function () { return Object.keys(matCache).length; }
  };

  /* ---------- 网格对象池 ---------- */
  function Pool(factory, size) {
    this.factory = factory;
    this.free = [];
    this.size = size || 0;
    for (var i = 0; i < this.size; i++) this.free.push(this.factory());
  }
  Pool.prototype.get = function () {
    var o = this.free.length ? this.free.pop() : this.factory();
    o.visible = true;
    return o;
  };
  Pool.prototype.put = function (o) {
    if (!o) return;
    o.visible = false;
    if (o.parent) o.parent.remove(o);
    this.free.push(o);
  };
  Pool.prototype.prewarm = function (n) {
    for (var i = 0; i < n; i++) this.free.push(this.factory());
  };

  /* ---------- 递归释放 ---------- */
  function disposeTree(root3d) {
    if (!root3d) return;
    root3d.traverse(function (o) {
      if (o.geometry && !o.geometry.__shared) { /* 共享几何体不释放 */ }
      if (o.material) {
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (m) {
          // 单例材质由 Mat 缓存统一管理，这里不 dispose
          if (m && m.__owned) { m.dispose && m.dispose(); }
        });
      }
    });
  }

  /* ---------- 一次性资源登记（对局结束时统一清） ---------- */
  var tracked = [];
  var Pool2 = {
    Geo: Geo, Mat: Mat, Pool: Pool, disposeTree: disposeTree,
    /* 建一个“自己拥有”的材质，会被统一回收 */
    ownMat: function (m) { m.__owned = true; tracked.push(m); return m; },
    ownGeo: function (g) { g.__owned = true; tracked.push(g); return g; },
    /* 安全移除：从父节点摘掉，若是自有资源则释放 */
    remove: function (obj) {
      if (!obj) return;
      if (obj.parent) obj.parent.remove(obj);
      disposeTree(obj);
    },
    /* 对局结束：释放全部自有资源，防止跨局显存泄漏 */
    flush: function () {
      for (var i = 0; i < tracked.length; i++) {
        var t = tracked[i];
        if (t && t.dispose) { try { t.dispose(); } catch (e) {} }
      }
      tracked.length = 0;
    },
    stats: function () { return { geo: Geo.stats(), mat: Mat.stats(), tracked: tracked.length }; }
  };

  root.RPool = Pool2;
})(window);
