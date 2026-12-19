/* =========================================================
   联机 UI v4：面板 + 远端玩家小人 + 房间 HUD + 诊断
   依赖：src/net/netconfig.js、src/net/mp.js
   不改动原游戏代码；PeerJS 缺失时自动依次换 CDN
 ========================================================= */
(function () {
  'use strict';
  var CFG = window.NETCFG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var MP = window.MP;
  var remoteMeshes = {}, inited = false, threeRetry = 0;

  function css() {
    if ($('#mpCss')) return;
    var s = document.createElement('style'); s.id = 'mpCss';
    s.textContent = [
      '#mpFab{position:fixed;right:12px;bottom:150px;z-index:60;background:rgba(10,12,16,.88);border:1px solid #3a1018;color:#ff5c7a;font:600 13px/1 system-ui;padding:10px 12px;border-radius:8px;cursor:pointer;box-shadow:0 0 12px rgba(255,42,109,.25)}',
      '#mpPanel{position:fixed;inset:0;z-index:90;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.72)}',
      '#mpPanel.on{display:flex}',
      '.mpBox{width:min(440px,92vw);max-height:86vh;overflow:auto;background:linear-gradient(180deg,#12151c,#0b0d12);border:1px solid #4a1420;border-radius:10px;padding:16px;color:#dfe6f2;font:13px/1.6 system-ui;box-shadow:0 0 30px rgba(255,42,109,.18)}',
      '.mpBox h3{margin:0 0 10px;color:#ff2a6d;letter-spacing:2px;font-size:15px}',
      '.mpRow{display:flex;gap:8px;margin:8px 0;flex-wrap:wrap}',
      '.mpBox input,.mpBox select{flex:1;min-width:90px;background:#0d1017;border:1px solid #333;color:#e6edf7;padding:8px;border-radius:6px;font:14px monospace;letter-spacing:2px;text-transform:uppercase}',
      '.mpBox button{background:#1b1014;border:1px solid #59202c;color:#ff8fa3;padding:8px 12px;border-radius:6px;cursor:pointer;font:600 13px system-ui}',
      '.mpBox button:hover{background:#2a1218}',
      '.mpBox button.pri{background:#3a0d16;border-color:#ff2a6d;color:#fff}',
      '.mpTag{display:inline-block;padding:2px 8px;border-radius:10px;font:11px system-ui;margin-left:6px;border:1px solid #333;color:#89f0b0}',
      '.mpTag.off{color:#888;border-color:#333}.mpTag.relay{color:#ffd166;border-color:#5a4a1a}',
      '.mpList{margin:8px 0;border-top:1px dashed #333;padding-top:8px}',
      '.mpList div{padding:4px 0;color:#bcd}.mpLog{font:11px/1.5 monospace;color:#7f8da3;max-height:130px;overflow:auto;background:#080a0e;padding:8px;border-radius:6px;margin-top:8px;white-space:pre-wrap}',
      '.mpTip{color:#6f7d93;font-size:11px;margin-top:8px}',
      '#mpChat{position:fixed;left:12px;bottom:150px;z-index:55;width:230px;display:none}',
      '#mpChat.on{display:block}#mpChat .msgs{max-height:150px;overflow:auto;font:12px/1.5 system-ui;color:#dfe6f7;background:rgba(8,10,14,.6);padding:6px;border-radius:6px;margin-bottom:4px}',
      '#mpChat input{width:100%;box-sizing:border-box;background:#0d1017;border:1px solid #333;color:#fff;padding:6px;border-radius:6px}',
      '#mpBar{position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:55;display:none;gap:8px;background:rgba(10,12,16,.85);border:1px solid #3a1018;border-radius:14px;padding:4px 12px;font:12px system-ui;color:#ff8fa3}',
      '#mpBar.on{display:flex;align-items:center}'
    ].join('');
    document.head.appendChild(s);
  }

  /* ---------- PeerJS 本地化 + CDN 回落 ---------- */
  function loadScript(src, cb) {
    var o = document.createElement('script'); o.src = src; o.async = true;
    o.onload = function () { cb(true); }; o.onerror = function () { cb(false); };
    document.head.appendChild(o);
  }
  function ensurePeer(cb) {
    if (typeof Peer !== 'undefined') { cb(true); return; }
    var list = (CFG.PEER_JS && CFG.PEER_JS.length) ? CFG.PEER_JS : ['./vendor/peerjs.min.js'];
    var i = 0;
    (function next() {
      if (typeof Peer !== 'undefined') { cb(true); return; }
      if (i >= list.length) { cb(false); return; }
      loadScript(list[i++], function () { setTimeout(next, 100); });
    })();
  }

  /* ---------- 远端玩家小人 ---------- */
  function getTHREE() { return window.THREE || null; }
  function mkMesh(p) {
    var T = getTHREE(); if (!T || !window.GLOW_SCENE) return null;
    try {
      var g = new T.Group();
      var col = new T.Color(p.color || '#ff2a6d');
      var body = new T.Mesh(new T.BoxGeometry(0.6, 1.5, 0.35), new T.MeshStandardMaterial({ color: col, roughness: .7 }));
      body.position.y = 0.95; g.add(body);
      var head = new T.Mesh(new T.BoxGeometry(0.34, 0.36, 0.34), new T.MeshStandardMaterial({ color: 0xd9c4b0, roughness: .8 }));
      head.position.y = 1.9; g.add(head);
      var ring = new T.Mesh(new T.RingGeometry(0.5, 0.62, 16), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .5, side: T.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
      g.userData = { ring: ring, body: body, t: 0 };
      window.GLOW_SCENE.add(g);
      return g;
    } catch (e) { return null; }
  }
  function drawRemote(id, r) {
    if (!window.GLOW_SCENE) return;
    var m = remoteMeshes[id];
    if (!m) { m = remoteMeshes[id] = mkMesh(r) || null; if (!m) { if (threeRetry++ < 50) setTimeout(function () { drawRemote(id, r); }, 300); return; } }
    var p = r.p || {};
    if (typeof p.x === 'number') { if(!m.init&&typeof p.x==='number'){m.position.set(p.x,0,p.z);m.rotation.y=p.ry||0;m.init=true;}m.position.x+=(p.x-m.position.x)*0.35;m.position.z+=(p.z-m.position.z)*0.35; }
    if (typeof p.ry === 'number') m.rotation.y += (p.ry - m.rotation.y) * 0.35;
    m.userData.t = (m.userData.t || 0) + 0.1;
    m.position.y = Math.abs(Math.sin(m.userData.t)) * (p.mo ? 0.06 : 0.015);
    if (m.userData.ring) m.userData.ring.rotation.z += 0.03;
  }
  window.GLOW_REMOTE = function (id, r) { drawRemote(id, r); updateBar(); };
  window.GLOW_REMOTE_DEL = function (id) { var m = remoteMeshes[id]; if (m && m.parent) m.parent.remove(m); delete remoteMeshes[id]; updateBar(); };

  /* ---------- 面板 ---------- */
  function build() {
    if (inited) return; inited = true;
    css();
    var fab = document.createElement('div'); fab.id = 'mpFab'; fab.textContent = '🌐 联机';
    fab.onclick = function () { openPanel(); }; document.body.appendChild(fab);
    var bar = document.createElement('div'); bar.id = 'mpBar'; document.body.appendChild(bar);
    var chat = document.createElement('div'); chat.id = 'mpChat';
    chat.innerHTML = '<div class="msgs" id="mpMsgs"></div><input id="mpChatI" placeholder="说点什么…回车发送" maxlength="120">';
    document.body.appendChild(chat);
    $('#mpChatI').addEventListener('keydown', function (e) { if (e.key === 'Enter' && MP && MP.room) { MP.chat(this.value); this.value = ''; } });
    var p = document.createElement('div'); p.id = 'mpPanel';
    p.innerHTML = '<div class="mpBox">' +
      '<h3>🌐 联机 · 末日小队</h3>' +
      '<div>状态：<span id="mpSt">未连接</span><span id="mpTag" class="mpTag off">P2P</span></div>' +
      '<div class="mpRow"><input id="mpName" maxlength="12" placeholder="昵称"><button onclick="MPUI.setColor()">换色</button></div>' +
      '<div class="mpRow"><select id="mpMode"><option value="auto">自动（P2P+中继）</option><option value="direct">直连 P2P</option><option value="relay">中继（最稳）</option></select></div>' +
      '<div class="mpRow"><button class="pri" onclick="MPUI.host()">创建房间</button><input id="mpCode" maxlength="4" placeholder="房码"><button onclick="MPUI.join()">加入</button></div>' +
      '<div class="mpRow"><button onclick="MPUI.copy()">复制房码</button><button onclick="MPUI.leave()">离开房间</button><button onclick="MPDIAG.run()">诊断</button></div>' +
      '<div class="mpList" id="mpList"></div>' +
      '<div class="mpLog" id="mpLog"></div>' +
      '<div class="mpTip">联机版：各人本地跑游戏，同步位置/动作/血量/聊天；丧尸与波次各算各的。连不上就把模式改成「中继」（需填服务器）或用单机版。</div>' +
      '<div class="mpRow"><button onclick="MPUI.close()">关闭</button></div></div>';
    document.body.appendChild(p);
    if (MP) {
      var L = $('#mpLog');
      document.addEventListener('mp:log', function (e) { L.textContent += (e.detail.ts ? new Date(e.detail.ts).toLocaleTimeString('zh-CN', { hour12: false }) + ' ' : '') + e.detail.t + '\n'; L.scrollTop = L.scrollHeight; });
      ['mp:update', 'mp:peerjoin', 'mp:peerleave', 'mp:room'].forEach(function (n) { document.addEventListener(n, updateAll); });
      document.addEventListener('mp:chat', function (e) { var m = $('#mpMsgs'); var d = document.createElement('div'); d.textContent = e.detail.name + '：' + e.detail.text; m.appendChild(d); m.scrollTop = m.scrollHeight; $('#mpChat').classList.add('on'); });
      $('#mpName').value = MP.profile().name;
      $('#mpMode').value = MP.mode;
      $('#mpMode').onchange = function () { MP.setMode(this.value); updateAll(); };
    }
    updateAll();
  }
  function updateAll() { updateTag(); updateList(); updateBar(); }
  function updateTag() {
    if (!MP) return;
    var t = $('#mpTag'); if (!t) return;
    var s = MP.stats();
    $('#mpSt').textContent = ({ off: '未连接', lobby: '大厅', hosting: '房主·房间 ' + s.room, joining: '正在加入 ' + s.room, inroom: '房间 ' + s.room })[s.state] || s.state;
    t.textContent = s.relay ? '中继' : (s.p2p ? 'P2P直连' : (s.mode === 'relay' ? '中继未连' : 'P2P'));
    t.className = 'mpTag' + (s.relay ? ' relay' : (s.p2p ? '' : ' off'));
  }
  function updateList() {
    var l = $('#mpList'); if (!l || !MP) return;
    var a = MP.players();
    l.innerHTML = '<b style="color:#ff5c7a">玩家 ' + a.length + '</b>' + a.map(function (p) { return '<div><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + p.color + '"></span> ' + (p.name || p.id) + (p.host ? ' 👑' : '') + (p.me ? '（我）' : '') + (p.relay ? ' ·中继' : '') + '</div>'; }).join('');
    $('#mpChat').classList[MP.room ? 'add' : 'remove']('on');
  }
  function updateBar() {
    var b = $('#mpBar'); if (!b || !MP) return;
    var n = Object.keys((MP._Sync && MP._Sync.remotes) || {}).length;
    b.textContent = MP.room ? ('👥 联机中 · 房间 ' + MP.room + ' · 队友 ' + n + (MP.isHost ? ' · 房主' : '')) : '';
    b.classList[MP.room ? 'add' : 'remove']('on');
  }
  function openPanel() { build(); ensurePeer(function (ok) { if (!ok) { var L = $('#mpLog'); if (L) L.textContent += 'PeerJS 加载失败：只能使用中继模式，或检查网络\n'; } }); $('#mpPanel').classList.add('on'); updateAll(); }

  var COLORS = ['#ff2a6d', '#05d9e8', '#f9f002', '#7c4dff', '#00e676', '#ff9100', '#00b0ff', '#f50057'];
  var ci = 0;
  var API = {
    open: openPanel, close: function () { var p = $('#mpPanel'); if (p) p.classList.remove('on'); },
    host: function () { ensurePeer(function () { var c = ($('#mpCode') && $('#mpCode').value) || ''; var code = MP.host(c); if ($('#mpCode')) $('#mpCode').value = code; updateAll(); }); },
    join: function () { ensurePeer(function () { var c = $('#mpCode') ? $('#mpCode').value : ''; MP.join(c); updateAll(); }); },
    leave: function () { MP.leave(); updateAll(); },
    copy: function () { var c = MP.room || ($('#mpCode') ? $('#mpCode').value : ''); if (!c) return; try { navigator.clipboard.writeText(c); } catch (e) {} var L = $('#mpLog'); if (L) L.textContent += '已复制房码 ' + c + '，发给好友\n'; },
    setColor: function () { ci = (ci + 1) % COLORS.length; MP.setColor(COLORS[ci]); updateAll(); },
    syncName: function () { var n = $('#mpName'); if (n) MP.setName(n.value); }
  };
  window.MPUI = API;
  document.addEventListener('DOMContentLoaded', function () { build(); var n = $('#mpName'); if (n) n.onchange = function () { MP.setName(n.value); }; });
  build();

  /* ---------- 诊断 MPDIAG ---------- */
  var lastCands = [];
  try {
    var origAdd = RTCPeerConnection.prototype.addIceCandidate;
  } catch (e) {}
  window.MPDIAG = {
    help: function () { console.log('%c[MPDIAG] 联机诊断命令', 'color:#ff2a6d'); console.log(' MPDIAG.run()        一键诊断\n MPDIAG.candidates() 查看ICE候选（有 typ relay = TURN生效）\n MPDIAG.stats()      完整状态\n MPDIAG.log()    最近日志\n MPUI.open()     打开联机面板'); return 'ok'; },
    run: function () {
      var s = MP.stats();
      console.log('%c—— 辉光联机诊断 ——', 'color:#05d9e8;font-weight:bold');
      console.log('模式:', s.mode, '| 房间:', s.room || '无', '| 状态:', s.state);
      console.log('P2P连接:', s.p2p ? '✅' : '❌', '| 中继:', s.relay ? '✅' : '❌（未填服务器属正常）', '| 房主:', s.host ? '是' : '否', '| 队友:', s.peers);
      console.log('候选类型:', s.cand);
      if (!s.p2p && !s.room) console.log('提示：先创建或加入房间');
      else if (!s.p2p) console.log('提示：连不上→换“中继”模式，或双方都开中继；同局域网一般直连成功');
      if (!s.cand.relay) console.log('提示：没有 relay 候选 = 没配 TURN。对称型NAT会连不上，配TURN或中继可解');
      this.candidates();
      return s;
    },
    candidates: function () {
      if (!lastCands.length) { console.log('暂未采集到ICE候选（建房间/加入后才会采集）'); return []; }
      console.table(lastCands); return lastCands;
    },
    stats: function () { return MP.stats(); },
    log: function () { console.log(MP.stats().log.map(function (e) { return e.t; }).join('\n')); },
    noteCand: function (c) { lastCands.push({ type: c.type || '?', proto: (c.protocol || '') + '/' + (c.relayProtocol || ''), addr: (c.address || '') + ':' + (c.port || '') }); if (lastCands.length > 60) lastCands.shift(); }
  };
  MPDIAG.lastCands = lastCands;
  /* 拦截 ICE 候选，便于诊断 */
  try {
    var PC = window.RTCPeerConnection;
    if (PC) {
      var oea = PC.prototype.addEventListener, oset = PC.prototype.setLocalDescription;
      PC.prototype.setLocalDescription = function (d) { try { if (d && d.candidate && d.candidate.candidate) MPDIAG.noteCand(parseIce(d.candidate.candidate)); } catch (e) {} return oset.apply(this, arguments); };
      function parseIce(s) { var o = {}; s.split(' ').forEach(function (kv) { var i = kv.indexOf(':'); if (i > 0) o[kv.slice(0, i)] = kv.slice(i + 1); }); o.type = o.typ || '?'; return o; }
      var OrigPC = PC;
    }
  } catch (e) {}
})();

/* v3 提示：本版本未内置信令服务器 */
function __mpNotice(){
  var t=document.getElementById('mpStatus');
  if(!t) return;
  t.innerHTML=(t.innerHTML||'')+
    '<div style="margin-top:8px;padding:8px;border-left:3px solid #c33;font-size:12px;line-height:1.6;opacity:.9">'+
    '建房可用；<b>加入需在同一局域网</b>或于 src/net/netconfig.js 填 TURN/中继地址。</div>';
}
if(typeof window!=='undefined'){ window.__mpNotice=__mpNotice; }
