/* =========================================================
 * lorebook.js —— 血色之书：大厅血书 → 目录 → 生物档案 / 故事背景
 * 依赖：Lore(data/lore.js)、Save(core/storage.js)
 * 暴露：root.LoreBook = { init, open, close, toggle, recordKill, unlocked, stats }
 *
 * 解锁规则：
 *   - 普通丧尸：首次击杀对应 tier 解锁
 *   - BOSS：首次击杀解锁
 *   - 终焉融合体 PRIME-00：通关普通模式（10波）解锁
 * 存档：Save 槽位内 key 'lore'，结构 { beasts:{key:1}, chapters:{id:1}, kills:{key:n} }
 * ========================================================= */
(function (root) {
  'use strict';

  var LS_KEY = 'glow_lore_v1';
  var state = { beasts: {}, chapters: {}, kills: {} };
  var built = false, curTab = 'archive', curSel = null, inited = false;

  /* ---------------- 存档读写（Save 不可用则退 localStorage） ---------------- */
  function load() {
    try {
      var Save = root.Save;
      if (Save && typeof Save.get === 'function') {
        var d = Save.get('lore');
        if (d && typeof d === 'object') { state = normalize(d); return; }
      }
      var raw = null;
      try { raw = localStorage.getItem(LS_KEY); } catch (e) { }
      if (raw) state = normalize(JSON.parse(raw));
    } catch (e) { state = { beasts: {}, chapters: {}, kills: {} }; }
  }
  function normalize(d) {
    return {
      beasts: d.beasts && typeof d.beasts === 'object' ? d.beasts : {},
      chapters: d.chapters && typeof d.chapters === 'object' ? d.chapters : {},
      kills: d.kills && typeof d.kills === 'object' ? d.kills : {}
    };
  }
  function save() {
    try {
      var Save = root.Save;
      if (Save && typeof Save.set === 'function') { Save.set('lore', state); return; }
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch (e) { }
  }

  /* ---------------- 解锁接口 ---------------- */
  function unlocked(key) { return !!state.beasts[key]; }
  function chapterRead(id) { return !!state.chapters[id]; }

  function unlockBeast(key) {
    if (!key || state.beasts[key]) return false;
    state.beasts[key] = 1;
    save();
    var b = root.Lore && root.Lore.getBeast(key);
    if (b) toast((b.boss ? '☠ BOSS档案解锁：' : '🧬 生物档案解锁：') + b.name);
    return true;
  }

  /* 战场调用：击杀登记。kind='tier' 用 tier，kind='boss' 用 shape */
  function recordKill(info) {
    if (!info) return;
    var key = null;
    if (info.boss) {
      key = info.shape === 'prime' ? 'boss_prime'
          : info.shape === 'brute' ? 'boss_brute'
          : info.shape === 'gunner' ? 'boss_gunner'
          : info.shape === 'phantom' ? 'boss_phantom'
          : info.shape === 'warden' ? 'boss_warden' : null;
    } else {
      var b = root.Lore && root.Lore.beastByTier(info.tier | 0);
      key = b ? b.key : null;
    }
    if (!key) return;
    state.kills[key] = (state.kills[key] || 0) + 1;
    unlockBeast(key);
  }

  /* 通关：解锁终焉融合体 + 全部章节 */
  function onCampaignClear() {
    unlockBeast('boss_prime');
    markChapterRead('ending');
  }
  function markChapterRead(id) {
    if (!id || state.chapters[id]) return;
    state.chapters[id] = 1; save();
  }

  function stats() {
    var all = (root.Lore && root.Lore.BESTIARY) || [];
    var n = 0; for (var i = 0; i < all.length; i++) if (state.beasts[all[i].key]) n++;
    return { total: all.length, unlocked: n, kills: state.kills };
  }

  /* ---------------- 提示条 ---------------- */
  var _tt = 0;
  function toast(msg) {
    var el = document.getElementById('loreToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'loreToast';
      el.style.cssText = 'position:fixed;left:50%;top:16%;transform:translateX(-50%);z-index:9999;' +
        'padding:9px 18px;border-radius:8px;background:rgba(30,0,4,.92);border:1px solid #ff5252;' +
        'color:#ffb3b3;font:600 13px/1.4 -apple-system,system-ui,sans-serif;letter-spacing:.5px;' +
        'box-shadow:0 0 18px rgba(255,40,60,.35);pointer-events:none;opacity:0;transition:opacity .25s';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = '1';
    clearTimeout(_tt);
    _tt = setTimeout(function () { el.style.opacity = '0'; }, 2200);
  }

  /* ---------------- 界面构建 ---------------- */
  function build() {
    if (built) return;
    built = true;

    var mask = document.createElement('div');
    mask.id = 'loreMask';
    mask.className = 'hidden';
    mask.innerHTML =
      '<div id="loreBook">' +
        '<div id="loreBg"></div>' +
        '<div id="loreHead">' +
          '<div class="lbTitle">血 色 之 书</div>' +
          '<div class="lbSub" id="loreProg">档案 0 / 0</div>' +
          '<div id="loreClose">✕</div>' +
        '</div>' +
        '<div id="loreTabs"></div>' +
        '<div id="loreBody">' +
          '<div id="loreList"></div>' +
          '<div id="loreDetail"></div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);

    var css = document.createElement('style');
    css.textContent = [
      '#loreMask{position:fixed;inset:0;z-index:800;background:rgba(0,0,0,.74);display:flex;align-items:center;justify-content:center;}',
      '#loreMask.hidden{display:none;}',
      '#loreBook{position:relative;width:min(920px,94vw);height:min(640px,88vh);border-radius:10px;overflow:hidden;',
      '  background:linear-gradient(160deg,#1a0306 0%,#25060a 45%,#120203 100%);',
      '  border:1px solid rgba(255,60,70,.45);box-shadow:0 0 60px rgba(180,0,20,.4),inset 0 0 80px rgba(90,0,10,.35);',
      '  display:flex;flex-direction:column;font-family:-apple-system,system-ui,"PingFang SC","Microsoft YaHei",sans-serif;}',
      '#loreBg{position:absolute;inset:0;pointer-events:none;opacity:.5;',
      '  background:radial-gradient(120% 70% at 50% 0%,rgba(255,40,50,.20),transparent 60%),',
      '    repeating-linear-gradient(96deg,rgba(255,255,255,.022) 0 2px,transparent 2px 5px);}',
      '#loreHead{position:relative;padding:14px 16px 10px;border-bottom:1px solid rgba(255,70,80,.25);text-align:center;}',
      '.lbTitle{font-size:19px;font-weight:900;letter-spacing:6px;color:#ff4048;text-shadow:0 0 14px rgba(255,30,40,.7);}',
      '.lbSub{font-size:11px;color:#b9838a;margin-top:3px;letter-spacing:1.5px;}',
      '#loreClose{position:absolute;right:12px;top:12px;width:26px;height:26px;line-height:24px;text-align:center;',
      '  border:1px solid rgba(255,80,90,.4);border-radius:5px;color:#ff8a90;cursor:pointer;font-size:13px;}',
      '#loreClose:active{background:rgba(255,40,50,.2);}',
      '#loreTabs{position:relative;display:flex;gap:6px;padding:9px 12px;border-bottom:1px solid rgba(255,70,80,.18);}',
      '.ltab{flex:1;text-align:center;padding:7px 0;font-size:12.5px;font-weight:700;letter-spacing:1px;color:#a86b72;',
      '  border:1px solid rgba(255,70,80,.2);border-radius:5px;cursor:pointer;background:rgba(255,255,255,.02);}',
      '.ltab.on{color:#fff;background:linear-gradient(180deg,rgba(220,20,35,.5),rgba(120,0,12,.45));',
      '  border-color:rgba(255,90,100,.6);box-shadow:0 0 12px rgba(200,10,25,.35);}',
      '#loreBody{position:relative;flex:1;display:flex;min-height:0;}',
      '#loreList{width:38%;overflow-y:auto;padding:8px;border-right:1px solid rgba(255,70,80,.16);}',
      '#loreDetail{flex:1;overflow-y:auto;padding:14px 16px;}',
      '.li{padding:9px 10px;margin-bottom:6px;border:1px solid rgba(255,70,80,.16);border-radius:6px;',
      '  background:rgba(255,255,255,.022);cursor:pointer;transition:.15s;}',
      '.li:active{transform:scale(.985);}',
      '.li.on{border-color:rgba(255,95,105,.6);background:rgba(200,15,30,.16);}',
      '.li.lock{opacity:.62;}',
      '.liN{font-size:13px;font-weight:800;color:#ffd0d3;letter-spacing:.5px;}',
      '.li.lock .liN{color:#8d6a6e;}',
      '.liM{font-size:10.5px;color:#9c6a70;margin-top:3px;letter-spacing:.8px;}',
      '.liBadge{display:inline-block;padding:1px 5px;margin-left:5px;font-size:9px;border-radius:3px;vertical-align:1px;}',
      '.bBoss{background:rgba(255,170,0,.2);border:1px solid rgba(255,180,0,.5);color:#ffca40;}',
      '.bNew{background:rgba(255,40,50,.25);border:1px solid rgba(255,80,90,.6);color:#ff8a90;}',
      '.bRead{background:rgba(120,255,180,.12);border:1px solid rgba(120,255,180,.35);color:#8ff0bb;}',
      '.dTitle{font-size:17px;font-weight:900;color:#ff5058;letter-spacing:1px;text-shadow:0 0 10px rgba(200,10,20,.5);}',
      '.dCode{font-size:11px;color:#a8747a;margin:4px 0 10px;letter-spacing:2px;font-family:ui-monospace,Menlo,monospace;}',
      '.dMeta{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:11px;}',
      '.chip{font-size:10.5px;padding:3px 7px;border-radius:4px;color:#e8b9bd;',
      '  background:rgba(255,255,255,.05);border:1px solid rgba(255,70,80,.22);}',
      '.chip.hp{border-color:rgba(255,90,90,.4);} .chip.spd{border-color:rgba(90,200,255,.35);color:#a8dcf5;}',
      '.chip.wk{border-color:rgba(255,200,60,.45);color:#ffe08a;}',
      '.chip.kc{border-color:rgba(190,120,255,.4);color:#d7b0ff;}',
      '.dSec{font-size:11px;font-weight:800;color:#ff7078;letter-spacing:2px;margin:12px 0 5px;}',
      '.dBody{font-size:13px;line-height:1.85;color:#d9c2c4;}',
      '.dBody p{margin:0 0 9px;}',
      '.dNote{font-size:12px;line-height:1.8;color:#b99a9d;font-style:italic;padding:9px 10px;',
      '  border-left:2px solid rgba(255,80,90,.45);background:rgba(255,255,255,.03);border-radius:0 5px 5px 0;}',
      '.qmark{font-size:52px;color:#5e3d41;text-align:center;padding:34px 0 6px;font-weight:900;}',
      '.lockTip{text-align:center;font-size:12px;color:#8d6a6e;line-height:1.9;}',
      '.thr{color:#ff5252;letter-spacing:2px;}',
      '#loreList::-webkit-scrollbar,#loreDetail::-webkit-scrollbar{width:5px;}',
      '#loreList::-webkit-scrollbar-thumb,#loreDetail::-webkit-scrollbar-thumb{background:rgba(255,70,80,.3);border-radius:3px;}',
      /* 大厅血书 */
      '#bloodBook{position:absolute;cursor:pointer;user-select:none;z-index:5;text-align:center;}',
      '#bloodBook .bbIcon{font-size:34px;filter:drop-shadow(0 0 12px rgba(200,0,15,.85));animation:bbPulse 2.4s ease-in-out infinite;}',
      '#bloodBook .bbTxt{margin-top:2px;font-size:10.5px;letter-spacing:2px;color:#c76a70;font-weight:700;}',
      '@keyframes bbPulse{0%,100%{transform:translateY(0) scale(1);filter:drop-shadow(0 0 10px rgba(190,0,12,.7));}',
      '  50%{transform:translateY(-4px) scale(1.05);filter:drop-shadow(0 0 20px rgba(255,30,45,.95));}}',
      '#bloodBook:active .bbIcon{transform:scale(.92);}'
    ].join('\n');
    document.head.appendChild(css);

    /* 事件 */
    document.getElementById('loreClose').onclick = close;
    mask.onclick = function (e) { if (e.target === mask) close(); };
    document.addEventListener('keydown', function (e) {
      if (mask.classList.contains('hidden')) return;
      if (e.key === 'Escape') close();
    });
    buildTabs();
  }

  function buildTabs() {
    var t = document.getElementById('loreTabs');
    if (!t) return;
    var tabs = [
      { id: 'archive', n: '📕 生物档案' },
      { id: 'story', n: '📜 故事背景' }
    ];
    t.innerHTML = '';
    tabs.forEach(function (x) {
      var d = document.createElement('div');
      d.className = 'ltab' + (curTab === x.id ? ' on' : '');
      d.textContent = x.n;
      d.onclick = function () {
        curTab = x.id; curSel = null;
        buildTabs(); renderList(); renderDetail();
      };
      t.appendChild(d);
    });
  }

  function renderList() {
    var L = document.getElementById('loreList');
    var D = document.getElementById('loreDetail');
    if (!L) return;
    L.innerHTML = '';
    if (curTab === 'archive') {
      var all = (root.Lore && root.Lore.BESTIARY) || [];
      var normal = all.filter(function (b) { return !b.boss; });
      var bosses = all.filter(function (b) { return b.boss; });
      function row(b) {
        var ok = unlocked(b.key);
        var d = document.createElement('div');
        d.className = 'li' + (ok ? '' : ' lock') + (curSel === b.key ? ' on' : '');
        var kills = state.kills[b.key] || 0;
        d.innerHTML = '<div class="liN">' + (ok ? b.name : '？ ？ ？') +
          (b.boss ? '<span class="liBadge bBoss">BOSS</span>' : '') +
          (ok && kills > 0 ? '<span class="liBadge bNew">×' + kills + '</span>' : '') +
          '</div><div class="liM">' + (ok ? b.code : '？？？') + '　' + (ok ? '威胁 ' + '★'.repeat(b.threat) : '未遭遇') + '</div>';
        d.onclick = function () { curSel = b.key; markChapterRead('archive'); renderList(); renderDetail(); };
        return d;
      }
      var h1 = document.createElement('div');
      h1.className = 'liM'; h1.style.cssText = 'padding:4px 6px 6px;letter-spacing:2px;';
      h1.textContent = '— 感染体 ZX 系列 —';
      L.appendChild(h1);
      normal.forEach(function (b) { L.appendChild(row(b)); });
      var h2 = document.createElement('div');
      h2.className = 'liM'; h2.style.cssText = 'padding:9px 6px 6px;letter-spacing:2px;';
      h2.textContent = '— 强化体 PRIME 系列 —';
      L.appendChild(h2);
      bosses.forEach(function (b) { L.appendChild(row(b)); });
      if (!curSel) { var f = all.filter(function (b) { return unlocked(b.key); }); curSel = f.length ? f[f.length - 1].key : null; }
    } else {
      var ch = (root.Lore && root.Lore.CHAPTERS) || [];
      ch.forEach(function (c) {
        var ok = chapterRead(c.id) || c.id === 'archive';
        var d = document.createElement('div');
        d.className = 'li' + (ok ? '' : ' lock') + (curSel === c.id ? ' on' : '');
        d.innerHTML = '<div class="liN">' + (ok ? c.title : '？ ？ ？') +
          (ok && c.id !== 'archive' ? '<span class="liBadge bRead">已阅</span>' : '') +
          '</div><div class="liM">' + (ok ? c.subtitle : '尚未解锁') + '</div>';
        d.onclick = function () { curSel = c.id; markChapterRead(c.id); renderList(); renderDetail(); };
        L.appendChild(d);
      });
      if (!curSel) curSel = 'bg';
    }
    /* 高亮当前 */
    var rows = L.querySelectorAll('.li');
    for (var i = 0; i < rows.length; i++) rows[i].classList.remove('on');
    var idx = -1;
    var list = curTab === 'archive' ? ((root.Lore && root.Lore.BESTIARY) || []) : ((root.Lore && root.Lore.CHAPTERS) || []);
    for (var j = 0; j < list.length; j++) if (list[j].key === curSel || list[j].id === curSel) idx = j;
    var all2 = L.querySelectorAll('.li');
    if (idx >= 0 && all2[idx]) all2[idx].classList.add('on');
    /* 进度 */
    var s = stats();
    var p = document.getElementById('loreProg');
    if (p) p.textContent = curTab === 'archive'
      ? ('生物档案 ' + s.unlocked + ' / ' + s.total + '　·　击杀 ' + totalKills())
      : ('故事背景 ' + readChapters() + ' / ' + ((root.Lore && root.Lore.CHAPTERS) || []).length);
  }

  function totalKills() { var n = 0, k = state.kills; for (var a in k) if (k.hasOwnProperty(a)) n += k[a] | 0; return n; }
  function readChapters() { var n = 0, c = state.chapters; for (var a in c) if (c.hasOwnProperty(a)) n++; return n + 1; }

  function renderDetail() {
    var D = document.getElementById('loreDetail');
    if (!D) return;
    D.innerHTML = '';
    if (!curSel) { D.innerHTML = '<div class="qmark">？</div><div class="lockTip">还没有遭遇过任何东西。<br>活下去，档案会自己写满。</div>'; return; }

    if (curTab === 'archive') {
      var b = root.Lore.getBeast(curSel);
      if (!b) return;
      if (!unlocked(b.key)) {
        D.innerHTML = '<div class="qmark">？</div><div class="lockTip">' +
          (b.boss ? '这是一具<b class="thr">强化体</b>。<br>只有亲手击倒它，档案才会显影。'
                  : '编号 ' + b.code + ' 的实验记录被血浸透了。<br>在战场上遇见它并存活，才能读取。') +
          '</div>';
        return;
      }
      var h = '';
      h += '<div class="dTitle">' + b.name + '</div>';
      h += '<div class="dCode">' + b.code + (b.boss ? '　·　PRIME 强化体' : '　·　ZX 感染体') + '</div>';
      h += '<div class="dMeta">';
      h += '<span class="chip">威胁 <b class="thr">' + '★'.repeat(b.threat) + '</b></span>';
      if (!b.boss) {
        h += '<span class="chip hp">HP ≈ ' + b.hp + '</span>';
        h += '<span class="chip spd">速度 ' + b.speed.toFixed(1) + '</span>';
      }
      h += '<span class="chip wk">弱点 · ' + b.weak + '</span>';
      h += '<span class="chip kc">掉落 晶核+' + b.drop.core + (b.drop.gold ? '　金+' + b.drop.gold : '') + '</span>';
      if (state.kills[b.key]) h += '<span class="chip">已击杀 ' + state.kills[b.key] + '</span>';
      h += '</div>';
      h += '<div class="dSec">观 察 记 录</div><div class="dBody"><p>' + b.desc + '</p></div>';
      if (b.note) h += '<div class="dSec">实 验 日 志 残 页</div><div class="dNote">' + b.note + '</div>';
      D.innerHTML = h;
    } else {
      var c = root.Lore.getChapter(curSel);
      if (!c) return;
      var ok = chapterRead(c.id) || c.id === 'archive';
      if (!ok) {
        D.innerHTML = '<div class="qmark">？</div><div class="lockTip">这一页被血粘住了。<br>继续往下走，它会自己翻开。</div>';
        return;
      }
      var s = '<div class="dTitle">' + c.title + '</div><div class="dCode">' + c.subtitle + '</div>';
      if (c.kind === 'archive') {
        s += '<div class="dBody">' + c.body.map(function (p) { return '<p>' + p + '</p>'; }).join('') + '</div>';
        s += '<div class="dSec">已 解 锁 条 目</div><div class="dBody"><p>' + unlockedNames() + '</p></div>';
      } else {
        s += '<div class="dBody">' + c.body.map(function (p) { return '<p>' + p + '</p>'; }).join('') + '</div>';
      }
      D.innerHTML = s;
    }
  }

  function unlockedNames() {
    var all = (root.Lore && root.Lore.BESTIARY) || [];
    var a = [], b = [];
    all.forEach(function (x) {
      if (!unlocked(x.key)) return;
      (x.boss ? b : a).push(x.name);
    });
    return '感染体：' + (a.length ? a.join('、') : '暂无') + '<br>强化体：' + (b.length ? b.join('、') : '暂无');
  }

  /* ---------------- 开关 ---------------- */
  function open() { build(); load(); var m = document.getElementById('loreMask'); if (m) { m.classList.remove('hidden'); renderList(); renderDetail(); } }
  function close() { var m = document.getElementById('loreMask'); if (m) m.classList.add('hidden'); }
  function toggle() { var m = document.getElementById('loreMask'); if (!m || m.classList.contains('hidden')) open(); else close(); }

  /* ---------------- 大厅血书挂载 ---------------- */
  function mountBloodBook() {
    var lobby = document.getElementById('lobby');
    if (!lobby) return;
    if (document.getElementById('bloodBook')) return;
    var d = document.createElement('div');
    d.id = 'bloodBook';
    d.innerHTML = '<div class="bbIcon">📕</div><div class="bbTxt">血 色 之 书</div>';
    /* 放在标题右下方，避开菜单 */
    d.style.cssText += 'right:6%;top:16%;';
    if (window.innerWidth < 760) d.style.cssText = d.style.cssText.replace('right:6%;top:16%;', 'right:4%;top:11%;');
    d.onclick = function (e) { e.stopPropagation(); open(); };
    lobby.appendChild(d);
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    if (inited) return;
    inited = true;
    load();
    build();
    mountBloodBook();
    /* 大厅按钮也挂一个入口（可选） */
    var lb = document.getElementById('lbLore');
    if (lb) lb.onclick = open;
  }

  root.LoreBook = {
    init: init, open: open, close: close, toggle: toggle,
    recordKill: recordKill, unlockBeast: unlockBeast,
    onCampaignClear: onCampaignClear, markChapterRead: markChapterRead,
    unlocked: unlocked, stats: stats, toast: toast
  };
})(typeof window !== 'undefined' ? window : globalThis);
