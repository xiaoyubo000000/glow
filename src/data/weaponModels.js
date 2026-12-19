/* ============================================================
 * weaponModels.js — 枪种 × 具体型号（M416 / S686 / AWM ...）
 * ------------------------------------------------------------
 * · 不改 GLOW_CLASSES（枪种表），只在其上叠加“型号”层
 * · applyModel() 把型号参数合并进枪种基准 → 得到实战数值
 * · 零依赖，纯数据；提供 GLOW_WEAPONS 兼容旧读取
 * ============================================================ */
(function () {
  'use strict';
  var W = window;

  /* ---------- 8 大枪种（与 GLOW_CLASSES 对齐） ---------- */
  var CLASSES = {
    pistol:   { name: '手枪',     en: 'PISTOL',   auto: false, role: '副武器·精准补枪' },
    smg:      { name: '冲锋枪',   en: 'SMG',      auto: true,  role: '近距泼弹·高射速' },
    rifle:    { name: '突击步枪', en: 'RIFLE',    auto: true,  role: '全能·中距主力' },
    shotgun:  { name: '霰弹枪',   en: 'SHOTGUN',  auto: false, role: '贴脸爆发·击退' },
    sniper:   { name: '狙击枪',   en: 'SNIPER',   auto: false, role: '远程秒杀·拉栓' },
    lmg:      { name: '重机枪',   en: 'LMG',      auto: true,  role: '火力压制·大弹匣' },
    marksman: { name: '精确射手', en: 'MARKSMAN', auto: false, role: '中远点射·半自动' },
    energy:   { name: '能量枪',   en: 'ENERGY',   auto: true,  role: '零后坐·辉光穿甲' }
  };

  /* ---------- 30 个具体型号 ----------
   * dmg    单发伤害（霰弹为单颗弹丸）
   * rpm    射速（发/分钟）
   * mag    弹匣
   * rec    后坐倍率（相对枪种基准，越小越稳）
   * spr    散布倍率
   * hs     爆头倍率
   * rl     换弹秒数
   * spd    移速修正
   * pel    弹丸数（仅霰弹）
   * skin   普通皮肤配色 {body,grip,metal,hl,tex}
   */
  var MODELS = [
    /* ===== 手枪 ===== */
    { id:'p92',  cls:'pistol', name:'P92',   tier:1, dmg:34, rpm:380, mag:15, rec:1.00, spr:1.00, hs:2.0, rl:1.5, spd:0,    skin:{body:0x2b2b2b,grip:0x1a1a1a,metal:0x4a4a4a,hl:0x8a8a8a,tex:'磨砂黑铁'}, desc:'制式半自动，均衡可靠' },
    { id:'p18c', cls:'pistol', name:'P18C',  tier:2, dmg:23, rpm:900, mag:17, rec:1.25, spr:1.30, hs:1.7, rl:1.6, spd:0.02, skin:{body:0x2f3a2b,grip:0x1d241a,metal:0x556b4a,hl:0x9db98a,tex:'军绿哑光'}, desc:'全自动手枪，近身泼弹' },
    { id:'r45',  cls:'pistol', name:'R45',   tier:3, dmg:55, rpm:210, mag:6,  rec:1.60, spr:0.85, hs:2.2, rl:1.9, spd:0,    skin:{body:0x3a3026,grip:0x241d16,metal:0x6b5a44,hl:0xb89a6a,tex:'胡桃木握把'}, desc:'大口径左轮，单发重拳' },
    { id:'de',   cls:'pistol', name:'沙漠之鹰', tier:4, dmg:68, rpm:240, mag:7, rec:2.10, spr:0.95, hs:2.3, rl:2.1, spd:-0.03, skin:{body:0x4a4a4a,grip:0x222222,metal:0x8a8a8a,hl:0xd0d0d0,tex:'抛光镀铬'}, desc:'手炮，后坐极大' },

    /* ===== 冲锋枪 ===== */
    { id:'uzi',   cls:'smg', name:'UZI',    tier:1, dmg:14, rpm:1050, mag:25, rec:0.90, spr:1.20, hs:1.6, rl:1.7, spd:0.05, skin:{body:0x2e2e2e,grip:0x1c1c1c,metal:0x505050,hl:0x8c8c8c,tex:'黑铁折叠托'}, desc:'极致射速，近距绞肉' },
    { id:'vector',cls:'smg', name:'Vector', tier:3, dmg:17, rpm:1100, mag:19, rec:0.62, spr:0.85, hs:1.7, rl:1.5, spd:0.04, skin:{body:0x333a40,grip:0x1f2327,metal:0x5a6670,hl:0x9fb0bd,tex:'深灰聚合物'}, desc:'低后坐高射速，弹匣偏小' },
    { id:'ump45', cls:'smg', name:'UMP45',  tier:2, dmg:24, rpm:650,  mag:25, rec:0.80, spr:0.95, hs:1.8, rl:1.8, spd:0.03, skin:{body:0x3d3d3d,grip:0x252525,metal:0x666666,hl:0xa6a6a6,tex:'消光黑'}, desc:'大口径冲锋，单发更重' },
    { id:'mp5',   cls:'smg', name:'MP5',    tier:2, dmg:20, rpm:800,  mag:30, rec:0.70, spr:0.90, hs:1.7, rl:1.9, spd:0.03, skin:{body:0x2f3a2b,grip:0x1d241a,metal:0x556b4a,hl:0x9db98a,tex:'军绿制式'}, desc:'全能冲锋，最易上手' },

    /* ===== 突击步枪 ===== */
    { id:'m416',  cls:'rifle', name:'M416',  tier:3, dmg:26, rpm:830, mag:30, rec:1.00, spr:1.00, hs:2.0, rl:2.1, spd:0,    skin:{body:0x3a3733,grip:0x242220,metal:0x6b655c,hl:0xa89e8c,tex:'荒漠土黄'}, desc:'全能均衡，配件之王' },
    { id:'akm',   cls:'rifle', name:'AKM',   tier:2, dmg:33, rpm:600, mag:30, rec:1.45, spr:1.15, hs:2.1, rl:2.3, spd:-0.02, skin:{body:0x4a3524,grip:0x2b1e14,metal:0x7a5a3a,hl:0xb8864a,tex:'胡桃木+烤蓝'}, desc:'高伤上跳，压枪见功力' },
    { id:'scar',  cls:'rifle', name:'SCAR-L',tier:3, dmg:24, rpm:800, mag:30, rec:0.82, spr:0.88, hs:2.0, rl:2.0, spd:0,    skin:{body:0x2f3336,grip:0x1c1f21,metal:0x565d63,hl:0x93a0a8,tex:'黑灰哑光'}, desc:'最稳全自动，新手友好' },
    { id:'m16a4', cls:'rifle', name:'M16A4', tier:2, dmg:27, rpm:900, mag:30, rec:1.10, spr:0.80, hs:2.1, rl:2.0, spd:0,    skin:{body:0x33372e,grip:0x1f221c,metal:0x5c6350,hl:0x9aa386,tex:'橄榄褐'}, desc:'三连发，中远点射精准' },
    { id:'groza', cls:'rifle', name:'Groza', tier:4, dmg:31, rpm:750, mag:30, rec:1.30, spr:1.05, hs:2.0, rl:2.4, spd:-0.02, skin:{body:0x2b2b2b,grip:0x1a1a1a,metal:0x4f4f4f,hl:0x8a8a8a,tex:'黑铁近战'}, desc:'无托近战怪，射速压制' },

    /* ===== 霰弹枪 ===== */
    { id:'s686',  cls:'shotgun', name:'S686',  tier:2, dmg:26, rpm:200, mag:2,  rec:1.30, spr:1.10, hs:1.5, rl:2.6, spd:0,    pel:9,  skin:{body:0x3a2c1e,grip:0x241a10,metal:0x6b5030,hl:0xb08a4a,tex:'胡桃木+铜管'}, desc:'双管，两发定生死' },
    { id:'s1897', cls:'shotgun', name:'S1897', tier:1, dmg:24, rpm:75,  mag:5,  rec:1.15, spr:1.00, hs:1.5, rl:3.2, spd:-0.02, pel:9,  skin:{body:0x2e2e2e,grip:0x3a2c1e,metal:0x505050,hl:0x8c8c8c,tex:'黑铁泵动'}, desc:'经典泵动，单发上膛' },
    { id:'s12k',  cls:'shotgun', name:'S12K',  tier:3, dmg:22, rpm:240, mag:5,  rec:1.00, spr:1.05, hs:1.5, rl:2.4, spd:0,    pel:8,  skin:{body:0x33372e,grip:0x1f221c,metal:0x5c6350,hl:0x9aa386,tex:'军绿半自动'}, desc:'半自动连喷，容错高' },
    { id:'dbs',   cls:'shotgun', name:'DBS',   tier:4, dmg:25, rpm:380, mag:14, rec:0.95, spr:1.00, hs:1.5, rl:3.0, spd:-0.03, pel:8,  skin:{body:0x2f3336,grip:0x1c1f21,metal:0x66707a,hl:0xa0b0bc,tex:'双管自动'}, desc:'双管自动，近距弹幕' },

    /* ===== 狙击枪 ===== */
    { id:'kar98k',cls:'sniper', name:'Kar98k', tier:3, dmg:95,  rpm:40, mag:5, rec:1.00, spr:1.00, hs:2.3, rl:2.8, spd:-0.02, skin:{body:0x3a2c1e,grip:0x241a10,metal:0x6b5030,hl:0xb08a4a,tex:'胡桃木+烤蓝'}, desc:'经典拉栓，爆头即杀' },
    { id:'m24',   cls:'sniper', name:'M24',   tier:3, dmg:88,  rpm:48, mag:5, rec:0.90, spr:0.90, hs:2.3, rl:2.5, spd:-0.01, skin:{body:0x2f3336,grip:0x1c1f21,metal:0x5a6670,hl:0x9fb0bd,tex:'深蓝炭钢'}, desc:'拉栓更快，稳健之选' },
    { id:'awm',   cls:'sniper', name:'AWM',   tier:5, dmg:132, rpm:32, mag:5, rec:1.20, spr:0.75, hs:2.5, rl:3.0, spd:-0.03, skin:{body:0x2b2b2b,grip:0x1a1a1a,metal:0x6b5a2a,hl:0xd4af37,tex:'金辉马格南'}, desc:'马格南，穿墙爆头' },
    { id:'mosin', cls:'sniper', name:'莫辛纳甘', tier:2, dmg:90, rpm:38, mag:5, rec:1.10, spr:0.95, hs:2.4, rl:3.1, spd:-0.02, skin:{body:0x4a3524,grip:0x2b1e14,metal:0x6b5a44,hl:0x9a7a4a,tex:'老兵胡桃木'}, desc:'老兵之友，伤害厚重' },

    /* ===== 重机枪 ===== */
    { id:'dp28',  cls:'lmg', name:'DP-28', tier:2, dmg:28, rpm:550, mag:47, rec:1.05, spr:1.05, hs:1.9, rl:4.2, spd:-0.06, skin:{body:0x33372e,grip:0x1f221c,metal:0x5c6350,hl:0x9aa386,tex:'橄榄绿转盘'}, desc:'转盘弹盘，趴射极稳' },
    { id:'m249',  cls:'lmg', name:'M249', tier:4, dmg:27, rpm:750, mag:75, rec:1.15, spr:1.10, hs:1.8, rl:5.0, spd:-0.08, skin:{body:0x2f3a2b,grip:0x1d241a,metal:0x556b4a,hl:0x9db98a,tex:'砂岩帆布'}, desc:'弹链压制，持续火力' },
    { id:'mg3',   cls:'lmg', name:'MG3',  tier:5, dmg:25, rpm:1000,mag:90, rec:1.30, spr:1.20, hs:1.8, rl:5.5, spd:-0.10, skin:{body:0x2b2b2b,grip:0x1a1a1a,metal:0x4f4f4f,hl:0x8a8a8a,tex:'黑铁高速'}, desc:'越打越快，熔管级射速' },

    /* ===== 精确射手 ===== */
    { id:'mini14',cls:'marksman', name:'Mini14', tier:2, dmg:32, rpm:700, mag:20, rec:0.95, spr:0.90, hs:2.1, rl:2.3, spd:-0.01, skin:{body:0x3a3733,grip:0x242220,metal:0x6b655c,hl:0xa89e8c,tex:'荒漠土黄'}, desc:'高速半自动，低后坐' },
    { id:'slr',   cls:'marksman', name:'SLR',   tier:4, dmg:40, rpm:550, mag:20, rec:1.35, spr:1.00, hs:2.2, rl:2.5, spd:-0.02, skin:{body:0x2f3336,grip:0x1c1f21,metal:0x5a6670,hl:0x9fb0bd,tex:'炭黑战术'}, desc:'重拳半自动，每枪要稳' },
    { id:'sks',   cls:'marksman', name:'SKS',   tier:3, dmg:36, rpm:600, mag:20, rec:1.15, spr:0.95, hs:2.1, rl:2.4, spd:-0.01, skin:{body:0x4a3524,grip:0x2b1e14,metal:0x7a5a3a,hl:0xb8864a,tex:'古铜斑驳'}, desc:'经典半自动，均衡' },
    { id:'mk14',  cls:'marksman', name:'MK14',  tier:5, dmg:38, rpm:680, mag:20, rec:1.25, spr:0.92, hs:2.2, rl:2.5, spd:-0.02, skin:{body:0x2b2b2b,grip:0x1a1a1a,metal:0x4f4f4f,hl:0x8a8a8a,tex:'黑铁全自动'}, desc:'唯一全自动射手' },

    /* ===== 能量枪 ===== */
    { id:'glowray',cls:'energy',name:'辉光射线', tier:4, dmg:15, rpm:1200, mag:40, rec:0.20, spr:0.60, hs:1.8, rl:1.8, spd:0,    skin:{body:0x222b33,grip:0x161c22,metal:0x2f6f6a,hl:0x38e0c8,tex:'发光青蓝能量壳'}, desc:'零后坐光束，持续灼烧' },
    { id:'plasma', cls:'energy',name:'等离子炮', tier:5, dmg:70, rpm:90,  mag:8,  rec:0.50, spr:0.40, hs:2.0, rl:2.2, spd:-0.02, skin:{body:0x241a2e,grip:0x16101c,metal:0x6a2f8f,hl:0xc838e0,tex:'紫辉等离子'}, desc:'蓄力重炮，范围爆裂' }
  ];

  /* ---------- 工具 ---------- */
  function byId(id) {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i];
    return null;
  }
  function byClass(c) {
    return MODELS.filter(function (m) { return m.cls === c; });
  }
  function clsName(c) { return (CLASSES[c] && CLASSES[c].name) || c; }

  /* 读枪种基准（兼容 GLOW_CLASSES 数组 / 对象两种形态） */
  function baseClass(c) {
    var G = W.GLOW_CLASSES;
    if (!G) return null;
    if (Array.isArray(G)) {
      for (var i = 0; i < G.length; i++) if (G[i].id === c) return G[i];
      return null;
    }
    return G[c] || null;
  }

  /* ---------- A 核心：型号 × 枪种 → 实战数值 ----------
   * 返回可直接喂给开火逻辑的完整参数
   */
  function applyModel(modelId, opts) {
    var m = typeof modelId === 'string' ? byId(modelId) : modelId;
    if (!m) return null;
    var b = baseClass(m.cls) || {};
    opts = opts || {};

    var rateBase = b.rate != null ? b.rate : (m.rpm ? 60 / m.rpm : 0.1);
    var rate = m.rpm ? 60 / m.rpm : rateBase;
    if (opts.rateMul) rate = rate / opts.rateMul;

    var dmg = (m.dmg != null ? m.dmg : (b.dmg || 20)) * (opts.dmgMul || 1);
    var mag = Math.round((m.mag != null ? m.mag : (b.mag || 30)) * (opts.magMul || 1));

    return {
      id: m.id, name: m.name, cls: m.cls, clsName: clsName(m.cls),
      tier: m.tier, desc: m.desc,
      dmg: dmg,
      rpm: m.rpm || Math.round(60 / rate),
      rate: rate,
      mag: mag,
      auto: b.auto != null ? b.auto : (CLASSES[m.cls] ? CLASSES[m.cls].auto : true),
      spread: (b.spread || 0.01) * (m.spr || 1) * (opts.spreadMul || 1),
      speed: (b.spd || 50) * (1 + (m.spd || 0)),
      rec: (b.rec || 0.02) * (m.rec || 1) * (opts.recMul || 1),
      hs: m.hs || b.hsMul || 2.0,
      reload: m.rl != null ? m.rl : 2.0,
      pellets: m.pel || b.pellets || 1,
      kick: b.kick || 0,
      skin: m.skin,
      /* Derived：便于图鉴/平衡展示 */
      dps: Math.round(dmg * (m.rpm || 60 / rate) / 60 * (m.pel || 1)),
      tdps: Math.round(dmg * mag / ((m.rl || 2) + mag * rate) * (m.pel || 1))
    };
  }

  /* ---------- B 数据：图鉴分组（按枪种） ---------- */
  function dexGroups() {
    var out = [];
    for (var k in CLASSES) {
      if (!CLASSES.hasOwnProperty(k)) continue;
      var list = byClass(k).slice();
      list.sort(function (a, b2) { return (a.tier || 1) - (b2.tier || 1); });
      out.push({ cls: k, name: CLASSES[k].name, en: CLASSES[k].en, role: CLASSES[k].role, list: list });
    }
    return out;
  }

  /* 统一导出 */
  var API = {
    CLASSES: CLASSES,
    MODELS: MODELS,
    byId: byId,
    byClass: byClass,
    clsName: clsName,
    applyModel: applyModel,
    dexGroups: dexGroups,
    count: MODELS.length
  };

  W.GLOW_WEAPONS = API;         /* 新：型号库 */
  W.GLOW_MODEL = applyModel;    /* 快捷：GLOW_MODEL('m416') */
  W.GLOW_DEX = dexGroups;       /* 快捷：图鉴数据 */

  /* 兼容旧读取名 */
  if (!W.GLOW_CLASSES) W.GLOW_CLASSES = CLASSES;

})();
