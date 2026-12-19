var root=(typeof window!=='undefined')?window:globalThis;
// ===== 程序化纹理：不依赖任何外部图片，断网可玩 =====
const texCache = new Map();

function cv(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
function noise(ctx,w,h,amt,alpha){
  const d=ctx.getImageData(0,0,w,h), a=d.data;
  for(let i=0;i<a.length;i+=4){ const v=(Math.random()*2-1)*amt;
    a[i]=Math.max(0,Math.min(255,a[i]+v)); a[i+1]=Math.max(0,Math.min(255,a[i+1]+v)); a[i+2]=Math.max(0,Math.min(255,a[i+2]+v));
    if(alpha!==undefined) a[i+3]=alpha; }
  ctx.putImageData(d,0,0);
}
function finish(canvas,repeat){
  const t=new THREE.CanvasTexture(canvas);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(repeat,repeat);
  t.anisotropy=4; t.encoding=THREE.sRGBEncoding;
  return t;
}

const Tex = {
  // 沥青路面：颗粒 + 裂缝 + 湿反光斑
  asphalt(size=512,repeat=6){
    const k='asphalt'+size+repeat; if(texCache.has(k)) return texCache.get(k);
    const c=cv(size,size), g=c.getContext('2d');
    g.fillStyle='#14141a'; g.fillRect(0,0,size,size);
    for(let i=0;i<2600;i++){ g.fillStyle=`rgba(${20+Math.random()*30|0},${20+Math.random()*28|0},${26+Math.random()*34|0},.5)`;
      g.fillRect(Math.random()*size,Math.random()*size,1+Math.random()*2,1+Math.random()*2); }
    g.strokeStyle='rgba(8,8,12,.75)';
    for(let i=0;i<14;i++){ g.lineWidth=.6+Math.random()*1.8; g.beginPath();
      let x=Math.random()*size,y=Math.random()*size; g.moveTo(x,y);
      for(let s=0;s<7;s++){ x+=(Math.random()-.5)*70; y+=(Math.random()-.5)*70; g.lineTo(x,y);} g.stroke(); }
    for(let i=0;i<22;i++){ g.fillStyle='rgba(90,95,110,.10)';
      g.beginPath(); g.arc(Math.random()*size,Math.random()*size,8+Math.random()*26,0,7); g.fill(); }
    noise(g,size,size,14);
    const t=finish(c,repeat); texCache.set(k,t); return t;
  },

  // 混凝土墙：剥落 + 污渍 + 锈痕
  concrete(size=512,repeat=3){
    const k='concrete'+size+repeat; if(texCache.has(k)) return texCache.get(k);
    const c=cv(size,size), g=c.getContext('2d');
    g.fillStyle='#2a2320'; g.fillRect(0,0,size,size);
    for(let i=0;i<40;i++){ g.fillStyle=`rgba(${30+Math.random()*40|0},${24+Math.random()*30|0},${20+Math.random()*24|0},.35)`;
      g.beginPath(); g.arc(Math.random()*size,Math.random()*size,10+Math.random()*50,0,7); g.fill(); }
    for(let i=0;i<900;i++){ g.fillStyle=`rgba(${60+Math.random()*50|0},${40+Math.random()*36|0},${28+Math.random()*24|0},.28)`;
      g.fillRect(Math.random()*size,Math.random()*size,2+Math.random()*8,2+Math.random()*8); }
    g.strokeStyle='rgba(10,8,7,.5)';
    for(let i=0;i<8;i++){ g.lineWidth=.8+Math.random(); g.beginPath();
      let x=Math.random()*size,y=Math.random()*size; g.moveTo(x,y);
      for(let s=0;s<5;s++){ x+=(Math.random()-.5)*60; y+=(Math.random()-.5)*60; g.lineTo(x,y);} g.stroke(); }
    noise(g,size,size,16);
    const t=finish(c,repeat); texCache.set(k,t); return t;
  },

  // 生锈金属：底色 + 锈斑 + 划痕
  rust(size=256,repeat=2){
    const k='rust'+size+repeat; if(texCache.has(k)) return texCache.get(k);
    const c=cv(size,size), g=c.getContext('2d');
    g.fillStyle='#3a3632'; g.fillRect(0,0,size,size);
    for(let i=0;i<120;i++){ const r=4+Math.random()*22;
      const grd=g.createRadialGradient(Math.random()*size,Math.random()*size,0,0,0,r);
      g.fillStyle='rgba(140,60,20,.30)';
      g.beginPath(); g.arc(Math.random()*size,Math.random()*size,r,0,7); g.fill(); }
    g.strokeStyle='rgba(180,190,200,.14)';
    for(let i=0;i<40;i++){ g.lineWidth=.5; g.beginPath();
      const x=Math.random()*size,y=Math.random()*size; g.moveTo(x,y); g.lineTo(x+(Math.random()-.5)*50,y+(Math.random()-.5)*50); g.stroke(); }
    noise(g,size,size,12);
    const t=finish(c,repeat); texCache.set(k,t); return t;
  },

  // 丧尸皮肤：暗红血肉 + 青灰坏死 + 血管
  zombie(size=256){
    const k='zombie'+size; if(texCache.has(k)) return texCache.get(k);
    const c=cv(size,size), g=c.getContext('2d');
    g.fillStyle='#4a5a3a'; g.fillRect(0,0,size,size);
    for(let i=0;i<200;i++){ g.fillStyle=`rgba(${60+Math.random()*50|0},${30+Math.random()*30|0},${30+Math.random()*26|0},.4)`;
      g.beginPath(); g.arc(Math.random()*size,Math.random()*size,3+Math.random()*14,0,7); g.fill(); }
    g.strokeStyle='rgba(120,20,20,.35)'; g.lineWidth=1;
    for(let i=0;i<30;i++){ g.beginPath(); let x=Math.random()*size,y=Math.random()*size; g.moveTo(x,y);
      for(let s=0;s<4;s++){ x+=(Math.random()-.5)*24; y+=(Math.random()-.5)*24; g.lineTo(x,y);} g.stroke(); }
    noise(g,size,size,18);
    const t=finish(c,1); texCache.set(k,t); return t;
  },

  // 血泊贴花（带透明）
  blood(size=128){
    const k='blood'+size; if(texCache.has(k)) return texCache.get(k);
    const c=cv(size,size), g=c.getContext('2d');
    g.clearRect(0,0,size,size);
    const cx=size/2, cy=size/2;
    const grd=g.createRadialGradient(cx,cy,2,cx,cy,size*.46);
    grd.addColorStop(0,'rgba(150,0,10,.85)'); grd.addColorStop(.5,'rgba(110,0,6,.5)'); grd.addColorStop(1,'rgba(60,0,0,0)');
    g.fillStyle=grd; g.beginPath(); g.arc(cx,cy,size*.46,0,7); g.fill();
    for(let i=0;i<16;i++){ g.fillStyle='rgba(120,0,8,.5)';
      g.beginPath(); g.arc(cx+(Math.random()-.5)*size*.5, cy+(Math.random()-.5)*size*.5, 2+Math.random()*8, 0,7); g.fill(); }
    const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; texCache.set(k,t); return t;
  },

  clear(){ texCache.clear(); }
};

