/* =========================================================
 * redeem.js — 兑换码奖励定义 + 「三把枪皮自选」弹窗
 *  辉光NB666 的奖励已改为：三把枪皮自选（传说三选三，可重复类型）
 *  依赖：skins.js（SKIN_BY_ID / SKIN_RAR_NAME）、skinfx.js（可选）
 * ========================================================= */
(function (root) {
  'use strict';

  /* ---------------- 兑换码奖励表 ---------------- */
  // pickSkins: n = 可自选枪皮数量；pool = 可选池（皮肤 id）
  var ALL_SKINS = ['blood_moon','crimson_gold','void_reaper','fox','neon','carbon','sand','jade',
    'camo','lava','abyss','goldfoil','storm','rose','hunter','tiger','pixel','ice','toxic','plasma',
    'shadow','sunset','marble','rust'];

  /* 全附魔神枪：7 种武器附魔 + 2 种枪种专属附魔 全部装上 */
  var GOD_GUN_ENCHANTS = ['armorbreak','burn','poison','frost','chain','vampire','burst','deadeye','infmag'];
  var GOD_GUN = {
    name: '辉光·万象裁决',
    cls: 'rifle', clsName: '突击步枪',
    dmg: 68, head: 2.6, rate: 0.06, mag: 60, spread: 0.004, spd: 70, rec: 0.008,
    ench: 'burn', clench: 'deadeye', allEnch: GOD_GUN_ENCHANTS.slice(),
    god: 1, color: '#ffd54f', rarName: '传说金武'
  };

  var CODES = {
    /* 全皮肤兑换码：解锁全部 24 套皮肤，开局可自选一把全附魔神枪 */
    '辉光NB666WMSSSUE': {
      name: '辉光NB666WMSSSUE',
      desc: '全皮肤解锁 + 全附魔神枪自选',
      allSkins: true,
      godGun: true,
      core: 0,
      once: true
    },
    /* 旧码兼容：仍可按三把传说枪皮领取 */
    '辉光NB666': {
      name: '辉光NB666',
      desc: '三把传说枪皮自选',
      pickSkins: { n: 3, pool: ['blood_moon','crimson_gold','void_reaper'], allowRepeat: true },
      core: 0, once: true
    }
  };

  function getCode(v) { return CODES[(v || '').trim()] || null; }

  /* ---------------- 状态 ---------------- */
  var _pending = null;   // 当前正在领取的兑换码
  var _picks = [];       // 已选皮肤 id
  var _onDone = null;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* ---------------- 弹窗 ---------------- */
  function openPicker(codeDef, codeStr, onDone) {
    _pending = codeDef; _picks = []; _onDone = onDone || null;
    var mask = document.getElementById('skinPick');
    if (!mask) { mask = document.createElement('div'); mask.id = 'skinPick'; document.body.appendChild(mask); }
    mask.style.cssText = 'position:fixed;inset:0;z-index:99;background:rgba(4,0,2,.82);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box';
    var total = (codeDef.pickSkins && codeDef.pickSkins.n) || 3;
    var isAll = !!codeDef.allSkins;
    mask.innerHTML =
      '<div style="width:100%;max-width:460px;max-height:86vh;overflow:auto;background:linear-gradient(180deg,#1a0608,#0d0304);' +
      'border:1px solid rgba(255,42,42,.45);border-radius:10px;padding:14px;box-shadow:0 0 24px rgba(255,0,32,.25)">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">' +
          '<div style="color:#ffd54f;font-weight:700;font-size:16px">🎁 兑换成功 · ' + (isAll ? '全皮肤解锁' : '枪皮自选') + '</div>' +
          '<div id="spClose" style="color:#ff8a8a;cursor:pointer;font-size:18px">✕</div>' +
        '</div>' +
        '<div style="color:#e8c0c4;font-size:12px;line-height:1.6;margin-bottom:10px">' +
          '兑换码 <b style="color:#ffd54f">' + esc(codeStr || '') + '</b> 奖励：<b style="color:#ff5252">' + total + ' 把枪皮自选</b>。<br>' +
          '点选下方皮肤加入领取清单，选满 ' + total + ' 把后点「确认领取」。' +
        '</div>' +
        '<div id="spSlots" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"></div>' +
        '<div id="spList" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px"></div>' +
        '<div id="spOk" style="margin-top:12px;text-align:center;padding:9px;border-radius:6px;background:rgba(255,42,42,.18);' +
          'border:1px solid rgba(255,42,42,.5);color:#ffd54f;font-weight:700;cursor:pointer">确认领取</div>' +
      '</div>';
    mask.querySelector('#spClose').onclick = closePicker;
    mask.querySelector('#spOk').onclick = confirmPicks;
    renderPicker();
    return mask;
  }

  function renderPicker() {
    var def = _pending, cfg = (def && def.pickSkins) || { n: 3, pool: [] };
    var mask = document.getElementById('skinPick'); if (!mask) return;
    var slots = mask.querySelector('#spSlots'), list = mask.querySelector('#spList');
    var ok = mask.querySelector('#spOk');
    if (def && def.allSkins) {
      /* 全皮肤码：皮肤已全解锁，这里只选「神枪外观」，单选 */
      if (!_picks.length) _picks.push('blood_moon');
      slots.innerHTML = '<div style="color:#ffd54f;font-size:12px">🔫 神枪外观：</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<div data-gi="1" style="padding:4px 9px;border-radius:5px;font-size:11px;cursor:pointer;border:1px solid rgba(255,213,79,.6);' +
        'background:rgba(255,213,79,.16);color:#ffd54f">✦ 专属·万象</div></div>';
      var gd = GOD_GUN;
      slots.querySelector('[data-gi]').onclick = function () {
        _picks = ['__god__'];
        mask.querySelector('#spList').style.opacity = '0.45';
        toast2('神枪自带专属外观，也可在皮肤里换');
      };
      list.innerHTML = '';
      var all = (typeof root.SKINS === 'object') ? root.SKINS : null;
      var hill = document.createElement('div');
      hill.style.cssText = 'grid-column:1/-1;color:#ff8a8a;font-size:11px;margin-bottom:2px';
      hill.textContent = '或选一套已解锁皮肤当神枪外观：';
      list.appendChild(hill);
      ALL_SKINS.forEach(function (pid) {
        var s2 = root.SKIN_BY_ID && root.SKIN_BY_ID[pid]; if (!s2) return;
        var on = _picks[0] === pid;
        var d = document.createElement('div');
        d.className = 'spItem';
        d.dataset.id = pid;
        d.style.cssText = 'padding:7px;border-radius:6px;cursor:pointer;text-align:center;font-size:11px;' +
          'border:1px solid ' + (on ? 'rgba(255,213,79,.9)' : 'rgba(255,82,82,.3)') + ';' +
          'background:' + (on ? 'rgba(255,213,79,.16)' : 'rgba(255,255,255,.03)') + ';color:' + (on ? '#ffd54f' : '#e8c0c4');
        d.innerHTML = '<div style="font-weight:700">' + esc(s2.n || pid) + '</div>' +
          '<div style="opacity:.7;margin-top:2px">' + esc(s2.rar || '') + '</div>';
        d.onclick = function () { _picks = [pid]; renderPicker(); };
        list.appendChild(d);
      });
      list.style.opacity = '1';
      ok.textContent = '确认领取（神枪 + 全 skin 皮肤）'.replace('skin', '');
      return;
    }
    slots.innerHTML = '';
    for (var i = 0; i < cfg.n; i++) {
      (function (ix) {
        var e = document.createElement('div');
        var pid = _picks[ix];
        var s = pid && root.SKIN_BY_ID && root.SKIN_BY_ID[pid];
        e.style.cssText = 'padding:4px 9px;border-radius:5px;font-size:11px;cursor:pointer;' +
          'border:1px solid ' + (s ? 'rgba(255,213,79,.7)' : 'rgba(255,82,82,.35)') + ';' +
          'background:' + (s ? 'rgba(255,213,79,.14)' : 'rgba(255,255,255,.03)') + ';color:' + (s ? '#ffd54f' : '#ff8a8a');
        e.textContent = s ? (s.n + ' ✕') : ('空槽 ' + (ix + 1));
        e.onclick = function () { if (_picks[ix]) { _picks.splice(ix, 1); renderPicker(); } };
        slots.appendChild(e);
      })(i);
    }
    list.innerHTML = '';
    (cfg.pool || []).forEach(function (pid) {
      var s = root.SKIN_BY_ID && root.SKIN_BY_ID[pid]; if (!s) return;
      var cnt = _picks.filter(function (x) { return x === pid; }).length;
      var d = document.createElement('div');
      d.className = 'spItem';
      d.dataset.id = pid;
      var full = _picks.length >= cfg.n && cnt === 0;
      d.style.cssText = 'padding:7px;border-radius:6px;cursor:pointer;text-align:center;font-size:11px;' +
        'border:1px solid ' + (cnt ? 'rgba(255,213,79,.9)' : 'rgba(255,82,82,.3)') + ';' +
        'background:' + (cnt ? 'rgba(255,213,79,.16)' : 'rgba(255,255,255,.03)') + ';color:' + (cnt ? '#ffd54f' : '#e8c0c4') +
        (full ? ';opacity:.45' : '');
      d.innerHTML = '<div style="font-weight:700">' + esc(s.n || pid) + '</div>' +
        (cnt ? '<div style="color:#ffd54f;margin-top:2px">已选 ×' + cnt + '</div>'
             : '<div style="opacity:.7;margin-top:2px">' + esc(s.rar || '') + '</div>');
      list.appendChild(d);
    });
    Array.prototype.forEach.call(list.querySelectorAll('.spItem'), function (el) {
      el.onclick = function () { togglePick(el.dataset.id); };
    });
    ok.textContent = '确认领取' + (_picks.length ? '（' + _picks.length + '/' + cfg.n + '）' : '');
  }

  function togglePick(id) {
    var cfg = (_pending && _pending.pickSkins) || { n: 3, allowRepeat: true };
    var i = _picks.indexOf(id);
    if (i >= 0) {
      // 不允许重复时点已选=取消；允许重复时点已选不动作（用槽位✕移除）
      if (!cfg.allowRepeat) { _picks.splice(i, 1); renderPicker(); }
      return;
    }
    if (cfg.allowRepeat) { if (_picks.length < cfg.n) _picks.push(id); }
    else if (_picks.length < cfg.n) { _picks.push(id); }
    renderPicker();
  }

  function confirmPicks() {
    var def = _pending || {};
    /* ---- 全皮肤 + 神枪 ---- */
    if (def.allSkins) {
      var owned = (typeof root.ownedSkins !== 'undefined' && root.ownedSkins) || null;
      if (owned) { ALL_SKINS.forEach(function (pid) { owned[pid] = 1; }); }
      var picked = (_picks && _picks[0]) || 'blood_moon';
      if (picked === '__god__') picked = 'blood_moon';
      root._godGunPending = { skin: picked, gun: GOD_GUN };
      root.RedeemState = root.RedeemState || {};
      root.RedeemState.godGunSkin = picked;
      if (root.character && root.character.setSkin) root.character.setSkin(picked);
      var codeStr2 = def.name;
      closePicker();
      toast2('已解锁全部皮肤，请在开局选择神枪');
      if (_onDone) _onDone({ code: codeStr2, allSkins: true, godGunSkin: picked });
      return;
    }
    var cfg = def.pickSkins || { n: 3 };
    if (_picks.length < cfg.n) { toast2('还需选择 ' + (cfg.n - _picks.length) + ' 把枪皮'); return; }
    var owned2 = (typeof root.ownedSkins !== 'undefined' && root.ownedSkins) || null;
    var names = [];
    _picks.forEach(function (pid) {
      var s = root.SKIN_BY_ID && root.SKIN_BY_ID[pid]; if (!s) return;
      names.push(s.n);
      if (owned2) owned2[pid] = 1;
      if (!root._redeemEquipped) { root.curSkin = pid; root._redeemEquipped = 1; }
    });
    if (root.character && root.character.setSkin && root.curSkin) root.character.setSkin(root.curSkin);
    var codeStr = def.name;
    closePicker();
    toast2('领取成功：' + names.join(' / '));
    if (_onDone) _onDone({ code: codeStr, skins: _picks.slice(), names: names });
  }

  function closePicker() { var m = document.getElementById('skinPick'); if (m) m.style.display = 'none'; _pending = null; }

  function toast2(t) {
    var e = document.getElementById('saveMsg');
    if (e) { e.textContent = t; return; }
    var d = document.createElement('div');
    d.textContent = t;
    d.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:120;padding:8px 14px;border-radius:6px;' +
      'background:rgba(10,0,2,.9);border:1px solid rgba(255,42,42,.5);color:#ffd54f;font-size:13px';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 1600);
  }

  root.Redeem = {
    CODES: CODES, getCode: getCode, openPicker: openPicker, closePicker: closePicker,
    ALL_SKINS: ALL_SKINS, GOD_GUN: GOD_GUN,
    /* 供存档记录：已领取的兑换码 */
    markUsed: function (st, code) { st = st || {}; st.codes = st.codes || {}; st.codes[code] = 1; return st; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
