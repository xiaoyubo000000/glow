var root=(typeof window!=='undefined')?window:globalThis;
// ===== 皮肤：24 套（每把枪通用模板，按稀有度分档）=====
// 用 canvas 程序化生成贴图，不占包体、断网可玩
const SKIN_DEFS = [
  // 普通 5（免费）
  {id:'matte_black', n:'哑光黑',   rar:1, cost:0,   base:'#1a1a1e', accent:'#2e2e35', style:'solid'},
  {id:'tactical_olive',n:'战术橄榄',rar:1,cost:0,   base:'#3a4030', accent:'#4d5540', style:'solid'},
  {id:'desert_tan', n:'沙漠黄',   rar:1, cost:0,   base:'#8a7a55', accent:'#a89368', style:'solid'},
  {id:'gunmetal',   n:'枪灰',     rar:1, cost:0,   base:'#3d4248', accent:'#565d65', style:'metal'},
  {id:'urban_gray', n:'城市灰',   rar:1, cost:0,   base:'#4a4d52', accent:'#5f636a', style:'solid'},
  // 精良 5（60）
  {id:'woodland',   n:'林地迷彩', rar:2, cost:60,  base:'#3d4a2a', accent:'#5c6b3a', style:'camo',  camo:['#2d3620','#4a5a30','#6b7340']},
  {id:'digital_camo',n:'数码迷彩',rar:2, cost:60,  base:'#2f3a44', accent:'#4a5864', style:'digital'},
  {id:'snow_camo',  n:'雪原迷彩', rar:2, cost:60,  base:'#c8ccd0', accent:'#8a949e', style:'camo',  camo:['#dde2e6','#a8b2bc','#5a646e']},
  {id:'carbon',     n:'碳纤维',   rar:2, cost:60,  base:'#16181c', accent:'#2a2e35', style:'carbon'},
  {id:'orange_dot', n:'橙点战术', rar:2, cost:60,  base:'#2a2a2e', accent:'#ff6f00', style:'solid'},
  // 稀有 5（150）
  {id:'bloodstone', n:'血石',     rar:3, cost:150, base:'#4a0810', accent:'#8a1020', style:'metal'},
  {id:'lava',       n:'熔岩',     rar:3, cost:150, base:'#2a0803', accent:'#ff4500', style:'lava'},
  {id:'venom',      n:'毒液',     rar:3, cost:150, base:'#1e3a08', accent:'#8ae600', style:'camo', camo:['#142a05','#3d6b10','#a8f020']},
  {id:'electric',   n:'电芒',     rar:3, cost:150, base:'#0a1e3a', accent:'#20a0ff', style:'electric'},
  {id:'rust_war',   n:'锈战',     rar:3, cost:150, base:'#3a2418', accent:'#8a4a20', style:'rust'},
  // 史诗 6（320）
  {id:'neon_heart', n:'霓虹之心', rar:4, cost:320, base:'#2a0030', accent:'#ff2a8a', style:'neon'},
  {id:'nebula',     n:'星云',     rar:4, cost:320, base:'#0e0030', accent:'#7c4dff', style:'nebula'},
  {id:'beast',      n:'猎兽',     rar:4, cost:320, base:'#2a1206', accent:'#c8620a', style:'beast'},
  {id:'crimson_tide',n:'赤潮',    rar:4, cost:320, base:'#3a0008', accent:'#ff1030', style:'lava'},
  {id:'plasma',     n:'等离子',   rar:4, cost:320, base:'#001a2a', accent:'#00e5ff', style:'electric'},
  {id:'gold_camo',  n:'金斑迷彩', rar:4, cost:320, base:'#4a3a08', accent:'#ffca28', style:'camo', camo:['#2a2005','#6b5510','#ffe082']},
  // 传说 3（600）
  {id:'blood_moon', n:'血月',     rar:5, cost:600, base:'#2a0004', accent:'#ff0020', style:'bloodmoon'},
  {id:'void_reaper',n:'虚空收割', rar:5, cost:600, base:'#08040e', accent:'#b388ff', style:'nebula'},
  {id:'crimson_gold',n:'赤金',    rar:5, cost:600, base:'#3a0800', accent:'#ffd54f', style:'gold'}
];

const SKINS = SKIN_DEFS;
const SKIN_BY_ID = {}; SKIN_DEFS.forEach(s=> SKIN_BY_ID[s.id]=s);
const SKIN_RAR_COLOR = {1:'#9e9e9e',2:'#ff5252',3:'#ff7043',4:'#ffab00',5:'#ffd54f'};
const SKIN_RAR_NAME  = {1:'普通',2:'精良',3:'稀有',4:'史诗',5:'传说'};
const TOTAL_SKINS = SKIN_DEFS.length;

const cache = new Map();

// 生成皮肤贴图（128×128 平铺）
function skinTexture(skinId){
  if(cache.has(skinId)) return cache.get(skinId);
  const s = SKIN_BY_ID[skinId] || SKIN_DEFS[0];
  const S=128, c=document.createElement('canvas'); c.width=S; c.height=S;
  const g=c.getContext('2d');
  const rnd=(a,b)=>a+Math.random()*(b-a);

  g.fillStyle=s.base; g.fillRect(0,0,S,S);

  if(s.style==='solid'){ /* 纯色，仅加细微噪点 */ }

  else if(s.style==='metal'){
    const grd=g.createLinearGradient(0,0,S,S);
    grd.addColorStop(0,s.base); grd.addColorStop(.4,s.accent); grd.addColorStop(.6,s.base); grd.addColorStop(1,s.accent);
    g.fillStyle=grd; g.fillRect(0,0,S,S);
    g.strokeStyle='rgba(255,255,255,.10)'; g.lineWidth=1;
    for(let i=0;i<S;i+=6){ g.beginPath(); g.moveTo(i,0); g.lineTo(i,S); g.stroke(); }
  }

  else if(s.style==='carbon'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    for(let y=0;y<S;y+=8) for(let x=0;x<S;x+=8){
      g.fillStyle=(x/8+y/8)%2? 'rgba(255,255,255,.05)':'rgba(0,0,0,.30)';
      g.fillRect(x,y,7,3); g.fillRect(x,y+4,3,3); g.fillRect(x+4,y+4,3,3);
    }
  }

  else if(s.style==='camo' && s.camo){
    const cols=[s.base,...s.camo];
    for(let i=0;i<26;i++){ g.fillStyle=cols[i%cols.length];
      g.beginPath(); const cx=rnd(0,S),cy=rnd(0,S),r=rnd(8,26);
      for(let a=0;a<6;a++){ const ang=a/6*Math.PI*2, rr=r*rnd(.6,1.2);
        const px=cx+Math.cos(ang)*rr, py=cy+Math.sin(ang)*rr; a?g.lineTo(px,py):g.moveTo(px,py); }
      g.closePath(); g.fill(); }
  }

  else if(s.style==='digital'){
    const cols=[s.base,s.accent,'#1a2028','#5a6874'];
    for(let y=0;y<S;y+=8) for(let x=0;x<S;x+=8){ g.fillStyle=cols[(Math.random()*cols.length)|0]; g.fillRect(x,y,8,8); }
  }

  else if(s.style==='lava'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    for(let i=0;i<30;i++){ const grd=g.createRadialGradient(rnd(0,S),rnd(0,S),0,0,0,rnd(8,30));
      grd.addColorStop(0,s.accent); grd.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle=grd; g.beginPath(); g.arc(rnd(0,S),rnd(0,S),rnd(8,30),0,7); g.fill(); }
  }

  else if(s.style==='electric'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    g.strokeStyle=s.accent; g.lineWidth=1.4;
    for(let i=0;i<12;i++){ g.beginPath(); let x=rnd(0,S),y=rnd(0,S); g.moveTo(x,y);
      for(let k=0;k<5;k++){ x+=rnd(-14,14); y+=rnd(-14,14); g.lineTo(x,y);} g.stroke(); }
  }

  else if(s.style==='rust'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    for(let i=0;i<40;i++){ g.fillStyle=`rgba(${120+rnd(0,60)|0},${50+rnd(0,30)|0},20,.4)`;
      g.beginPath(); g.arc(rnd(0,S),rnd(0,S),rnd(3,14),0,7); g.fill(); }
  }

  else if(s.style==='neon'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    g.strokeStyle=s.accent; g.lineWidth=2;
    for(let i=0;i<8;i++){ g.beginPath(); g.moveTo(rnd(0,S),rnd(0,S)); g.lineTo(rnd(0,S),rnd(0,S)); g.stroke(); }
  }

  else if(s.style==='nebula'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    for(let i=0;i<24;i++){ const grd=g.createRadialGradient(rnd(0,S),rnd(0,S),0,0,0,rnd(10,36));
      grd.addColorStop(0, i%2? s.accent:'#ffffff'); grd.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle=grd; g.globalAlpha=.5; g.beginPath(); g.arc(rnd(0,S),rnd(0,S),rnd(10,36),0,7); g.fill(); }
    g.globalAlpha=1;
    g.fillStyle='#fff';
    for(let i=0;i<30;i++) g.fillRect(rnd(0,S),rnd(0,S),1,1);
  }

  else if(s.style==='beast'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    g.strokeStyle=s.accent; g.lineWidth=2.5;
    for(let i=0;i<10;i++){ g.beginPath(); const y=rnd(0,S); g.moveTo(0,y);
      g.bezierCurveTo(S*.3,y+rnd(-16,16), S*.6,y+rnd(-16,16), S,y+rnd(-10,10)); g.stroke(); }
  }

  else if(s.style==='bloodmoon'){
    g.fillStyle=s.base; g.fillRect(0,0,S,S);
    const grd=g.createRadialGradient(S*.5,S*.4,2,S*.5,S*.4,S*.7);
    grd.addColorStop(0,s.accent); grd.addColorStop(.5,'#8a0010'); grd.addColorStop(1,s.base);
    g.fillStyle=grd; g.fillRect(0,0,S,S);
    g.strokeStyle='rgba(255,60,60,.5)'; g.lineWidth=1;
    for(let i=0;i<16;i++){ g.beginPath(); g.moveTo(rnd(0,S),rnd(0,S)); g.lineTo(rnd(0,S),rnd(0,S)); g.stroke(); }
  }

  else if(s.style==='gold'){
    const grd=g.createLinearGradient(0,0,0,S);
    grd.addColorStop(0,'#8a5a00'); grd.addColorStop(.3,s.accent); grd.addColorStop(.5,'#fff5c0');
    grd.addColorStop(.7,s.accent); grd.addColorStop(1,'#6a4000');
    g.fillStyle=grd; g.fillRect(0,0,S,S);
    g.strokeStyle='rgba(255,255,255,.35)'; g.lineWidth=1;
    for(let i=0;i<S;i+=10){ g.beginPath(); g.moveTo(i,0); g.lineTo(i,S); g.stroke(); }
  }

  // 统一叠一层噪点提升质感
  const d=g.getImageData(0,0,S,S), a=d.data;
  for(let i=0;i<a.length;i+=4){ const v=(Math.random()*2-1)*10;
    a[i]=Math.max(0,Math.min(255,a[i]+v)); a[i+1]=Math.max(0,Math.min(255,a[i+1]+v)); a[i+2]=Math.max(0,Math.min(255,a[i+2]+v)); }
  g.putImageData(d,0,0);

  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(1,1);
  t.encoding=THREE.sRGBEncoding; t.anisotropy=4;
  cache.set(skinId,t); return t;
}

// 取某把枪当前装备皮肤的贴图（未装备则返回 null，用枪械稀有度色）
function gunSkinTexture(gun, skinsState){
  if(!skinsState || !skinsState.equipped) return null;
  const id = skinsState.equipped[gun.id];
  if(!id || (skinsState.owned||[]).indexOf(id)<0) return null;
  return skinTexture(id);
}

;if(typeof window!=="undefined"){Object.assign(window,{root,SKIN_DEFS,SKINS,SKIN_BY_ID,SKIN_RAR_COLOR,SKIN_RAR_NAME,TOTAL_SKINS,cache,skinTexture,gunSkinTexture});}
