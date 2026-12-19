/* =========================================================
   辉光·丧尸末日 —— 联机核心 v4
   - P2P（PeerJS / WebRTC）+ 可选 WebSocket 中继
   - 房间码 4 位、主机权威、位置/开火/血量同步
   - 不改动原游戏逻辑，只挂到 window.MP
   ========================================================= */
(function () {
  'use strict';

  var CFG = window.NETCFG || {
    MODE: 'auto', ICE: [], ICE_POOL: 2, PEER_JS: [], ROOM_LEN: 4,
    RELAY_URL: '', SAVE_KEY: 'glow_mp_profile', TICK: 50, TIMEOUT: 12000
  };

  /* ---------- 工具 ---------- */
  function rnd(n) { var s = ''; var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (var i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function now() { return Date.now(); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function emit(name, d) { try { document.dispatchEvent(new CustomEvent('mp:' + name, { detail: d })); } catch (e) {} }

  /* ---------- 本地档案（昵称/皮肤色，存本地永丢不了） ---------- */
  var Profile = {
    data: { name: '', color: '#ff2a6d', skin: null },
    load: function () {
      try {
        var raw = localStorage.getItem(CFG.SAVE_KEY);
        if (raw) { var o = JSON.parse(raw); if (o && typeof o === 'object') { this.data.name = String(o.name || ''); this.data.color = String(o.color || '#ff2a6d'); this.data.skin = o.skin || null; } }
      } catch (e) {}
      if (!this.data.name) this.data.name = '幸存者' + Math.floor(1000 + Math.random() * 9000);
      return this.data;
    },
    save: function () { try { localStorage.setItem(CFG.SAVE_KEY, JSON.stringify(this.data)); } catch (e) {} },
    setName: function (n) { this.data.name = String(n || '').slice(0, 12) || '幸存者'; this.save(); },
    setColor: function (c) { this.data.color = String(c || '#ff2a6d'); this.save(); }
  };
  Profile.load();

  /* ---------- 日志 ---------- */
  var LOG = [];
  function log(t, lv) {
    var e = { t: t, lv: lv || 'info', ts: now() };
    LOG.push(e); if (LOG.length > 200) LOG.shift();
    try { console['%s' === '' ? 'log' : ((lv === 'err' ? 'error' : (lv === 'warn' ? 'warn' : 'log')))]('[MP] ' + t); } catch (e2) {}
    emit('log', e);
    return e;
  }

  /* ---------- 中继客户端（WebSocket，443 走 HTTPS 通道） ---------- */
  var Relay = {
    ws: null, ready: false, url: '', code: '', peers: {}, hb: 0,
    connect: function (url) {
      var self = this;
      if (!url) return false;
      if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return true;
      this.url = url; this.ready = false;
      try {
        this.ws = new WebSocket(url);
      } catch (e) { log('中继连接失败：' + e.message, 'err'); return false; }
      this.ws.onopen = function () { self.ready = true; log('中继已连接（relay 模式）', 'ok'); self.hb = setInterval(function () { self.send({ t: 'ping', ts: now() }); }, 15000); emit('relay', 1); };
      this.ws.onclose = function () { self.ready = false; clearInterval(self.hb); log('中继断开，回落 P2P', 'warn'); emit('relay', 0); NP.reelect(); };
      this.ws.onerror = function () { log('中继错误（不影响 P2P）', 'warn'); };
      this.ws.onmessage = function (m) { self.onmsg(m.data); };
      return true;
    },
    send: function (o) { if (this.ws && this.ready) { try { this.ws.send(JSON.stringify(o)); return true; } catch (e) {} } return false; },
    join: function (code, pid, name) { this.code = code; this.send({ t: 'join', room: code, id: pid, name: name }); },
    leave: function () { this.send({ t: 'leave', room: this.code }); this.code = ''; },
    onmsg: function (raw) {
      var m; try { m = JSON.parse(raw); } catch (e) { return; }
      if (m.t === 'peers' && Array.isArray(m.list)) { NP.onRelayPeers(m.list); }
      else if (m.t === 'signal' && m.from) { NP.onSignal(m.from, m.data); }
      else if (m.t === 'pong') { /* heartbeat */ }
      else if (m.t === 'kick') { log('被踢出房间：' + (m.reason || ''), 'err'); MP.leave(); }
    },
    close: function () { clearInterval(this.hb); try { this.ws && this.ws.close(); } catch (e) {} this.ready = false; this.peers = {}; }
  };

  /* ---------- P2P 节点 ---------- */
  function PeerWrap(id, isHost) {
    this.id = id; this.isHost = !!isHost; this.p = null; this.conns = {}; this.ok = false;
  }
  var NP = {
    me: null, host: null, isHost: false, peers: {}, order: [],
    init: function (id, isHost) {
      this.destroy();
      this.me = new PeerWrap(id, isHost); this.isHost = isHost; this.host = isHost ? id : '';
      this.peers = {}; this.order = [];
      this.mkPeer(this.me, id);
      return this.me;
    },
    mkPeer: function (w, id) {
      var self = this;
      if (typeof Peer === 'undefined') { log('PeerJS 未加载，只能用中继模式', 'err'); return; }
      try {
        w.p = new Peer(id, { debug: 1 });
      } catch (e) { log('Peer 构造失败：' + e.message, 'err'); return; }
      w.p.on('open', function () { w.ok = true; log('P2P 就绪，ID=' + id + (w.isHost ? '（房主）' : ''), 'ok'); emit('peer', { id: id, ok: true }); self.bind(w); });
      w.p.on('error', function (e) {
        var s = (e && (e.type || e.message)) || 'unknown';
        if (String(s).indexOf('unavailable-id') >= 0 || String(s).indexOf('occupied') >= 0) log('房间号已被占用，请换一个', 'err');
        else if (String(s).indexOf('peer-unavailable') >= 0) log('对方不在线或网络不通（可试中继模式）', 'warn');
        else log('P2P：' + s, 'warn');
        emit('peererr', String(s));
      });
      w.p.on('connection', function (c) { self.accept(c); });
    },
    bind: function (w) {
      var self = this;
      w.p.on('disconnected', function () { w.ok = false; try { w.p.reconnect(); } catch (e) {} });
      w.p.on('close', function () { w.ok = false; if (!w.isHost) self.reelect(); });
    },
    accept: function (c) {
      var self = this, id = c.peer;
      this.peers[id] = c; if (this.order.indexOf(id) < 0) this.order.push(id);
      c.on('open', function () { log('玩家接入：' + id, 'ok'); emit('peerjoin', id); self.snap(id); });
      c.on('data', function (d) { self.onData(id, d); });
      c.on('close', function () { self.drop(id, '断开'); });
      c.on('error', function () { self.drop(id, '异常'); });
    },
    dial: function (id) {
      if (!this.me || !this.me.p || this.peers[id]) return;
      var c; try { c = this.me.p.connect(id, { reliable: true, serialization: 'json' }); } catch (e) { return; }
      this.peers[id] = c; if (this.order.indexOf(id) < 0) this.order.push(id);
      var self = this;
      c.on('open', function () { log('已连上房主', 'ok'); emit('peerjoin', id); });
      c.on('data', function (d) { self.onData(id, d); });
      c.on('close', function () { self.drop(id, '房主断开'); });
      c.on('error', function () { self.drop(id, '连接失败'); });
    },
    onRelayPeers: function (list) {
      var self = this;
      (list || []).forEach(function (p) { if (p && p.id && p.id !== self.me.id && !self.peers[p.id]) { self.peers[p.id] = { relay: true, id: p.id, name: p.name || p.id }; if (self.order.indexOf(p.id) < 0) self.order.push(p.id); emit('peerjoin', p.id); } });
    },
    onSignal: function (from, data) { /* 中继信令预留：用于 ICE 交换加速 */ },
    send: function (o, to) {
      var s = JSON.stringify(o);
      if (to) { var c = this.peers[to]; if (c && c.send) { try { c.send(o); return true; } catch (e) {} } return false; }
      var n = 0; for (var k in this.peers) { var x = this.peers[k]; if (x && x.send) { try { x.send(o); n++; } catch (e) {} } }
      if (Relay.ready && Relay.code) { if (Relay.send({ t: 'bcast', room: Relay.code, payload: o })) n++; }
      return n > 0;
    },
    onData: function (id, d) {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'hi') { this.player(id, d.p); this.send({ t: 'hi', p: Profile.data }, id); }
      else if (d.t === 'state') { this.player(id, d.p); Sync.apply(id, d); }
      else if (d.t === 'bye') { this.drop(id, '离开'); }
      else if (d.t === 'chat') { emit('chat', { id: id, name: (this.player(id) || {}).name || id, text: String(d.s || '').slice(0, 120) }); }
      else if (d.t === 'snap') { if (this.isHost) Sync.snapTo(id); }
      else if (d.t === 'ev') { emit('ev', { id: id, e: d.e, d: d.d }); }
      else if (d.t === 'ping') { this.send({ t: 'pong', ts: d.ts }, id); }
    },
    player: function (id, p) {
      if (!this.peers[id]) this.peers[id] = { id: id };
      if (p) { this.peers[id].name = p.name || id; this.peers[id].color = p.color || '#ff2a6d'; this.peers[id].skin = p.skin || null; if (this.order.indexOf(id) < 0) this.order.push(id); emit('update'); }
      return this.peers[id];
    },
    snap: function (id) { if (this.isHost) setTimeout(function () { Sync.snapTo(id); }, 300); },
    drop: function (id, why) { if (this.peers[id]) { delete this.peers[id]; var i = this.order.indexOf(id); if (i >= 0) this.order.splice(i, 1); Sync.clear(id); log('玩家' + why + '：' + ((this.peers[id] || {}).name || id), 'warn'); emit('peerleave', id); emit('update'); } },
    reelect: function () { if (!this.isHost && this.me) { log('与房主失联，已回到单人模式', 'warn'); emit('hostlost'); } },
    list: function () { var a = []; for (var i = 0; i < this.order.length; i++) { var p = this.peers[this.order[i]]; if (p) a.push({ id: this.order[i], name: p.name || this.order[i], color: p.color || '#ff2a6d', host: this.isHost && this.order[i] === this.me.id, relay: !!p.relay }); } return a; },
    destroy: function () { try { if (this.me && this.me.p) this.me.p.destroy(); } catch (e) {} this.me = null; this.peers = {}; this.order = []; this.host = ''; }
  };

  /* ---------- 状态同步（20Hz 采样 / 可配） ---------- */
  var Sync = {
    last: 0, seq: 0, remotes: {}, acc: 0,
    KEYS: ['x', 'y', 'z', 'ry', 'hp', 'ap', 'st', 'wp', 'mo', 'an', 'sc'],
    pack: function (P) {
      var o = { t: 'state', s: ++this.seq, ts: now(), p: {} };
      var p = o.p;
      function _g(f,d){try{var v=(typeof f==='function')?f():window[f];return (typeof v==='number')?v:d;}catch(e){return d;}}
      function _gw(){try{return (typeof GLOW_WEAPON==='function')?GLOW_WEAPON():(window.GLOW_WEAPON||'');}catch(e){return '';}}
      try{
        if(P&&P.pos){p.x=+P.pos.x.toFixed(2);p.y=+P.pos.y.toFixed(2);p.z=+P.pos.z.toFixed(2);}
        var _ry=P&&(typeof P.ry==='number'?P.ry:P.rotY);if(typeof _ry!=='number'&&window.__camera)_ry=window.__camera.rotation.y;if(typeof _ry==='number')p.ry=+_ry.toFixed(3);
        p.hp=_g(GLOW_HP,P&&typeof P.hp==='number'?P.hp:undefined);p.ap=_g(GLOW_ARMOR,P&&typeof P.armor==='number'?P.armor:undefined);
        if(P&&typeof P.st==='number')p.st=Math.round(P.st);
        p.wp=String(_gw()||(P&&P.weapon)||'');p.mo=(P&&(P.moving?1:0))||0;p.an=(P&&P.anim)||'';p.sc=_g(GLOW_SCORE,undefined);
      }catch(e){}
      return o;
    },
    tick: function (force) {
      var t = now();
      if (!force && t - this.last < CFG.TICK) return;
      this.last = t;
      if (!NP.me || !NP.me.ok) return;
      try { NP.send(this.pack(window.GLOW_PLAYER)); } catch (e) {}
    },
    apply: function (id, d) {
      if (!d || !d.p) return;
      var r = this.remotes[id];
      if (!r) { r = this.remotes[id] = { id: id, name: (NP.peers[id] || {}).name || id, color: (NP.peers[id] || {}).color || '#ff2a6d', buf: [] }; }
      r.p = d.p; r.ts = d.ts || now(); r.seq = d.s || 0;
      r.name = (NP.peers[id] || {}).name || r.name;
      if (window.GLOW_REMOTE) { try { window.GLOW_REMOTE(id, r); } catch (e) {} }
    },
    snapTo: function (id) { try { NP.send(this.pack(window.GLOW_PLAYER), id); } catch (e) {} },
    clear: function (id) { delete this.remotes[id]; if (window.GLOW_REMOTE_DEL) { try { window.GLOW_REMOTE_DEL(id); } catch (e) {} } },
    all: function () { var a = []; for (var k in this.remotes) a.push(this.remotes[k]); return a; }
  };

  /* ---------- 对外 API ---------- */
  var MP = {
    me: null, room: '', mode: 'auto', state: 'off', // off|lobby|hosting|joining|inroom
    get connected() { return !!(NP.me && NP.me.ok); },
    get isHost() { return NP.isHost; },
    get relayOn() { return Relay.ready; },
    init: function () {
      var self = this;
      this.mode = (localStorage.getItem('glow_mp_mode') || CFG.MODE || 'auto');
      Profile.load();
      document.addEventListener('visibilitychange', function () { if (!document.hidden) Sync.tick(true); });
      window.addEventListener('beforeunload', function () { self.leave(true); });
      setInterval(function () { if (self.state === 'inroom' || self.state === 'hosting') Sync.tick(); }, CFG.TICK);
      log('联机模块 v4 就绪（模式：' + this.mode + '）');
      if (this.mode === 'relay' || this.mode === 'auto') { if (CFG.RELAY_URL) Relay.connect(CFG.RELAY_URL); }
      return this;
    },
    setMode: function (m) { this.mode = (m === 'relay' || m === 'direct' || m === 'auto') ? m : 'auto'; try { localStorage.setItem('glow_mp_mode', this.mode); } catch (e) {} if ((this.mode === 'relay' || this.mode === 'auto') && CFG.RELAY_URL && !Relay.ready) Relay.connect(CFG.RELAY_URL); log('连接模式：' + this.mode); return this.mode; },
    host: function (code) {
      var self = this;
      code = String(code || rnd(CFG.ROOM_LEN)).toUpperCase().slice(0, CFG.ROOM_LEN);
      this.room = code; this.state = 'hosting';
      var id = 'glow_' + code + '_' + rnd(3);
      NP.init(id, true);
      if (Relay.ready) Relay.join(code, id, Profile.data.name);
      this.me = { id: id, name: Profile.data.name, color: Profile.data.color };
      setTimeout(function () { Sync.tick(true); }, 400);
      log('房间已创建：' + code + '（等待玩家加入）', 'ok');
      emit('room', { code: code, host: true }); emit('update');
      return code;
    },
    join: function (code) {
      code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CFG.ROOM_LEN);
      if (code.length < 4) { log('房间码要 4 位', 'err'); return false; }
      this.room = code; this.state = 'joining';
      var id = 'glow_p_' + rnd(6);
      NP.init(id, false);
      if (Relay.ready) Relay.join(code, id, Profile.data.name);
      this.me = { id: id, name: Profile.data.name, color: Profile.data.color };
      var pid = 'glow_' + code + '_';
      NP.dial(pid + 'H'); NP.dial(pid + '01'); NP.dial(pid + '1');
      NP.send({ t: 'hi', p: Profile.data }, null);
      setTimeout(function () { NP.send({ t: 'hi', p: Profile.data }, null); }, 1200);
      log('正在加入房间 ' + code + '…（等房主在线）', 'warn');
      emit('room', { code: code, host: false }); emit('update');
      return true;
    },
    leave: function (silent) {
      try { NP.send({ t: 'bye' }); } catch (e) {}
      if (Relay.ready && this.room) Relay.leave();
      NP.destroy(); Relay.peers = {};
      this.room = ''; this.state = 'off'; this.me = null; Sync.remotes = {};
      if (!silent) log('已离开房间');
      emit('update'); emit('room', null);
    },
    chat: function (s) { if (!this.room) return false; NP.send({ t: 'chat', s: String(s || '') }); return true; },
    event: function (e, d) { if (!this.room) return; NP.send({ t: 'ev', e: e, d: d || {} }); },
    setName: function (n) { Profile.setName(n); NP.send({ t: 'hi', p: Profile.data }); },
    setColor: function (c) { Profile.setColor(c); NP.send({ t: 'hi', p: Profile.data }); },
    profile: function () { return Profile.data; },
    players: function () { var a = []; if (this.me && this.room) a.push({ id: NP.me.id, name: this.me.name, color: this.me.color, host: NP.isHost, me: true }); return a.concat(NP.list()); },
    stats: function () {
      var types = {}; var cand = (MPDIAG.lastCands || []);
      cand.forEach(function (c) { var t = (c.type || '?'); types[t] = (types[t] || 0) + 1; });
      return { state: this.state, room: this.room, mode: this.mode, p2p: this.connected, relay: Relay.ready, host: NP.isHost, peers: NP.list().length, cand: types, log: LOG.slice(-30) };
    },
    _NP: NP, _Relay: Relay, _Sync: Sync
  };

  window.MP = MP;
})();
