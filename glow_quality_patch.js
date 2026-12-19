/* quality patch 占位（原文件缺失，避免 404 中断脚本加载链） */
window.Quality = window.Quality || {
  set: function (q) { try { window.toast && window.toast('画质：' + q); } catch (e) {} },
  get: function () { return 2; }
};
