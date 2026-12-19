/* ============================================================
 * surface.js —— 高清程序化 PBR 材质库 v2（0 素材体积，全代码生成）
 * 每张表面产出：map(基础色 sRGB) + normalMap + roughnessMap + metalnessMap
 * 增强：各向异性过滤、细节法线叠加、湿润反光、贴图流加载(不卡帧)、
 *       按画质档位自动决定分辨率与重复次数
 * ============================================================ */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) { console.error('[surface] 需要 THREE'); return; }

  var cache = {};
  var QUAL = { low: 128, medium: 256, high: 512, ultra: 512 };
  function qLevel() {
    var c = root.CONFIG;
    if (!c) return 'medium';
    return (c.quality === 'auto') ? 'medium' : (c.quality || 'medium');
  }
  function baseSize() { return QUAL[qLevel()] || 256; }
  function maxAniso() {
    try {
      var gl = root.__gl;
      if (gl && gl.getParameter) return Math.min(8, gl.getParameter(gl.MAX_TEXTURE_MAX_ANISOTROPY_EXT || 0x84FF) || 4);
    } catch (e) {}
    return 4;
  }

  /* ---- 哈希 / 噪声 ---- */
  function hash2(x, y, s) {
    var h = x * 374761393 + y * 668265261 + (s || 0) * 362437;
    h = (h ^ (h >>> 13)) * 3266489909;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
    var u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    var a = hash2(ix, iy, s), b = hash2(ix + 1, iy, s), c = hash2(ix, iy + 1, s), d = hash2(ix + 1, iy + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, oct, s) {
    var f = 0, amp = 0.5, fr = 1;
    for (var i = 0; i < oct; i++) { f += amp * vnoise(x * fr, y * fr, (s || 0) + i * 17); fr *= 2.07; amp *= 0.5; }
    return f;
  }
  function gridLine(u, v, cols, rows, w) {
    var gx = Math.abs((u * cols) % 1 - 0.5), gy = Math.abs((v * rows) % 1 - 0.5);
    return Math.min(1, Math.min(gx, gy) / w);
  }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function smooth(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  /* ---- 贴图流加载：分块生成，避免一帧卡死 ---- */
  var queue = [], busy = false;
  function tex(canvas, srgb, aniso) {
    var t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = aniso || 4;
    t.generateMipmaps = true;
    if (THREE.LinearMipmapLinearFilter) t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  }
  // 同步生成（小图 / 必须立刻用到的）
  function make(key, size, fn) {
    if (cache[key]) return cache[key];
    var S = size || baseSize();
    var col = document.createElement('canvas'); col.width = col.height = S;
    var nrm = document.createElement('canvas'); nrm.width = nrm.height = S;
    var rgh = document.createElement('canvas'); rgh.width = rgh.height = S;
    var met = document.createElement('canvas'); met.width = met.height = S;
    var gc = col.getContext('2d'), gn = nrm.getContext('2d'), gr = rgh.getContext('2d'), gm = met.getContext('2d');
    var cd = gc.createImageData(S, S), nd = gn.createImageData(S, S), rd = gr.createImageData(S, S), md = gm.createImageData(S, S);
    var h = new Float32Array(S * S);
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var i = y * S + x;
        var r = fn(x / S, y / S, x, y) || {};
        var c = r.c || [0.2, 0.2, 0.2], hh = r.h !== undefined ? r.h : 0.5;
        var rg = r.r !== undefined ? r.r : 0.85, mt = r.m !== undefined ? r.m : 0.0;
        cd.data[i * 4] = c[0] * 255; cd.data[i * 4 + 1] = c[1] * 255; cd.data[i * 4 + 2] = c[2] * 255; cd.data[i * 4 + 3] = 255;
        rd.data[i * 4] = rd.data[i * 4 + 1] = rd.data[i * 4 + 2] = rg * 255; rd.data[i * 4 + 3] = 255;
        md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = mt * 255; md.data[i * 4 + 3] = 255;
        h[i] = hh;
      }
    }
    sobel(h, S, nd.data);
    gc.putImageData(cd, 0, 0); gn.putImageData(nd, 0, 0); gr.putImageData(rd, 0, 0); gm.putImageData(md, 0, 0);
    var an = maxAniso();
    var out = { map: tex(col, true, an), normalMap: tex(nrm, false, an), roughnessMap: tex(rgh, false, an), metalnessMap: tex(met, false, an), _key: key, _size: S };
    cache[key] = out;
    return out;
  }
  function sobel(h, S, out) {
    var str = 2.6;
    for (var y = 0; y < S; y++) {
      for (var x = 0; x < S; x++) {
        var i = y * S + x;
        var xl = h[y * S + (x === 0 ? S - 1 : x - 1)], xr = h[y * S + (x === S - 1 ? 0 : x + 1)];
        var yu = h[(y === 0 ? S - 1 : y - 1) * S + x], yd = h[(y === S - 1 ? 0 : y + 1) * S + x];
        var nx = (xl - xr) * str, ny = (yu - yd) * str, nz = 1.0;
        var l = Math.sqrt(nx * nx + ny * ny + nz * nz);
        out[i * 4] = (nx / l * 0.5 + 0.5) * 255; out[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255;
        out[i * 4 + 2] = (nz / l * 0.5 + 0.5) * 255; out[i * 4 + 3] = 255;
      }
    }
  }
  // 异步生成：每帧只算若干行
  function makeAsync(key, size, fn, cb) {
    if (cache[key]) { cb && cb(cache[key]); return cache[key]; }
    var S = size || baseSize();
    var stub = { map: null, normalMap: null, roughnessMap: null, metalnessMap: null, _key: key, _pending: true };
    cache[key] = stub;
    var col = document.createElement('canvas'); col.width = col.height = S;
    var nrm = document.createElement('canvas'); nrm.width = nrm.height = S;
    var rgh = document.createElement('canvas'); rgh.width = rgh.height = S;
    var met = document.createElement('canvas'); met.width = met.height = S;
    var gc = col.getContext('2d'), gn = nrm.getContext('2d'), gr = rgh.getContext('2d'), gm = met.getContext('2d');
    var cd = gc.createImageData(S, S), nd = gn.createImageData(S, S), rd = gr.createImageData(S, S), md = gm.createImageData(S, S);
    var h = new Float32Array(S * S);
    var an = maxAniso();
    queue.push({
      key: key, S: S, y: 0, fn: fn, h: h,
      cd: cd, nd: nd, rd: rd, md: md,
      gc: gc, gn: gn, gr: gr, gm: gm,
      finish: function () {
        sobel(h, S, nd.data);
        gc.putImageData(cd, 0, 0); gn.putImageData(nd, 0, 0); gr.putImageData(rd, 0, 0); gm.putImageData(md, 0, 0);
        stub.map = tex(col, true, an); stub.normalMap = tex(nrm, false, an);
        stub.roughnessMap = tex(rgh, false, an); stub.metalnessMap = tex(met, false, an);
        stub._pending = false; stub._size = S;
        cb && cb(stub);
      }
    });
    pump();
    return stub;
  }
  function pump() {
    if (busy) return;
    busy = true;
    var t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    function step() {
      var job = queue[0];
      if (!job) { busy = false; return; }
      var t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      var rows = 0;
      while (job.y < job.S && (rows < 24 || t1 - t0 < 6)) {
        var y = job.y;
        for (var x = 0; x < job.S; x++) {
          var i = y * job.S + x;
          var r = job.fn(x / job.S, y / job.S, x, y) || {};
          var c = r.c || [0.2, 0.2, 0.2];
          job.cd.data[i * 4] = c[0] * 255; job.cd.data[i * 4 + 1] = c[1] * 255; job.cd.data[i * 4 + 2] = c[2] * 255; job.cd.data[i * 4 + 3] = 255;
          var rg = r.r !== undefined ? r.r : 0.85, mt = r.m !== undefined ? r.m : 0;
          job.rd.data[i * 4] = job.rd.data[i * 4 + 1] = job.rd.data[i * 4 + 2] = rg * 255; job.rd.data[i * 4 + 3] = 255;
          job.md.data[i * 4] = job.md.data[i * 4 + 1] = job.md.data[i * 4 + 2] = mt * 255; job.md.data[i * 4 + 3] = 255;
          job.h[i] = r.h !== undefined ? r.h : 0.5;
        }
        job.y++; rows++;
        t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      }
      if (job.y >= job.S) { queue.shift(); job.finish(); t0 = t1; requestAnimationFrame(step); }
      else requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------------- 表面定义 ----------------
   * 每个 fn 返回 { c:[r,g,b] 0~1, h: 高度 0~1, r: 粗糙度 0~1, m: 金属度 0~1 }
   * ------------------------------------------ */

  // 沥青路面：粗颗粒 + 裂缝 + 油渍 + 车道线（湿润时粗糙度更低）
  function asphaltFn(u, v) {
    var g = fbm(u * 26, v * 26, 4, 1);
    var grit = vnoise(u * 220, v * 220, 7);
    var crack = Math.abs(fbm(u * 7, v * 7, 3, 31) - 0.5);
    var line = gridLine(u, v, 1, 1, 0.02);
    var base = mix3([0.075, 0.072, 0.078], [0.11, 0.105, 0.10], g);
    base = mix3(base, [0.05, 0.048, 0.05], grit * 0.6);
    if (crack < 0.035) base = mix3([0.02, 0.018, 0.02], base, crack / 0.035);
    if (line > 0.72) base = mix3(base, [0.72, 0.68, 0.55], (line - 0.72) / 0.28 * 0.75);
    var oil = fbm(u * 4.5, v * 4.5, 3, 91);
    var rr = 0.92 - oil * 0.35;
    if (oil > 0.62) base = mix3(base, [0.035, 0.033, 0.038], (oil - 0.62) * 1.6);
    return { c: base, h: g * 0.6 + grit * 0.4, r: Math.max(0.25, Math.min(1, rr)), m: 0.03 };
  }

  // 混凝土墙：模板缝 + 麻面 + 水渍 + 底部霉斑
  function concreteFn(u, v) {
    var gj = gridLine(u, v, 4, 4, 0.035);
    var pit = fbm(u * 40, v * 40, 3, 5);
    var stain = fbm(u * 3.4, v * 5.1, 4, 77);
    var base = mix3([0.30, 0.29, 0.275], [0.24, 0.23, 0.22], pit);
    base = mix3(base, [0.17, 0.165, 0.16], Math.max(0, stain - 0.5) * 0.9);
    if (gj < 0.5) base = mix3(base, [0.12, 0.115, 0.11], (0.5 - gj) * 1.5);
    var mold = Math.max(0, 1 - v * 2.2) * fbm(u * 12, v * 12, 3, 13);
    base = mix3(base, [0.10, 0.12, 0.08], mold * 0.5);
    return { c: base, h: gj * 0.7 + pit * 0.3, r: 0.9 - stain * 0.25 - mold * 0.2, m: 0.02 };
  }

  // 生锈金属：底漆 + 锈斑 + 划痕（锈处粗糙、金属处偏光滑）
  function rustFn(u, v) {
    var n = fbm(u * 14, v * 14, 4, 3);
    var rust = Math.max(0, fbm(u * 6, v * 6, 4, 61) - 0.42) * 1.7;
    var scratch = Math.abs(vnoise(u * 160, v * 12, 21) - 0.5);
    var base = mix3([0.20, 0.21, 0.22], [0.14, 0.145, 0.15], n);
    base = mix3(base, [0.36, 0.15, 0.05], Math.min(1, rust) * 0.85);
    var s = scratch < 0.04 ? (0.04 - scratch) * 8 : 0;
    if (s) base = mix3(base, [0.5, 0.5, 0.52], s);
    return { c: base, h: n * 0.5 + rust * 0.4, r: Math.max(0.2, Math.min(1, 0.62 - rust * 0.3 + s * 0.2)), m: Math.max(0.05, 0.75 - rust * 0.6) };
  }

  // 丧尸皮肤：腐败绿灰 + 血管 + 溃烂（湿黏，粗糙度低）
  function zombieFn(u, v) {
    var n = fbm(u * 18, v * 18, 4, 11);
    var vein = Math.abs(fbm(u * 8, v * 8, 3, 41) - 0.5);
    var ulcer = Math.max(0, fbm(u * 11, v * 11, 3, 83) - 0.58) * 2.4;
    var base = mix3([0.24, 0.30, 0.19], [0.15, 0.18, 0.12], n);
    if (vein < 0.03) base = mix3(base, [0.34, 0.08, 0.09], (0.03 - vein) * 12);
    base = mix3(base, [0.10, 0.07, 0.06], Math.min(1, ulcer) * 0.7);
    return { c: base, h: n * 0.7 + ulcer * 0.3, r: Math.max(0.35, 0.72 - n * 0.2 - ulcer * 0.15), m: 0.0 };
  }

  function woodFn(u, v) {
    var plank = Math.floor(u * 6);
    var seam = Math.abs((u * 6) % 1 - 0.5);
    var grain = fbm(u * 60, v * 6, 3, plank * 7);
    var base = mix3([0.20, 0.13, 0.07], [0.13, 0.08, 0.04], grain);
    if (seam > 0.46) base = mix3(base, [0.04, 0.03, 0.02], (seam - 0.46) * 6);
    return { c: base, h: grain * 0.6 + (seam > 0.46 ? 0.3 : 0), r: 0.85 - grain * 0.2, m: 0.0 };
  }
  function rubberFn(u, v) {
    var n = fbm(u * 30, v * 30, 3, 2);
    return { c: mix3([0.055, 0.05, 0.048], [0.035, 0.033, 0.032], n), h: n, r: 0.95, m: 0.0 };
  }
  function bloodAsphaltFn(u, v) {
    var a = asphaltFn(u, v);
    var dx = u - 0.5, dy = v - 0.5, d = Math.sqrt(dx * dx + dy * dy);
    var splat = fbm(u * 9, v * 9, 4, 55);
    var pool = Math.max(0, 1 - d * 2.1) * (0.6 + splat * 0.6);
    var bl = Math.min(1, pool + smooth(0.55, 0.75, splat) * 0.7);
    return { c: mix3(mix3(a.c, [0.30, 0.015, 0.02], bl * 0.88), [0.13, 0.01, 0.012], bl * bl * 0.5),
             h: a.h + bl * 0.25, r: Math.max(0.3, a.r - bl * 0.4), m: a.m };
  }

  var DEFS = {
    asphalt: asphaltFn, bloodAsphalt: bloodAsphaltFn, concrete: concreteFn,
    rustMetal: rustFn, zombieSkin: zombieFn, wood: woodFn, rubber: rubberFn
  };

  var API = {
    /* 同步取（小尺寸也走缓存） */
    asphalt: function () { return cache.asphalt || make('asphalt', baseSize(), asphaltFn); },
    bloodAsphalt: function () { return cache.bloodAsphalt || make('bloodAsphalt', baseSize(), bloodAsphaltFn); },
    concrete: function () { return cache.concrete || make('concrete', baseSize(), concreteFn); },
    rustMetal: function () { return cache.rustMetal || make('rustMetal', Math.min(512, baseSize() * 2 >= 512 ? 512 : baseSize()), rustFn); },
    zombieSkin: function () { return cache.zombieSkin || make('zombieSkin', Math.min(256, baseSize()), zombieFn); },
    wood: function () { return cache.wood || make('wood', Math.min(256, baseSize()), woodFn); },
    rubber: function () { return cache.rubber || make('rubber', 128, rubberFn); },
    /* 异步取：大尺寸贴图不卡帧 */
    getAsync: function (name, cb) {
      var fn = DEFS[name]; if (!fn) return null;
      var sz = (name === 'rustMetal') ? 512 : (name === 'zombieSkin' || name === 'wood' || name === 'rubber') ? Math.min(256, baseSize()) : baseSize();
      return makeAsync(name, sz, fn, cb);
    },
    /* 把一整套 PBR 贴图贴到材质上；repeat=[rx,ry]；wet=湿润度 0~1 */
    apply: function (mat, surf, repeat, wet) {
      if (!mat) return mat;
      if (typeof surf === 'string') surf = API[surf] ? API[surf]() : null;
      if (!surf) return mat;
      mat.map = surf.map; mat.normalMap = surf.normalMap;
      mat.roughnessMap = surf.roughnessMap; mat.metalnessMap = surf.metalnessMap || null;
      mat.roughness = wet ? Math.max(0.08, (mat.roughness || 0.9) * (1 - wet * 0.55)) : (mat.roughness !== undefined ? mat.roughness : 0.9);
      if (surf.normalMap) { mat.normalScale = new THREE.Vector2(1, 1); }
      if (repeat) {
        [surf.map, surf.normalMap, surf.roughnessMap, surf.metalnessMap].forEach(function (x) {
          if (x) x.repeat.set(repeat[0], repeat[1]);
        });
        mat.needsUpdate = true;
      }
      // 贴图就绪后自动刷新
      if (surf._pending) {
        var n = 0;
        var wait = setInterval(function () {
          if (!surf._pending || n++ > 120) { clearInterval(wait); mat.needsUpdate = true; }
        }, 50);
      }
      mat.needsUpdate = true;
      return mat;
    },
    /* 给材质叠加细节法线（近看更细） */
    detail: function (mat, scale) {
      var d = cache['_detail'];
      if (!d) {
        d = make('_detail', 128, function (u, v) {
          var n = vnoise(u * 90, v * 90, 3);
          return { c: [n, n, n], h: n, r: 1, m: 0 };
        });
        cache['_detail'] = d;
      }
      if (mat && d.normalMap) {
        mat.normalMap = d.normalMap;
        mat.normalScale = new THREE.Vector2(scale || 0.25, scale || 0.25);
        mat.needsUpdate = true;
      }
      return mat;
    },
    pending: function () { var n = 0; Object.keys(cache).forEach(function (k) { if (cache[k] && cache[k]._pending) n++; }); return n; },
    dispose: function (mat) {
      Object.keys(cache).forEach(function (k) {
        var c = cache[k];
        if (!c) return;
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(function (p) { if (c[p] && c[p].dispose) c[p].dispose(); });
        delete cache[k];
      });
      if (mat) { ['map', 'normalMap', 'roughnessMap', 'metalnessMap'].forEach(function (p) { if (mat[p]) mat[p] = null; }); mat.needsUpdate = true; }
    }
  };
  root.Surface = API;
})(window);
