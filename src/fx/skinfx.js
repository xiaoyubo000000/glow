/* =========================================================
 * skinfx.js — 皮肤特效库（24 套皮肤 × 专属视觉表现）
 *  每套皮肤定义：
 *    body  枪身主色 / metal 金属色 / emissive 自发光色
 *    glow  枪身描边光强度 0~1
 *    aura  光环类型：none | pulse | energy | flame | frost | shadow | gold | neon
 *    trail 枪口/弹道拖尾色
 *    kill  击杀特效覆盖色
 *  皮肤特效会与「升级阶数」叠加：等级越高，皮肤特效越强
 * ========================================================= */
(function (root) {
  'use strict';
  var THREE = root.THREE;
  var S = root.SkinFX = {};

  /* ---------------- 24 套皮肤定义 ---------------- */
  var SKINS = {
    bloodstone: { n:'血石',     body:0x4a0d12, metal:0x8e1b23, emis:0xff1230, glow:0.35, aura:'flame',  trail:0xff2a3c, kill:0xff0033 },
    camo:       { n:'丛林迷彩', body:0x3d4a2a, metal:0x6b7355, emis:0x000000, glow:0.0,  aura:'none',   trail:0x9ccc65, kill:0xff5252 },
    carbon:     { n:'碳纤维',   body:0x1a1a1e, metal:0x3a3a42, emis:0x000000, glow:0.0,  aura:'none',   trail:0x90a4ae, kill:0xff5252 },
    crimson:    { n:'赤金',     body:0x5c1010, metal:0xd4a017, emis:0xff3020, glow:0.5,  aura:'gold',   trail:0xffb300, kill:0xffab00 },
    nebula:     { n:'星云',     body:0x1b1140, metal:0x6a4fd6, emis:0x7c4dff, glow:0.6,  aura:'energy', trail:0xb388ff, kill:0xb388ff },
    rust:       { n:'铁锈',     body:0x3e2723, metal:0x795548, emis:0x000000, glow:0.0,  aura:'none',   trail:0xa1887f, kill:0xff5722 },
    voidp:      { n:'虚空',     body:0x0d0d14, metal:0x2a2a3a, emis:0x4a148c, glow:0.55, aura:'shadow', trail:0x7e57c2, kill:0x6a1b9a },
    frostbite:  { n:'寒霜',     body:0x0d3b45, metal:0x4dd0e1, emis:0x00bcd4, glow:0.5,  aura:'frost',  trail:0x80deea, kill:0x00e5ff },
    inferno:    { n:'炼狱',     body:0x3e1100, metal:0xff6f00, emis:0xff3d00, glow:0.65, aura:'flame',  trail:0xff8f00, kill:0xff3d00 },
    toxic:      { n:'疫毒',     body:0x1f3300, metal:0x7cb342, emis:0x64dd17, glow:0.5,  aura:'energy', trail:0xaeea00, kill:0x76ff03 },
    thunder:    { n:'雷霆',     body:0x1a237e, metal:0xffd740, emis:0x536dfe, glow:0.6,  aura:'pulse',  trail:0x82b1ff, kill:0x448aff },
    shadow:     { n:'暗影行者', body:0x141418, metal:0x37474f, emis:0x1a237e, glow:0.4,  aura:'shadow', trail:0x5c6bc0, kill:0x283593 },
    bone:       { n:'枯骨',     body:0xeceff1, metal:0xb0bec5, emis:0x000000, glow:0.0,  aura:'none',   trail:0xeceff1, kill:0xff5252 },
    gold:       { n:'赤金传说', body:0x4a3200, metal:0xffd54f, emis:0xffb300, glow:0.8,  aura:'gold',   trail:0xffe082, kill:0xffd54f },
    bloodmoon:  { n:'血月',     body:0x330000, metal:0xff1744, emis:0xff0033, glow:0.85, aura:'flame',  trail:0xff1744, kill:0xff0033 },
    reaper:     { n:'收割者',   body:0x10101a, metal:0x455a64, emis:0x00e676, glow:0.6,  aura:'pulse',  trail:0x1de9b6, kill:0x00e676 },
    venom:      { n:'毒牙',     body:0x1b5e20, metal:0xaeea00, emis:0x76ff03, glow:0.55, aura:'energy', trail:0xc6ff00, kill:0xaeea00 },
    plasma:     { n:'等离子',   body:0x00226b, metal:0x00e5ff, emis:0x00b0ff, glow:0.75, aura:'neon',   trail:0x18ffff, kill:0x00e5ff },
    sandstone:  { n:'沙暴',     body:0x5d4037, metal:0xa1887f, emis:0x000000, glow:0.0,  aura:'none',   trail:0xbcaaa4, kill:0xff8f00 },
    arctic:     { n:'极地',     body:0xe3f2fd, metal:0x81d4fa, emis:0x29b6f6, glow:0.35, aura:'frost',  trail:0xb3e5fc, kill:0x4fc3f7 },
    onyx:       { n:'黑曜',     body:0x0a0a0c, metal:0x212121, emis:0x311b92, glow:0.45, aura:'shadow', trail:0x673ab7, kill:0x4527a0 },
    solar:      { n:'烈日',     body:0xe65100, metal:0xffe082, emis:0xffab00, glow:0.7,  aura:'gold',   trail:0xffca28, kill:0xffab00 },
    grave:      { n:'墓土',     body:0x263238, metal:0x546e7a, emis:0x004d40, glow:0.3,  aura:'none',   trail:0x80cbc4, kill:0x00695c },
    mythic:     { n:'神话血月', body:0x2a0008, metal:0xffd54f, emis:0xff1744, glow:1.0,  aura:'gold',   trail:0xffd54f, kill:0xff1744 }
  };
  S.SKINS = SKINS;
  S.ids = Object.keys(SKINS);
  function get(id) { return SKINS[id] || SKINS.bloodstone; }
  S.get = get;

  /* ---------------- 枪身材质应用 ---------------- */
  /* mesh：枪模根对象；会遍历子物体，按名称启发式区分金属/塑料/发光件 */
  var cache = {};   // id_lv -> {body, metal, emis} 材质复用
  function mats(id, lv) {
    var sk = get(id);
    var k = id + '_' + (lv | 0);
    if (cache[k]) return cache[k];
    var boost = 1 + ((lv | 0) - 1) * 0.16;                 // 等级增强自发光
    var body = new THREE.MeshStandardMaterial({
      color: sk.body, roughness: 0.62, metalness: 0.35,
      emissive: sk.emis, emissiveIntensity: sk.glow * 0.5 * boost
    });
    var metal = new THREE.MeshStandardMaterial({
      color: sk.metal, roughness: 0.28, metalness: 0.88,
      emissive: sk.emis, emissiveIntensity: sk.glow * 0.28 * boost
    });
    var emis = new THREE.MeshBasicMaterial({ color: sk.trail });
    cache[k] = { body: body, metal: metal, emis: emis };
    return cache[k];
  }
  S.mats = mats;

  function apply(root3, id, lv) {
    if (!root3) return;
    var m = mats(id, lv);
    root3.traverse(function (o) {
      if (!o.isMesh) return;
      var n = (o.name || '').toLowerCase();
      if (n.indexOf('emis') >= 0 || n.indexOf('glow') >= 0 || n.indexOf('lens') >= 0 || n.indexOf('led') >= 0) {
        o.material = m.emis;
      } else if (n.indexOf('metal') >= 0 || n.indexOf('barrel') >= 0 || n.indexOf('mag') >= 0 ||
                 n.indexOf('bolt') >= 0 || n.indexOf('trigger') >= 0 || n.indexOf('ring') >= 0) {
        o.material = m.metal;
      } else {
        o.material = m.body;
      }
    });
  }
  S.apply = apply;

  /* ---------------- 光环（枪身周围持续特效） ---------------- */
  var auraSprites = [];
  function tex(kind) {
    if (!S._t) S._t = {};
    if (S._t[kind]) return S._t[kind];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    if (kind === 'ring') {
      g.strokeStyle = '#fff'; g.lineWidth = 5;
      g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke();
    } else {
      var grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    }
    S._t[kind] = new THREE.CanvasTexture(c);
    return S._t[kind];
  }

  /* 每帧挂在枪上：根据皮肤 aura 类型 + 等级生成光环/粒子 */
  function updateAura(dt, gunRoot, skinId, lv, time) {
    if (!gunRoot || !gunRoot.parent) return;
    var sk = get(skinId);
    var aura = sk.aura;
    var tier = lv | 0;
    if (aura === 'none' && tier < 2) { hideAura(); return; }
    // 等级≥2 时即使皮肤无光环也给一层描边脉冲；≥4 加强；≥5 金箔流光
    var scn = gunRoot.parent;
    ensureAura(scn);
    var list = auraSprites;
    var color = new THREE.Color(tier >= 5 ? 0xffd54f : sk.trail);
    var inten = Math.min(1, sk.glow + (tier - 1) * 0.14);

    for (var i = 0; i < list.length; i++) {
      var s = list[i].sprite;
      s.visible = true;
      s.material.color = color;
      var ph = time * 1.6 + i * 2.1;
      switch (list[i].role) {
        case 'ring1':
          s.position.set(0, Math.sin(ph * 0.6) * 0.04, 0);
          s.scale.setScalar(0.34 + inten * 0.16 + Math.sin(ph) * 0.03);
          s.material.opacity = 0.30 + inten * 0.35;
          s.material.rotation = time * 0.5;
          break;
        case 'ring2':
          s.visible = tier >= 4;
          s.position.set(0, 0, 0.05);
          s.scale.setScalar(0.5 + Math.sin(ph * 0.8) * 0.06);
          s.material.opacity = tier >= 4 ? 0.22 + inten * 0.2 : 0;
          s.material.rotation = -time * 0.7;
          break;
        case 'glow':
          s.position.set(0, 0, 0);
          s.scale.setScalar(0.55 + inten * 0.3 + Math.sin(ph * 1.3) * 0.04);
          s.material.opacity = 0.14 + inten * 0.22;
          break;
        case 'spark':
          // 沿枪身游走的能量点（Lv3+）
          s.visible = tier >= 3;
          var t = (time * 0.55 + i * 0.31) % 1;
          s.position.set(-0.22 + t * 0.44, Math.sin(ph * 2.2) * 0.05, Math.cos(ph * 1.7) * 0.04);
          s.scale.setScalar(0.05 + inten * 0.04);
          s.material.opacity = tier >= 3 ? 0.5 + Math.sin(ph * 3) * 0.3 : 0;
          break;
      }
    }
  }
  S.updateAura = updateAura;

  function ensureAura(scn) {
    if (auraSprites.length) return;
    var defs = [
      { role:'glow',  t:'glow' },
      { role:'ring1', t:'ring' },
      { role:'ring2', t:'ring' },
      { role:'spark', t:'glow' },
      { role:'spark', t:'glow' },
      { role:'spark', t:'glow' }
    ];
    for (var i = 0; i < defs.length; i++) {
      var m = new THREE.SpriteMaterial({
        map: tex(defs[i].t), transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false, opacity: 0
      });
      var sp = new THREE.Sprite(m);
      sp.visible = false;
      sp.renderOrder = 998;
      scn.add(sp);
      auraSprites.push({ role: defs[i].role, sprite: sp });
    }
  }
  function hideAura() {
    for (var i = 0; i < auraSprites.length; i++) auraSprites[i].sprite.visible = false;
  }
  S.hideAura = hideAura;

  /* ---------------- 皮肤特效描述（升级界面展示） ---------------- */
  function desc(id) {
    var sk = get(id);
    var map = {
      none:'无额外特效', flame:'枪身火焰缭绕', energy:'能量流光游走', frost:'寒气凝结',
      gold:'金箔流光', pulse:'脉冲光环', shadow:'暗影吞噬', neon:'霓虹辉光'
    };
    return (map[sk.aura] || '无额外特效');
  }
  S.desc = desc;

})(typeof window !== 'undefined' ? window : globalThis);
