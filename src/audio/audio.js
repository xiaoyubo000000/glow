var root=(typeof window!=='undefined')?window:globalThis;
// ===== 程序化音效引擎：全部用 WebAudio 实时合成，零音频文件 =====
class AudioEngine {
  constructor(){
    this.ctx=null; this.master=null; this.sfx=null; this.music=null;
    this.enabled=true; this.sfxVol=0.7; this.musVol=0.35;
    this._musicTimer=null; this._noiseBuf=null;
  }
  init(){
    if(this.ctx) return;
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    this.ctx=new AC();
    this.master=this.ctx.createGain(); this.master.gain.value=0.8; this.master.connect(this.ctx.destination);
    this.sfx=this.ctx.createGain(); this.sfx.gain.value=this.sfxVol; this.sfx.connect(this.master);
    this.music=this.ctx.createGain(); this.music.gain.value=this.musVol; this.music.connect(this.master);
    this._noiseBuf=this._makeNoise(2.0);
  }
  resume(){ if(this.ctx&&this.ctx.state==='suspended') this.ctx.resume(); }
  setSfxVol(v){ this.sfxVol=v; if(this.sfx) this.sfx.gain.value=v; }
  setMusVol(v){ this.musVol=v; if(this.music) this.music.gain.value=v; }
  setEnabled(b){ this.enabled=b; if(this.master) this.master.gain.value=b?0.8:0; }

  _makeNoise(sec){
    const b=this.ctx.createBuffer(1, this.ctx.sampleRate*sec, this.ctx.sampleRate);
    const d=b.getChannelData(0);
    for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    return b;
  }
  _noise(dur,type,freq,q,gain,slideTo){
    if(!this.ctx) return;
    const s=this.ctx.createBufferSource(); s.buffer=this._noiseBuf; s.loop=true;
    const f=this.ctx.createBiquadFilter(); f.type=type; f.frequency.value=freq; if(q) f.Q.value=q;
    const g=this.ctx.createGain(); const t=this.ctx.currentTime;
    g.gain.setValueAtTime(gain,t);
    g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    if(slideTo) f.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(); s.stop(t+dur);
  }
  _tone(freq,dur,type,gain,slideTo){
    if(!this.ctx) return;
    const o=this.ctx.createOscillator(); const g=this.ctx.createGain(); const t=this.ctx.currentTime;
    o.type=type||'sine'; o.frequency.setValueAtTime(freq,t);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
    g.gain.setValueAtTime(gain,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
    o.connect(g); g.connect(this.sfx); o.start(); o.stop(t+dur);
  }
  // 带左右声像（3D 定位简化）
  _pan(pan,fn){
    if(!this.ctx){ fn(); return; }
    const p=this.ctx.createStereoPanner(); p.pan.value=Math.max(-1,Math.min(1,pan||0));
    const prev=this.sfx; this.sfx=p; p.connect(prev); fn(); this.sfx=prev;
  }

  /* ---- 枪声：8 类各有音色 ---- */
  shoot(cls){
    if(!this.enabled||!this.ctx) return;
    const C={
      pistol:  ()=>{ this._noise(.14,'lowpass',1800,1,.5); this._tone(180,.08,'square',.28,60); },
      smg:     ()=>{ this._noise(.09,'lowpass',2200,1,.36); this._tone(220,.05,'square',.2,90); },
      rifle:   ()=>{ this._noise(.13,'lowpass',2000,1,.46); this._tone(150,.07,'sawtooth',.3,55); },
      shotgun: ()=>{ this._noise(.3,'lowpass',1100,.7,.7); this._tone(90,.16,'square',.4,35); },
      sniper:  ()=>{ this._noise(.42,'lowpass',1600,1,.7,300); this._tone(120,.3,'sawtooth',.42,40); },
      lmg:     ()=>{ this._noise(.15,'lowpass',1700,1,.5); this._tone(130,.1,'sawtooth',.34,50); },
      marksman:()=>{ this._noise(.24,'lowpass',1900,1,.55); this._tone(140,.14,'square',.34,48); },
      energy:  ()=>{ this._tone(880,.16,'sawtooth',.3,180); this._noise(.1,'bandpass',2400,3,.2); }
    }[cls];
    if(C) C();
  }
  reload(){ this._noise(.07,'highpass',2600,1,.24); setTimeout(()=>this._noise(.06,'lowpass',1200,1,.2),180); }
  dryFire(){ this._tone(1400,.03,'square',.12); }
  hit(head){ if(head){ this._tone(2400,.06,'sine',.22); this._noise(.05,'highpass',3000,1,.2);} else this._noise(.05,'bandpass',1600,2,.18); }
  headshot(){ this._tone(3000,.09,'sine',.26,1200); }

  /* ---- 丧尸：低吼 / 尖啸 / 扑咬 / 死亡 ---- */
  zombieGrowl(pan,dist){
    const g=Math.max(0.05, 1-(dist||0)/40);
    this._pan(pan,()=>{ this._tone(70+rnd(0,30),.5+rnd(0,.4),'sawtooth',.16*g,45); this._noise(.4,'lowpass',500,1,.1*g); });
  }
  zombieScream(pan,dist){
    const g=Math.max(0.05,1-(dist||0)/45);
    this._pan(pan,()=>{ this._tone(680,.4,'sawtooth',.2*g,1500); this._noise(.35,'bandpass',1400,2,.14*g); });
  }
  zombieBite(pan){ this._pan(pan,()=>{ this._noise(.12,'lowpass',900,1,.34); this._tone(120,.08,'square',.2,60); }); }
  zombieDeath(pan){
    this._pan(pan,()=>{ this._tone(160,.5,'sawtooth',.22,45); this._noise(.4,'lowpass',700,1,.2); });
  }

  /* ---- 玩家脚步：跑/走/蹲/水坑/金属 ---- */
  footstep(surface,sprinting){
    const v=sprinting?.16:.1;
    if(surface==='metal'){ this._tone(320,.05,'square',v*.7,180); this._noise(.05,'highpass',2600,1,v*.5); }
    else if(surface==='water'){ this._noise(.09,'bandpass',900,1.4,v*1.1); }
    else if(surface==='crouch'){ this._noise(.06,'lowpass',700,1,v*.6); }
    else this._noise(.07,'lowpass',1100,1,v);
  }
  jump(){ this._noise(.05,'lowpass',800,1,.12); }
  land(big){ this._noise(big?.16:.1,'lowpass',600,1,big?.34:.2); this._tone(80,big?.14:.08,'sine',big?.24:.14,40); }
  dash(){ this._noise(.2,'bandpass',1200,1.2,.24); this._tone(300,.16,'sine',.14,900); }

  /* ---- 爆炸 / 手雷 / 载具 ---- */
  explosion(){ this._noise(.7,'lowpass',700,.8,.85,120); this._tone(60,.5,'sawtooth',.4,25); }
  grenadeBounce(){ this._tone(900,.05,'square',.14,700); }
  engine(speed){ this._tone(60+speed*.6,.3,'sawtooth',.1,50+speed*.5); }
  vehicleHit(){ this._noise(.2,'lowpass',800,1,.4); this._tone(100,.14,'square',.26,50); }
  vehicleExplode(){ this.explosion(); this._noise(.9,'lowpass',500,.7,.6,80); }

  /* ---- 反馈音 ---- */
  hurt(){ this._noise(.16,'lowpass',900,1,.42); this._tone(140,.12,'sawtooth',.24,70); }
  heal(){ this._tone(660,.18,'sine',.2,990); setTimeout(()=>this._tone(880,.2,'sine',.18,1320),120); }
  pickup(){ this._tone(1200,.07,'sine',.2); setTimeout(()=>this._tone(1600,.09,'sine',.18),70); }
  buy(){ this._tone(880,.07,'square',.18); setTimeout(()=>this._tone(1320,.1,'square',.16),80); }
  denied(){ this._tone(200,.12,'square',.2,150); }
  waveStart(){ this._tone(330,.3,'sawtooth',.2,440); setTimeout(()=>this._tone(440,.4,'sawtooth',.22,550),260); }
  bossRoar(){ this._tone(55,1.1,'sawtooth',.5,38); this._noise(1.0,'lowpass',600,1,.35,200); }
  bossPhase(){ this._tone(220,.5,'square',.3,110); this._noise(.5,'bandpass',900,2,.3); }
  enrage(){ this._tone(110,.8,'sawtooth',.45,55); this._noise(.8,'lowpass',800,1,.4,300);
            setTimeout(()=>this._tone(88,.7,'sawtooth',.4,44),400); }
  airstrike(){ this._noise(1.4,'lowpass',500,1,.3,900); this._tone(200,1.2,'sawtooth',.2,500); }
  turret(){ this._noise(.06,'lowpass',2000,1,.22); this._tone(300,.04,'square',.16,180); }
  trap(){ this._noise(.14,'bandpass',1400,2,.3); }
  thunder(){ this._noise(1.2,'lowpass',400,.8,.5,100); }
  uiClick(){ this._tone(1200,.03,'square',.1); }

  /* ---- 环境音乐：低频脉冲 + 随机哀鸣 ---- */
  startMusic(){
    if(!this.ctx||this._musicTimer) return;
    const tick=()=>{
      if(this.enabled){
        this._tone(48,2.4,'sine',.10);
        if(Math.random()<.34) this._tone(1200+rnd(0,500),1.6,'sine',.035);
        if(Math.random()<.2) this._noise(1.4,'lowpass',300,.7,.05);
      }
      this._musicTimer=setTimeout(tick, 2600+rnd(0,1800));
    };
    tick();
  }
  stopMusic(){ if(this._musicTimer){ clearTimeout(this._musicTimer); this._musicTimer=null; } }
}
const audio = new AudioEngine();

// 便于在任意模块调用
function rnd(a,b){ return a+Math.random()*(b-a); }

;if(typeof window!=="undefined"){Object.assign(window,{root,audio,rnd});}
