/* ============================================================
 * mapPick.js —— 大厅战场（地图）选择器
 * 依赖：window.CONFIG.mapIdx、window.Arena.MAPS
 * ============================================================ */
(function (root) {
  'use strict';
  function el(t, c, h) { var d = document.createElement(t); if (c) d.className = c; if (h !== undefined) d.innerHTML = h; return d; }
  function fmtSize(s) { return (s * 2) + '×' + (s * 2) + 'm'; }

  var MapPick = {
    init: function () {
      if (document.getElementById('mapPick')) return;
      var mask = el('div'); mask.id = 'mapPick';
      var wrap = el('div', 'mpWrap');
      wrap.innerHTML = '<div class="mpHead">🗺 选择战场</div><div class="mpList" id="mpList"></div>' +
        '<div class="mpFoot">地图越大，视野与绕后空间越多，但敌人也会从更远处逼近。<br>切换到大地图后建议画质不低于「中」。</div>';
      mask.appendChild(wrap); document.body.appendChild(mask);
      this.mask = mask; this.list = document.getElementById('mpList');
      mask.addEventListener('click', function (e) { if (e.target === mask) MapPick.close(); });
      var btn = document.getElementById('lbMap');
      if (btn) btn.addEventListener('click', function () { MapPick.open(); });
      this.render();
    },

    render: function () {
      var self = this, MAPS = (root.Arena && root.Arena.MAPS) || [];
      var cur = (root.CONFIG && root.CONFIG.mapIdx) || 0;
      this.list.innerHTML = '';
      MAPS.forEach(function (m, i) {
        var it = el('div', 'mpItem' + (i === cur ? ' on' : ''));
        it.appendChild(el('div', 'mpName', m.name));
        it.appendChild(el('div', 'mpDesc', m.desc || ''));
        var meta = el('div', 'mpMeta');
        meta.appendChild(el('span', 'mpTag b', fmtSize(m.size * (m.scale || 1))));
        meta.appendChild(el('span', 'mpTag', '缩放 ×' + (m.scale || 1)));
        meta.appendChild(el('span', 'mpTag', (m.districts || 0) + ' 建筑群'));
        if (m.landmark) meta.appendChild(el('span', 'mpTag', '地标'));
        it.appendChild(meta);
        it.addEventListener('click', function () { self.pick(i); });
        self.list.appendChild(it);
      });
    },

    open: function () { this.render(); this.mask.classList.add('on'); },
    close: function () { this.mask && this.mask.classList.remove('on'); },

    pick: function (i) {
      if (root.CONFIG) root.CONFIG.mapIdx = i;
      try { root.Storage && root.Storage.set && root.Storage.set('mapIdx', i); } catch (e) {}
      var t = document.getElementById('mapTxt');
      var MAPS = (root.Arena && root.Arena.MAPS) || [];
      if (t && MAPS[i]) t.textContent = MAPS[i].name;
      this.render();
      this.close();
      root.toast && root.toast('战场已切换：' + (MAPS[i] ? MAPS[i].name : i));
      // 大厅预览场景实时重建
      try {
        if (root.Arena && root.Arena.scene && root.__state !== 'play') {
          root.Arena.build(root.Arena.scene, i);
        }
      } catch (e) {}
    }
  };
  root.MapPick = MapPick;
  document.addEventListener('DOMContentLoaded', function () { try { MapPick.init(); } catch (e) {} });
})(window);
