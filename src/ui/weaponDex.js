/* ============================================================
 * weaponDex.js — 武器图鉴 / 军械库 UI（B）
 * ------------------------------------------------------------
 * · 纯展示，不改战斗逻辑，零风险
 * · 数据来自 window.GLOW_DEX()（weaponModels.js）
 * · 打开方式：
 *     1) 点大厅 .cd-btn[data-dex] 或 #btnDex
 *     2) 控制台 GLOWDEX.open()
 * ============================================================ */
(function () {
  'use strict';
  var W = window, D = document;
  var root = null, curCls = 'all', curSel = null;

  function $(s, c) { return (c || D).querySelector(s); }
  function el(tag, cls, txt) {
    var e = D.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function hex(n) { return '#' + ('000000' + (n || 0x888888).toString(16)).slice(-6); }

  /* ---------- 样式（自包含，不依赖外部 css） ---------- */
  var CSS = [
    '#glowdex{position:fixed;inset:0;z-index:9000;background:rgba(6,7,9,.94);',
    'font-family:"WenQuanYi Micro Hei",system-ui,sans-serif;color:#e8eaed;display:none;',
    'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}',
    '#glowdex.on{display:flex;flex-direction:column}',
    '#glowdex .gd-hd{padding:14px 16px 10px;border-bottom:1px solid rgba(230,57,70,.35);',
    'display:flex;align-items:center;gap:10px;background:linear-gradient(180deg,rgba(230,57,70,.14),transparent)}',
    '#glowdex .gd-hd h2{margin:0;font-size:17px;letter-spacing:3px;font-weight:800;',
    'background:linear-gradient(90deg,#fff,#ffd0d0 30%,#e63946 70%,#8a1010);',
    '-webkit-background-clip:text;background-clip:text;color:transparent}',
    '#glowdex .gd-hd .gd-sub{font-size:10px;color:#8a8f98;letter-spacing:2px}',
    '#glowdex .gd-x{margin-left:auto;width:30px;height:30px;border:1px solid rgba(230,57,70,.4);',
    'background:rgba(0,0,0,.4);color:#e63946;font-size:16px;cursor:pointer;line-height:1}',
    '#glowdex .gd-tabs{display:flex;gap:6px;padding:10px 12px;overflow-x:auto;',
    'border-bottom:1px solid rgba(255,255,255,.07);scrollbar-width:none}',
    '#glowdex .gd-tabs::-webkit-scrollbar{display:none}',
    '#glowdex .gd-tab{flex:0 0 auto;padding:6px 12px;font-size:11px;letter-spacing:1px;',
    'border:1px solid rgba(255,255,255,.12);background:rgba(0,0,0,.35);color:#9aa0a8;cursor:pointer;',
    'clip-path:polygon(5px 0,100% 0,100% calc(100% - 5px),calc(100% - 5px) 100%,0 100%,0 5px)}',
    '#glowdex .gd-tab.on{color:#fff;border-color:rgba(230,57,70,.7);',
    'background:linear-gradient(135deg,rgba(230,57,70,.3),rgba(0,0,0,.4))}',
    '#glowdex .gd-body{flex:1;overflow-y:auto;padding:10px 12px 16px;-webkit-overflow-scrolling:touch}',
    '#glowdex .gd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}',
    '#glowdex .gd-card{position:relative;border:1px solid rgba(255,255,255,.1);',
    'background:linear-gradient(160deg,rgba(255,255,255,.05),rgba(0,0,0,.4));',
    'padding:9px 10px;cursor:pointer;overflow:hidden;',
    'clip-path:polygon(7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px);',
    'transition:transform .12s,border-color .12s}',
    '#glowdex .gd-card:active{transform:scale(.98)}',
    '#glowdex .gd-card.on{border-color:rgba(230,57,70,.75);box-shadow:0 0 0 1px rgba(230,57,70,.4),0 0 14px rgba(230,57,70,.2)}',
    '#glowdex .gd-card .gd-bar{position:absolute;left:0;top:0;bottom:0;width:3px}',
    '#glowdex .gd-card .gd-nm{font-size:13px;font-weight:800;letter-spacing:1px;margin-bottom:2px}',
    '#glowdex .gd-card .gd-cl{font-size:9px;color:#8a8f98;letter-spacing:1px}',
    '#glowdex .gd-card .gd-kv{display:flex;gap:8px;margin-top:6px;font-size:9px;color:#a8adb5;flex-wrap:wrap}',
    '#glowdex .gd-card .gd-kv b{color:#e8eaed;font-weight:700}',
    '#glowdex .gd-card .gd-tier{position:absolute;right:7px;top:6px;font-size:8px;',
    'padding:1px 4px;border:1px solid rgba(255,255,255,.16);color:#9aa0a8}',
    '#glowdex .gd-card .gd-sw{display:inline-block;width:8px;height:8px;margin-right:3px;border:1px solid rgba(255,255,255,.2)}',
    '#glowdex .gd-det{margin-top:10px;border:1px solid rgba(230,57,70,.3);background:rgba(0,0,0,.45);padding:11px}',
    '#glowdex .gd-det h3{margin:0 0 3px;font-size:15px;letter-spacing:1px}',
    '#glowdex .gd-det .gd-ds{font-size:10px;color:#9aa0a8;margin-bottom:8px;line-height:1.5}',
    '#glowdex .gd-row{display:flex;height:7px;background:rgba(255,255,255,.07);margin:5px 0 2px}',
    '#glowdex .gd-row i{display:block;height:100%;background:linear-gradient(90deg,#e63946,#ff8a3d)}',
    '#glowdex .gd-lb{font-size:9px;color:#8a8f98;letter-spacing:1px;display:flex;justify-content:space-between}',
    '#glowdex . gd-lb b{color:#e8eaed}',
    '#glowdex .gd-st{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:8px}',
    '#glowdex .gd-st div{font-size:9px;color:#8a8f98;background:rgba(255,255,255,.04);padding:4px 6px}',
    '#glowdex .gd-st div b{display:block;font-size:12px;color:#e8eaed;margin-top:1px}',
    '#glowdex .gd-ft{padding:8px 12px;border-top:1px solid rgba(255,255,255,.07);',
    'font-size:9px;color:#6d7278;letter-spacing:1px;line-height:1.6}',
    '#glowdex .gd-empty{padding:24px;text-align:center;color:#6d7278;font-size:11px}'
  ].join('');

  function injectCSS() {
    if (D.getElementById('glowdex-css')) return;
    var s = D.createElement('style');
    s.id = 'glowdex-css';
    s.textContent = CSS;
    D.head.appendChild(s);
  }

  /* ---------- 卡片 ---------- */
  function card(m) {
    var c = el('div', 'gd-card');
    c.dataset.id = m.id;
    var skin = m.skin || {};
    var bar = el('i', 'gd-bar');
    bar.style.background = 'linear-gradient(180deg,' + hex(skin.hl) + ',' + hex(skin.body) + ')';
    c.appendChild(bar);

    c.appendChild(el('div', 'gd-nm', m.name));
    c.appendChild(el('div', 'gd-cl', (W.GLOW_MODEL ? W.GLOW_MODEL(m.id).clsName : m.cls) + ' · ' + (skin.tex || '制式')));

    var kv = el('div', 'gd-kv');
    kv.innerHTML = 'DMG<b>' + m.dmg + '</b>RPM<b>' + m.rpm + '</b>MAG<b>' + m.mag + '</b>';
    c.appendChild(kv);

    var t = el('div', 'gd-tier', 'T' + (m.tier || 1));
    c.appendChild(t);
    return c;
  }

  /* ---------- 详情 ---------- */
  function detail(m) {
    var s = W.GLOW_MODEL ? W.GLOW_MODEL(m.id) : null;
    var d = el('div', 'gd-det');
    var skin = m.skin || {};

    var h = el('h3', null, m.name);
    h.style.color = hex(skin.hl);
    d.appendChild(h);
    d.appendChild(el('div', 'gd-ds', m.desc + '　[' + (skin.tex || '制式') + ']'));

    function bar(label, pct, val) {
      var wrap = el('div');
      var lb = el('div', 'gd-lb');
      lb.innerHTML = '<span>' + label + '</span><b>' + val + '</b>';
      var r = el('div', 'gd-row');
      var i = el('i');
      i.style.width = Math.max(3, Math.min(100, pct)) + '%';
      r.appendChild(i);
      wrap.appendChild(lb); wrap.appendChild(r);
      return wrap;
    }

    if (s) {
      d.appendChild(bar('伤害', s.dmg / 1.5, s.dmg + (s.pellets > 1 ? ' ×' + s.pellets + '弹丸' : '')));
      d.appendChild(bar('射速', s.rpm / 12, s.rpm + ' RPM'));
      d.appendChild(bar('稳定', (1.5 - s.rec) / 1.5 * 100, '后坐 ' + s.rec.toFixed(3)));
      d.appendChild(bar('精准', (0.02 - s.spread) / 0.02 * 100, '散布 ' + s.spread.toFixed(4)));

      var st = el('div', 'gd-st');
      var items = [
        ['爆头倍率', '×' + s.hs],
        ['弹匣', s.mag],
        ['换弹', s.reload + 's'],
        ['DPS', s.dps],
        ['持续DPS', s.tdps],
        ['射程', Math.round(s.speed)]
      ];
      items.forEach(function (p) {
        var o = el('div');
        o.innerHTML = p[0] + '<b>' + p[1] + '</b>';
        st.appendChild(o);
      });
      d.appendChild(st);
    }

    /* 皮肤配色条 */
    var sw = el('div', 'gd-kv');
    sw.style.marginTop = '7px';
    ['body', 'grip', 'metal', 'hl'].forEach(function (k) {
      var b = el('span', 'gd-sw');
      b.style.background = hex(skin[k]);
      b.title = k + ':' + hex(skin[k]);
      sw.appendChild(b);
    });
    sw.appendChild(el('span', null, '普通皮肤配色'));
    sw.style.color = '#8a8f98';
    d.appendChild(sw);
    return d;
  }

  /* ---------- 渲染 ---------- */
  function render() {
    var body = $('.gd-body', root);
    if (!body) return;
    body.textContent = '';

    var groups = W.GLOW_DEX ? W.GLOW_DEX() : [];
    if (!groups.length) {
      body.appendChild(el('div', 'gd-empty', '武器数据未载入（weaponModels.js）'));
      return;
    }

    /* 分类页签 */
    var tabs = $('.gd-tabs', root);
    tabs.textContent = '';
    var all = el('div', 'gd-tab' + (curCls === 'all' ? ' on' : ''), '全部');
    all.onclick = function () { curCls = 'all'; curSel = null; render(); };
    tabs.appendChild(all);
    groups.forEach(function (g) {
      var t = el('div', 'gd-tab' + (curCls === g.cls ? ' on' : ''), g.name);
      t.onclick = function () { curCls = g.cls; curSel = null; render(); };
      tabs.appendChild(t);
    });

    var list = [];
    groups.forEach(function (g) {
      if (curCls === 'all' || curCls === g.cls) list = list.concat(g.list);
    });

    var grid = el('div', 'gd-grid');
    list.forEach(function (m) {
      var c = card(m);
      if (curSel === m.id) c.classList.add('on');
      c.onclick = function () { curSel = (curSel === m.id ? null : m.id); render(); };
      grid.appendChild(c);
    });
    body.appendChild(grid);

    var sel = curSel ? W.GLOW_WEAPONS.byId(curSel) : null;
    if (sel) body.appendChild(detail(sel));
  }

  /* ---------- 骨架 ---------- */
  function build() {
    injectCSS();
    root = D.createElement('div');
    root.id = 'glowdex';
    root.innerHTML =
      '<div class="gd-hd">' +
      '<div><h2>军 械 库</h2><div class="gd-sub">ARSENAL · ' +
      (W.GLOW_WEAPONS ? W.GLOW_WEAPONS.count : 0) + ' MODELS / 8 CLASSES</div></div>' +
      '<button class="gd-x">✕</button></div>' +
      '<div class="gd-tabs"></div>' +
      '<div class="gd-body"></div>' +
      '<div class="gd-ft">数据为普通皮肤基准值；配件 / 稀有度 / 附魔会在此基础上加成。点击卡片看详细手感参数。</div>';
    D.body.appendChild(root);
    $('.gd-x', root).onclick = close;
    root.onclick = function (e) { if (e.target === root) close(); };
  }

  function open() {
    if (!root) build();
    root.classList.add('on');
    curSel = null;
    render();
  }
  function close() { if (root) root.classList.remove('on'); }
  function toggle() { if (root && root.classList.contains('on')) close(); else open(); }

  /* 大厅按钮代理 */
  D.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var b = t.closest('[data-dex],#btnDex,.js-dex');
    if (b) { e.preventDefault(); toggle(); }
  });

  W.GLOWDEX = { open: open, close: close, toggle: toggle, render: render };
})();
