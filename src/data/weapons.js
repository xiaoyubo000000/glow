var root=(typeof window!=='undefined')?window:globalThis;
// ===== 枪械数据：8 类 × 5 级稀有度（共 500+ 组合由生成器展开）=====
const CLASSES = [
  { id:'pistol',   name:'手枪',     auto:false, rate:0.16, mag:15, spread:0.006, spd:52, dmg:30, rec:0.020 },
  { id:'smg',      name:'冲锋枪',   auto:true,  rate:0.065,mag:35, spread:0.018, spd:44, dmg:15, rec:0.012 },
  { id:'rifle',    name:'突击步枪', auto:true,  rate:0.09, mag:30, spread:0.011, spd:50, dmg:25, rec:0.016 },
  { id:'shotgun',  name:'霰弹枪',   auto:false, rate:0.72, mag:8,  spread:0.065, spd:38, dmg:13, rec:0.050, pellets:8 },
  { id:'sniper',   name:'狙击枪',   auto:false, rate:1.05, mag:5,  spread:0.001, spd:95, dmg:82, rec:0.060 },
  { id:'lmg',      name:'重机枪',   auto:true,  rate:0.11, mag:60, spread:0.020, spd:46, dmg:22, rec:0.022 },
  { id:'marksman', name:'精确射手', auto:false, rate:0.32, mag:12, spread:0.004, spd:70, dmg:48, rec:0.035 },
  { id:'energy',   name:'能量枪',   auto:true,  rate:0.08, mag:28, spread:0.008, spd:60, dmg:20, rec:0.010 }
];

const RARITY = [
  { lv:1, name:'制式',     color:'#9e9e9e', mul:1.0, cost:0    },
  { lv:2, name:'改良',     color:'#ff5252', mul:1.35,cost:120  },
  { lv:3, name:'军用',     color:'#ff7043', mul:1.8, cost:420  },
  { lv:4, name:'精英',     color:'#ffab00', mul:2.4, cost:1100 },
  { lv:5, name:'传说金武', color:'#ffd54f', mul:3.2, cost:2600 }
];

const PREFIX = ['腐蚀','辉光','血月','寂灭','疫变','猩红','寒霜','灼热','雷霆','暗影','裂空','终焉','虚空','碎骨','穿心'];
const SUFFIX = ['之咬','收割者','低语','裁决','撕裂者','审判','余烬','行者','哀嚎','壁垒','复仇','湮灭','咆哮','终曲','使徒'];
const ROMAN  = ['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ'];

const ENCH = {
  armorbreak:{ name:'破甲', desc:'无视50%护甲，伤害×1.5', color:'#ff5252' },
  burn:      { name:'燃烧', desc:'命中点燃目标持续灼烧',   color:'#ff6f00' },
  poison:    { name:'中毒', desc:'命中中毒持续掉血减速',   color:'#aeea00' },
  frost:     { name:'冰霜', desc:'命中减速，对BOSS有效',   color:'#00e5ff' },
  chain:     { name:'连锁', desc:'命中弹射闪电波及周围',   color:'#b388ff' },
  vampire:   { name:'吸血', desc:'15%伤害转为治疗',        color:'#f06292' },
  burst:     { name:'爆裂', desc:'命中产生小范围爆炸',     color:'#ffab00' }
};
const ENCH_IDS = Object.keys(ENCH);

const ATTACH = {
  muzzle:{ n:'枪口', opts:[
    {id:'sil', n:'消音器', d:'散布-30% 后坐-20%', cost:260, spread:-0.30, rec:-0.20},
    {id:'comp',n:'补偿器', d:'后坐-45%',          cost:220, rec:-0.45},
    {id:'brake',n:'制退器',d:'后坐-30% 射速+8%',   cost:240, rec:-0.30, rate:0.08}
  ]},
  mag:{ n:'弹匣', opts:[
    {id:'ext', n:'扩容弹匣', d:'弹匣+50%',           cost:200, mag:0.50},
    {id:'drum',n:'弹鼓',     d:'弹匣+120% 后坐+10%', cost:380, mag:1.20, rec:0.10},
    {id:'fast',n:'快速弹匣', d:'换弹-35%',           cost:180, rl:-0.35}
  ]},
  sight:{ n:'瞄具', opts:[
    {id:'holo', n:'全息瞄具', d:'散布-20%',          cost:160, spread:-0.20},
    {id:'scope',n:'4x瞄准镜', d:'散布-40% 开镜更快', cost:300, spread:-0.40, ads:0.4},
    {id:'laser',n:'激光指示', d:'散布-25%',          cost:190, spread:-0.25}
  ]},
  stock:{ n:'枪托', opts:[
    {id:'tac',  n:'战术枪托', d:'后坐-25%',        cost:170, rec:-0.25},
    {id:'heavy',n:'重型枪托', d:'后坐-40% 移速-8%',cost:230, rec:-0.40, spd:-0.08},
    {id:'light',n:'轻型枪托', d:'移速+8%',         cost:150, spd:0.08}
  ]},
  barrel:{ n:'枪管', opts:[
    {id:'long',  n:'加长枪管', d:'伤害+12% 弹速+15%', cost:280, dmg:0.12, bspd:0.15},
    {id:'rifled',n:'膛线枪管', d:'散布-35%',          cost:260, spread:-0.35},
    {id:'hp',    n:'高压枪管', d:'伤害+20% 后坐+15%', cost:340, dmg:0.20, rec:0.15}
  ]}
};
const ATTACH_BY_ID = {};
Object.keys(ATTACH).forEach(k=> ATTACH[k].opts.forEach(o=> ATTACH_BY_ID[o.id]=o));

// 检视动作（8 种，按枪类分配）
const INSPECT = {
  pistol:'spin', smg:'tactical', rifle:'flip', shotgun:'showboat',
  sniper:'slide', lmg:'spinFlip', marksman:'snake', energy:'boltcheck'
};

// 生成全量武器表
function rollClEnch(cls){
  if(cls==='pistol' && Math.random()<0.06) return 'deadeye';
  if(cls==='lmg'    && Math.random()<0.06) return 'infmag';
  return null;
}
const CL_ENCH = {
  deadeye:{ n:'一击毙命', d:'命中即秒杀普通丧尸，无限子弹', c:'#ff1744' },
  infmag: { n:'无限弹夹', d:'无需换弹', c:'#00e5ff' }
};

const GUNS = (()=>{
  const out=[]; let id=0;
  for(const cl of CLASSES){
    for(let r=0;r<RARITY.length;r++){
      const rr=RARITY[r];
      const n = r===0?1 : r===1?8 : r===2?12 : r===3?14 : 16;
      for(let k=0;k<n;k++){
        const name = r===0 ? (rr.name+cl.name)
                   : (PREFIX[(id+cl.id.length)%PREFIX.length] + SUFFIX[(id*3)%SUFFIX.length] + ' ' + ROMAN[r]);
        out.push({
          id:id++, name, cls:cl.id, clsName:cl.name, rar:r, rarName:rr.name, color:rr.color,
          cost:rr.cost, auto:cl.auto, rate:cl.rate*(r>=3?0.92:1), mag:Math.round(cl.mag*(1+r*0.08)),
          spread:cl.spread*(r>=3?0.85:1), spd:cl.spd*(1+r*0.05),
          dmg:Math.round(cl.dmg*rr.mul*(0.9+Math.random()*0.25)),
          head:2.0+r*0.15, rec:cl.rec, pellets:cl.pellets||1,
          ench: r>=2 ? ENCH_IDS[Math.floor(Math.random()*ENCH_IDS.length)] : null,
          clench: r>=1 ? rollClEnch(cl.id) : null,
          reserve: (cl.pellets?64:120), att:{}
        });
      }
    }
  }
  return out;
})();

const gunById = i => GUNS[i] || GUNS[0];
const STARTER = 0;
const AMMO_TYPES = [
  {n:'普通弹', m:1.0,  cost:0    },
  {n:'钢芯弹', m:1.25, cost:200  },
  {n:'穿甲弹', m:1.5,  cost:500  },
  {n:'离子弹', m:1.75, cost:1000 },
  {n:'Ⅴ级金弹',m:2.0,  cost:2000 }
];

;if(typeof window!=="undefined"){Object.assign(window,{root,CLASSES,RARITY,PREFIX,SUFFIX,ROMAN,ENCH,ENCH_IDS,ATTACH,ATTACH_BY_ID,INSPECT,rollClEnch,CL_ENCH,GUNS,gunById,STARTER,AMMO_TYPES});}
;root.GLOW_FEEL={"pistol":{"dmg":34,"rate":0.15,"rec":0.03,"spread":0.004,"kick":1.2,"hs":2.0},"smg":{"dmg":14,"rate":0.055,"rec":0.009,"spread":0.02,"kick":0.4,"hs":1.4},"rifle":{"dmg":26,"rate":0.085,"rec":0.017,"spread":0.009,"kick":0.7,"hs":1.6},"shotgun":{"dmg":12,"rate":0.7,"rec":0.075,"spread":0.07,"kick":2.2,"hs":1.2,"pellets":9},"sniper":{"dmg":95,"rate":1.1,"rec":0.075,"spread":0.0005,"kick":2.6,"hs":2.5},"lmg":{"dmg":23,"rate":0.1,"rec":0.026,"spread":0.017,"kick":0.9,"hs":1.5},"marksman":{"dmg":52,"rate":0.3,"rec":0.04,"spread":0.003,"kick":1.4,"hs":1.9},"energy":{"dmg":19,"rate":0.07,"rec":0.006,"spread":0.005,"kick":0.3,"hs":1.5}};
