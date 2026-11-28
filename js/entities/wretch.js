// 悲尸 Wretches（Entity 15）——标准型 + 畸形肉块变体（外形差异很大，按 _TEMPLATE.md 第 1 节拆成两个 type）
// 来源版本：wikidot-cn  URL：https://backrooms-wiki-cn.wikidot.com/entity-15  许可：CC BY-SA 3.0
// 只按上面这个版本实现，没写的细节不做、不从其他版本借（WAVE2.md 第 1 节）
// 感染（2026-09-14）：被悲尸划伤的人类目标（测试人、噩梦生存里的玩家）走悲尸循环三阶段，45 秒没治好就变成悲尸。
//   依据：选中版本"第三阶段产生的棕色淤泥，接触后几分钟内使人开始转变" + 用户指定"划伤即感染"（data/lore-choices.json userOverride）。
//   两种形态都会感染，转化结果统一是标准型 wretch。机制在 BR.entities.infect（实体侧）和 BR.effects（玩家侧），本文件只声明规格。
//   悲尸挠上感染后就放过那个测试人（CYCLE.sparesInfected），测试模式里才看得到三阶段症状和 45 秒原地转化；噩梦里的玩家照常被追杀
(function () {
'use strict';
const BR = window.BR;
const A = BR.arch;

// ---- 数值：两个形态共用（版本原文没有分别给两种形态的耐久/攻击力，只有外观差异） ----
const SPEED = { walk: A.SPEED.slow, run: A.SPEED.sprint };
// 依据："速度从缓慢蹒跚到超越人类的短跑，无数字"——蹒跚取 slow，"超越人类"对应 SPEED 表里明确标注
// "比人快、跑不掉"的 sprint 档，两端都覆盖了原文描述的区间
const ATTACK = { hp: A.DAMAGE.severe, range: 0.9, cooldown: A.COOLDOWN.normal };
// 依据："力量超强，可破墙而入"+"已知最可怕的实体之一，绝不要互动"→ 高致死取 severe；
// 攻击频率原文没写，按同类近战掠食者取中档 normal，非设定精确值
const HP = A.HP.sturdy;
// 依据：没有明确耐久描述，"骨瘦如柴的外表掩盖了强大力量"只说明力气大不说明多经打；
// 异化后的躯体按常理应比普通人耐打，取比测试人略高一档的 sturdy，非设定精确值
const SOUNDS = { idle: 'growl', alert: 'giggle', attack: 'growl' };
// 依据："咯咯声和咆哮；低音调表示没有智慧，高音调表示有智慧或是速度型"——两种音色都在允许的音效表里：
// growl（咆哮，低音调/迟钝个体）用作日常和攻击时的声音，giggle（咯咯声，高音调/机敏个体）用作发现目标时的叫声

// ---- 悲尸循环：划伤感染 → 三阶段 → 转化（用户 2026-09-14 指定"被悲尸划伤会变成悲尸"） ----
// 时长：原文只说"接触后几分钟内使人开始转变"，没给三个阶段各多久、全程多久。下面是按游戏节奏压缩的可调常数，不是设定数值：
//   第一阶段要留够玩家翻背包吃东西的时间，全程又不能长到测试模式里等不到结果
const STAGE2_AT = 15;    // 可调：进入第二阶段（皮肤干裂、冒脓疱）
const STAGE3_AT = 30;    // 可调：进入第三阶段（眼睛乱转、无药可救）
const TURN_AT = 45;      // 可调：转化成悲尸
const RISE_SEC = 4;      // 可调：感染中被打死后尸体抽搐多久爬起来。原文没写死后转变，按"几分钟内开始转变"延伸，非设定数值
const CYCLE = {
  key: 'wretch_cycle', toType: 'wretch',
  // 每阶段的解药按选中版本弱点："第一阶段靠正常饮食休息可逆转；第二阶段只有杏仁水和清新剂有效；第三阶段无药可救"
  //   'food' = 任何食物、'almond_water' = 杏仁水及彩色瓶（BR.effects.itemCureTags）；游戏里没有现实清新剂，第二阶段只剩杏仁水
  // toast / visual 只作用于玩家：原文没给这几个阶段掉血掉 san 的数字，所以只做提示和画面反馈，不凭空加数值伤害
  stages: [
    { at: 0, cureTags: ['food', 'almond_water'], visual: { flash: '#5a3420', peak: 0.35 },
      toast: '被悲尸划伤了——伤口在渗棕色淤泥，手脚开始抽搐。趁早吃点东西或喝杏仁水' },
    { at: STAGE2_AT, cureTags: ['almond_water'], visual: { flash: '#6b2c16', peak: 0.3, pulse: 6 },
      toast: '皮肤发干开裂、冒出脓疱……普通食物已经压不住，只有杏仁水还有用' },
    { at: STAGE3_AT, cureTags: [], visual: { flash: '#3d140a', peak: 0.4, pulse: 3, distort: 0.25 },
      toast: '眼睛不受控制地乱转，身体不再听使唤……已经无药可救了' },
  ],
  transformAt: TURN_AT,
  deathRiseSec: RISE_SEC,
  // 挠上就放过（2026-09-14 验收后定，可调：改成 false 就恢复"一直打到死"）。依据"群体像蜂巢社会一样运作"——
  // 被感染的人正在变成群体的一员，悲尸传上感染就去找下一个，不把它撕碎。实际原因：悲尸一下 severe 伤害，测试人 100 血
  // 挨两下就死，自然流程里永远只能看到"挠一下→倒地→爬起"，三阶段症状和 45 秒原地转化根本出不来。
  // 只放过实体目标（测试人）：噩梦里的玩家照常被追杀，用户定死"噩梦生存实体正常攻击人类"，这里不替用户放水
  sparesInfected: true,
  cause: '你变成了悲尸',
  cureToast: '抽搐停了——悲尸感染被压了下去',
};
// 两种形态的 onAttack：只感染人类目标（玩家和 def.human 的实体，目前是测试人），友善实体等被挠了照常只掉血。
// 玩家是否真的会被感染由 infect 再按模式把关（只有噩梦生存），这里不用重复判断
function scratch(e, t, api) {
  if (api.isHuman(t)) api.infect(t, CYCLE, e);
}

A.register({
  type: 'wretch', en: 'Wretch', zh: '悲尸', version: 'wikidot-cn',
  faction: 'hostile',   // 依据：hostility 字段直接给了 hostile
  hp: HP,
  radius: 0.35, height: 1.78,   // 依据：没给具体尺寸数字，但"常保留衣服等人类遗物"说明体型接近普通人，按人形常见值取，非设定精确数字
  speed: SPEED,
  perception: { sight: A.SIGHT.normal, hearing: A.HEARING.normal, fov: 150, needsLight: false, avoidsLight: false },
  // 依据：感官"未提及具体感官"，全部用默认值；人形前向视野取 120–160 档区间里的 150，非设定精确数字
  attack: ATTACK,
  sounds: SOUNDS,
  infection: CYCLE,   // 只读，给测试和别的模块查时间线；改数值请改上面的常数
  brain: A.pack({ patrolRadius: 16, howl: 'growl', onAttack: scratch }),
  // 依据："群体像蜂巢社会一样运作"——用群猎骨架体现协同索敌/包抄，而不是各自为战的追猎者；
  // howl 沿用 growl（没有专门的"蜂群警报"音效，见 apiRequests）
  anim: {
    gait: 'biped', stride: 1.5, twitch: 0.08, strike: 'swipe',
    // 依据：twitch 呼应"变异常见：眼睛错位、四肢增生"带来的不安感，幅度给小值，非设定精确数字；
    // strike:'swipe' 对应"力量超强，可破墙而入"的抡砸式攻击
    onFrame(e, dt, api, u) {
      if (!u.rig || !u.rig.bones.eyeL) return;
      const spin = api.time * 9;   // 依据："第三阶段眼睛疯狂转动"——持续快速自转，两只眼睛反向转更显得癫狂
      A.anim.addRot(u.rig, 'eyeL', 0, 0, spin);
      A.anim.addRot(u.rig, 'eyeR', 0, 0, -spin);
    },
  },
  build(ctx) {
    return A.wrap(A.parts.humanoid({
      height: 1.78, thin: 0.75, hunch: 0.2, armLen: 1.1, head: 'round',
      // 依据："骨瘦如柴的外表""四肢增生"类变异——用偏瘦、佝偻、手臂略长来体现异化的人形；armLen 加长
      // 也呼应"力量超强、可破墙而入"给人的怪力联想，非设定精确数字
      colors: { body: 0x7a4a34, head: 0x7a4a34, glow: 0xcabba3 },
      // 依据："红褐色干燥皮肤"——身体/头部取红褐色；glow 槽位（眼球）取苍白的巩膜色，见下方 look 覆盖为非发光
      look: { body: 'skin', head: 'skin', glow: 'lambert' },
      // 依据：look.glow 显式覆盖成 'lambert'（不发光）——原文只说眼睛"疯狂转动"，没说会发光，不能想当然加发光效果
      key: 'wretch_v5',   // extend 里的形状 / tint 变了就换键：几何缓存按键取，不换会拿到旧的腰带
      // v4 → v5（返修 FE1R · repair-r7，M1 检查）：脓疱高画质下限 [14, 8]（以前 [12, 8]，驾驶座看扣血那一帧 0.995 px，贴着上限）
      // v3 → v4（返修 FE1R · repair-r6，主会话 M1）：眼球、脓疱、衣领写死的段数换成 A.roundSeg 按屏幕大小算（悲尸会打坐车的人：眼球按头那一档每米 800 px）
      extend(b, d) {
        const q = BR.game && BR.game.settings && BR.game.settings.quality === 'low' ? 'low' : 'high', RS = A.roundSeg;
        // 依据："第三阶段眼睛疯狂转动"——独立骨骼便于旋转动画（见上方 anim.onFrame）
        // RigBuilder 里 sphere/box 的位置是模型空间绝对坐标（原点在脚下），不是相对骨骼的偏移：
        // 原来写 [0,0,0] 把眼球放到了脚底，第三阶段绕头部骨骼支点自转时就在约 1.6 m 半径上甩到身体两侧（出图包围盒宽 3.35 m）。
        // 眼球放在和骨骼支点同一点，自转就只在眼眶里原地转
        const EYE_L = [-d.headR * 0.35, d.headY + d.headR * 0.1, -d.headR * 0.85];
        const EYE_R = [d.headR * 0.35, d.headY + d.headR * 0.1, -d.headR * 0.85];
        b.bone('eyeL', 'head', EYE_L);
        b.sphere('eyeL', 'glow', d.headR * 0.16, EYE_L, null, RS(d.headR * 0.16, [10, 8], q, [10, 6], [24, 12], 'head'));
        b.bone('eyeR', 'head', EYE_R);
        b.sphere('eyeR', 'glow', d.headR * 0.16, EYE_R, null, RS(d.headR * 0.16, [10, 8], q, [10, 6], [24, 12], 'head'));
        // 依据："覆盖孔洞和脓疱"——躯干上加两个凸起的脓疱，颜色沿用 body 材质（没有单独的脓疱颜色描述）
        b.sphere('spine', 'body', 0.05, [0.12, d.shoulderY * 0.6, 0.1], null, RS(0.05, [10, 8], q, q === 'low' ? [10, 6] : [14, 8], [24, 12]));
        b.sphere('spine', 'body', 0.045, [-0.1, d.shoulderY * 0.75, -0.08], null, RS(0.045, [10, 8], q, q === 'low' ? [10, 6] : [14, 8], [24, 12]));
        // 依据："常保留衣服等人类遗物"——脖颈根部一圈撕烂的衣领、腰间一圈残破的腰带，用 tint 在同一个
        // body 材质槽位里标出比裸露皮肤更灰冷/更暗黄的破布色，不新增材质槽位、不增加 draw call
        // （ENGINE_PLAN M1 回填）。领口没有直接沿用人形骨架公共衣着细节的领口高度（那个高度贴着躯干
        // 锥体收窄前的位置，半径比躯干本身小一圈，会被整个吞进躯干里看不见——用 preview 出图实测过），
        // 改放在躯干收到肩线以上、脖子外露的一小段，半径比脖子粗，才会露出来
        b.limb('spine', 'body', [0, d.shoulderY + 0.05 * d.H, 0], [0, d.shoulderY + 0.03 * d.H, 0], 0.045, 0.055, RS(0.055, 8, q, 8, 20), undefined,
          { tint: [0.72, 1.15, 1.05] });
        // 腰带用方箍贴着人形的骨盆方块（humanoid 里尺寸 [0.19·H·th, 0.09·H, 0.11·H·th]、中心 hipY + 0.02·H，th = 1 − 0.45·thin，
        // 这里的 0.75 就是上面的 thin），四周只放出 6 mm。不用圆台：骨盆是扁方块，能包住它的圆台前后会凸出去一大截——
        // 验收出图里侧面伸出身体轮廓、正面像贴了一块板。前后各垂一片撕破的布条，宽度控制在两条大腿内侧之间
        // （大腿内沿 x≈±0.04 m），迈腿、跑动时不和大腿穿插；歪一点角度显得是撕破的。
        // 颜色：tint 三个分量都 <1，把红褐肤色压成暗黄褐（腰带 ≈#423523，布条再暗一档 ≈#362b1c），比皮肤暗、偏黄、饱和度低，
        // 读作脏破布；之前 [1.3, 1.05, 0.55] 把红色分量提亮，出图是一圈鲜橙色
        const th = 1 - 0.45 * 0.75, pw = 0.19 * d.H * th, pd = 0.11 * d.H * th;
        const by = d.hipY + 0.03 * d.H, bh = 0.045, RAG = [0.54, 0.72, 0.68], RAG_DARK = [0.44, 0.58, 0.54];
        b.box('hips', 'body', [pw + 0.012, bh, pd + 0.012], [0, by, 0], { tint: RAG });
        b.box('hips', 'body', [0.05, 0.075, 0.01], [-0.004, by - bh / 2 - 0.03, -pd / 2 - 0.002], [0, 0, 0.14], { tint: RAG_DARK });
        b.box('hips', 'body', [0.045, 0.05, 0.01], [0.006, by - bh / 2 - 0.018, pd / 2 + 0.002], [0, 0, -0.18], { tint: RAG_DARK });
      },
    }), { label: 'wretch' });
  },
});

A.register({
  type: 'wretch_lump', en: 'Wretch (flesh lump variant)', zh: '悲尸·畸形肉块变体', version: 'wikidot-cn',
  faction: 'hostile',   // 依据：仍属于悲尸整体的 hostile 判定，原文没有为这个变体单独给敌意
  hp: HP,
  radius: 0.5, height: 0.55,
  // 依据："畸形肉块变体几乎全由眼球和口器组成"——没有四肢的团块状躯体，给较矮较宽的碰撞体，非设定精确数字
  speed: { walk: A.SPEED.slow, run: A.SPEED.jog },
  // 依据：同标准型的整体速度区间描述，但没有四肢的团块不可能达到"超越人类"的短跑，run 取偏低档 jog，非设定精确数字
  perception: { sight: A.SIGHT.normal, hearing: A.HEARING.normal, fov: 360, needsLight: false, avoidsLight: false },
  // 依据："几乎全由眼球组成"——不止一双眼睛，判定为全向感知，fov 给 360，非设定精确数字
  attack: ATTACK,
  sounds: SOUNDS,
  infection: CYCLE,   // 同标准型：畸形肉块变体挠到人一样会让人变成（标准型）悲尸
  // 打坐在叉车上的人（返修 FE1R · repair-r1：以前够不到坐车的人，叉车成了安全屋）：整团扑起来，贴到司机近侧肩膀外侧（_archetypes.js seatLeap）。攻击距离、扣血、出手时机、感染不变
  seatStrike: { kind: 'leap', reach: 1.6 },
  brain: A.stalker({ patrol: 'wander', patrolRadius: 10, onAttack: scratch }),
  // 依据：这是"变异常见"里提到的一种罕见变体，不是蜂巢群体的常态个体，用单体追猎者骨架而不是群猎
  anim: {
    gait: 'none', twitch: 0.3, strike: 'grab', fall: 'crumple',
    // 依据：没有四肢，没有标准步态；twitch 加大表现团块蠕动的不安感；strike:'grab' 对应没有利爪只能扑抓；
    // fall:'crumple' 让团块死亡后瘫软收缩，比人形的向后倒更符合肉块形态
    onFrame(e, dt, api, u) {
      if (!u.rig) return;
      for (let i = 0; i < 6; i++) {
        const name = 'eye' + i;
        if (u.rig.bones[name]) A.anim.addRot(u.rig, name, 0, api.time * (3 + i * 0.6), 0);
      }
      // 依据："几乎全由眼球组成"——让每颗眼球各自缓慢转动，呼应"眼睛疯狂转动"这一变异特征在整个悲尸家族里的延伸
    },
  },
  build(ctx) {
    // v2 → v3（返修 FE1R · repair-r6，主会话 M1）：肉团、眼球写死的 [10, 8] 换成 A.roundSeg 按屏幕大小算。整团扑到司机肩膀上，驾驶座看扣血那一帧
    // 肉团半径 0.28 m 有 340 px（每米 1200 px）、侧面一颗眼球 87 px —— 按伸过来那一档（每米 1000 px）算，肉团至少 44 段、眼球至少 22 段（弦高 ≤1 px）。
    // 段数分画质，缓存键跟着分（custom 骨架的键里没有画质）。低画质照旧 [10, 8]：肉团改圆以后（[24, 12]、[32, 16] 都试过）扑到发动机盖上那一下
    // 按顶点算的落点会压进发动机盖 1.3–1.7 cm、趴在上面站不稳（tests/infection.mjs k 组低画质；高画质 [44, 22] 照样过），没调落点算法，低画质先不改（方案 risks）
    const q = BR.game && BR.game.settings && BR.game.settings.quality === 'low' ? 'low' : 'high', RS = A.roundSeg;
    // v3 → v4（返修 FE1R · repair-r7，M1 检查：infection k 组从车后扑上来那一下，肉团投影半径 534 px，[44, 22] 是 1.36 px）：高画质肉团下限 [54, 27]、眼球 [24, 12]
    const rig = A.parts.rig('wretch_lump_v4' + (q === 'low' ? '_low' : ''), b => {
      // RigBuilder 的位置参数都是模型空间绝对坐标（原点在脚下）：原来核心球放在 y=0 一半埋进地里，眼球放在原点、
      // 绕各自骨骼支点自转时散落到肉块周围的地上（验收出图"眼球和牙散落在旁边地上"）。统一以核心球心 C 为基准摆放
      const C = [0, 0.28, 0];
      const on = (p) => [C[0] + p[0], C[1] + p[1], C[2] + p[2]];
      b.bone('core', null, C);
      b.sphere('core', 'body', 0.28, C, [1, 0.85, 1], q === 'low' ? [10, 8] : RS(0.28, [10, 8], q, [54, 27], [56, 28], 'hand'));
      // 依据：团块状主体，压扁一点更像一坨肉团而不是规整的球
      const eyeSpots = [
        [0.18, 0.08, 0.2], [-0.2, 0.05, 0.18], [0.05, 0.22, -0.22],
        [-0.15, 0.2, -0.15], [0.22, -0.05, -0.1], [-0.1, -0.08, 0.24],
      ];
      eyeSpots.forEach((p, i) => {
        b.bone('eye' + i, 'core', on(p));
        b.sphere('eye' + i, 'glow', 0.045 + (i % 2) * 0.015, on(p), null, q === 'low' ? [10, 8] : RS(0.045 + (i % 2) * 0.015, [10, 8], q, [24, 12], [28, 14], 'hand'));
      });
      // 依据："几乎全由眼球和口器组成"——散布六颗大小不一的眼球
      // glowFace 的 smileWidth 是米制绝对值（不是 width 的倍数），原来 1.1/1.0 让两排牙横穿出肉块一米多；按核心球直径收窄
      b.geo('core', 'glow', A.geo.glowFace({ width: 0.22, eyes: 0, teeth: 10, smile: true, smileWidth: 0.22 })
        .translate(C[0], C[1] - 0.05, C[2] - 0.285));
      b.geo('core', 'glow', A.geo.glowFace({ width: 0.16, eyes: 0, teeth: 8, smile: true, smileWidth: 0.2 })
        .rotateY(Math.PI / 2).translate(C[0] + 0.285, C[1] + 0.05, C[2]));
      // 依据：口器不止一处，正面和侧面各加一张牙床
    }, {
      colors: { body: 0x7a4a34, glow: 0xcabba3 },   // 沿用标准型的红褐色皮肤和苍白眼球色
      look: { body: 'skin', glow: 'lambert' },      // glow 槽位同样显式设为不发光——原文没说这个变体的眼睛/口器发光
    });
    return A.wrap(rig, { label: 'wretch_lump' });
  },
});
})();

// notImplemented（返回值里会再列一遍）：
// - 三阶段悲尸循环（第一阶段可逆、第二阶段只有杏仁水/清新剂有效、第三阶段无药可救）是关于"一个人如何
//   变成悲尸"的渐进过程，不是三种可切换的实体形态，本文件按最终形态（红褐色皮肤+脓疱+第三阶段眼睛乱转）
//   实现一个可遭遇的"悲尸"，不单独做阶段一/二的"半人"形态。
// - 已实现（2026-09-14）："第三阶段产生的棕色淤泥，接触后几分钟内使人开始转变"——按用户指定改成"被悲尸划伤即感染"：
//   测试人 45 秒后原地变成悲尸（感染中被打死 4 秒后尸体爬起来），噩梦生存里的玩家 45 秒没治好死亡结算"你变成了悲尸"。
//   依据是选中版本的淤泥转变描述 + 用户指定的划伤感染；15/30/45/4 秒是游戏压缩后的可调常数（上方 CYCLE），
//   原文只说"几分钟内开始转变"，没给总时长。悲尸挠上就放过被感染的测试人（sparesInfected，依据"蜂巢社会"，
//   不然测试人挨两下就死、看不到后面的阶段），噩梦里的玩家不放过。仍未实现的部分：淤泥本身作为地面残留物（接触途径只做了划伤）、
//   玩家转化后不在原地生成悲尸（用户定：避免和"继续时清掉附近实体"冲突）、联机客机玩家（联机只有游玩模式，实体不打玩家）。
// - "少数表现出人类行为""会用简单武器"未实现：没有具体行为描述（用什么武器、怎么用），无法落实成动作。
// - "皇家口粮、墙壁面具、现实清新剂"等可以治疗/预防的道具不在本文件职责范围内（属于物品系统），未实现。
// - 已实现（2026-09-14，ENGINE_PLAN M1 回填）："常保留衣服等人类遗物"：标准型 wretch 的 extend 里用
//   tint（顶点色）在肩颈加一圈灰绿色破衣领、腰间加一圈贴合骨盆的暗黄褐色破腰带（前后各垂一片破布条），
//   沿用 body 材质槽位、不新增槽位，避开了之前"没有
//   文档化衣物槽位名"的顾虑。只做了标准型；畸形肉块变体（wretch_lump）是无肢体的团块，没有"穿衣服"的
//   形体基础，不加这个细节。
