/* ============================================================
 * weaponModelsBridge.js — A：30 型号接入实战（不改动 weapons.js）
 * ------------------------------------------------------------
 * 原理：
 *  · weapons.js 生成 GUNS 时按「枪种」给数值（制式手枪 / 改良手枪…）
 *  · 本文件在 GUNS 生成后，按「型号」覆盖数值与名字、皮肤色
 *  · 结果：每把枪 = 型号基准 × 稀有度倍率，型号之间真正有区别
 *  · 商店列表会按型号分组显示（制式款用型号名，稀有款带型号前缀）
 *  · 不触碰开火逻辑（tryFire 读的仍是 GUNS 里的数值），风险最低
 * 依赖：weaponModels.js 必须先于本文件加载
 * ============================================================ */
(function () {
  'use strict';
  var W = window;
  if (!W.GLOW_WEAPONS || !W.GUNS || !W.CLASSES) return;
  if (W.GLOW_MODELS_APPLIED) return;

  var WM = W.GLOW_WEAPONS;
  /* 枪种 → 型号列表（按 tier 排序，T1 作为制式款） */
  var byCls = {};
  WM.MODELS.forEach(function (m) { (byCls[m.cls] = byCls[m.cls] || []).push(m); });
  Object.keys(byCls).forEach(function (k) {
    byCls[k].sort(function (a, b) { return (a.tier || 1) - (b.tier || 1); });
  });

  /* 稀有度倍率（与 weapons.js RARITY 对齐） */
  var RAR_MUL = [1.0, 1.35, 1.8, 2.4, 3.2];
  var RAR_RATE = [1, 1, 0.92, 0.92, 0.92]; // 高稀有射速略快（沿用原逻辑）

  function pickModel(cls, rar, idxInRar) {
    var list = byCls[cls];
    if (!list || !list.length) return null;
    var t1 = list.filter(function (m) { return (m.tier || 1) <= 1; });
    if (rar <= 0) return t1[idxInRar % t1.length] || list[0];   // 制式：只用基础型号（M416/S686/Kar98k…）
    /* 稀有款：全部型号轮转（含 T1，如 改良M416 / 军用AKM），同稀有度也能出不同型号 */
    return list[idxInRar % list.length];
  }

  /* 每 (枪种,稀有度) 计数，用于轮转型号 */
  var cnt = {};
  var GUNS = W.GUNS;
  for (var i = 0; i < GUNS.length; i++) {
    var g = GUNS[i];
    var m = pickModel(g.cls, g.rar || 0, (cnt[g.cls + '_' + g.rar] = (cnt[g.cls + '_' + g.rar] || 0) + 1) - 1);
    if (!m) continue;
    var s = WM.applyModel(m.id);           // 合并枪种基准 + 型号系数
    var rm = RAR_MUL[g.rar || 0] || 1;
    var rr = RAR_RATE[g.rar || 0] || 1;

    g.model = m.id;
    g.modelName = m.name;
    g.modelTier = m.tier || 1;
    g.skinBase = m.skin || g.skinBase || null;

    /* 制式款：直接用型号名（如 S686、M416）；稀有款：型号名 + 随机词缀名 */
    if ((g.rar || 0) === 0) {
      g.name = m.name;
    } else {
      g.name = m.name + '·' + g.name;
    }

    /* 数值：型号基准 × 稀有度（伤害按稀有度倍率，射速/弹匣按型号为主） */
    g.dmg = Math.max(1, Math.round(s.dmg * rm * (0.9 + Math.random() * 0.25)));
    g.rate = +(s.rate * rr).toFixed(4);
    g.mag = Math.round(s.mag * (1 + (g.rar || 0) * 0.08));
    g.spread = +(s.spread * ((g.rar || 0) >= 3 ? 0.85 : 1)).toFixed(5);
    g.spd = Math.round(s.speed * (1 + (g.rar || 0) * 0.05));
    g.head = s.hs;
    g.rec = s.rec;
    g.pellets = s.pellets || 1;
    g.auto = s.auto;
    if (m.id === 'm16a4') g.burst = 3;      // 三连发标记（供逻辑读取，无则忽略）
    if (m.id === 'dbs') g.auto = true;      // DBS 半自动连喷
  }

  /* 武器实例皮肤：制式款用型号皮肤色（若渲染层读 g.skin 则用之） */
  W.GLOW_MODELS_APPLIED = true;
  W.GLOW_MODEL_OF_GUN = function (id) {
    var g = GUNS[id];
    if (!g || !g.model) return null;
    return WM.byId(g.model);
  };

  /* ---- 商店按型号分组排序：同枪种排在一起，型号 tier 低的在前 ---- */
  try {
    var order = {};
    WM.MODELS.forEach(function (m, i) { order[m.id] = i; });
    GUNS.sort(function (a, b) {
      if (a.cls !== b.cls) {
        var ca = 99, cb = 99;
        W.CLASSES.forEach(function (c, i) { if (c.id === a.cls) ca = i; if (c.id === b.cls) cb = i; });
        return ca - cb;
      }
      if ((a.rar || 0) !== (b.rar || 0)) return (a.rar || 0) - (b.rar || 0);
      return (order[a.model] || 0) - (order[b.model] || 0);
    });
    /* 排序后修正 id 与 inventory 映射 */
    var remap = {};
    GUNS.forEach(function (g, i) { remap[g.id] = i; g.id = i; });
    if (W.inventory) {
      W.inventory = W.inventory.map(function (id) { return remap[id]; }).filter(function (x) { return typeof x === 'number'; });
    }
    if (W.saveData && W.saveData.inventory) {
      W.saveData.inventory = W.saveData.inventory.map(function (id) { return remap[id]; }).filter(function (x) { return typeof x === 'number'; });
    }
    if (typeof W.gunById === 'function') { /* GUNS 是同一引用，gunById 仍可用 */ }
  } catch (e) { /* 排序失败不影响功能 */ }

  /* 暴露：给 UI / 调试用 */
  W.GLOW_GUN_MODELS = true;
})();
