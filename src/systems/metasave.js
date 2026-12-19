/* ============================================================
 * metasave.js —— 难度 / 成长 / 成就 / 结局 / 设置 接入永不丢档
 * ------------------------------------------------------------
 * 上一版的 GLOW_META（连杀、升级卡、成就、结局、统计）如果自带
 * 存档，这里把它的数据合并进 GlowVault；没有就由本文件兜底实现，
 * 保证：难度选择、永久强化、已解锁成就/结局、设置项 全部不丢。
 *
 * 同时提供 GLOW_DIFF：5 档难度倍率，供游戏逻辑读取。
 * 只读游戏状态、不改游戏源码；游戏侧读这两个全局即可。
 * ============================================================ */
(function (root) {
  'use strict';
  var V = root.GlowVault;
  if (!V) return;

  var K = 'meta';
  function now() { return Date.now(); }

  /* ---------- 默认档案 ---------- */
  function def() {
    return {
      version: 1,
      difficulty: 'normal',
      perks: [],            // 永久强化（升级卡累积）
      achievements: [],     // 已解锁成就
      endings: [],          // 已达成结局
      stats: {
        totalKills: 0, totalHeadshots: 0, totalDeaths: 0, totalScore: 0,
        bestWave: 0, bestScore: 0, bestStreak: 0, playTime: 0,
        longestSurvival: 0, farthestKill: 0, shotsFired: 0, shotsHit: 0,
        bossesKilled: 0, meleeKills: 0, explosiveKills: 0
      },
      settings: {
        dynamicLight: true, screenShake: true, damageNumbers: true,
        killFeed: true, lowHpFeedback: true, reduceMotion: false,
        mpMode: 'auto', masterVolume: 1
      },
      streakBest: 0,
      createdAt: now()
    };
  }

  /* ---------- 读写（走 vault，八重保险） ---------- */
  var cache = null;
  function load() {
    if (cache) return cache;
    var whole = V.loadSync() || {};
    var m = whole[K];
    if (!m || typeof m !== 'object') m = {};
    var d = def();
    /* 浅合并 + 深合并两层 */
    for (var k in d) if (Object.prototype.hasOwnProperty.call(d, k)) {
      if (m[k] == null) m[k] = d[k];
      else if (typeof d[k] === 'object' && !Array.isArray(d[k]) && typeof m[k] === 'object') {
        for (var j in d[k]) if (m[k][j] == null) m[k][j] = d[k][j];
      }
    }
    /* 已有全局 META（上一版模块）的数据并入，避免重复解锁 */
    try {
      var old = root.GLOW_META;
      if (old && typeof old === 'object') {
        if (Array.isArray(old.achievements)) m.achievements = uniq(m.achievements.concat(old.achievements));
        if (Array.isArray(old.endings)) m.endings = uniq(m.endings.concat(old.endings));
        if (Array.isArray(old.perks)) m.perks = uniq(m.perks.concat(old.perks));
        if (old.stats && typeof old.stats === 'object') {
          for (var s in old.stats) if (typeof old.stats[s] === 'number') m.stats[s] = Math.max(m.stats[s] || 0, old.stats[s]);
        }
      }
    } catch (e) {}
    cache = m;
    return cache;
  }
  function uniq(a) { var o = [], i; for (i = 0; i < a.length; i++) if (o.indexOf(a[i]) < 0) o.push(a[i]); return o; }
  function save(immediate) {
    if (!cache) return;
    var whole = V.loadSync() || {};
    whole[K] = cache;
    whole.difficulty = cache.difficulty;      // 同步到根，方便旧代码读
    whole.settings = cache.settings;
    whole.achievements = cache.achievements;
    whole.endings = cache.endings;
    whole.perks = cache.perks;
    whole.stats = cache.stats;
    whole.playTime = cache.stats.playTime;
    V.save(whole, immediate === true);
  }

  /* ---------- API ---------- */
  var META = {
    get: function (k) { var d = load(); return k ? d[k] : d; },
    set: function (k, v) { var d = load(); d[k] = v; save(); },
    difficulty: function (v) {
      var d = load();
      if (v === undefined || v === null) return d.difficulty;
      if (DIFF[v]) { d.difficulty = v; save(true); }
      return d.difficulty;
    },
    setting: function (k, v) {
      var d = load();
      if (v === undefined) return d.settings[k];
      d.settings[k] = v; save();
      return v;
    },
    settings: function () { return load().settings; },
    /* 统计 */
    stat: function (k, delta) {
      var d = load();
      if (typeof delta === 'number') { d.stats[k] = (d.stats[k] || 0) + delta; save(); }
      return d.stats[k] || 0;
    },
    stats: function () { return load().stats; },
    best: function (wave, score) {
      var d = load(), ch = false;
      if (wave > d.stats.bestWave) { d.stats.bestWave = wave; ch = true; }
      if (score > d.stats.bestScore) { d.stats.bestScore = score; ch = true; }
      if (ch) save(true);
      return d.stats;
    },
    /* 成就 */
    unlock: function (id) {
      var d = load();
      if (d.achievements.indexOf(id) >= 0) return false;
      d.achievements.push(id); save(true);
      try { root.dispatchEvent && root.dispatchEvent(new CustomEvent('glow:ach', { detail: id })); } catch (e) {}
      return true;
    },
    hasAch: function (id) { return load().achievements.indexOf(id) >= 0; },
    achievements: function () { return load().achievements.slice(); },
    /* 结局 */
    ending: function (id) {
      var d = load();
      if (d.endings.indexOf(id) >= 0) return false;
      d.endings.push(id); save(true);
      try { root.dispatchEvent && root.dispatchEvent(new CustomEvent('glow:ending', { detail: id })); } catch (e) {}
      return true;
    },
    endings: function () { return load().endings.slice(); },
    /* 永久强化（升级卡累积） */
    addPerk: function (id) { var d = load(); if (d.perks.indexOf(id) >= 0) return false; d.perks.push(id); save(true); return true; },
    perks: function () { return load().perks.slice(); },
    hasPerk: function (id) { return load().perks.indexOf(id) >= 0; },
    /* 连杀 */
    streak: function (n) {
      var d = load();
      if (n > d.streakBest) { d.streakBest = n; if (n > d.stats.bestStreak) d.stats.bestStreak = n; save(); }
      return d.streakBest;
    },
    /* 重置（设置界面用，需二次确认） */
    reset: function () { cache = def(); save(true); return cache; },
    /* 导出当前档案（给存档保险库用） */
    dump: function () { return JSON.parse(JSON.stringify(load())); },
    restore: function (o) { if (o && typeof o === 'object') { cache = o; save(true); } },
    flush: function () { save(true); }
  };

  /* ---------- 5 档难度倍率 ---------- */
  var DIFF = {
    easy:   { name: '简单',   hp: 0.7,  spd: 0.85, dmg: 0.6, spawn: 1.35, cap: 0.7,  rage: 0.25, boss: 0.7, score: 0.8 },
    normal: { name: '普通',   hp: 1.0,  spd: 1.0,  dmg: 1.0, spawn: 1.0,  cap: 1.0,  rage: 0.35, boss: 1.0, score: 1.0 },
    hard:   { name: '困难',   hp: 1.4,  spd: 1.12, dmg: 1.3, spawn: 0.82, cap: 1.25, rage: 0.4,  boss: 1.3, score: 1.25 },
    nightmare:{ name: '噩梦', hp: 1.9,  spd: 1.25, dmg: 1.7, spawn: 0.68, cap: 1.5,  rage: 0.45, boss: 1.7, score: 1.6 },
    hell:   { name: '地狱',   hp: 2.6,  spd: 1.4,  dmg: 2.2, spawn: 0.55, cap: 1.8,  rage: 0.5,  boss: 2.2, score: 2.0,
              flavor: '我是个遗憾。 —— 卡在循环里的旧原型' }
  };
  var DIFFAPI = {
    get: function (id) { return DIFF[id || META.difficulty()] || DIFF.normal; },
    list: function () { var o = []; for (var k in DIFF) if (DIFF.hasOwnProperty(k)) { var d = DIFF[k]; o.push({ id: k, name: d.name, flavor: d.flavor || '' }); } return o; },
    scale: function (base, key) { var d = DIFF[META.difficulty()] || DIFF.normal; return base * (d[key] == null ? 1 : d[key]); }
  };

  /* ---------- 崩溃前强制落盘 ---------- */
  try {
    var flush = function () { META.flush(); };
    root.addEventListener('pagehide', flush);
    root.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  } catch (e) {}

  root.GLOW_META = META;
  root.GLOW_DIFF = DIFFAPI;

  /* 把进度计时挂到 playTime */
  try { setInterval(function () { META.stat('playTime', 15); }, 15000); } catch (e) {}

  console.log('%c[辉光] 难度+成长已接入永不丢档','color:#ff8a8a');
})(typeof window !== 'undefined' ? window : this);
