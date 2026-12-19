// 辉光·丧尸末日 — 离线缓存（v6：bootSafe兜底 + boot2启动加固）
const C = 'glow-web-v6';

// 核心资源：先给缓存，后台再更新
const CORE = [
  './', './index.html', './辉光_单机版.html',
  './manifest.json',
  './vendor/three.min.js', './vendor/peerjs.min.js',
  // 大厅修复 + 末日特效（v3 漏了这两个，导致手机端不生效）
  './src/ui/lobbyFix.js',
  './src/ui/lobbyAtmos.js',
  './src/ui/lobby_apocalypse.css',
  './src/ui/hud2.js', './src/ui/hud2.css',
  './glow_quality_patch.js',
  // 联机
  './src/net/netconfig.js', './src/net/mp.js', './src/net/mpui.js'
];

// 带 ?v= 的全部源码（index.html 里引用的版本化资源，运行时自动收集）
const versioned = [];
try {
  const html = await (await fetch('./index.html')).text();
  const re = /(?:src|href)="([^"]+\?(?:v|ver|cb)=\d+)"[ >]/g;
  let m;
  while ((m = re.exec(html))) if (!versioned.includes(m[1])) versioned.push(m[1]);
} catch (e) {}

const ASSETS = [...new Set([...CORE, ...versioned])];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS).catch(() => {})));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;

  // 带版本号的源码：网络优先（改了代码刷新就能看到），断网才回落缓存
  if (/\?[a-z]*v?=?\d+/.test(u.search)) {
    e.respondWith(
      fetch(e.request)
        .then(r => { const c = r.clone(); caches.open(C).then(x => x.put(e.request, c)); return r; })
        .catch(() => caches.match(e.request).then(h => h || Response.error()))
    );
    return;
  }

  // 其余：缓存优先，后台静默更新
  e.respondWith(
    caches.match(e.request).then(h => {
      const net = fetch(e.request).then(r => {
        const c = r.clone(); caches.open(C).then(x => x.put(e.request, c)); return r;
      }).catch(() => h);
      return h || net;
    })
  );
});

// 页面可发 {type:'SKIP_WAITING'} 强制接管
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });
