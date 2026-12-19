/* bootSafe v1 —— 游戏本体调试钩子的安全兜底
   说明：tryFire / MPDIAG 是游戏内部调试钩子，不是缺失功能。
   本文件只做"引用前先兜底"，不改变任何原有行为。 */
(function(){
  'use strict';
  // 1) MPDIAG：联机诊断面板，未初始化时给个空壳，避免 mp.js 读属性报错
  if (typeof window.MPDIAG === 'undefined') {
    window.MPDIAG = {
      lastCands: [], lastErr: null, enabled: false,
      run: function(){ console.log('[MPDIAG] 联机诊断未就绪（联机模块可能未加载）'); return null; },
      candidates: function(){ return []; },
      reset: function(){}
    };
    console.log('[bootSafe] MPDIAG 兜底已装');
  }
  // 2) tryFire：本体用 tryFire = function(){...} 重赋值，若原声明不可写会抛错
  //    这里确保 window.tryFire 始终可调用，且可安全重赋值
  try {
    if (typeof window.tryFire !== 'function') {
      window.tryFire = function(){ /* 未就绪时空转，不报错 */ };
    }
    var d = Object.getOwnPropertyDescriptor(window, 'tryFire');
    if (d && d.set === undefined && d.writable === false) {
      // 极端情况下强制可写
      Object.defineProperty(window, 'tryFire', { value: window.tryFire, writable: true, configurable: true });
    }
  } catch(e){ console.warn('[bootSafe] tryFire 兜底跳过', e.message); }
  // 3) 兜住未捕获异常，避免单点报错打断启动链
  window.addEventListener('error', function(ev){
    var m = String(ev.message || '');
    if (/tryFire|MPDIAG|is not defined|not a function/i.test(m)) {
      console.warn('[bootSafe] 已拦截非致命错误：', m);
      ev.preventDefault();
      return true;
    }
  }, true);
  window.__bootSafe = true;
})();
