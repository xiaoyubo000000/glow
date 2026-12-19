/* ============================================================
 * pipeline.js —— 画质管线（血月末日电影级）
 * 依赖：THREE r128（全局）
 * 提供：
 *   Quality     画质档位与自适应分辨率
 *   PostFX      后处理链（泛光/SSAO近似/景深近似/色差/颗粒/暗角/调色）
 *   BloodMoon   血月光照与体积雾
 * ============================================================ */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  if (!THREE) { console.error('[pipeline] 需要 THREE'); return; }

  /* ---------------- 画质档位 ---------------- */
  var PRESETS = {
    low:    { pixelRatio: 0.75, shadow: false, shadowSize: 0,    bloom: false, ssao: false, dof: false, ca: false, grain: 0.15, vignette: 0.35, fog: true,  lights: 2, viewDist: 90  },
    medium: { pixelRatio: 1.0,  shadow: true,  shadowSize: 1024, bloom: true,  ssao: false, dof: false, ca: true,  grain: 0.25, vignette: 0.45, fog: true,  lights: 3, viewDist: 130 },
    high:   { pixelRatio: 1.25, shadow: true,  shadowSize: 2048, bloom: true,  ssao: true,  dof: true,  ca: true,  grain: 0.3,  vignette: 0.5,  fog: true,  lights: 5, viewDist: 180 },
    ultra:  { pixelRatio: 1.5,  shadow: true,  shadowSize: 2048, bloom: true,  ssao: true,  dof: true,  ca: true,  grain: 0.35, vignette: 0.55, fog: true,  lights: 6, viewDist: 240 }
  };

  var Quality = {
    presets: PRESETS,
    level: 'high',
    cfg: PRESETS.high,
    scale: 1.0,          // 动态分辨率系数
    targetFPS: 50,
    autoFX: true,       // 低端机达不到 55，会把清晰度一路压到下限却换不来帧率
    minScale: 0.75,      // 清晰度下限：宁可关特效，也别把画面糊掉
    fxLevel: 0,          // 当前被降级关掉的特效层数（0=全开）
    _frames: 0, _acc: 0, _fps: 60, _cool: 0,
    _budget: 0,          // 实测单帧 JS 时间(ms)的指数均值，用来判断是不是特效太贵

    detect: function () {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('webgl2');
      var core = 0, mem = 0;
      if (gl) {
        var dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          var r = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
          if (/adreno/i.test(r)) core = r.match(/adreno\(tm\)\s*(\d+)/i) ? parseInt(RegExp.$1, 10) : 0;
          else if (/mali/i.test(r)) core = 0;
          else if (/apple/i.test(r)) core = 900;
          else if (/powervr/i.test(r)) core = 100;
        }
      }
      var pixels = (root.screen.width * root.screen.height * (root.devicePixelRatio || 1));
      var ua = navigator.userAgent;
      var mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      var ram = navigator.deviceMemory || 0;

      if (!mobile) return 'ultra';
      if (core >= 600 || (core === 900 && ram >= 4)) return 'high';
      if (core >= 300 && core < 600) return 'medium';
      if (pixels > 2600000 && ram && ram <= 3) return 'low';
      return 'medium';
    },

    set: function (lv) {
      if (!PRESETS[lv]) lv = 'medium';
      this.level = lv;
      this.cfg = PRESETS[lv];
      this.scale = 1.0;
      return this.cfg;
    },

    /* 自适应：先关特效，再降清晰度。
       旧策略一掉帧就压清晰度，结果清晰度掉到 0.6 帧率还是只有 20 多，白糊。 */
    tick: function (dt, ms) {
      this._frames++; this._acc += dt;
      if (typeof ms === 'number') {
        this._budget = this._budget ? this._budget * 0.9 + ms * 0.1 : ms;
      }
      if (this._acc >= 0.5) {
        this._fps = this._frames / this._acc;
        this._frames = 0; this._acc = 0;
        if (this._cool > 0) { this._cool--; return this.scale; }
        var low = this._fps < this.targetFPS - 6;
        var high = this._fps > this.targetFPS + 10;
        if (low) {
          // 单帧 JS 太贵 -> 多半是后处理，先砍特效
          if (this._budget > 12 && this.fxLevel < 3 && window.PostFX && window.PostFX.trim) {
            this.fxLevel++; window.PostFX.trim(this.fxLevel); this._cool = 2;
          } else if (this.scale > this.minScale) {
            this.scale = Math.max(this.minScale, this.scale - 0.1); this._cool = 2;
          } else if (this.fxLevel < 3 && window.PostFX && window.PostFX.trim) {
            this.fxLevel++; window.PostFX.trim(this.fxLevel); this._cool = 2;
          }
        } else if (high) {
          if (this.scale < 1.0) { this.scale = Math.min(1.0, this.scale + 0.05); this._cool = 4; }
          else if (this.fxLevel > 0 && this._fps > this.targetFPS + 25) {
            this.fxLevel--; window.PostFX && window.PostFX.trim(this.fxLevel); this._cool = 4;
          }
        }
      }
      return this.scale;
    },
    fps: function () { return Math.round(this._fps); }
  };

  /* ---------------- 着色器片段 ---------------- */
  var VERT = [
    'varying vec2 vUv;',
    'void main(){ vUv=uv; gl_Position=vec4(position,1.0); }'
  ].join('\n');

  // 泛光：亮度阈值提取 + 9 抽头高斯（横/竖两趟）
  var F_BRIGHT = [
    'varying vec2 vUv; uniform sampler2D tDiff; uniform float thr; uniform float soft;',
    'void main(){',
    '  vec4 c=texture2D(tDiff,vUv);',
    '  float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722));',
    '  float k=max(0.0,l-thr);',
    '  k=k/(max(l,0.0001))*smoothstep(0.0,soft,l);',
    '  gl_FragColor=vec4(c.rgb*k,1.0);',
    '}'
  ].join('\n');

  var F_BLUR = [
    'varying vec2 vUv; uniform sampler2D tDiff; uniform vec2 dir;',
    'void main(){',
    '  vec2 o=dir;',
    '  vec3 s=texture2D(tDiff,vUv).rgb*0.2270270270;',
    '  s+=texture2D(tDiff,vUv+o*1.3846153846).rgb*0.3162162162;',
    '  s+=texture2D(tDiff,vUv-o*1.3846153846).rgb*0.3162162162;',
    '  s+=texture2D(tDiff,vUv+o*3.2307692308).rgb*0.0702702703;',
    '  s+=texture2D(tDiff,vUv-o*3.2307692308).rgb*0.0702702703;',
    '  gl_FragColor=vec4(s,1.0);',
    '}'
  ].join('\n');

  // SSAO 近似：深度对比（无 normal buffer，用 depth 边缘近似，便宜）
  var F_SSAO = [
    'varying vec2 vUv; uniform sampler2D tDiff; uniform sampler2D tDepth;',
    'uniform vec2 res; uniform float radius; uniform float strength;',
    'float rd(vec2 uv){ return texture2D(tDepth,uv).x; }',
    'void main(){',
    '  float d=rd(vUv); vec3 base=texture2D(tDiff,vUv).rgb;',
    '  if(d>=0.9999){ gl_FragColor=vec4(base,1.0); return; }',
    '  float occ=0.0; vec2 px=1.0/res;',
    '  for(int i=0;i<8;i++){',
    '    float a=float(i)*0.7853981633;',
    '    vec2 off=vec2(cos(a),sin(a))*px*radius;',
    '    float s=rd(vUv+off);',
    '    occ+=max(0.0,(s-d))*step(0.0005,abs(s-d));',
    '  }',
    '  occ=clamp(occ/8.0*strength,0.0,0.75);',
    '  gl_FragColor=vec4(base*(1.0-occ),1.0);',
    '}'
  ].join('\n');

  // 合成：泛光叠加 + 景深近似 + 色差 + 颗粒 + 暗角 + 血月调色 + ACES
  var F_COMP = [
    'varying vec2 vUv;',
    'uniform sampler2D tDiff; uniform sampler2D tBloom; uniform sampler2D tDepth;',
    'uniform float bloomI, caAmt, grainAmt, vigAmt, dofAmt, dofFar, tmExp, sat, contrast;',
    'uniform vec2 res; uniform float time; uniform vec3 tint;',
    'float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
    'vec3 aces(vec3 x){',
    '  return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0);',
    '}',
    'void main(){',
    '  vec2 uv=vUv; vec2 px=1.0/res;',
    // 镜头色差：越靠边偏移越大
    '  vec2 d=uv-0.5; float r2=dot(d,d);',
    '  float ca=caAmt*(0.35+r2*2.2);',
    '  vec3 col;',
    '  col.r=texture2D(tDiff,uv+d*ca).r;',
    '  col.g=texture2D(tDiff,uv).g;',
    '  col.b=texture2D(tDiff,uv-d*ca).b;',
    // 景深近似：远处按深度模糊
    '  if(dofAmt>0.001){',
    '    float z=texture2D(tDepth,uv).x;',
    '    float f=smoothstep(dofFar,1.0,z)*dofAmt;',
    '    if(f>0.01){',
    '      vec3 b=vec3(0.0);',
    '      for(int i=0;i<4;i++){',
    '        vec2 o=vec2(cos(float(i)*1.5708),sin(float(i)*1.5708))*px*3.0*f;',
    '        b+=texture2D(tDiff,uv+o).rgb;',
    '      }',
    '      col=mix(col,b*0.25,f);',
    '    }',
    '  }',
    // 泛光叠加
    '  col+=texture2D(tBloom,uv).rgb*bloomI;',
    // 曝光 + ACES 电影调色
    '  col*=tmExp;',
    '  col=aces(col);',
    // 血月色调 + 饱和度 + 对比
    '  float l=dot(col,vec3(0.2126,0.7152,0.0722));',
    '  col=mix(vec3(l),col,sat);',
    '  col=mix(vec3(0.5),col,contrast);',
    '  col*=mix(vec3(1.0),tint,0.35);',
    // 暗角
    '  col*=1.0-vigAmt*r2*1.6;',
    // 胶片颗粒
    '  col+=(hash(uv*res+time)-0.5)*grainAmt;',
    '  gl_FragColor=vec4(max(col,0.0),1.0);',
    '}'
  ].join('\n');

  // 廉价合成：只做 ACES 色调映射 + 血月调色 + 暗角 + 颗粒（一趟，无深度无泛光）
  var F_CHEAP = [
    'varying vec2 vUv; uniform sampler2D tDiff;',
    'uniform float tmExp, sat, contrast, vigAmt, grainAmt; uniform vec2 res; uniform float time; uniform vec3 tint;',
    'float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
    'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }',
    'void main(){',
    '  vec3 col=texture2D(tDiff,vUv).rgb*tmExp;',
    '  col=aces(col);',
    '  float l=dot(col,vec3(0.2126,0.7152,0.0722));',
    '  col=mix(vec3(l),col,sat); col=mix(vec3(0.5),col,contrast);',
    '  col*=mix(vec3(1.0),tint,0.35);',
    '  vec2 d=vUv-0.5; col*=1.0-vigAmt*dot(d,d)*1.6;',
    '  col+=(hash(vUv*res+time)-0.5)*grainAmt;',
    '  gl_FragColor=vec4(max(col,0.0),1.0);',
    '}'
  ].join('\n');

  function mkRT(w, h, opt) {
    var o = Object.assign({ minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat }, opt || {});
    var rt = new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), o);
    return rt;
  }

  /* ---------------- PostFX ---------------- */
  function PostFX(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = true;
    this.cfg = Quality.cfg;
    this.time = 0;
    this._build();
  }

  PostFX.prototype._build = function () {
    var size = this.renderer.getSize(new THREE.Vector2());
    this.w = Math.max(2, size.x | 0); this.h = Math.max(2, size.y | 0);
    var depthOpt = { depthBuffer: true, stencilBuffer: false };
    this.rtScene = mkRT(this.w, this.h, depthOpt);
    this.rtScene.depthTexture = new THREE.DepthTexture(this.w, this.h);
    this.rtScene.depthTexture.type = THREE.UnsignedShortType;
    var bw = Math.max(2, (this.w / 2) | 0), bh = Math.max(2, (this.h / 2) | 0);
    this.rtA = mkRT(bw, bh, { depthBuffer: false });
    this.rtB = mkRT(bw, bh, { depthBuffer: false });
    this.rtSsao = mkRT(this.w, this.h, { depthBuffer: false });

    var self = this;
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.geo = new THREE.PlaneBufferGeometry(2, 2);
    function m(frag, uniforms) { return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: uniforms, depthTest: false, depthWrite: false }); }
    this.mBright = m(F_BRIGHT, { tDiff: { value: null }, thr: { value: 0.62 }, soft: { value: 0.25 } });
    this.mBlur = m(F_BLUR, { tDiff: { value: null }, dir: { value: new THREE.Vector2() } });
    this.mSsao = m(F_SSAO, { tDiff: { value: null }, tDepth: { value: null }, res: { value: new THREE.Vector2(this.w, this.h) }, radius: { value: 2.2 }, strength: { value: 1.15 } });
    this.mComp = m(F_COMP, {
      tDiff: { value: null }, tBloom: { value: null }, tDepth: { value: null },
      bloomI: { value: 0.85 }, caAmt: { value: 0.0035 }, grainAmt: { value: 0.3 },
      vigAmt: { value: 0.5 }, dofAmt: { value: 0.75 }, dofFar: { value: 0.86 },
      tmExp: { value: 1.15 }, sat: { value: 1.12 }, contrast: { value: 1.06 },
      res: { value: new THREE.Vector2(this.w, this.h) }, time: { value: 0 },
      tint: { value: new THREE.Color(0xffd9d0) }
    });
    this.mCheap = m(F_CHEAP, { tDiff:{value:null}, tmExp:{value:1.15}, sat:{value:1.12}, contrast:{value:1.06}, vigAmt:{value:0.5}, grainAmt:{value:0.3}, res:{value:new THREE.Vector2(this.w,this.h)}, time:{value:0}, tint:{value:new THREE.Color(0xffd9d0)} });
    this.quad = new THREE.Mesh(this.geo, this.mComp);
    this._fxLv = 0; this._cheap = false;
    this.quadScene.add(this.quad);
    this._tmpSize = new THREE.Vector2();
  };

  PostFX.prototype.setSize = function (w, h) {
    this.w = Math.max(2, w | 0); this.h = Math.max(2, h | 0);
    this.rtScene.setSize(this.w, this.h);
    if (this.rtScene.depthTexture) this.rtScene.depthTexture.image = { width: this.w, height: this.h };
    var bw = Math.max(2, (this.w / 2) | 0), bh = Math.max(2, (this.h / 2) | 0);
    this.rtA.setSize(bw, bh); this.rtB.setSize(bw, bh); this.rtSsao.setSize(this.w, this.h);
    this.mSsao.uniforms.res.value.set(this.w, this.h);
    this.mComp.uniforms.res.value.set(this.w, this.h);
  };

  PostFX.prototype._pass = function (mat, target) {
    if(!mat||!mat.uniforms||!mat.uniforms.tDiff) return;
    this.quad.material = mat;
    this.renderer.setRenderTarget(target || null);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.quadScene, this.quadCam);
  };

  PostFX.prototype.render = function (dt, scale) {
    var R = this.renderer, cfg = this.cfg;
    if (!this.enabled) { R.setRenderTarget(null); R.render(this.scene, this.camera); return; }
    this.time += dt || 0.016;

    var w = Math.max(2, (this.w * (scale || 1)) | 0), h = Math.max(2, (this.h * (scale || 1)) | 0);
    if (this.rtScene.width !== w || this.rtScene.height !== h) {
      this.rtScene.setSize(w, h);
      if (this.rtScene.depthTexture) this.rtScene.depthTexture.image = { width: w, height: h };
      var bw = Math.max(2, (w / 2) | 0), bh = Math.max(2, (h / 2) | 0);
      this.rtA.setSize(bw, bh); this.rtB.setSize(bw, bh); this.rtSsao.setSize(w, h);
      this.mSsao.uniforms.res.value.set(w, h);
      this.mComp.uniforms.res.value.set(w, h);
    }

    R.setRenderTarget(this.rtScene);
    R.clear(true, true, false);
    R.render(this.scene, this.camera);

    var src = this.rtScene.texture;

    if (cfg.ssao) {
      this.mSsao.uniforms.tDiff.value = src;
      this.mSsao.uniforms.tDepth.value = this.rtScene.depthTexture;
      this._pass(this.mSsao, this.rtSsao);
      src = this.rtSsao.texture;
    }

    var bloomTex = this.rtA.texture;
    if (cfg.bloom) {
      this.mBright.uniforms.tDiff.value = src;
      this._pass(this.mBright, this.rtA);
      this.mBlur.uniforms.dir.value.set(1.0 / this.rtA.width, 0);
      this.mBlur.uniforms.tDiff.value = this.rtA.texture;
      this._pass(this.mBlur, this.rtB);
      this.mBlur.uniforms.dir.value.set(0, 1.0 / this.rtA.height);
      this.mBlur.uniforms.tDiff.value = this.rtB.texture;
      this._pass(this.mBlur, this.rtA);
      bloomTex = this.rtA.texture;
    }

    var u = this.mComp.uniforms;
    u.tDiff.value = src;
    u.tBloom.value = cfg.bloom ? bloomTex : this.rtSsao.texture;
    u.bloomI.value = cfg.bloom ? 0.85 : 0.0;
    u.tDepth.value = this.rtScene.depthTexture;
    u.caAmt.value = cfg.ca ? 0.0035 : 0.0;
    u.grainAmt.value = cfg.grain;
    u.vigAmt.value = cfg.vignette;
    u.dofAmt.value = cfg.dof ? 0.75 : 0.0;
    u.time.value = this.time;
    this._pass(this.mComp, null);
    if(this._cheap){
      var c=this.mCheap.uniforms;
      c.tDiff.value=this.rtScene.texture; c.tmExp.value=u.tmExp.value; c.sat.value=u.sat.value;
      c.contrast.value=u.contrast.value; c.vigAmt.value=u.vigAmt.value; c.grainAmt.value=u.grainAmt.value;
      c.time.value=u.time.value; c.tint.value.copy(u.tint.value); c.res.value.copy(u.res.value);
      this._pass(this.mCheap, null);
    }
  };
  var _render=PostFX.prototype.render;
  try{ var _cu=THREE.WebGLUniforms.prototype.copy; THREE.WebGLUniforms.prototype.copy=function(src){ try{ return _cu.call(this,src); }catch(e){ console.warn('[uniform]跳过:',e.message); return this; } };
   var _ru=THREE.WebGLUniforms.prototype.refreshMaterialUniforms; THREE.WebGLUniforms.prototype.refreshMaterialUniforms=function(m){ try{ return _ru.call(this,m); }catch(e){ console.warn('[材质uniform]跳过:',e.message); } };
   var _add=THREE.Object3D.prototype.add; THREE.Object3D.prototype.add=function(){ for(var i=0;i<arguments.length;i++){ if(!arguments[i]||!arguments[i].isObject3D){ console.warn('[add]跳过非对象'); Array.prototype.splice.call(arguments,i,1); i--; } } return _add.apply(this,arguments); };
   window.__uniformPatch=true; }catch(e){}

  PostFX.prototype.render=function(){ if(this._safe===false&&this._fxLv===undefined) return false; try{ return _render.apply(this,arguments); }catch(e){ this._safe=false; console.warn('[后处理]自动关闭,回退直出:', e.message); return false; } };
  PostFX.prototype.renderSafe=_render;

  /* 分级砍特效：1=关SSAO+景深+色差, 2=关泛光, 3=只留色调映射+暗角+颗粒 */
  PostFX.prototype.trim=function(lv){
    this._fxLv=lv||0;
    var c=this.cfg;
    c.ssao = c.ssao && lv<1; c.dof = c.dof && lv<1; c.ca = c.ca && lv<1;
    c.bloom = c.bloom && lv<2;
    this._cheap = lv>=3;
    if(this.quad) this.quad.material = this._cheap? this.mCheap : this.mComp;
  };

  /* ---- 静态接口：兼容 main.js 里 PostFX.init/render/resize 的调用方式 ---- */
  var _inst=null, _failed=false;
  function ensure(R,S,C){
    if(_failed) return null;
    if(!R||!S||!C) return null;
    if(!_inst){ try{ root.__scene=S; root.__camera=C; _inst=new PostFX(R,S,C); }catch(e){ _failed=true; console.warn('[后处理]初始化失败,直出:',e.message); return null; } }
    return _inst;
  }
  PostFX.init=function(R){ PostFX.renderer=R; };
  PostFX.resize=function(w,h){ if(_inst) _inst.setSize(w,h); };
  PostFX.render=function(R,S,C,dt){
    if(_failed) { R.setRenderTarget(null); R.render(S,C); return; }
    var q=root.Quality;
    var inst=ensure(R,S,C);
    if(!inst){ R.setRenderTarget(null); R.render(S,C); return; }
    inst.cfg = q? q.cfg : PRESETS.high;
    if(q && inst._fxLv!==q.fxLevel) inst.trim(q.fxLevel);
    var sc=(q&&inst._cheap)?1.0:(q?q.scale:1.0);   // 廉价模式跑在直出分辨率，不额外吃显存
    if(inst._cheap){ R.setPixelRatio(1); }
    var ok=inst.render(dt, sc);
    if(ok===false){ _failed=true; R.setRenderTarget(null); R.render(S,C); }
  };
  PostFX.instance=function(){ return _inst; };


  /* ---------------- 血月光照 ---------------- */
  function BloodMoon(scene) { if(!this.scene||!this.scene.add) return; 
    this.scene = scene;
    this.group = new THREE.Group();
    if(arguments[0]&&arguments[0].add){try{scene.add(this.group)}catch(e){console.warn('add失败',e.message)}}else{console.warn('scene.add 参数无效')};

    this.ambient = new THREE.AmbientLight(0x3a1c22, 1.0);
    this.group.add(this.ambient);

    // 主光：血月方向，投影
    this.moon = new THREE.DirectionalLight(0xff4a3c, 1.35);
    this.moon.position.set(-60, 40, -50);
    this.moon.castShadow = true;
    var s = this.moon.shadow;
    s.mapSize.width = 2048; s.mapSize.height = 2048;
    s.camera.near = 0.5; s.camera.far = 160;
    s.camera.left = -45; s.camera.right = 45; s.camera.top = 45; s.camera.bottom = -45;
    s.bias = -0.0006;
    this.group.add(this.moon);
    this.group.add(this.moon.target);

    // 补光：冷色反差，避免全红死板
    this.fill = new THREE.DirectionalLight(0x3d5a80, 0.42);
    this.fill.position.set(40, 22, 30);
    this.group.add(this.fill);

    // 半球光：天空血红 / 地面暗土
    this.hemi = new THREE.HemisphereLight(0xff5a44, 0x1a0d0c, 0.55);
    this.group.add(this.hemi);

    // 血月本体：核心 + 两层光晕
    this.disc = new THREE.Mesh(
      new THREE.SphereGeometry(9, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xff3a2a, fog: false })
    );
    this.disc.position.set(-120, 46, -140);
    this.group.add(this.disc);

    var self = this;
    [1.35, 2.1].forEach(function (k, i) {
      var g = new THREE.Mesh(
        new THREE.SphereGeometry(9 * k, 24, 24),
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
          uniforms: { c: { value: new THREE.Color(i ? 0xff2a18 : 0xff7a5a) }, p: { value: i ? 2.6 : 1.7 }, inten: { value: i ? 0.22 : 0.5 } },
          vertexShader: 'varying vec3 n; varying vec3 v; void main(){ n=normalize(normalMatrix*normal); v=normalize((modelViewMatrix*vec4(position,1.)).xyz); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'varying vec3 n; varying vec3 v; uniform vec3 c; uniform float p; uniform float inten; void main(){ float f=pow(clamp(1.0+dot(v,n),0.0,1.0),p); gl_FragColor=vec4(c*f*inten,f*inten); }'
        })
      );
      g.position.copy(self.disc.position);
      self.group.add(g);
    });

    this.scene.fog = new THREE.FogExp2(0x1a0608, 0.016);
    this.t = 0;
  }

  BloodMoon.prototype.update = function (dt, camera) {
    this.t += dt || 0.016;
    // 月色缓慢脉动，像在呼吸
    var p = 0.5 + 0.5 * Math.sin(this.t * 0.35);
    this.moon.intensity = 1.25 + p * 0.2;
    this.ambient.intensity = 0.95 + p * 0.12;
    if (camera) {
      // 月亮始终挂在视野斜前方，像真实天体一样有视差
      this.disc.position.x = camera.position.x - 120;
      this.disc.position.z = camera.position.z - 140;
      this.moon.position.set(camera.position.x - 60, 40, camera.position.z - 50);
      this.moon.target.position.copy(camera.position);
      this.moon.target.updateMatrixWorld();
    }
  };

  BloodMoon.prototype.setShadowSize = function (px) {
    if (!px) { this.moon.castShadow = false; return; }
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.width = px; this.moon.shadow.mapSize.height = px;
    if (this.moon.shadow.map) { this.moon.shadow.map.dispose(); this.moon.shadow.map = null; }
  };

  root.Quality = Quality;
  root.PostFX = PostFX;
  root.PostFX.inst = function(){ return _inst; };

  root.BloodMoon = BloodMoon;
})(window);
