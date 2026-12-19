/* ============================================================
 * config.js —— 全局配置（画质 / 玩法 / 平衡）
 * 所有可调数值集中在这里，改这一个文件就能调手感与画质
 * ============================================================ */
(function (root) {
  'use strict';

  var CONFIG = {
    /* ---- 版本 ---- */
    version: '2.0.0',

    /* ---- 画质：low / medium / high / ultra，auto 则自动检测 ---- */
    quality: 'auto',
    targetFPS: 55,
    pixelRatioCap: 2.0,       // 最高像素比，防止超高分屏拖垮

    /* ---- 渲染 ---- */
    render: {
      fov: 78,
      fovAds: 63,
      viewDist: 180,
      shadow: true,
      shadowSize: 2048,
      bloom: true,
      bloomThreshold: 0.62,
      bloomIntensity: 0.85,
      ssao: true,
      dof: true,
      chromatic: true,
      grain: 0.3,
      vignette: 0.5,
      exposure: 1.15,
      saturation: 1.12,
      contrast: 1.06,
      tint: 0xffd9d0
    },

    /* ---- 血月 ---- */
    moon: {
      color: 0xff3a2a,
      lightColor: 0xff4a3c,
      intensity: 1.3,
      fogColor: 0x1a0608,
      fogDensity: 0.016,
      pulse: 0.35            // 呼吸速度
    },

    /* ---- 玩家手感 ---- */
    player: {
      hp: 100, armor: 50, stamina: 100,
      speedWalk: 3.4, speedRun: 5.6, speedSprint: 7.6, speedCrouch: 2.2,
      jumpV: 7.2, grav: 18,
      height: 1.7, heightCrouch: 1.2,
      radius: 0.42,
      sens: 1.0, sensAds: 0.55,
      dashCost: 30, dashSpeed: 16, dashTime: 0.25,
      regenDelay: 4.0, regenRate: 6.0
    },

    /* ---- 后坐力 / 散布 全局倍率（调手感用） ---- */
    feel: { recoil: 1.0, spread: 1.0, damage: 1.0, headMul: 2.0 },

    /* ---- 波次 ---- */
    wave: {
      normalTotal: 10,        // 普通模式只有 10 波
      endlessBossEvery: 10,   // 无尽：每 10 波一个 BOSS
      ultimateWave: 100,      // 无尽第 100 波终极融合体
      baseCount: 3, perWave: 2.2,
      spawnDist: 26, spawnInterval: 0.6
    },

    /* ---- BOSS 阶段阈值（血量比例）---- */
    boss: {
      phase2: 0.60,
      enrage: 0.25,           // 狂暴在 1、2 阶段之后
      ultimateEnrage: 0.30,
      enrageSpeed: 1.5, enrageAtk: 1.5, enrageScale: 1.25
    },

    /* ---- 经济 ---- */
    economy: {
      corePerKill: 1, goldChance: 0.15,
      airdropTime: [55, 90], airdropHard: [35, 55],
      airdropCallCost: 80
    },

    /* ---- 载具 ---- */
    vehicle: {
      bikeCost: 60, apcCost: 120,
      bikeHP: 100, apcHP: 260,
      bikeSpeed: 22, apcSpeed: 15,
      ramDamage: 0.6           // 速度换伤害系数
    },

    /* ---- 血腥 ---- */
    gore: {
      level: 2,                // 0关 1标准 2肢解
      maxDecals: 48, maxBlood: 220,
      poolLife: 26
    },

    /* ---- 存档 ---- */
    save: { redeemCode: '辉光NB666', slots: 4, autoInterval: 20, key: 'glow_save_v2' },

    /* ---- 兑换码 ---- */
    codes: { '辉光NB666': { name: '辉光NB666', desc: '三把传说枪皮自选', pickSkins: { n: 3, pool: ['blood_moon', 'crimson_gold', 'void_reaper'], allowRepeat: true }, core: 0, once: true } }
  };

  /* 画质档位 → 覆盖 render */
  var QUALITY_MAP = {
    low:    { shadow: false, shadowSize: 0,    bloom: false, ssao: false, dof: false, chromatic: false, grain: 0.15, vignette: 0.35, viewDist: 90  },
    medium: { shadow: true,  shadowSize: 1024, bloom: true,  ssao: false, dof: false, chromatic: true,  grain: 0.25, vignette: 0.45, viewDist: 130 },
    high:   { shadow: true,  shadowSize: 2048, bloom: true,  ssao: true,  dof: true,  chromatic: true,  grain: 0.30, vignette: 0.50, viewDist: 180 },
    ultra:  { shadow: true,  shadowSize: 2048, bloom: true,  ssao: true,  dof: true,  chromatic: true,  grain: 0.35, vignette: 0.55, viewDist: 240 }
  };

  function applyQuality(level) {
    var lv = (level === 'auto') ? (root.Quality ? Quality.detect() : 'medium') : level;
    var q = QUALITY_MAP[lv] || QUALITY_MAP.medium;
    Object.keys(q).forEach(function (k) { CONFIG.render[k] = q[k]; });
    CONFIG.quality = lv;
    if (root.Quality) Quality.set(lv);
    return lv;
  }

  root.CONFIG = CONFIG;
  root.applyQuality = applyQuality;
})(window);
