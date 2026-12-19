/* =========================================================
   联机配置（可改）
   MODE:  auto   = 先试 P2P，中继可用时同时挂中继（推荐）
          direct = 纯 P2P，不连中继
          relay  = 优先 WebSocket 中继（NAT 再严也能连）
   RELAY_URL: 自建中继填 'wss://你的域名/mp'；留空 = 纯 P2P
   PEER_JS: 信令服务器（按顺序尝试），第一个优先用本地 vendor/peerjs.min.js
   ICE: STUN/TURN 列表，TURN 需填 {urls,username,credential}
 ========================================================= */
window.NETCFG = {
  MODE: 'auto',
  ROOM_LEN: 4,
  TICK: 50,             // 位置同步间隔(ms)，20Hz；卡就调 80
  TIMEOUT: 12000,
  ICE_POOL: 2,
  ICE: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:global.stun.twilio.com:3478' }
    /* 有 TURN 服务器时取消注释并改：
    ,{ urls: 'turn:你的域名:3478', username: 'glow', credential: '密码' }
    ,{ urls: 'turns:你的域名:443', username: 'glow', credential: '密码' }
    */
  ],
  PEER_JS: [
    './vendor/peerjs.min.js',
    'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js'
  ],
  /* 信令服务器：留 host 为空 = 用 PeerJS 公共云；自建填 {host,port,path} */
  PEER_SERVER: null,   // 例：{ host: '你的域名', port: 443, path: '/peerjs', secure: true }
  SAVE_KEY: 'glow_mp_profile',
  RELAY_URL: ''        // 例：'wss://你的域名/mp'
};
