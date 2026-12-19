/* =========================================================
 * weaponui.js — 升级枪界面
 *  ・HUD：连杀计数 / 升级进度条 / 升级弹窗 / 击杀播报横幅
 *  ・面板：枪械升级台（24皮肤 + 5阶预览 + 特效说明）
 *  纯 DOM，注入一次即可，不依赖框架
 * ========================================================= */
(function (root) {
  'use strict';
  var WX = root.WeaponFX;
  var UI = root.WeaponUI = {};
  var el = {};
  var toastQ = [], toastBusy = false;

  var CSS = [
    '#wxHud{position:fixed;left:0;right:0;bottom:14vh;pointer-events:none;z-index:60;',
    'font-family:"Microsoft YaHei",sans-serif;display:flex;flex-direction:column;align-items:center;gap:6px}',
    '#wxStreak{font-size:26px;font-weight:800;letter-spacing:2px;color:#ffd54f;',
    'text-shadow:0 0 10px rgba(255,60,0,.9),0 0 24px rgba(255,0,51,.6);opacity:0;transition:opacity .18s}',
    '#wxStreak.on{opacity:1}',
    '#wxStreak small{font-size:13px;opacity:.75;letter-spacing:1px}',
    '#wxBar{width:230px;height:7px;border-radius:4px;background:rgba(0,0,0,.5);',
    'border:1px solid rgba(255,80,0,.45);overflow:hidden;opacity:.85}',
    '#wxBarFill{height:100%;width:0%;background:linear-gradient(90deg,#ff3d00,#ffab00,#ffd54f);',
    'box-shadow:0 0 10px rgba(255,170,0,.8);transition:width .3s}',
    '#wxLv{font-size:12px;color:#ffab00;letter-spacing:2px;text-shadow:0 0 6px rgba(255,80,0,.8)}',
    '#wxBanner{position:fixed;left:0;right:0;top:26vh;z-index:70;pointer-events:none;text-align:center}',
    '.wxB{display:inline-block;padding:9px 30px;font-size:22px;font-weight:800;letter-spacing:3px;color:#fff;',
    'background:linear-gradient(90deg,rgba(180,0,20,.0),rgba(200,0,25,.85),rgba(255,140,0,.85),rgba(180,0,20,.0));',
    'border-top:2px solid rgba(255,213,79,.8);border-bottom:2px solid rgba(255,213,79,.8);',
    'text-shadow:0 0 12px rgba(255,215,0,.9);transform:scale(.7);opacity:0;transition:all .3s cubic-bezier(.2,1.6,.4,1)}',
    '.wxB.on{transform:scale(1);opacity:1}',
    '#wxUp{position:fixed;inset:0;z-index:80;display:none;align-items:center;justify-content:center;',
    'background:radial-gradient(ellipse at center,rgba(120,0,10,.45),rgba(0,0,0,.82));pointer-events:auto}',
    '#wxUpCard{width:330px;padding:22px 20px;text-align:center;border-radius:14px;',
    'background:linear-gradient(160deg,rgba(40,6,10,.96),rgba(12,4,6,.97));',
    'border:1px solid rgba(255,180,0,.5);box-shadow:0 0 40px rgba(255,60,0,.45),inset 0 0 24px rgba(255,120,0,.12);',
    'font-family:"Microsoft YaHei",sans-serif;color:#ffe0b2}',
    '#wxUpCard h3{margin:0 0 4px;font-size:14px;letter-spacing:4px;color:#ff8f00}',
    '#wxUpCard .nm{font-size:27px;font-weight:800;color:#ffd54f;text-shadow:0 0 14px rgba(255,200,50,.8);margin:6px 0}',
    '#wxUpCard .lv{font-size:44px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(255,0,51,.9);line-height:1}',
    '#wxUpCard .ul{margin:12px 0 14px;font-size:12px;line-height:1.85;color:#ffcc80;text-align:left;',
    'background:rgba(255,80,0,.08);border-left:2px solid #ff9800;padding:8px 10px;border-radius:4px}',
    '#wxUpCard .ul b{color:#ffd54f}',
    '#wxUpBtn{padding:8px 30px;border:1px solid #ffb300;border-radius:20px;background:linear-gradient(90deg,#8e1400,#c62828);',
    'color:#ffe082;font-size:13px;font-weight:700;letter-spacing:2px;cursor:pointer}',
    '#wxUpBtn:active{transform:scale(.95)}',
    /* 升级台面板 */
    '#wxPanel{position:fixed;inset:0;z-index:75;display:none;background:rgba(6,2,3,.9);',
    'font-family:"Microsoft YaHei",sans-serif;color:#ffe0b2;overflow:auto}',
    '.wxWrap{max-width:760px;margin:0 auto;padding:16px 14px 40px}',
    '.wxHd{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}',
    '.wxHd h2{margin:0;font-size:19px;letter-spacing:3px;color:#ffd54f;text-shadow:0 0 10px rgba(255,60,0,.8)}',
    '.wxX{cursor:pointer;padding:5px 14px;border:1px solid rgba(255,150,0,.5);border-radius:14px;font-size:12px;color:#ffab00}',
    '.wxTier{display:flex;gap:6px;margin-bottom:12px}',
    '.wxT{flex:1;padding:8px 4px;text-align:center;border-radius:8px;font-size:11px;cursor:pointer;',
    'background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);color:#8d8d8d;transition:all .2s}',
    '.wxT.on{color:#fff;font-weight:700;transform:translateY(-2px)}',
    '.wxT b{display:block;font-size:15px;margin-top:3px}',
    '.wxCard{background:rgba(255,80,0,.06);border:1px solid rgba(255,120,0,.25);border-radius:10px;padding:12px;margin-bottom:10px}',
    '.wxCard h4{margin:0 0 8px;font-size:13px;color:#ffab00;letter-spacing:2px}',
    '.wxProg{height:9px;border-radius:5px;background:rgba(0,0,0,.5);overflow:hidden;margin:7px 0}',
    '.wxProg i{display:block;height:100%;background:linear-gradient(90deg,#ff3d00,#ffab00,#ffd54f);box-shadow:0 0 8px #ff9800}',
    '.wxSk{display:grid;grid-template-columns:repeat(4,1fr);gap:7px}',
    '.wxS{padding:7px 3px;text-align:center;border-radius:7px;font-size:10px;cursor:pointer;',
    'background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);color:#bdbdbd;transition:all .15s}',
    '.wxS.on{color:#fff;border-color:#ffd54f;background:rgba(255,180,0,.16);box-shadow:0 0 10px rgba(255,170,0,.35)}',
    '.wxS i{display:block;width:14px;height:14px;border-radius:50%;margin:0 auto 4px}',
    '.wxStat{display:flex;gap:8px;font-size:11px;color:#ffcc80;flex-wrap:wrap}',
    '.wxStat span{background:rgba(255,255,255,.05);padding:4px 8px;border-radius:4px}'
  ].join('');

  function boot() {
    if (el.hud) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

    var hud = document.createElement('div'); hud.id = 'wxHud';
    hud.innerHTML = '<div id="wxStreak"></div><div id="wxLv"></div><div id="wxBar"><div id="wxBarFill"></div></div>';
    document.body.appendChild(hud);

    var bn = document.createElement('div'); bn.id = 'wxBanner'; document.body.appendChild(bn);

    var up = document.createElement('div'); up.id = 'wxUp';
    up.innerHTML = '<div id="wxUpCard"><h3>W E A P O N   U P G R A D E</h3>' +
      '<div class="nm"></div><div class="lv"></div><div class="ul"></div>' +
      '<button id="wxUpBtn">确 认</button></div>';
    document.body.appendChild(up);

    el = {
      hud: hud, streak: document.getElementById('wxStreak'), lv: document.getElementById('wxLv'),
      fill: document.getElementById('wxBarFill'), bar: document.getElementById('wxBar'),
      banner: bn, up: up, upNm: up.querySelector('.nm'), upLv: up.querySelector('.lv'), upUl: up.querySelector('.ul')
    };
    document.getElementById('wxUpBtn').onclick = function () { el.up.style.display = 'none'; };
  }
  UI.boot = boot;

  /* ---------- HUD 刷新（每帧或按需） ---------- */
  function hud(gun) {
    if (!el.hud) return;
    var d = WX.get(gun), t = WX.TIERS[d.lv - 1], need = WX.needOf(d.lv);
    var prev = d.lv > 1 ? WX.TIERS[d.lv - 2].need : 0;
    var pct = d.lv >= 5 ? 100 : Math.max(0, Math.min(100, (d.exp - prev) / Math.max(1, need - prev) * 100));
    el.fill.style.width = pct.toFixed(0) + '%';
    el.lv.textContent = 'Lv.' + d.lv + ' ' + t.name + (d.lv >= 5 ? '  MAX' : '  ' + d.exp + '/' + need);
    el.lv.style.color = t.color;
    if (d.streak >= 2) {
      el.streak.innerHTML = d.streak + ' 连杀<small>  STREAK</small>';
      el.streak.className = 'on';
      el.streak.style.color = d.streak >= 8 ? '#ff1744' : (d.streak >= 5 ? '#ffab00' : '#ffd54f');
    } else el.streak.className = '';
  }
  UI.hud = hud;

  /* ---------- 击杀播报横幅 ---------- */
  function banner(txt, color) {
    if (!el.banner) return;
    var d = document.createElement('div');
    d.className = 'wxB';
    d.textContent = txt;
    if (color) d.style.borderColor = color;
    el.banner.appendChild(d);
    requestAnimationFrame(function () { d.classList.add('on'); });
    setTimeout(function () { d.classList.remove('on'); }, 1500);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1950);
  }
  UI.banner = banner;

  /* 连杀播报文案（仿和平精英淘汰播报） */
  var STREAK_TXT = {
    3: '三连击破', 4: '四连绝杀', 5: '大杀特杀', 6: '杀人如麻',
    7: '主宰战场', 8: '无人能挡', 10: '血月降临', 12: '终焉裁决'
  };
  function killToast(gun, opt) {
    var d = WX.get(gun);
    opt = opt || {};
    if (d.streak >= 3) {
      var t = STREAK_TXT[d.streak] || (d.streak + ' 连杀');
      banner(t + (opt.head ? '  · 爆头' : ''), d.lv >= 5 ? '#ffd54f' : '#ff5252');
    } else if (opt.head) banner('爆头', '#ff1744');
  }
  UI.killToast = killToast;

  /* ---------- 升级弹窗 ---------- */
  function levelUp(lv, name) {
    if (!el.up) return;
    var t = WX.TIERS[lv - 1] || WX.TIERS[4];
    var un = WX.UNLOCKS[lv] || [];
    el.upNm.textContent = name || t.name;
    el.upLv.textContent = 'Lv.' + lv;
    el.upLv.style.color = t.color;
    el.upUl.innerHTML = '<b>『' + t.name + '』 解锁</b><br>' + un.join('<br>');
    el.up.style.display = 'flex';
    banner('枪械进阶  Lv.' + lv, t.color);
  }
  UI.levelUp = levelUp;

  /* ---------- 升级台面板 ---------- */
  function panel(gun, skinId, onSkin) {
    boot();
    var sk = root.SkinFX;
    var old = document.getElementById('wxPanel');
    if (old) old.remove();
    var p = document.createElement('div'); p.id = 'wxPanel';
    var d = WX.get(gun), lv = d.lv;
    var stat = WX.statMul(gun);
    var cur = skinId || 'bloodstone';

    var tiers = WX.TIERS.map(function (t, i) {
      var n = i + 1, on = n === lv, ok = n <= lv;
      return '<div class="wxT' + (on ? ' on' : '') + '" data-lv="' + n + '" ' +
        'style="' + (ok ? 'border-color:' + t.color + ';background:' + t.color + '22;color:' + (on ? '#fff' : t.color) : 'opacity:.45') + '">' +
        (ok ? '' : '🔒') + t.short + '<b>Lv.' + n + '</b></div>';
    }).join('');

    var skins = sk.ids.map(function (id) {
      var s = sk.get(id);
      var col = '#' + s.trail.toString(16).padStart(6, '0');
      return '<div class="wxS' + (id === cur ? ' on' : '') + '" data-sk="' + id + '">' +
        '<i style="background:' + col + ';box-shadow:0 0 6px ' + col + '"></i>' + s.n + '</div>';
    }).join('');

    p.innerHTML = '<div class="wxWrap">' +
      '<div class="wxHd"><h2>升 级 枪 工 坊</h2><div class="wxX" id="wxClose">关闭</div></div>' +
      '<div class="wxCard"><h4>成长阶数</h4><div class="wxTier">' + tiers + '</div>' +
      '<div style="font-size:11px;color:#ffcc80">' + (lv >= 5 ? '已达最高阶 · 血月·终焉' : '进度 ' + d.exp + ' / ' + WX.needOf(lv)) + '</div>' +
      '<div class="wxProg"><i style="width:' + (lv >= 5 ? 100 : Math.min(100, d.exp / WX.needOf(lv) * 100)) + '%"></i></div>' +
      '<div class="wxStat"><span>伤害 ×' + stat.dmg.toFixed(2) + '</span><span>换弹 ×' + stat.rel.toFixed(2) +
      '</span><span>后坐 ×' + stat.rec.toFixed(2) + '</span><span>击杀 ' + d.kills + '</span><span>爆头 ' + d.headshots +
      '</span><span>最高连杀 ' + d.best + '</span></div></div>' +
      '<div class="wxCard"><h4>当前阶解锁内容</h4><div style="font-size:12px;line-height:1.9;color:#ffcc80">' +
      (WX.UNLOCKS[lv] || []).join('<br>') + '</div></div>' +
      '<div class="wxCard"><h4>皮肤特效（24 套）</h4><div class="wxSk">' + skins + '</div>' +
      '<div style="font-size:11px;color:#ffab00;margin-top:8px" id="wxSkDesc"></div></div>' +
      '</div>';
    document.body.appendChild(p);
    p.style.display = 'block';
    p.querySelector('#wxClose').onclick = function () { p.remove(); };

    function skDesc(id) {
      var s = sk.get(id);
      p.querySelector('#wxSkDesc').innerHTML = '『' + s.n + '』 ' + sk.desc(id) +
        '　击杀色 #' + s.kill.toString(16).padStart(6, '0');
    }
    skDesc(cur);
    p.querySelectorAll('.wxS').forEach(function (n) {
      n.onclick = function () {
        p.querySelectorAll('.wxS').forEach(function (x) { x.classList.remove('on'); });
        n.classList.add('on');
        var id = n.getAttribute('data-sk');
        skDesc(id);
        if (onSkin) onSkin(id);
      };
    });
    return p;
  }
  UI.panel = panel;

})(typeof window !== 'undefined' ? window : globalThis);
