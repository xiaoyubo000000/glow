/* =========================================================
 * weaponfx.js — 五级升级枪系统（仿和平精英升级枪机制）
 *  ・每把枪独立成长：击杀/命中攒经验 → 5 个等级
 *  ・每级解锁：新外观形态 + 专属击杀特效 + 专属音效 + 检视动作
 *  ・Lv5 额外解锁：专属击杀播报 / 淘汰王特效 / 枪身流光
 *  纯代码生成，不依赖任何外部素材
 * ========================================================= */
(function (root) {
  'use strict';
  var W = root.WeaponFX = {};

  /* ---------------- 五阶定义 ---------------- */
  var TIERS = [
    { lv:1, name:'制式形态',  short:'原厂',   color:'#9e9e9e', glow:0x000000, killExp:1, need:0    },
    { lv:2, name:'灼热形态',  short:'灼热',   color:'#ff5252', glow:0xff2200, killExp:1, need:12  },
    { lv:3, name:'猩红形态',  short:'猩红',   color:'#ff1744', glow:0xff0033, killExp:1, need:40  },
    { lv:4, name:'辉光形态',  short:'辉光',   color:'#ffab00', glow:0xff8800, killExp:2, need:110 },
    { lv:5, name:'血月·终焉', short:'终焉',   color:'#ffd54f', glow:0xffd000, killExp:2, need:260 }
  ];
  W.TIERS = TIERS;

  /* 每级解锁的奖励说明（UI 用） */
  var UNLOCKS = {
    1: ['基础枪模', '标准枪口火焰', '普通换弹'],
    2: ['枪身红色描边光', '命中火花升级', '击杀血爆特效', '专属检视：战术查看'],
    3: ['枪身流动能量纹', '曳光弹（红色）', '连杀计数框', '专属检视：翻转'],
    4: ['枪身脉冲光环', '命中爆裂粒子', '击杀十字火焰', '专属换弹动作', '专属检视：蛇形'],
    5: ['枪身金箔+流光拖尾', '血月裁决击杀（全屏）', '淘汰播报横幅', '连杀语音', '专属检视：抛接']
  };
  W.UNLOCKS = UNLOCKS;

  /* ---------------- 枪械成长数据 ---------------- */
  function blank() { return { exp:0, lv:1, kills:0, headshots:0, damage:0, streak:0, best:0, equipped:0 }; }

  var store = {};   // gunUid -> 成长数据
  W.store = store;

  function key(gun) {
    if (!gun) return 'default';
    return gun.uid || gun.id || (gun.cls + '_' + (gun.rarity || 1));
  }
  W.key = key;

  function get(gun) {
    var k = key(gun);
    if (!store[k]) store[k] = blank();
    return store[k];
  }
  W.get = get;

  function needOf(lv) { return (TIERS[Math.min(lv, 5) - 1] || TIERS[4]).need; }
  W.needOf = needOf;

  /* 加经验，返回 {levelUp, lv, exp, need} */
  function addExp(gun, n, reason) {
    var d = get(gun);
    if (d.lv >= 5) { d.exp = needOf(5); return { levelUp:false, lv:5, exp:d.exp, need:needOf(5), max:true }; }
    d.exp += n;
    var up = false;
    while (d.lv < 5 && d.exp >= needOf(d.lv + 1)) { d.lv++; up = true; }
    return { levelUp:up, lv:d.lv, exp:d.exp, need:needOf(d.lv), max:d.lv >= 5 };
  }
  W.addExp = addExp;

  /* 击杀计入（含连杀） */
  function onKill(gun, opt) {
    var d = get(gun); opt = opt || {};
    d.kills++;
    if (opt.head) d.headshots++;
    d.streak++;
    if (d.streak > d.best) d.best = d.streak;
    var t = TIERS[d.lv - 1];
    return addExp(gun, t.killExp + (opt.head ? 1 : 0), 'kill');
  }
  W.onKill = onKill;

  function onDamage(gun, amount) {
    var d = get(gun);
    d.damage += amount || 0;
    return addExp(gun, Math.max(1, Math.floor((amount || 0) / 25)), 'damage');
  }
  W.onDamage = onDamage;

  function breakStreak(gun) { var d = get(gun); d.streak = 0; }
  W.breakStreak = breakStreak;

  function tierOf(gun) { return TIERS[get(gun).lv - 1]; }
  W.tierOf = tierOf;
  function lvOf(gun) { return get(gun).lv; }
  W.lvOf = lvOf;

  /* ---------------- 存档 ---------------- */
  var SAVE_KEY = 'glow_weapon_upgrade_v1';
  function save() {
    try { root.localStorage && root.localStorage.setItem(SAVE_KEY, JSON.stringify(store)); } catch (e) {}
  }
  function load() {
    try {
      var s = root.localStorage && root.localStorage.getItem(SAVE_KEY);
      if (!s) return false;
      var o = JSON.parse(s);
      if (!o || typeof o !== 'object') return false;
      store = o;
      W.store = store;
      return true;
    } catch (e) { return false; }
  }
  function reset(gun) { if (gun) delete store[key(gun)]; else store = {}, W.store = store; }
  W.save = save; W.load = load; W.reset = reset;

  /* ---------------- 等级倍率（升级带来的实战收益） ---------------- */
  var STAT = [1.00, 1.00, 1.06, 1.13, 1.21, 1.32];   // 伤害倍率
  var RELD = [1.00, 1.00, 0.96, 0.92, 0.87, 0.80];   // 换弹时间倍率
  var RECD = [1.00, 1.00, 0.95, 0.90, 0.84, 0.76];   // 后坐倍率
  function statMul(gun) { var lv = lvOf(gun); return { dmg:STAT[lv], rel:RELD[lv], rec:RECD[lv] }; }
  W.statMul = statMul;

})(typeof window !== 'undefined' ? window : globalThis);
