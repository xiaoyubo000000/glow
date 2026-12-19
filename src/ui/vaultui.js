/* ============================================================
 * vaultui.js —— 永不丢档 · 存档管理界面
 * 大厅「💾 存档」按钮打开。功能：
 *   · 八重存储健康度可视化（哪几个存储器生效）
 *   · 立即备份 / 导出存档码 / 下载存档文件
 *   · 导入存档码 / 读取存档文件
 *   · 时间轴快照列表，一键回退
 *   · 云同步配置（填服务器地址即生效，可留空）
 *   · 一键自检修复
 * 样式在 vaultui.css。不依赖任何游戏内部变量，纯 DOM。
 * ============================================================ */
(function (root) {
  'use strict';
  var V = root.GlowVault;
  if (!V) return;

  var mask = null, panel = null, opened = false;

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function fmtTime(ts) {
    if (!ts) return '—';
    var d = new Date(ts), p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function toast(msg, bad) {
    var t = el('div', 'vlt-toast' + (bad ? ' bad' : ''), msg);
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('in'); });
    setTimeout(function () { t.classList.remove('in'); setTimeout(function () { t.remove(); }, 300); }, 2200);
  }

  function build() {
    if (panel) return panel;
    mask = el('div', 'vlt-mask');
    panel = el('div', 'vlt-panel');
    panel.innerHTML =
      '<div class="vlt-hd"><span class="vlt-tt">💾 存档保险库</span>' +
      '<button class="vlt-x" title="关闭">✕</button></div>' +
      '<div class="vlt-bd">' +
        '<div class="vlt-sec">' +
          '<div class="vlt-lb">存储健康度 <em id="vltH"></em></div>' +
          '<div class="vlt-bars" id="vltBars"></div>' +
          '<div class="vlt-tip">进度同时写入 6 种存储 + 时间轴快照。就算清缓存、换浏览器、崩游戏，也能找回。</div>' +
          '<div class="vlt-row">' +
            '<button data-act="backup">立即备份</button>' +
            '<button data-act="repair">自检修复</button>' +
            '<button data-act="export">导出存档码</button>' +
            '<button data-act="download">下载存档文件</button>' +
          '</div>' +
        '</div>' +
        '<div class="vlt-sec">' +
          '<div class="vlt-lb">导入进度</div>' +
          '<textarea class="vlt-ta" id="vltCode" placeholder="粘贴存档码（GLOW1. 开头），或点下方按钮选存档文件"></textarea>' +
          '<div class="vlt-row">' +
            '<button data-act="import">导入存档码</button>' +
            '<button data-act="file">选择存档文件</button>' +
            '<input type="file" id="vltFile" accept=".json,application/json" style="display:none">' +
          '</div>' +
        '</div>' +
        '<div class="vlt-sec">' +
          '<div class="vlt-lb">时间轴快照 <em id="vltSN"></em></div>' +
          '<div class="vlt-snaps" id="vltSnaps"><div class="vlt-empty">暂无快照（每 20 秒自动记录一次）</div></div>' +
        '</div>' +
        '<div class="vlt-sec">' +
          '<div class="vlt-lb">云同步 <em>（可选）</em></div>' +
          '<div class="vlt-tip">填自己的服务器地址，换设备也能续上进度。留空则只做本机八重保险。</div>' +
          '<input class="vlt-in" id="vltEp" placeholder="服务器地址 https://xxx（留空=不启用）">' +
          '<input class="vlt-in" id="vltTk" placeholder="同步令牌（自己随便定一串，两端一致）">' +
          '<div class="vlt-row">' +
            '<button data-act="cloudSave">保存配置</button>' +
            '<button data-act="cloudPull">从云端拉取</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    mask.appendChild(panel);
    document.body.appendChild(mask);

    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    panel.querySelector('.vlt-x').addEventListener('click', close);
    panel.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (b) act(b.getAttribute('data-act'));
    });
    panel.querySelector('#vltFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () { var o = V.importFile(String(r.result)); toast(o.ok ? '存档已导入' : ('导入失败：' + o.err), !o.ok); if (o.ok) refresh(); };
      r.readAsText(f);
    });
    try {
      var cfg = JSON.parse(root.localStorage.getItem('__gv_cloud') || '{}');
      panel.querySelector('#vltEp').value = cfg.endpoint || '';
      panel.querySelector('#vltTk').value = cfg.token || '';
    } catch (e) {}
    return panel;
  }

  function act(a) {
    var d;
    if (a === 'backup') { V.writeNow(V.loadSync() || {}); toast('已备份到全部存储层'); refresh(); }
    else if (a === 'repair') {
      var r = V.repair();
      toast(r.ok ? ('修复完成：' + r.msg) : ('修复失败：' + r.msg), !r.ok);
      refresh();
    }
    else if (a === 'export') {
      var code = V.exportCode();
      var ta = panel.querySelector('#vltCode'); ta.value = code; ta.select();
      try { document.execCommand('copy'); toast('存档码已复制并填入文本框'); }
      catch (e) { toast('存档码已生成，请手动复制'); }
    }
    else if (a === 'download') { toast(V.downloadSave() ? '存档文件已下载' : '下载失败', !V.downloadSave()); }
    else if (a === 'import') {
      var c = panel.querySelector('#vltCode').value;
      var o = V.importCode(c);
      toast(o.ok ? '存档已导入，建议刷新页面' : ('导入失败：' + o.err), !o.ok);
      if (o.ok) refresh();
    }
    else if (a === 'file') { panel.querySelector('#vltFile').click(); }
    else if (a === 'cloudSave') {
      var ep = panel.querySelector('#vltEp').value.trim();
      var tk = panel.querySelector('#vltTk').value.trim();
      try { root.localStorage.setItem('__gv_cloud', JSON.stringify({ endpoint: ep, token: tk })); } catch (e) {}
      V.Cloud.configure({ endpoint: ep, token: tk, auto: !!ep });
      toast(ep ? '云同步已配置' : '云同步已关闭（本机八重保险仍生效）');
    }
    else if (a === 'cloudPull') {
      if (!V.Cloud.endpoint) { toast('请先填服务器地址', true); return; }
      V.Cloud.pull(function (remote) {
        if (remote) { V.writeNow(remote); toast('云端进度已拉取，建议刷新'); refresh(); }
        else toast('云端没有可用存档', true);
      });
    }
    else if (a === 'snap') {
      var i = parseInt(this.getAttribute && 0, 10);
    }
  }

  function refresh() {
    if (!panel) return;
    var h = V.health(), names = { localStorage: '本地存储', sessionStorage: '会话存储', cookie: 'Cookie', indexedDB: 'IndexedDB', cache: 'Cache存储', memory: '内存' };
    var bars = panel.querySelector('#vltBars'); bars.textContent = '';
    for (var k in h.stores) if (h.stores.hasOwnProperty(k)) {
      var b = el('div', 'vlt-bar ' + (h.stores[k] ? 'ok' : 'no'));
      b.appendChild(el('i', null, h.stores[k] ? '✓' : '✕'));
      b.appendChild(el('span', null, names[k] || k));
      bars.appendChild(b);
    }
    panel.querySelector('#vltH').textContent = h.healthy + '/' + h.total + ' 层生效';
    var snaps = V.listSnapshots(), box = panel.querySelector('#vltSnaps');
    panel.querySelector('#vltSN').textContent = snaps.length ? ('共 ' + snaps.length + ' 个') : '';
    box.textContent = '';
    if (!snaps.length) box.appendChild(el('div', 'vlt-empty', '暂无快照（每 20 秒自动记录一次）'));
    for (var i = 0; i < snaps.length; i++) {
      (function (s) {
        var row = el('div', 'vlt-snap');
        row.appendChild(el('div', 'vlt-snap-l', '第 ' + s.wave + ' 波 · ' + (s.score | 0) + ' 分 · ' + (s.kills | 0) + ' 杀'));
        row.appendChild(el('div', 'vlt-snap-r', fmtTime(s.at)));
        var btn = el('button', 'vlt-sb', '回退');
        btn.addEventListener('click', function () {
          if (V.restoreSnapshot(s.index)) { toast('已回退到该快照，建议刷新页面'); refresh(); }
          else toast('该快照已损坏', true);
        });
        row.appendChild(btn);
        box.appendChild(row);
      })(snaps[i]);
    }
  }

  function open() { build(); opened = true; mask.classList.add('in'); refresh(); }
  function close() { opened = false; if (mask) mask.classList.remove('in'); }
  function toggle() { if (opened) close(); else open(); }

  /* 自动挂到「💾 存档」按钮：找不到就自己造一个塞进大厅 */
  function mount() {
    var btn = null;
    try {
      var cands = document.querySelectorAll('button, .lbtn, .cd-btn, [class*=btn]');
      for (var i = 0; i < cands.length; i++) {
        var t = (cands[i].textContent || '').trim();
        if (t.indexOf('存档') >= 0 || t.indexOf('保险库') >= 0) { btn = cands[i]; break; }
      }
    } catch (e) {}
    if (btn) { btn.addEventListener('click', toggle); return; }
    /* 兜底：左下角浮动按钮，绝不抢主菜单位置 */
    var f = el('button', 'vlt-fab', '💾 存档');
    f.addEventListener('click', toggle);
    document.body.appendChild(f);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 800); });
  else setTimeout(mount, 800);

  root.VaultUI = { open: open, close: close, toggle: toggle, refresh: refresh, mount: mount };
})(typeof window !== 'undefined' ? window : this);
