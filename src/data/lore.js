/* =========================================================
 * lore.js —— 血色之书数据：生物档案 + 主线剧情章节
 * 依赖：无（纯数据）
 * 暴露：root.Lore = { BESTIARY, CHAPTERS, getBeast, getChapter, killReward }
 * ========================================================= */
(function (root) {
  'use strict';

  /* ================= 生物档案 =================
   * key      : 内部 id（与击杀统计、存档对应）
   * name     : 档案名（未解锁显示为 ？）
   * code     : 实验编号（未解锁显示为 ？？？）
   * tier     : 对应丧尸 tier（-1 表示 BOSS）
   * threat   : 威胁等级 1~5
   * hp/speed : 基础数值（展示用）
   * weak     : 弱点
   * desc     : 已解锁描述
   * note     : 陈泽阳实验日志残页（氛围文本）
   * drop      : 击杀奖励（晶核/金）
   * boss      : 是否 BOSS
   */
  var BESTIARY = [
    {
      key: 'crawler', name: '爬行者', code: 'ZX-01', tier: 0, threat: 1,
      hp: 30, speed: 2.0, weak: '头部', drop: { core: 1, gold: 0 },
      desc: '感染最早期的形态。膝关节已经反向熔蚀，只能贴地爬行，但数量极多。它们对声音敏感，是末世里最先找到你的东西。',
      note: '实验记录 01：注射后 11 分钟，实验体停止直立行走。它对光表现出回避。'
    },
    {
      key: 'walker', name: '游荡者', code: 'ZX-02', tier: 1, threat: 1,
      hp: 48, speed: 2.5, weak: '头部', drop: { core: 2, gold: 0 },
      desc: '最常见的丧尸。神经回路残留了行走的本能，会朝着任何移动的目标缓慢聚拢。单人可以不慌，成群就是灾难。',
      note: '实验记录 02：运动皮层未完全坏死。它们记得"追"，但忘了"为什么追"。'
    },
    {
      key: 'runner', name: '疾行者', code: 'ZX-03', tier: 2, threat: 2,
      hp: 66, speed: 3.0, weak: '躯干·胸腔', drop: { core: 3, gold: 1 },
      desc: '肌肉纤维被病毒改造为高密度束状结构，冲刺速度接近常人短跑。胸腔是唯一相对柔软的部位。听到尖锐嘶鸣就该换弹了。',
      note: '实验记录 03：尝试强化运动能力。副作用是痛觉完全消失。它们不会停。'
    },
    {
      key: 'spitter', name: '腐液投手', code: 'ZX-04', tier: 3, threat: 3,
      hp: 84, speed: 3.5, weak: '口器', drop: { core: 5, gold: 2 },
      desc: '喉部膨胀成酸液囊，能在十米外喷出腐蚀性黏液。尸体爆开后的残留液体会灼伤皮肤，别站在它的正对面。',
      note: '实验记录 04：消化系统被改造成武器。陈泽阳在旁注里写："这才是我要的效率。"'
    },
    {
      key: 'brute', name: '装甲暴徒', code: 'ZX-05', tier: 4, threat: 4,
      hp: 120, speed: 4.0, weak: '关节缝隙', drop: { core: 8, gold: 3 },
      desc: '皮下形成了类角质甲壳，普通弹药会被弹开。必须打关节缝隙或聚集火力。它的吼叫会让低阶丧尸朝你涌来。',
      note: '实验记录 05：甲壳生长速度超出预期。实验体开始互相攻击——它们学会了"领地"。'
    },
    {
      key: 'boss_brute', name: '狂暴者', code: 'PRIME-01', tier: -1, threat: 5,
      hp: 2600, speed: 0, weak: '头部·三阶段后暴露核心', drop: { core: 120, gold: 40 }, boss: true,
      desc: '第一具成功稳定的强化体。肌肉群被高强度纤维替代，每次锤击都能砸穿混凝土。三阶段后会撕开自己的胸腔露出核心。',
      note: '陈泽阳的批注："它跳得比我想象的高。可惜还是只知道往前冲。"'
    },
    {
      key: 'boss_gunner', name: '炮手', code: 'PRIME-02', tier: -1, threat: 5,
      hp: 3400, speed: 0, weak: '背部增生炮管', drop: { core: 150, gold: 50 }, boss: true,
      desc: '右臂被增生组织改造成活体发射器，能射出高压酸弹。它不追人，它清场。绕到背后是唯一安全解法。',
      note: '批注："把武器长在身上，就不用换弹匣了。"'
    },
    {
      key: 'boss_phantom', name: '幽灵', code: 'PRIME-03', tier: -1, threat: 5,
      hp: 3000, speed: 0, weak: '闪现落点·四阶段', drop: { core: 150, gold: 50 }, boss: true,
      desc: '表皮折射率被改写，能在短距内断续消失。四阶段时闪现频率急升，只有落点瞬间能造成伤害。',
      note: '批注："如果能让它一直看不见我……不，是我让它看不见别人。"'
    },
    {
      key: 'boss_warden', name: '壁垒', code: 'PRIME-04', tier: -1, threat: 5,
      hp: 4200, speed: 0, weak: '护盾破裂后的头部', drop: { core: 200, gold: 70 }, boss: true,
      desc: '全身覆盖可再生甲壳，自带能量护盾。护盾未破时所有伤害都被吸收。它是陈泽阳为"保护实验体"设计的第一道墙。',
      note: '批注："墙不需要会思考，只需要站在那里。"'
    },
    {
      key: 'boss_prime', name: '陈泽阳 · 终焉融合体', code: 'PRIME-00', tier: -1, threat: 5,
      hp: 16000, speed: 0, weak: '四阶段·核心暴露', drop: { core: 600, gold: 300 }, boss: true, true_boss: true,
      desc: '实验主体本人。为追求"完美的进化"把自己接入培养舱，失败后与所有强化体融合成一体。四道形态，四次崩解。它还记得自己叫陈泽阳吗？',
      note: '最后一页日志，字迹潦草且被血迹盖住大半："……直播间的灯还亮着吗……他们都在看……我要给他们看完美的东西……"'
    }
  ];

  /* ================= 主线剧情章节 =================
   * id / title / subtitle / body(段落数组) / unlock(解锁条件说明)
   */
  var CHAPTERS = [
    {
      id: 'archive', title: '第一章 · 生物档案', subtitle: 'BIOLOGY ARCHIVE',
      kind: 'archive',
      body: [
        '这本书的前半部分不属于故事。',
        '它记录你在这座城市里遇见的每一具"东西"。遇见过的，会被血迹浸出轮廓；没遇见过的，只是一片空白的问号。',
        '陈泽阳给它们编了号，从 ZX-01 到 ZX-05，再到 PRIME 系列。你只需要记住一件事：编号越大，越不该站在它的正对面。'
      ]
    },
    {
      id: 'bg', title: '第二章 · 故事背景', subtitle: 'THE BACKSTORY',
      kind: 'story',
      body: [
        '辉光生物科技，地下三层。',
        '陈泽阳是这家公司最年轻的首席研究员，也是当时粉丝数最高的科普主播。他的直播间有八十万人，每晚十点准时开播。',
        '他相信病毒不是灾厄，是"下一级的门票"。他把它叫作"辉光"——因为感染者的瞳孔在暗处会发亮。',
        '第一具实验体在 11 分钟后失去直立能力。第 40 天，他有了会跑的。第 90 天，有了会长甲的。',
        '董事会要他停手的那天，他把自己锁进了培养舱，开着直播。',
        '镜头里的最后一帧，是舱门内侧的手印，从里面按上去的。'
      ]
    },
    {
      id: 'suppressor', title: '第三章 · 丧尸抑制器', subtitle: 'THE SUPPRESSOR',
      kind: 'story',
      body: [
        '你是这座城市里唯一一个把病毒"理解"对了的人。',
        '别人在研究怎么杀死它，你在研究怎么让它安静下来。抑制器不是武器——它是一段反向的谐振频率，能让感染者的神经回路短暂回到"睡着的"状态。',
        '战场上，你把它做成了装置：站在绿色的范围内，它们的动作会慢下来，你的伤口会停止恶化。',
        '陈泽阳做到了"进化"。而你做到了"停住"。'
      ]
    },
    {
      id: 'connector', title: '第四章 · 连接器', subtitle: 'THE CONNECTOR',
      kind: 'story',
      body: [
        '抑制器能救下今天的人，但救不下明天的城。',
        '你在地下三层的残存服务器里找到了"连接器"——一套本用于跨实验体神经同步的设备。陈泽阳本想用它让所有强化体共享一只眼睛。',
        '你改了它的用途。你把频率对准了另一个时间点：未来的你自己。',
        '信号接通的一瞬，对面传来的不是声音，是一串坐标和技术图纸。'
      ]
    },
    {
      id: 'station', title: '第五章 · 晶核回收站', subtitle: 'THE RECYCLE STATION',
      kind: 'story',
      body: [
        '那串图纸，就是你现在打开的这个界面。',
        '未来的你把"晶核回收站"送了回来：击杀感染者会析出晶核，晶核可以兑换皮肤、配件与强化。它本该是陈泽阳的能源循环方案，最后成了你活下去的本钱。',
        '图纸末尾有一行手写的字，笔迹和你的完全一致：',
        '"如果你在读这行字，说明我们还活着。别去找 PRIME-00。等它来找你。"',
        '——但它已经来了。'
      ]
    },
    {
      id: 'ending', title: '终章 · 血色之书', subtitle: 'THE CRIMSON BOOK',
      kind: 'story',
      body: [
        '这本书是陈泽阳的直播手记，从第一天写到最后一小时。',
        '你在一楼大厅捡到它时，封面的血还是湿的。',
        '每一页都在提醒你同一件事：他不是被病毒打败的。他是被"想被看见"打败的。',
        '而你现在站在他站过的地方，屏幕还亮着，八十万人还在看。',
        '区别是——你不是为了被看见才举枪的。'
      ]
    }
  ];

  function getBeast(key) {
    for (var i = 0; i < BESTIARY.length; i++) if (BESTIARY[i].key === key) return BESTIARY[i];
    return null;
  }
  /* 按 tier 取普通丧尸档案（tier 0~4） */
  function beastByTier(tier) {
    for (var i = 0; i < BESTIARY.length; i++) if (BESTIARY[i].tier === tier) return BESTIARY[i];
    return null;
  }
  function getChapter(id) {
    for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].id === id) return CHAPTERS[i];
    return null;
  }
  function killReward(key) {
    var b = getBeast(key);
    return b && b.drop ? b.drop : { core: 1, gold: 0 };
  }

  root.Lore = {
    BESTIARY: BESTIARY, CHAPTERS: CHAPTERS,
    getBeast: getBeast, beastByTier: beastByTier,
    getChapter: getChapter, killReward: killReward
  };
})(typeof window !== 'undefined' ? window : globalThis);
