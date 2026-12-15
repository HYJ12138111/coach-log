import { setupGuide } from './guides.js'
import { esc } from './dom.js'

// ===== 训练库数据 =====
const ZN={1:'Z1 恢复',2:'Z2 有氧',3:'Z3 阈值',4:'Z4 10k–VO2',5:'Z5 3–5k',6:'Z6 800–1500 配速',7:'Z7 乳酸生成',8:'Z8 速度',9:'Z9 最大速度'};
const ZC={1:'#9ccfb2',2:'#5fb08a',3:'#2f8f9d',4:'#e8a23a',5:'#e07a2e',6:'#d64534',7:'#a3263a',8:'#6b3fa0',9:'#3d2a7a'};
const CATS=[
 {id:'aer',n:'有氧基础',d:'占总跑量 80% 以上的低强度跑。是所有专项能力的地基（Z1–Z2，血乳酸 <2.5 mmol/L）。'},
 {id:'thr',n:'阈值',d:'血乳酸约 2–4 mmol/L，挪威法的核心。用间歇把“阈值时间”拉长而不累积过多疲劳。'},
 {id:'vo2',n:'VO2max · 临界速度',d:'3k–5k 配速、2–4 分钟一组的间歇，提升最大摄氧量与 vVO2max。'},
 {id:'fart',n:'法特莱克 · 草地',d:'肯尼亚与英国中跑的传统：不看表、在起伏地形上按时间变速，兼顾有氧与节奏。'},
 {id:'hill',n:'坡道',d:'用坡度增加力量需求、减小冲击。从 8 s 最大速度冲坡到 3–4 min 长坡。'},
 {id:'spe',n:'专项耐力 · 比赛配速',d:'800/1500 比赛配速（Z6）及其“拆分”形式，是赛前最重要的课。'},
 {id:'lac',n:'乳酸生成 · 耐受',d:'快于比赛配速、长恢复（Z7），提高无氧能力与抗酸能力，800 m 选手用得更多。'},
 {id:'spd',n:'速度 · 神经',d:'≤10 s 最大速度与加速，扩大“速度储备”，全年保持。'},
 {id:'mix',n:'组合课',d:'一节课里跨两个以上区间：先阈值后速度、多配速等。'},
 {id:'test',n:'测试',d:'计时跑、乳酸阶梯、速度储备测试——用来定配速、看进步。'},
 {id:'prep',n:'热身 · 技术',d:'跑前动态热身、技术练习、小栏架节奏跑、比赛日热身流程。'},
 {id:'rec',n:'恢复 · 替代',d:'冷身、恢复跑、交叉训练与伤停期替代训练。'}
];
const PH=['基础期','准备期','赛前期','比赛期'];
// profile helpers: segments [minutes, zone]
function R(n,w,z,r,rz=1){const a=[];for(let i=0;i<n;i++){a.push([w,z]);if(i<n-1&&r)a.push([r,rz]);}return a;}
function S(k,block,sr){let a=[];for(let i=0;i<k;i++){a=a.concat(block);if(i<k-1&&sr)a.push([sr,1]);}return a;}
const SES=[
// ---------------- 有氧 ----------------
{id:'easy',c:'aer',n:'轻松跑',ev:'both',ph:[0,1,2,3],z:2,pace:['e'],
 set:'40–70 min 连续跑（800 选手 30–50 min）',
 goal:'提高毛细血管密度、线粒体与脂肪氧化能力；承载跑量但不累积疲劳。世界级长跑者 80% 以上的跑量都在低强度完成。',
 how:['能完整说话的强度，鼻吸为主，心率约 65–80% 最大心率','宁可慢，不要“中等偏快”——很多人的轻松跑太快，挤占了关键课的恢复','最后 10 min 可略加速，但仍在 Z2','结束后接 4–6 × 100 m 加速跑（见速度类）'],
 prog:'先加频率再加时长：每周总跑量增幅 ≤15%，连续加 3 周后降量 1 周',err:'和队友“比着跑”变成节奏跑；为了配速数字而忽视心率。',
 src:'Haugen 等 2022 综述；基普耶贡每天围绕关键课做约 10 km 轻松跑。',pf:[[50,2]]},
{id:'long',c:'aer',n:'长距离慢跑',ev:'both',ph:[0,1,2,3],z:2,pace:['lr'],
 set:'1500：75–100 min；800：50–70 min；起伏路面更佳',
 goal:'有氧耐力、糖原储备、心理耐受；对 1500 m 选手后程能力影响大。',
 how:['前 2/3 轻松，最后 1/3 自然渐快到 Z2 上沿','补水：>75 min 带水或运动饮料','选择土路/草地降低冲击','第二天安排轻松或休息'],
 prog:'每 1–2 周加 10 min；赛期保持但缩短 10–20%',err:'每周都跑成“比赛”；长跑后第二天紧接大强度。',
 src:'基普耶贡的长跑有时与马拉松队员同跑，单次 30 km 以上（世界田联报道）。',pf:[[25,1],[45,2],[15,2]]},
{id:'prog',c:'aer',n:'渐进跑',ev:'both',ph:[0,1,2],z:3,pace:['e','sub','lt'],
 set:'45–60 min：每 15 min 提速一档，最后 10–15 min 接近阈值',
 goal:'在疲劳状态下提升配速，训练配速感与有氧–阈值的过渡。',
 how:['分 3–4 段，速度阶梯清楚','最后一段到“舒服的难”，不要冲刺','可替代一次阈值课，适合准备期早期'],
 prog:'把最后一段延长到 20 min',err:'第一段就太快，最后掉速。',
 src:'Haugen 等将渐进跑列为 Z3 典型方法。',pf:[[15,2],[15,2],[15,3],[10,3]]},
{id:'recov',c:'aer',n:'恢复跑',ev:'both',ph:[0,1,2,3],z:1,pace:['e'],
 set:'20–40 min，极轻松（Z1）',
 goal:'促进血流、加速恢复，增加跑量而几乎不增加负担。',
 how:['比轻松跑再慢 20–40 s/km','可在草地或跑步机上','关键课第二天或比赛后第二天'],
 prog:'—',err:'和轻松跑跑成一样的速度。',src:'Z1 恢复跑（Haugen 等 2021 中跑综述强度表）。',pf:[[30,1]]},
{id:'double',c:'aer',n:'两练（早晚双跑）',ev:'1500',ph:[0,1,2],z:2,pace:['e'],
 set:'早 30–45 min 轻松 + 下午主课；或早晚各一次轻松跑',
 goal:'在不延长单次时长的前提下增加周跑量；世界级选手每周 11–14 次训练。',
 how:['早训只做轻松跑或激活，不要和下午主课“抢”强度','两练之间至少间隔 5–6 h，进食与补水','从每周 3 次早训开始，适应后加到 4 次'],
 prog:'适应 3–4 周后，每周 1–2 次早训改为挪威式次阈值',err:'早训跑太快导致下午主课质量下降。',
 src:'世界级长跑运动员每周 11–14 次训练（Haugen 等 2022）。',pf:[[35,2],[20,1],[45,2]]},
// ---------------- 阈值 ----------------
{id:'n1000',c:'thr',n:'挪威式 10 × 1000 m',ev:'1500',ph:[0,1,2],z:3,pace:['lt'],
 set:'10 × 1000 m，组间 60 s 站立/慢走',
 goal:'用短间歇累积 30+ min 阈值时间，血乳酸稳定在约 3–3.5 mmol/L。',
 how:['配速由“乳酸/心率”决定，而不是由表决定——最后一组血乳酸不应明显高于第一组','主观强度约 6–7/10，感觉“还能再做 3 组”','没有乳酸仪：心率在阈值心率的 −5 次以内，且后段不持续上漂','平坦路面或跑道'],
 prog:'8 → 10 → 12 组；或改为 6 × 1600',err:'当成 10 × 1000 比赛去跑，配速越跑越快。',
 src:'挪威法范例：周二晚 10 × 1000 m @3.5 mmol/L，间歇 1 min（Trail Runner）；Casado 等 2023 对“乳酸引导阈值间歇”的综述。',pf:R(10,3.2,3,1)},
{id:'n2000',c:'thr',n:'挪威式 5 × 2000 m（早课）',ev:'1500',ph:[0,1,2],z:3,pace:['sub'],
 set:'5 × 2000 m，间歇 60 s；强度略低（约 2.5 mmol/L）',
 goal:'双阈值日的“早课”：稍慢、更长，积累阈值时间而把乳酸压低。',
 how:['比 1000 m 组慢 3–5 s/km','心率应平稳，几乎不漂移','与下午的短间歇组成“双阈值日”'],
 prog:'4 → 5 → 6 组；或 4 × 3000',err:'早课跑成和晚课一样的强度。',
 src:'挪威法范例：周四早 5 × 2000 m @2.5 mmol/L，间歇 1 min（Trail Runner）。',pf:R(5,6.8,3,1)},
{id:'n400',c:'thr',n:'挪威式 25 × 400 m（短间歇阈值）',ev:'1500',ph:[1,2],z:3,pace:['lt'],
 set:'25 × 400 m，间歇 30 s',
 goal:'短组、短歇：速度略快于连续阈值跑，但乳酸仍受控，兼顾步频与跑姿。',
 how:['400 m 配速只比 1000 m 组快 1–2 s/400','30 s 必须严格，站着或慢走','最后 5 组仍需“轻松控制”，否则下次减速'],
 prog:'20 → 25 组；或 2 × 12 × 400（组间 3 min）',err:'越跑越快，最后几组变成 VO2max 课。',
 src:'挪威法范例：周四晚 25 × 400 m @3.5 mmol/L，间歇 30 s（Trail Runner）。英格布里格森也公开过 2 组 × 12 × 400、间歇 30 s 的配速模拟课（Running Magazine）。',pf:R(25,1.15,3,0.5)},
{id:'dt',c:'thr',n:'双阈值日',ev:'1500',ph:[1,2],z:3,pace:['sub','lt'],
 set:'早：5 × 6 min（间歇 1 min）@2–2.5 mmol；晚：10 × 1000 或 25 × 400 @3–3.5 mmol',
 goal:'在一天内完成两倍的阈值量，但每节课都“不深”，恢复快。挪威法的标志性结构。',
 how:['前提：周跑量已稳定、阈值配速经过测试','两节课间隔 ≥6 h','每周 1–2 个双阈值日 + 1 节高强度（坡或比赛配速）','学生/业余水平可用“挪威单课”替代：每周 2–3 节次阈值课'],
 prog:'单阈值 2–3 周后引入 1 个双阈值日，状态稳定时加到 2 个',err:'把两节课都跑成“节奏跑”；第二天还安排强度课。',
 src:'Casado、Foster、Bakken、Tjelta 2023（Sports）；Bakken 的挪威法。',pf:[...R(5,6,3,1),[25,0],...R(10,3.2,3,1)]},
{id:'tempo',c:'thr',n:'节奏跑（连续阈值）',ev:'both',ph:[0,1,2],z:3,pace:['lt'],
 set:'20–30 min 连续（800 选手 15–20 min）',
 goal:'提升乳酸阈速度与配速稳定性。',
 how:['约“1 小时比赛配速”','前 5 min 进入状态，不要起跑就到速','结束时应能再坚持 10 min 以上'],
 prog:'20 → 25 → 30 min；或改为 2 × 15 min',err:'跑成 5–10 k 比赛。',src:'Z3 阈值跑（Haugen 等强度表）。',pf:[[25,3]]},
{id:'cruise',c:'thr',n:'巡航间歇 3–4 × 2 km',ev:'both',ph:[0,1,2],z:3,pace:['lt'],
 set:'3–4 × 2000 m，间歇 60–90 s 慢跑',
 goal:'比连续节奏跑多 20–30% 阈值时间，同时更易控速。',
 how:['每组配速差 ≤2 s/km','间歇慢跑不停','可在环形路线或跑道'],
 prog:'4 × 2 km → 3 × 3 km',err:'最后一组冲刺。',src:'中跑综述典型阈值课：4–8 × 1500–2000 m，间歇 1–2 min。',pf:R(4,6.8,3,1.2)},
{id:'t10',c:'thr',n:'2–4 × 10 min',ev:'both',ph:[0,1],z:3,pace:['lt'],
 set:'3 × 10 min，间歇 2–3 min',goal:'按时间而非距离，适合越野或无跑道时。',
 how:['按心率/主观感觉控速','起伏路面时保持“用力程度”一致'],prog:'4 × 10 min；或 2 × 15 min',err:'上坡时硬保配速导致超出阈值。',
 src:'中跑综述典型阈值课：2–4 × 10 min，间歇 2–3 min。',pf:R(3,10,3,2.5)},
{id:'t6k',c:'thr',n:'2 × 6000 m（长阈值）',ev:'1500',ph:[0,1],z:3,pace:['sub'],
 set:'2 × 6000 m，间歇 2 min',goal:'长距离阈值耐力，适合 1500–5000 型选手的基础期。',
 how:['略慢于阈值（次阈值）','第二组可快 2–3 s/km'],prog:'2 × 6 km → 3 × 5 km',err:'第一组太快。',
 src:'欧洲 1500 m 冠军卡萨多准备期周课例：2 × 6000 m 阈值间歇，间歇 2 min（Haugen 等 2021）。',pf:R(2,21,3,2)},
// ---------------- VO2max ----------------
{id:'k1000',c:'vo2',n:'5–6 × 1000 m @3–5k 配速',ev:'both',ph:[1,2],z:5,pace:['5k','3k'],
 set:'5–6 × 1000 m，间歇 2–3 min 慢跑',goal:'VO2max 与 vVO2max；高强度累计约 15–20 min。',
 how:['前 2 组 5k 配速，后面向 3k 配速靠','每组均匀，不要前 200 冲','间歇慢跑不停'],
 prog:'5 → 6 组；或缩短间歇至 90 s',err:'第一组就 3k 配速，后面崩。',
 src:'中跑综述：VO2max 间歇 2–4 min、3–10k 配速、恢复 2–3 min；典型 4–7 × 800–1000 m。',pf:R(6,3,5,2.5)},
{id:'r1000',c:'vo2',n:'8 × 1000 m 短间歇（800 选手）',ev:'800',ph:[1],z:4,pace:['10k','5k'],
 set:'8 × 1000 m，间歇 1 min',goal:'800 m 选手的有氧动力课，高质量但不过深。',
 how:['10k → 5k 配速之间','间歇 1 min 慢走/慢跑'],prog:'8 → 10 组，或间歇缩短到 45 s',err:'跑成 5k 比赛配速，失去“有氧动力”定位。',
 src:'800 m 奥运冠军罗达尔准备期周课例：8 × 1000 m（Z4），间歇 1 min（Haugen 等 2021）。',pf:R(8,3.2,4,1)},
{id:'c10',c:'vo2',n:'10 × 1000 m @VO2（1500 选手）',ev:'1500',ph:[1],z:4,pace:['10k','5k'],
 set:'10 × 1000 m，间歇 90 s',goal:'大容量 VO2/临界速度课。',
 how:['10k 配速起，最后 3 组 5k 配速','保持跑姿放松'],prog:'间歇 90 → 60 s',err:'前 5 组过快。',
 src:'卡萨多准备期周课例：10 × 1000 m（Z4），间歇 1:30（Haugen 等 2021）。',pf:R(10,3.1,4,1.5)},
{id:'s800',c:'vo2',n:'6 × 800 m @3k',ev:'both',ph:[1,2],z:5,pace:['3k'],
 set:'6 × 800 m，间歇 90 s–2 min',goal:'VO2max + 速度耐力，1500 m 的“上位”配速。',
 how:['均匀，最后 200 可以放开','恢复不足就加时间，不降配速'],prog:'间歇缩到 60–75 s',err:'间歇站着不动，下一组起不来。',src:'经典 VO2 课。',pf:R(6,2.4,5,1.8)},
{id:'s400',c:'vo2',n:'2 × (6 × 400 m)',ev:'both',ph:[1,2],z:5,pace:['3k'],
 set:'2 组 × 6 × 400 m，组内间歇 30–60 s，组间 2–3 min',goal:'VO2max 时间累积，节奏感强。',
 how:['3k 配速，每组误差 ±1 s','组内间歇慢走或原地放松，严格计时','第二组最后 2 次可提速 1 s，但不要超过 1500 配速'],prog:'3 组；或组内间歇 45 → 30 s',err:'第一组跑成 1500 配速。',src:'中跑综述 VO2 典型课：2 × (6 × 400 m)，间歇 30–60 s，组间 2–3 min。',pf:S(2,R(6,1.15,5,0.8),3)},
{id:'billat',c:'vo2',n:'30-30（比拉特间歇）',ev:'both',ph:[0,1],z:5,pace:['3k'],
 set:'2–3 组 × 10–12 × (30 s 快 / 30 s 慢跑)',goal:'用很短的时间获得较长的高摄氧时间，入门 VO2 课。',
 how:['快段 vVO2max（约 3k 配速）','慢段不停，约轻松跑速度','场地：跑道或平坦草地'],prog:'加组数',err:'快段冲刺。',src:'Billat 30-30 间歇。',pf:S(2,R(12,0.5,5,0.5,2),3)},
{id:'ib400',c:'vo2',n:'12 × 400 @5k + 10 × 200 @英里',ev:'1500',ph:[2],z:5,pace:['5k','1500'],
 set:'12 × 400 m（间歇 60 s）@5k 配速 → 10 × 200 m @英里配速（200 m 慢跑）',
 goal:'先有氧动力，再在疲劳下跑比赛配速，赛前的“速度+耐力”。',
 how:['400 m 组稳在 5k 配速','200 m 组放松地快，强调跑姿与步频'],prog:'400 m 组改为 15 次',err:'400 m 组跑太快，200 m 组没质量。',
 src:'英格布里格森赛季首战前的最后一节大课（Running Magazine）。',pf:[...R(12,1.15,5,1),[3,1],...R(10,0.5,6,1.2)]},
{id:'w1200',c:'vo2',n:'6 × 1200 m 逐圈加速',ev:'1500',ph:[1,2],z:5,pace:['5k','3k'],
 set:'6 × 1200 m，每圈比上一圈快 1–2 s，间歇约 2 min',goal:'在疲劳下提速，训练后程变速能力。',
 how:['第一圈 5k 配速，第三圈到 3k 配速','控制起点，不要第一圈就快'],prog:'间歇 2 min → 90 s',err:'第一圈就快，后面无法加速。',
 src:'怀特曼在采访中提到的“最不喜欢的课”：6 × 1200 m、每圈加速（Athletics Weekly）。',pf:R(6,3.4,5,2)},
// ---------------- 法特莱克 ----------------
{id:'f11',c:'fart',n:'肯尼亚式 1′/1′ 法特莱克',ev:'both',ph:[0,1,2],z:4,pace:['5k','10k'],
 set:'20–25 × (1 min 快 / 1 min 慢)',goal:'有氧动力 + 变速，群体跑时强度自然上去。',
 how:['快段约 5–10k 配速','慢段是“慢跑”不是走','在起伏土路上按用力程度控制'],prog:'2′/1′ × 12',err:'快段越来越快，后程崩。',
 src:'肯尼亚训练营的经典课；基普耶贡每周关键课包括法特莱克（Athletics Illustrated 采访）。',pf:R(20,1,4,1,2)},
{id:'f21',c:'fart',n:'2′/1′ 法特莱克',ev:'both',ph:[0,1],z:4,pace:['10k'],
 set:'10–12 × (2 min 快 / 1 min 慢)',goal:'更偏阈值–VO2 之间的有氧动力。',how:['快段 10k 配速','慢段继续跑'],prog:'3′/1′ × 8',err:'慢段走路。',src:'肯尼亚式变速。',pf:R(12,2,4,1,2)},
{id:'pyr',c:'fart',n:'草地金字塔 7–6–5–4–3–2–1–½',ev:'1500',ph:[0,1],z:4,pace:['10k','5k','3k'],
 set:'7–6–5–4–3–2–1–0.5 min，间歇均为 1 min',goal:'越短越快：从阈值到 3k 配速逐级提升。',
 how:['7 min 段约阈值，越往后越快','最后 30 s 接近 1500 配速'],prog:'恢复改为 45 s',err:'长段太快，短段没有速度。',
 src:'怀特曼冬训周六草地课（Athletics Weekly）。',pf:[[7,3],[1,1],[6,3],[1,1],[5,4],[1,1],[4,4],[1,1],[3,5],[1,1],[2,5],[1,1],[1,6],[1,1],[0.5,6]]},
{id:'swe',c:'fart',n:'自由法特莱克（瑞典式）',ev:'both',ph:[0],z:3,pace:['e','lt'],
 set:'40–50 min 起伏地形，随意插入 10–15 段 20 s–3 min 加速',goal:'基础期的“有趣”变速，培养节奏感。',
 how:['按地形和感觉变速','不看表'],prog:'增加加速段数与长度',err:'变成每段都全力。',src:'瑞典法特莱克传统。',pf:[[6,2],[1,4],[4,2],[2,3],[3,2],[0.5,6],[4,2],[3,3],[3,2],[1,5],[6,2]]},
// ---------------- 坡道 ----------------
{id:'hs',c:'hill',n:'短坡冲刺 8–10 s',ev:'both',ph:[0,1,2,3],z:9,pace:['sp'],
 set:'6–10 × 8–10 s 陡坡（6–10%）全力，间歇 2–3 min 走回',goal:'最大肌纤维募集、力量与速度，几乎无乳酸积累，伤病风险低。',
 how:['全力但放松，高抬膝、积极摆臂','每次之间完全恢复（不是有氧课）','可放在轻松跑结束后'],prog:'6 → 10 次',err:'间歇太短，变成乳酸课。',
 src:'坡道冲刺属于 Z8–9 最大速度训练（Haugen 等强度表）。',pf:R(8,0.15,9,2.5,1)},
{id:'hm',c:'hill',n:'中坡 8–10 × 60–90 s',ev:'both',ph:[0,1],z:5,pace:['3k'],
 set:'8–10 × 60–90 s 中坡（4–6%），慢跑下坡恢复',goal:'坡上 VO2 与力量耐力，冬训替代跑道。',
 how:['按 3k 用力程度','坡顶不要停，过坡顶再跑 5–10 m','下坡放松慢跑'],prog:'8 → 10 次；或改用更陡的坡',err:'弯腰低头、步子拖地。',src:'Z4–5 坡道间歇（Haugen 等强度表）。',pf:R(9,1.25,5,2,1)},
{id:'hl',c:'hill',n:'长坡 4–6 × 3 min',ev:'1500',ph:[0],z:4,pace:['10k'],
 set:'4–6 × 3 min 缓坡（3–5%），慢跑回',goal:'有氧力量，适合基础期。',how:['10k 用力程度','步频稳定，坡上缩小步幅','下坡慢跑放松股四头肌'],prog:'4 → 6 次',err:'第一组就冲。',src:'Z4 坡道间歇（Haugen 等强度表）。',pf:R(5,3,4,3,1)},
{id:'hcirc',c:'hill',n:'坡道循环（坡 + 平地）',ev:'both',ph:[0,1],z:4,pace:['5k'],
 set:'5–6 × [坡上 200 m 快 + 坡顶平地 200 m 节奏 + 下坡慢跑]',goal:'力量向平地速度的转化。',how:['上坡强调膝驱动','平地段保持跑姿'],prog:'5 → 8 组',err:'平地段松懈。',
 src:'怀特曼冬训每周两节课之一为坡道课（雅虎体育采访）。',pf:S(6,[[0.8,5],[0.6,4],[1.5,1]],0)},
// ---------------- 专项耐力 ----------------
{id:'c400',c:'spe',n:'10 × 400 m @1500 配速',ev:'1500',ph:[2,3],z:6,pace:['1500'],
 set:'10 × 400 m，间歇 60 s',goal:'1500 m 专项耐力：在乳酸持续升高的情况下保持比赛配速。',
 how:['每组误差 ±1 s','最后 3 组要靠意志力维持跑姿','也可拆成 2 × 5 × 400（组间 3 min）'],prog:'间歇 60 → 45 s',err:'前几组快于配速。',
 src:'卡萨多周课例：10 × 400 m（Z6），间歇 1 min（Haugen 等 2021）。',pf:R(10,1.05,6,1)},
{id:'kerr4',c:'spe',n:'4 × (200–600–200) @英里配速',ev:'1500',ph:[2,3],z:6,pace:['1500'],
 set:'4 组；200 后歇 90 s，600 后歇 60 s，组间 4.5 min',goal:'总计 4000 m 比赛配速，节奏感极强，赛前 3 周的关键课。',
 how:['所有段都在目标比赛配速或更快','600 m 组可逐组略提速','组间充分恢复'],prog:'3 组 → 4 组；600 m 逐组提速',err:'组间恢复不足，后两组只能“熬”。',
 src:'克尔破英里世界纪录前三周的周五跑道课（Marathon Handbook）。',pf:S(4,[[0.45,6],[1.5,1],[1.4,6],[1,1],[0.45,6]],4.5)},
{id:'kerrrp',c:'spe',n:'600–1000 m @比赛配速 + 最后 200 加速',ev:'1500',ph:[2,3],z:6,pace:['1500','800'],
 set:'4–6 × 600–1000 m，比赛配速，最后 200 m 提到 800 配速；间歇 3–5 min',goal:'模拟比赛最后一圈的“换挡”。',
 how:['前段放松保持比赛配速','最后 200 主动提频、加大摆臂'],prog:'把“最后 200 加速”延长到 300 m',err:'前段太快，最后无法换挡。',
 src:'克尔的常规课：600–1000 m 比赛配速重复跑、最后 200 m 更快（《卫报》）。',pf:R(5,2,6,4)},
{id:'float',c:'spe',n:'“浮动”间歇（怀特曼组）',ev:'1500',ph:[2],z:6,pace:['1500','800'],
 set:'2 × [1200（30 s）200] + 2 × [1000（30 s）300] + 2 × [800（30 s）400]，各组间 400 m 慢跑',
 goal:'短暂“浮动”后再加速，模拟比赛中的变速与冲刺。',
 how:['长段约 1500 配速','30 s 后的短段明显更快','“浮动”是慢跑，不是停'],prog:'“双浮动”：5 × [600 快–100 浮–300 快–100 浮–100 快]',err:'浮动段停下来走。',
 src:'杰夫·怀特曼训练组示例课（RunBlogRun）。',pf:[[3.5,6],[0.5,2],[0.5,7],[2,1],[3.5,6],[0.5,2],[0.5,7],[2,1],[2.9,6],[0.5,2],[0.75,7],[2,1],[2.9,6],[0.5,2],[0.75,7],[2,1],[2.3,6],[0.5,2],[1,7],[2,1],[2.3,6],[0.5,2],[1,7]]},
{id:'dfloat',c:'spe',n:'双浮动 5 × (600–300–100)',ev:'both',ph:[2,3],z:6,pace:['1500','800'],
 set:'5 × [600 m 快 / 100 m 浮 / 300 m 快 / 100 m 浮 / 100 m 快]，组间 400 m 慢跑',goal:'比赛中多次加速的能力。',
 how:['600 m 1500 配速，300 m 更快，100 m 冲刺'],prog:'4 → 6 组',err:'600 m 太快，后面的 300/100 没有速度差。',src:'杰夫·怀特曼的“双浮动”进阶（RunBlogRun）。',pf:S(5,[[1.6,6],[0.4,2],[0.75,7],[0.4,2],[0.25,8]],2.5)},
{id:'kip400',c:'spe',n:'400 m 组 后程加速',ev:'1500',ph:[2,3],z:6,pace:['1500'],
 set:'先完成前半段课 → 7 × 400 m，前 3 组比赛配速，后 4 组略快',goal:'疲劳后的配速控制与加速。',
 how:['前 3 组均匀','后 4 组每组快 0.5–1 s','与陪跑/同伴跑交替领跑'],prog:'后段改为 8–10 组',err:'前 3 组就提速。',
 src:'基普耶贡在卡普塔加特训练营的跑道课后半段：7 × 400 m，前 3 组 66 s，后 4 组略快（世界田联）。',pf:[[10,4],[3,1],...R(7,1.1,6,1)]},
{id:'b1500',c:'spe',n:'拆分 1500：3 × 500 m',ev:'1500',ph:[2,3],z:6,pace:['1500'],
 set:'3 × 500 m，间歇 30 s；做 2 组，组间 8–10 min',goal:'用极短的间歇“拼”出一个比赛配速的 1500。',
 how:['严格比赛配速','第三段允许稍快'],prog:'间歇 30 → 20 s',err:'第一段兴奋跑快。',src:'经典拆分跑。',pf:S(2,R(3,1.3,6,0.5),9)},
{id:'b800',c:'spe',n:'拆分 800：600 + 200 / 500 + 300',ev:'800',ph:[2,3],z:6,pace:['800'],
 set:'2–3 × (600 m @800 配速 + 45 s 歇 + 200 m 冲)，组间 10 min',goal:'800 m 比赛模拟。',
 how:['600 m 精确到比赛分段','200 m 保持跑姿冲到底'],prog:'600 + 200（30 s）',err:'600 m 前 200 太快。',src:'经典 800 m 拆分跑。',pf:S(3,[[1.4,6],[0.75,1],[0.45,7]],10)},
{id:'ib300',c:'spe',n:'2 × 5 × 300 m @1500 配速',ev:'1500',ph:[2,3],z:6,pace:['1500'],
 set:'2 组 × 5 × 300 m，组内 1 min，组间 5 min',goal:'比赛配速的“量”与轻松感。',how:['精确配速','放松肩颈'],prog:'组内间歇 1 min → 45 s',err:'追求更快变成乳酸课。',
 src:'英格布里格森训练视频中的课（LetsRun 论坛整理，二手）。',pf:S(2,R(5,0.75,6,1),5)},
{id:'rodal200',c:'spe',n:'2 × (10 × 200 m)',ev:'800',ph:[1,2],z:6,pace:['800'],
 set:'2 组 × 10 × 200 m，间歇 1 min，组间 5 min',goal:'800 m 专项乳酸耐受。',how:['800 配速或略慢','间歇严格'],prog:'间歇 60 → 45 s',err:'第一组就 400 配速。',
 src:'罗达尔准备期周课例：2 × (10 × 200 m)（Z6），间歇 1 min（Haugen 等 2021）。',pf:S(2,R(10,0.45,6,1),5)},
{id:'s3x4',c:'spe',n:'3 × (4 × 400 m)',ev:'both',ph:[1,2],z:6,pace:['1500'],
 set:'3 组 × 4 × 400 m，组内 60–90 s，组间 3–5 min',goal:'乳酸耐受（中跑综述典型课）。',how:['1500 配速','组间完全放松'],prog:'4 组',err:'组间不放松。',
 src:'中跑综述：3 × (4 × 400 m)，60–90 s / 3–5 min。',pf:S(3,R(4,1.05,6,1.25),4)},
// ---------------- 乳酸生成/耐受 ----------------
{id:'l300',c:'lac',n:'5–7 × 300 m，长恢复',ev:'800',ph:[2,3],z:7,pace:['800','400'],
 set:'5–7 × 300 m，间歇 3–5 min',goal:'乳酸生成能力（无氧能力），快于 800 配速。',
 how:['800 配速到 400 配速之间','每次都要高质量，质量下降就停'],prog:'5 → 7 次',err:'间歇不足变成“耐受”而非“生成”。',
 src:'中跑综述：乳酸生成训练典型课 5–7 × 300 m，恢复 3–5 min。',pf:R(6,0.65,7,4)},
{id:'l400',c:'lac',n:'3–5 × 400 m 接近全力',ev:'800',ph:[2],z:7,pace:['400'],
 set:'3–5 × 400 m，间歇 7–15 min',goal:'最大乳酸生成，极高强度。',how:['仅在赛前期、身体状态好时','充分热身'],prog:'—（不追求进阶，只在状态好时做）',err:'每周都做、恢复不完全。',
 src:'中跑综述：3–5 × 400 m，恢复 7–15 min。',pf:R(4,0.9,7,10)},
{id:'ladder',c:'lac',n:'600–500–400–300–200 递减',ev:'both',ph:[2],z:7,pace:['800'],
 set:'600–500–400–300–200，间歇 3–6 min（递减）',goal:'越来越短、越来越快，模拟比赛后程的“越难越快”。',how:['600 约 1500 配速，200 快于 800 配速'],prog:'间歇缩短 1 min',err:'600 m 就全力。',
 src:'中跑综述乳酸生成典型课之一。',pf:[[1.5,6],[5,1],[1.2,6],[4,1],[0.95,7],[4,1],[0.7,7],[3,1],[0.45,8]]},
{id:'rodal3',c:'lac',n:'3 × 200 m + 3 × 100 m 冲刺',ev:'800',ph:[1,2],z:7,pace:['400','sp'],
 set:'3 × 200 m（Z7），间歇 4 min → 3 × 100 m 冲刺',goal:'速度与乳酸生成的组合。',how:['200 m 接近 400 比赛配速','100 m 放松的最大速度'],prog:'200 m 改为 250 m',err:'冲刺时紧张。',
 src:'罗达尔准备期周课例（Haugen 等 2021）。',pf:[...R(3,0.42,7,4),[4,1],...R(3,0.2,8,3)]},
{id:'w200',c:'lac',n:'10–12 × 200 m，600 m 慢跑恢复',ev:'1500',ph:[1,2,3],z:7,pace:['800'],
 set:'10–12 × 200 m，间歇 600 m 慢跑',goal:'快速而不深的乳酸刺激，保持跑感。',how:['800 配速左右','慢跑回真的“慢”'],prog:'恢复 600 → 400 m',err:'慢跑恢复太快。',
 src:'怀特曼最喜欢的课（Athletics Weekly）。',pf:R(11,0.45,7,3.5,1)},
{id:'l150',c:'lac',n:'6–8 × 150 m',ev:'800',ph:[2,3],z:7,pace:['400'],
 set:'6–8 × 150 m @400–800 配速，走回恢复（约 3 min）',goal:'速度耐力，赛期维持。',how:['放松的快','前 50 m 加速，后 100 m 保持'],prog:'—',err:'恢复不足。',src:'—',pf:R(7,0.3,7,3)},
// ---------------- 速度 ----------------
{id:'strides',c:'spd',n:'加速跑（Strides）',ev:'both',ph:[0,1,2,3],z:8,pace:['800'],
 set:'6–10 × 80–100 m，逐渐加速至约 800–400 配速，走回',goal:'保持步频、跑姿与神经兴奋，几乎没有疲劳成本。',
 how:['前 30 m 加速，中间 40 m 最快，最后 20 m 放松','强调“放松的快”','一周 3–4 次，接在轻松跑后'],prog:'—',err:'跑成冲刺比赛。',src:'Z8 加速跑（Haugen 等强度表）。',pf:R(8,0.25,8,1,1)},
{id:'fly',c:'spd',n:'飞行 30 m',ev:'both',ph:[0,1,2,3],z:9,pace:['sp'],
 set:'4–6 × [20–30 m 加速区 + 30 m 全速]，间歇 3–4 min',goal:'最大速度（MSS），扩大速度储备。',
 how:['加速区逐渐提速，进入计时区时达到最高速','高重心、快速着地','完全恢复，计时并记录'],prog:'—',err:'恢复不够、在疲劳下练速度。',
 src:'Sandford 等：精英 800 m 的“速度储备”（最大速度 − vVO2max）是关键差异。',pf:R(5,0.12,9,3.5,1)},
{id:'acc',c:'spd',n:'起动加速 30–60 m',ev:'800',ph:[1,2,3],z:9,pace:['sp'],
 set:'6–8 × 30–60 m（站立或三点起跑），走回',goal:'加速能力、发力，应对比赛中的抢位与冲刺。',how:['前倾、推地','逐步抬起身体'],prog:'加拖轻雪橇（10% 体重以内）',err:'过早直立。',src:'Z9 加速（Haugen 等强度表）。',pf:R(7,0.12,9,2.5,1)},
{id:'sp120',c:'spd',n:'速度耐力 3–4 × 120–150 m',ev:'800',ph:[2,3],z:8,pace:['400'],
 set:'3–4 × 120–150 m @95%，间歇 5–6 min',goal:'接近最大速度的持续能力。',how:['完全恢复','保持跑姿到最后'],prog:'120 → 150 m',err:'恢复不足。',src:'Z8（60–120 m 渐进跑或最大冲刺）。',pf:R(4,0.3,8,5.5,1)},
// ---------------- 组合 ----------------
{id:'thrspd',c:'mix',n:'阈值 + 速度',ev:'both',ph:[1,2],z:3,pace:['lt','800'],
 set:'3 × 2 km @阈值（间歇 90 s）→ 5 min 慢跑 → 4 × 200 m @800 配速',goal:'在有氧疲劳后跑出速度，提醒神经系统“快”的感觉。',how:['阈值部分严格控制','200 m 放松而快'],prog:'200 m 改为 300 m',err:'阈值段过快导致速度段质量差。',src:'—',pf:[...R(3,6.8,3,1.5),[5,1],...R(4,0.45,7,1.5)]},
{id:'coe',c:'mix',n:'多配速课（科式）',ev:'1500',ph:[1,2],z:6,pace:['5k','3k','1500','800'],
 set:'4 × 400 @5k → 4 × 300 @3k → 4 × 200 @1500 → 4 × 100 @800，间歇 30–60 s，各段间 3 min',goal:'在一节课里覆盖 1500 m 的“上下位配速”。',
 how:['配速逐段加快','跑姿随速度调整'],prog:'每段增至 5–6 次',err:'各段配速区分不清。',
 src:'彼得·科指导塞巴斯蒂安·科时，在一个小周期内用 1500 配速及其上下位（800/3000/5000）配速训练（RunBlogRun）。',pf:[...R(4,1.15,5,0.75),[3,1],...R(4,0.85,5,0.75),[3,1],...R(4,0.5,6,0.75),[3,1],...R(4,0.22,7,0.75)]},
{id:'tempo400',c:'mix',n:'节奏 + 比赛配速',ev:'1500',ph:[2],z:6,pace:['lt','1500'],
 set:'15 min 节奏跑 → 5 min 慢跑 → 6 × 300 m @1500 配速（间歇 100 m 慢跑）',goal:'在阈值疲劳后完成比赛配速，模拟 1500 后程。',how:['节奏部分不能太快'],prog:'6 → 8 × 300',err:'节奏段过快。',src:'—',pf:[[15,3],[5,1],...R(6,0.75,6,0.6)]},
// ---------------- 测试 ----------------
{id:'tt1500',c:'test',n:'1500 m / 1600 m 计时',ev:'1500',ph:[1,2],z:6,pace:['1500'],
 set:'完整热身后全力 1500 m（或 1600 m）',goal:'确定比赛配速与所有训练配速（本页配速计算器的输入）。',
 how:['每 6–8 周一次','前 2 圈不要过快，按均匀配速'],prog:'—',err:'第一圈过快。',src:'—',pf:[[4,6]]},
{id:'tt3k',c:'test',n:'3000 m 计时',ev:'1500',ph:[0,1],z:5,pace:['3k'],set:'全力 3000 m',goal:'评估有氧动力（接近 vVO2max）。',how:['均匀配速'],prog:'—',err:'—',src:'—',pf:[[9,5]]},
{id:'lacstep',c:'test',n:'乳酸阶梯测试',ev:'both',ph:[0,1,2],z:3,pace:['e','sub','lt','10k'],
 set:'5–6 × 1000 m（或 4–5 min），每级提速，间歇 30–60 s 测血乳酸与心率',goal:'找出 2 mmol 与 4 mmol 对应的速度与心率，定阈值配速。',
 how:['第一级轻松，每级快约 10–15 s/km','测指尖或耳垂血乳酸','没有乳酸仪：记录每级心率与主观感觉'],prog:'每 4–6 周复测',err:'—',
 src:'挪威法的强度控制工具（Casado 等 2023）。',pf:[[4,2],[0.7,1],[3.8,2],[0.7,1],[3.6,3],[0.7,1],[3.4,3],[0.7,1],[3.2,4],[0.7,1],[3,5]]},
{id:'asr',c:'test',n:'速度储备测试（ASR）',ev:'800',ph:[0,1,2],z:9,pace:['sp'],
 set:'飞行 50 m（或 30 m）最快速度 + 1500 m 计时（估 vVO2max）',goal:'计算速度储备比 SRR = 最大速度 / vVO2max，判断你是哪类 800 选手。',
 how:['SRR ≥1.58：400–800 型；1.48–1.57：800 专项型；1.36–1.47：800–1500 型','速度型多练有氧、耐力型多练速度','计算器里可直接算'],prog:'—',err:'—',
 src:'Sandford 等 2019（IJSPP）：精英男子 800 m 的速度储备分型。',pf:[[0.1,9],[8,1],[4,6]]},
{id:'tt400',c:'test',n:'400 m 计时',ev:'800',ph:[1,2],z:7,pace:['400'],set:'全力 400 m',goal:'评估速度上限，用于 800 m 分段与速度储备。',how:['起跑后 50 m 内达到最大速度'],prog:'—',err:'—',src:'—',pf:[[0.9,7]]},
// ---------------- 热身/技术 ----------------
{id:'wu',c:'prep',n:'标准跑前热身（训练日）',ev:'both',ph:[0,1,2,3],z:2,pace:['e'],
 set:'10–15 min 慢跑 → 8 min 动态活动 → 技术练习 6–8 项 → 3–4 × 加速跑',goal:'提高体温与神经兴奋，减少损伤，提升主课质量。',
 how:['动态活动：摆腿（前后/侧向）、弓步转体、髋外展开合、踝绕环、蜘蛛人爬行','技术练习：A 步走→A 跳、B 跳、高抬腿、后踢腿、直腿弹地、踝弹跳（ankling）、卡里奥卡（交叉步）','每项 20–30 m × 1–2','速度课前多做 2 次 60 m 加速'],prog:'—',err:'静态拉伸太久。',src:'—',pf:[[12,1],[8,1],[6,2],[2,8]]},
{id:'drills',c:'prep',n:'技术练习（A/B 跳等）',ev:'both',ph:[0,1,2,3],z:2,pace:['—'],
 set:'6–8 项 × 2 × 20–30 m，每周 3–4 次',goal:'改善着地位置、膝驱动与“刚性”着地，把力量房练出的力量转成跑姿。',
 how:['A 跳：支撑腿积极下压“扒地”，摆动腿大腿抬至水平','B 跳：在 A 跳基础上小腿前摆后主动下压','直腿弹地：膝几乎不弯，靠髋与踝弹','踝弹跳：前脚掌快速“点地”，膝微屈','质量优先：一旦变形就停止'],prog:'从行进走 → 跳 → 加快节奏',err:'追求速度丢了动作。',src:'—',pf:[[10,2]]},
{id:'wickets',c:'prep',n:'小栏架节奏跑（Wickets）',ev:'both',ph:[1,2,3],z:8,pace:['800'],
 set:'4–6 × 12–20 个迷你栏（10–15 cm）间距按步长设置，80–90% 速度',goal:'培养高步频、髋上着地的“立姿”跑法。',
 how:['间距：约 1.6–2.0 m 起，逐步拉开','身体高、着地在髋下','走回完全恢复'],prog:'加大间距 5–10 cm',err:'低头看栏；跨栏式大步。',src:'短跨训练常用技术手段，中跑选手同样适用。',pf:R(5,0.15,8,2,1)},
{id:'racewu',c:'prep',n:'比赛日热身（800/1500）',ev:'both',ph:[3],z:6,pace:['e','1500','800'],
 set:'比赛前 45–60 min 开始：15 min 慢跑 → 动态活动 + 技术 → 3–4 × 加速跑 → 1–2 × 100–150 m 比赛配速 → 静候 8–12 min',
 goal:'让第一圈就进入状态，避免“热身过度”。',
 how:['800：最后加 2 × 60 m 起跑加速','1500：可加 1 × 200 m @比赛配速','检录前保暖，最后 5 min 做 2–3 次原地快速踏步','预赛–决赛隔天：第二天热身稍短'],prog:'—',err:'热身最后 10 min 什么都不做，身体凉下来。',src:'—',pf:[[15,1],[8,1],[1.5,8],[0.4,6],[10,1]]},
// ---------------- 恢复 ----------------
{id:'cd',c:'rec',n:'冷身与课后恢复',ev:'both',ph:[0,1,2,3],z:1,pace:['e'],
 set:'10–15 min 慢跑 → 5–10 min 活动度/轻拉伸 → 30 min 内补糖+蛋白',goal:'加速乳酸清除，保持活动度，开启恢复。',how:['强度课后一定要冷身慢跑','碳水约 1 g/kg + 蛋白 20–30 g'],prog:'—',err:'—',src:'—',pf:[[12,1],[8,1]]},
{id:'xt',c:'rec',n:'交叉训练（伤停替代）',ev:'both',ph:[0,1,2,3],z:3,pace:['—'],
 set:'深水跑 / 骑行 / 椭圆机，复制原课结构（例：8 × 3 min 快 / 1 min 慢）',goal:'受伤时维持有氧能力，避免停训退化。',
 how:['深水跑：保持跑姿、不触底，心率约比陆上低 10 次','用时间替代距离','痛点不加重为前提'],prog:'—',err:'—',src:'—',pf:R(8,3,4,1,2)}
];

export const count = SES.length

export function mount(root, onPlan) {
  root.innerHTML = `<nav aria-label="本页内容"><div class="in">
 <button class="on" data-t="lib">训练库</button>
 <button data-t="plan">怎么安排</button>
 <button data-t="zone">强度区间</button>
 <button data-t="src">依据与来源</button>
</div></nav>

<section id="lib">
 <details class="assistant">
  <summary><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14a8 8 0 1 1 16 0 8 8 0 1 1-16 0 M10 2h4 M12 2v4 M18 8l2-2 M12 14l3-4"/></svg><strong>配速计算</strong><span id="preview"></span><span class="expand"></span><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></summary>
 <div class="calc">
  <div>
   <h3>输入成绩，换算训练配速</h3>
   <label><span>1500 m 成绩</span><input id="i1500" value="4:20" inputmode="decimal" placeholder="4:20"></label>
   <label><span>800 m（可选）</span><input id="i800" placeholder="如 2:02" inputmode="decimal"></label>
   <label><span>400 m（可选）</span><input id="i400" placeholder="如 55.0" inputmode="decimal"></label>
   <label><span>飞行 30 m（可选）</span><input id="ifly" placeholder="秒，如 3.30" inputmode="decimal"></label>
   <div class="note" id="asr"></div>
  </div>
  <div><div class="paces" id="paces"></div><div class="note">由 1500 m 成绩按常用换算推算（Riegel 型比例），只是起点。阈值配速最好用乳酸阶梯测试或心率校准。</div></div>
 </div>
 </details>
 <div class="search">
  <label><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 16l5 5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0"/></svg><input type="search" class="q" id="q" aria-label="搜索课程" placeholder="搜课程或坡道"></label>
  <button id="filter" aria-controls="filters" aria-expanded="false"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0"/></svg>筛选<span id="count"></span></button>
 </div>
 <div id="filters" hidden>
  <div class="tools"><span class="lbl">类别</span><span id="cats"></span></div>
  <div class="tools"><span class="lbl">项目</span><span id="evs"></span></div>
  <div class="tools"><span class="lbl">阶段</span><span id="phs"></span></div>
 </div>
 <div class="results">
  <h2 id="matches" role="status"></h2>
  <button id="reset" hidden>清除筛选</button>
  <button id="guide" aria-expanded="false" aria-controls="key">负荷曲线说明 <svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>
 </div>
 <div id="key" hidden>
  <div class="zl" id="zl"></div>
  <p class="catdesc" id="catdesc"></p>
 </div>
 <div class="grid" id="grid"></div>
</section>

<section id="plan" hidden>
 <div class="sec">
  <h2>先看这 6 条</h2>
  <div class="kp">
   <div><b>低强度占大头</b>世界级径赛长跑选手 80% 以上的跑量是低强度；1500 m 选手约 90% 的跑步课在无氧阈以下，800 m 约 60%。</div>
   <div><b>阈值是 1500 的发动机</b>准备期 1500 m 选手的强度课以阈值区（Z3）为主，挪威法把这一点推到极致：用间歇+乳酸控制，拿到更多阈值时间而不透支。</div>
   <div><b>800 更“宽”</b>800 m 选手的强度课分布在 Z3–Z6，赛前转向 Z6–Z7，速度、力量和增强式也更多。</div>
   <div><b>越近比赛越专项</b>不论哪个项目，越接近主要比赛，比赛配速的训练量越大。</div>
   <div><b>先分类型再练</b>同样 1:55 的 800，有“400 型”也有“1500 型”。用速度储备测试判断：速度型补有氧，耐力型补速度。</div>
   <div><b>主课由教练定</b>你的下午主课由教练安排，这个库可以帮你理解每节课的目的，以及安排早训和辅助课。</div>
  </div>
 </div>

 <div class="sec">
  <h2>年度分期（以一个夏季主赛季为例）</h2>
  <div class="scroll"><table>
   <tr><th>阶段</th><th>时长</th><th>目标</th><th>每周强度课</th><th>代表课</th></tr>
   <tr><td><b>基础期</b></td><td>8–12 周</td><td>跑量、阈值、跑姿、力量</td><td>2–3 节（阈值为主，第 3 节用法特莱克或 VO2）+ 坡道冲刺/加速跑</td><td><span class="ex" data-id="n1000">挪威 10×1000</span>、<span class="ex" data-id="f11">1′/1′ 法特莱克</span>、<span class="ex" data-id="hs">短坡冲刺</span>、<span class="ex" data-id="long">长距离慢跑</span></td></tr>
   <tr><td><b>准备期</b></td><td>8–10 周</td><td>阈值 + VO2max，800 选手加入 Z6</td><td>3 节（1500：2 阈值 + 1 VO2；800：Z3–Z6 分散），状态好时周二加 1 节次阈值</td><td><span class="ex" data-id="dt">双阈值日</span>、<span class="ex" data-id="k1000">5–6×1000</span>、<span class="ex" data-id="rodal200">2×(10×200)</span>、<span class="ex" data-id="pyr">草地金字塔</span></td></tr>
   <tr><td><b>赛前期</b></td><td>4–6 周</td><td>比赛配速、乳酸、速度</td><td>1500：1–2 阈值 + 1–2 Z6；800：3–4 节 Z3–Z7，从 Z6 过渡到 Z7</td><td><span class="ex" data-id="kerr4">4×(200-600-200)</span>、<span class="ex" data-id="c400">10×400@1500</span>、<span class="ex" data-id="l300">300 m 长恢复</span>、<span class="ex" data-id="float">浮动间歇</span></td></tr>
   <tr><td><b>比赛期</b></td><td>8–12 周</td><td>维持 + 状态</td><td>每周 1 节 Z6 + 1 节阈值（短）+ 比赛</td><td><span class="ex" data-id="b1500">拆分 1500</span>、<span class="ex" data-id="b800">拆分 800</span>、<span class="ex" data-id="strides">加速跑</span></td></tr>
   <tr><td><b>过渡期</b></td><td>2–4 周</td><td>身心恢复</td><td>无</td><td>轻松跑、<span class="ex" data-id="xt">交叉训练</span></td></tr>
  </table></div>
  <p class="note">跑量参考：精英在准备期中后段，800 m 约 50–120 km/周，1500 m 约 120–170 km/周；进入比赛期跑量下降 30–40%，主要减的是低强度跑和力量/增强式。学生运动员一般取其 40–70%；训练 1 年以上、近 4 周无伤病的可取 60–85%，每周增幅 ≤15%，连续加量 3 周后降量 1 周。</p>
 </div>

 <div class="sec">
  <h2>放进你现在的周结构</h2>
  <p class="note">你的下午主课：周一变速跑，周二有氧/混氧，周三 400 m 短间歇，周四恢复跑，周五长间歇（1000/2000 m），周六长距离有氧，周日休息。下表给出每个阶段“主课大概属于哪类课”，以及早训和辅助课怎么配合。</p>
  <div class="scroll"><table class="wk">
   <tr><th></th><th>基础期</th><th>准备期</th><th>赛前 / 比赛期</th></tr>
   <tr><td>周一 变速</td><td><span class="ex" data-id="f11">1′/1′ 法特莱克</span> 或 <span class="ex" data-id="pyr">金字塔</span></td><td><span class="ex" data-id="w1200">逐圈加速 1200</span>、<span class="ex" data-id="float">浮动间歇</span></td><td><span class="ex" data-id="dfloat">双浮动</span>、<span class="ex" data-id="kerrrp">比赛配速 + 最后 200</span></td></tr>
   <tr><td>周二 有氧</td><td><span class="ex" data-id="easy">轻松跑</span> + <span class="ex" data-id="strides">加速跑</span></td><td><span class="ex" data-id="prog">渐进跑</span> 或 <span class="ex" data-id="tempo">节奏跑</span></td><td>轻松跑 + 加速跑</td></tr>
   <tr><td>周三 400 短间歇</td><td><span class="ex" data-id="n400">挪威式 25×400</span>（阈值配速）</td><td><span class="ex" data-id="s400">2×(6×400)@3k</span></td><td><span class="ex" data-id="c400">10×400@1500</span> / 800 选手 <span class="ex" data-id="rodal200">200 组</span></td></tr>
   <tr><td>周四 恢复</td><td><span class="ex" data-id="recov">恢复跑</span> + 技术练习</td><td>恢复跑 + <span class="ex" data-id="hs">短坡冲刺 6 次</span></td><td>恢复跑 + <span class="ex" data-id="fly">飞行 30 m</span></td></tr>
   <tr><td>周五 长间歇</td><td><span class="ex" data-id="n1000">10×1000 阈值</span> / <span class="ex" data-id="n2000">5×2000</span></td><td><span class="ex" data-id="k1000">5–6×1000@3–5k</span></td><td>比赛 或 <span class="ex" data-id="b1500">拆分 1500</span></td></tr>
   <tr><td>周六 长距离</td><td><span class="ex" data-id="long">长距离慢跑</span></td><td>长跑（最后 15 min 渐快）</td><td>缩短 10–20% 的长跑</td></tr>
   <tr><td>周日</td><td colspan="3">休息</td></tr>
   <tr><td>早训</td><td>3–4 次轻松跑 30–45 min + 技术练习</td><td>3–4 次：轻松跑；1–2 次做 <span class="ex" data-id="n2000">次阈值</span>（周五为长间歇时只保留 1 次）</td><td>2 次轻松跑 + 激活</td></tr>
  </table></div>
  <p class="note">力量课的放法（动作可在本应用的<a href="#strength" style="color:var(--acc2)">力量训练库</a>跟练）：力量 A 放周一主课后，力量 B 放周三主课后，周五不练力量。</p>
 </div>

 <div class="sec">
  <h2>每周课的“难度节奏”</h2>
  <p>一周里难日和易日交替，两节关键课之间至少隔 48 小时，长跑后第二天不安排强度课。</p>
  <div class="bar"><span style="flex:3;background:#d64534">周一 难</span><span style="flex:2;background:#5fb08a">周二 中/易</span><span style="flex:3;background:#e07a2e">周三 难</span><span style="flex:2;background:#9ccfb2">周四 易</span><span style="flex:3;background:#d64534">周五 难</span><span style="flex:2.5;background:#5fb08a">周六 长</span><span style="flex:1.5;background:#cfcac0">周日</span></div>
  <p class="note">你现在每周有三个“难日”（一、三、五）。准备期保留三个难日：周一、周五按原强度，周三用阈值或 3k 配速做量（如挪威式 25×400），形成“两难一阈值”。如果连续两节课 RPE ≥9、晨脉比平时高 5 次/分以上，或出现疼痛，当周退回“两难一中”。</p>
 </div>

 <div class="sec">
  <h2>减量与赛前一周</h2>
  <div class="kp">
   <div><b>减量怎么做</b>Meta 分析给出的最佳方案是：减量 2 周（8–14 天），训练量指数式减少 41–60%，保持强度和训练频率。世界级长跑选手通常在主要比赛前 7–10 天开始减量。</div>
   <div><b>减什么、不减什么</b>减：轻松跑距离、每节课的组数、力量课的量。保留：比赛配速、加速跑、每周训练次数。</div>
   <div><b>减量前可以“加”</b>减量前安排 1–2 周略高负荷，再进入减量，成绩提升更明显。</div>
  </div>
  <h3>1500 m 比赛周（周六比赛）</h3>
  <div class="scroll"><table class="wk">
   <tr><td>周一</td><td>轻松跑 40 min + 6 × 100 m 加速跑</td></tr>
   <tr><td>周二</td><td>热身 → <span class="ex" data-id="ib300">5 × 300 m @比赛配速</span>（间歇 1 min）+ 2 × 200 m 稍快</td></tr>
   <tr><td>周三</td><td>轻松跑 30–40 min</td></tr>
   <tr><td>周四</td><td>轻松跑 30 min + 4 × 150 m 放松地快 + 2 × 60 m 加速</td></tr>
   <tr><td>周五</td><td>轻松跑 20 min + 4 × 100 m 加速跑（赛前激活）</td></tr>
   <tr><td>周六</td><td><span class="ex" data-id="racewu">比赛日热身</span> → 比赛</td></tr>
  </table></div>
  <h3>800 m 比赛周</h3>
  <p class="note">与 1500 相同的框架，把周二改为 <span class="ex" data-id="b800">600 + 200</span> 一组或 3 × 300 m @800 配速（长恢复），周四加 3 × 60 m 起跑加速。</p>
  <h3>预赛 + 决赛（连续两天）</h3>
  <p class="note">预赛后 15 min 冷身慢跑、立即补糖和蛋白，晚上散步 15 min；决赛日热身比预赛短 3–5 min。</p>
 </div>

 <div class="sec">
  <h2>每节课怎么进阶</h2>
  <div class="scroll"><table>
   <tr><th>手段</th><th>例子</th><th>建议节奏</th></tr>
   <tr><td>加组数（先）</td><td>8 → 10 × 1000</td><td>每周一次（降量周除外）</td></tr>
   <tr><td>缩短间歇（再）</td><td>10 × 400 间歇 60 → 45 s</td><td>每 1–2 周一次</td></tr>
   <tr><td>提高配速（最后）</td><td>重新测试后整体提速 1–2 s/400</td><td>每 4 周测试后</td></tr>
   <tr><td>增加比赛配速总量</td><td>1500 配速 2000 m → 3000–4000 m</td><td>赛前 6–8 周开始逐步</td></tr>
  </table></div>
  <p class="note">一次只动一个变量。配速固定、主观感觉明显变轻，就说明可以进阶了。</p>
 </div>

 <div class="sec">
  <h2>监控</h2>
  <ul>
   <li><b>训练日志</b>：每节课记录时长、配速、心率、主观用力（RPE 1–10），算 sRPE 负荷 = RPE × 分钟。</li>
   <li><b>晨起指标</b>：静息心率或 HRV、睡眠、肌肉酸痛，持续 3 天异常就把下一节强度课换成轻松跑。</li>
   <li><b>阈值校准</b>：同一路线的“固定心率配速”，比如 160 次/分对应的配速变快，说明有氧在进步。</li>
   <li><b>乳酸</b>（有条件时）：阈值课每 2–3 组测一次，挪威法常用的目标约 2–4 mmol/L。</li>
   <li><b>测试</b>：每 4–6 周做一次 1500/3000 计时或乳酸阶梯测试，并更新配速计算器。</li>
  </ul>
 </div>

 <div class="sec">
  <h2>精英运动员的公开训练</h2>
  <div class="kp">
   <div><b>英格布里格森（挪威法）</b>典型的双阈值周：周二晚 10 × 1000 m @3.5 mmol；周四早 5 × 2000 m @2.5 mmol；周四晚 25 × 400 m @3.5 mmol（间歇 30 s）。赛前的大课：12 × 400 m @5k + 10 × 200 m @英里配速。</div>
   <div><b>基普耶贡（卡普塔加特）</b>每周三节关键课（周二、周四、周六）：长距离跑、跑道课和/或法特莱克；其余时间约 10 km 轻松跑加辅助练习。长跑可达 30 km。</div>
   <div><b>克尔</b>常练 600–1000 m 比赛配速重复跑、最后 200 m 更快；破英里纪录前三周做了 4 × (200–600–200) @世界纪录配速，共 4000 m。</div>
   <div><b>怀特曼</b>冬训每周两节主课：坡道 + 法特莱克或草地长段；最喜欢 10–12 × 200 m（600 m 慢跑恢复）。父亲杰夫惯用“浮动”间歇。</div>
   <div><b>罗达尔（800 m 奥运冠军）</b>准备期约 110 km/周：8 × 1000 m（间歇 1 min）、2 × (10 × 200 m)、3 × 200 m + 3 × 100 m 冲刺。</div>
   <div><b>卡萨多（1500 m 欧洲冠军）</b>准备期约 152 km/周：10 × 1000 m（间歇 1:30）、10 × 400 m（间歇 1 min）、2 × 6000 m 阈值。</div>
  </div>
 </div>
</section>

<section id="zone" hidden>
 <div class="sec">
  <h2>强度区间（9 区）</h2>
  <div class="scroll"><table>
   <tr><th>区间</th><th>血乳酸 mmol/L</th><th>心率 %max</th><th>%VO2max</th><th>RPE(6–20)</th><th>对应比赛配速</th><th>典型方法</th><th>你的配速</th></tr>
   <tbody id="ztb"></tbody>
  </table></div>
  <p class="note">区间与数据来自 Haugen 等（2021）对精英中跑选手训练的综述。“你的配速”根据上方计算器换算。</p>
 </div>
 <div class="sec">
  <h2>你是哪一类 800 选手？</h2>
  <p>速度储备比 SRR = 最大冲刺速度 ÷ vVO2max（可由 1500 m 成绩估算）。Sandford 等在精英男子 800 m 选手中发现：</p>
  <div class="scroll"><table>
   <tr><th>类型</th><th>SRR</th><th>训练侧重</th></tr>
   <tr><td>400–800 型</td><td>≥ 1.58</td><td>保持速度，重点补有氧（阈值、VO2）</td></tr>
   <tr><td>800 专项型</td><td>1.48–1.57</td><td>两头兼顾，Z6 专项课为核心</td></tr>
   <tr><td>800–1500 型</td><td>1.36–1.47</td><td>有氧已足，重点补最大速度与乳酸生成</td></tr>
  </table></div>
  <p class="note">在训练库的配速计算器里填入飞行 30 m 时间，会自动算出你的 SRR（女子与非精英选手的分界值可能不同，只作参考）。</p>
 </div>
</section>

<section id="src" hidden>
 <div class="sec">
  <h2>研究文献</h2>
  <ol class="src">
   <li>Haugen T., Sandbakk Ø., Enoksen E., Seiler S., Tønnessen E. (2021). Crossing the Golden Training Divide: The Science and Practice of Training World-Class 800- and 1500-m Runners. <i>Sports Medicine</i>. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8363530" target="_blank">PMC8363530</a></li>
   <li>Haugen T., Sandbakk Ø., Seiler S., Tønnessen E. (2022). The Training Characteristics of World-Class Distance Runners: An Integration of Scientific Literature and Results-Proven Practice. <i>Sports Medicine – Open</i> 8:46. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8975965" target="_blank">PMC8975965</a></li>
   <li>Casado A., Foster C., Bakken M., Tjelta L.I. (2023). Does Lactate-Guided Threshold Interval Training within a High-Volume Low-Intensity Approach Represent the "Next Step" in the Evolution of Distance Running Training? <i>IJERPH</i>. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC10000870/" target="_blank">PMC10000870</a></li>
   <li>Sandford G.N. et al. (2019). Anaerobic Speed Reserve: A Key Component of Elite Male 800-m Running. <i>IJSPP</i> 14(4):501–508. <a href="https://pubmed.ncbi.nlm.nih.gov/30300023/" target="_blank">PubMed</a></li>
   <li>Sandford G.N. et al. (2019). Implementing Anaerobic Speed Reserve Testing in the Field. <i>Frontiers in Sports and Active Living</i>. <a href="https://www.frontiersin.org/articles/10.3389/fspor.2019.00028/full" target="_blank">Frontiers</a></li>
   <li>Bosquet L. et al. (2007). Effects of tapering on performance: a meta-analysis. <i>MSSE</i> 39(8). <a href="https://pubmed.ncbi.nlm.nih.gov/17762369/" target="_blank">PubMed</a></li>
   <li>Wang Z. et al. (2023). Effects of tapering on performance in endurance athletes: A systematic review and meta-analysis. <i>PLoS One</i>. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC10171681/" target="_blank">PMC10171681</a></li>
  </ol>
  <h2>运动员与教练资料</h2>
  <ol class="src">
   <li>Trail Runner：挪威法与英格布里格森的双阈值周. <a href="https://www.trailrunnermag.com/training/the-norwegian-method-for-endurance-training/" target="_blank">链接</a></li>
   <li>LetsRun：From Norway to Flagstaff——双阈值训练的传播（Bakken 访谈）. <a href="https://letsrun.com/news/2023/06/from-norway-to-flagstaff-how-double-threshold-training-is-taking-over-the-world" target="_blank">链接</a></li>
   <li>Running Magazine：英格布里格森赛前大课（12 × 400 + 10 × 200）. <a href="https://runningmagazine.ca/?p=116409" target="_blank">链接</a>；2 × 12 × 400 配速模拟课. <a href="https://runningmagazine.ca/sections/training/jakob-ingebrigtsen-shares-go-to-10k-workout-for-every-runner/" target="_blank">链接</a></li>
   <li>世界田联：On track with Kipyegon and Kipchoge（卡普塔加特跑道课）. <a href="https://worldathletics.org/personal-best/performance/on-track-faith-kipyegon-eliud-kipchoge-kenya-training" target="_blank">链接</a>；长跑课. <a href="https://worldathletics.org/personal-best/performance/lessons-long-training-run-kipyegon-kipchoge-sang" target="_blank">链接</a></li>
   <li>Athletics Illustrated：基普耶贡访谈（每周关键课）. <a href="https://athleticsillustrated.com/the-faith-kipyegon-interview-competition-breaking4-and-next-steps/" target="_blank">链接</a></li>
   <li>Marathon Handbook：克尔破纪录前的 4 × (200–600–200). <a href="https://marathonhandbook.com/josh-kerr-rips-through-4000-meters-at-mile-world-record-pace-with-three-weeks-left/" target="_blank">链接</a></li>
   <li>《卫报》（经 inkl 转载）：How to kick like Josh Kerr. <a href="https://inkl.com/news/midas-touch-how-to-kick-like-1500m-world-champion-josh-kerr" target="_blank">链接</a></li>
   <li>Athletics Weekly：Athlete insight – Jake Wightman. <a href="https://athleticsweekly.com/performance/training-cat/training/athlete-insight-jake-wightman-51785/" target="_blank">链接</a></li>
   <li>RunBlogRun：Geoff Wightman 的执教（浮动间歇，第 2–3 部分）. <a href="https://www.runblogrun.com/?p=82841" target="_blank">链接</a> · <a href="https://www.runblogrun.com/?p=83428" target="_blank">链接</a>；示例课. <a href="https://runblogrun.com/?p=81557" target="_blank">链接</a></li>
   <li>雅虎体育：How to run a fast kilometre（怀特曼冬训）. <a href="https://uk.sports.yahoo.com/news/run-fast-kilometre-tips-jake-103600886.html" target="_blank">链接</a></li>
  </ol>
  <p class="note">LetsRun 论坛整理的英格布里格森 300 m 课属于二手信息，已在卡片中标注。所有配速换算均为估算，请以实测为准。</p>
 </div>
</section>


<dialog id="mask" aria-labelledby="detailTitle"><div class="modal"><button class="close" id="close" aria-label="关闭">×</button><div id="mtxt"></div></div></dialog>`

  const $=s=>root.querySelector(s);
  // ---------- pace model ----------
  function parseT(s){s=String(s||'').trim();if(!s)return null;const p=s.split(/[:：]/).map(Number);if(p.some(isNaN))return null;return p.length===2?p[0]*60+p[1]:p[0];}
  function s4(x){return x<100?x.toFixed(1)+' s':fmt(x);}
  function fmt(sec){if(!isFinite(sec))return '—';let m=Math.floor(sec/60),s=sec-m*60;return m>0?`${m}:${s.toFixed(0).padStart(2,'0')}`:`${sec.toFixed(1)}`;}
  let PZ={};
  function compute(){
    const t15=parseT($('#i1500').value)||260;
    const t8=parseT($('#i800').value)||t15*0.48;
    const t4=parseT($('#i400').value)||t8*0.44;
    const t3=t15*2.15,t5=t15*3.7,t10=t15*7.75;
    const ltk=t10/10*1.03;
    PZ={e:{k:[ltk*1.25,ltk*1.4]},lr:{k:[ltk*1.22,ltk*1.35]},sub:{k:[ltk*1.05,ltk*1.08]},lt:{k:[ltk,ltk]},
      '10k':{k:[t10/10,t10/10]},'5k':{k:[t5/5,t5/5]},'3k':{k:[t3/3,t3/3]},'1500':{q:t15/3.75},'800':{q:t8/2},'400':{q:t4},sp:{s:'全力'}};
    try{localStorage.setItem('runlib',JSON.stringify({a:$('#i1500').value,b:$('#i800').value,c:$('#i400').value,d:$('#ifly').value}));}catch(e){}
    const fly=parseFloat($('#ifly').value);
    if(fly>0){const mss=30/fly,vv=1500/t15*0.9;const srr=mss/vv;let ty=srr>=1.58?'400–800 型':srr>=1.48?'800 专项型':srr>=1.36?'800–1500 型':'偏 1500+ 型';
      $('#asr').textContent=`速度储备比 SRR ≈ ${srr.toFixed(2)} → ${ty}（vVO2max 以 1500 均速 × 0.9 估算）`;}else $('#asr').textContent='';
    $('#preview').textContent='1500 m · '+fmt(t15)+'  /  每圈 '+s4(t15/3.75);
    renderPaces();renderGrid();renderZones();
  }
  const PN={e:'轻松跑',lr:'长距离',sub:'次阈值',lt:'阈值',"10k":'10k 配速',"5k":'5k 配速',"3k":'3k 配速',"1500":'1500 配速',"800":'800 配速',"400":'400 配速'};
  function paceTxt(k,short){const z=PZ[k];if(!z)return '';if(z.s)return z.s;
    if(z.q)return `每 400 ${s4(z.q)}`+(short?'':` · 每 200 ${s4(z.q/2)}`);
    const [a,b]=z.k;const km=a===b?`${fmt(a)}/km`:`${fmt(a)}–${fmt(b)}/km`;
    return short||k==='e'||k==='lr'?km:`${km} · 每 400 ${s4(a*0.4)}`;}
  function renderPaces(){$('#paces').innerHTML=Object.keys(PN).map(k=>`<div>${PN[k]}<b>${esc(paceTxt(k,true))}</b></div>`).join('');}
  // ---------- profile svg ----------
  function pfSVG(pf,h=46){
    const tot=pf.reduce((a,s)=>a+s[0],0)||1;let x=0;const W=300;let out='';
    for(const [d,z] of pf){const w=d/tot*W;if(z>0){const hh=h*(0.18+0.82*z/9);out+=`<rect x="${x.toFixed(2)}" y="${(h-hh).toFixed(2)}" width="${Math.max(w-0.4,0.6).toFixed(2)}" height="${hh.toFixed(2)}" fill="${ZC[z]}" rx="1"/>`;}x+=w;}
    return `<svg class="pf" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" style="height:${h}px">${out}</svg>`;}
  // ---------- filters ----------
  let cur='all',ev='all',ph='all',q='';
  const evN={all:'全部','800':'800 m','1500':'1500 m'};
  function renderCats(){
    const cnt=c=>c==='all'?SES.length:SES.filter(s=>s.c===c).length;
    $('#cats').innerHTML=[{id:'all',n:'全部'},...CATS].map(c=>`<button class="chip ${cur===c.id?'on':''}" data-c="${c.id}">${c.n}<span class="n">${cnt(c.id)}</span></button>`).join('');
    $('#evs').innerHTML=Object.keys(evN).map(k=>`<button class="chip ${ev===k?'on':''}" data-e="${k}">${evN[k]}</button>`).join(' ');
    $('#phs').innerHTML=['all',0,1,2,3].map(k=>`<button class="chip ${String(ph)===String(k)?'on':''}" data-p="${k}">${k==='all'?'全部':PH[k]}</button>`).join(' ');
    const cd=CATS.find(c=>c.id===cur);$('#catdesc').textContent=cd?cd.d:'点开任意一节课，可以看到目的、练法备注、配速、进阶方式和出处。负荷曲线的高度和颜色表示强度区间，只显示主体部分，不含热身和冷身。';
  }
  root.addEventListener('click',e=>{
    const c=e.target.closest('[data-c]'),v=e.target.closest('[data-e]'),p=e.target.closest('[data-p]');
    if(c){cur=c.dataset.c;renderCats();renderGrid();}
    if(v){ev=v.dataset.e;renderCats();renderGrid();}
    if(p){ph=p.dataset.p;renderCats();renderGrid();}
    const x=e.target.closest('.ex');if(x)openS(x.dataset.id);
  });
  $('#q').addEventListener('input',e=>{q=e.target.value.trim().toLowerCase();renderGrid();});
  function list(){return SES.filter(s=>(cur==='all'||s.c===cur)&&(ev==='all'||s.ev==='both'||s.ev===ev)&&(ph==='all'||s.ph.includes(+ph))&&(!q||[s.n,s.set,s.goal,s.src,s.how.join('')].join(' ').toLowerCase().includes(q)));}
  const CN=Object.fromEntries(CATS.map(c=>[c.id,c.n]));
  function tagsH(s){return `<span class="tag z" style="--tone:${ZC[s.z]}">${ZN[s.z]}</span><span class="tag">${CN[s.c]}</span><span class="tag">${s.ev==='both'?'800 / 1500':s.ev+' m'}</span>`;}
  function renderGrid(){
    const L=list();
    reportResults(L.length, [cur,ev,ph].filter(k=>k!=='all').length, q);
    $('#grid').innerHTML=L.length?L.map(s=>`<div class="card" role="button" aria-haspopup="dialog" data-id="${s.id}" tabindex="0">${pfSVG(s.pf)}<h3>${esc(s.n)}</h3><div class="set">${esc(s.set)}</div>${s.pace[0]!=='—'?`<div class="pc">${esc(s.pace.slice(0,2).map(k=>(PN[k]||'')+' '+paceTxt(k,true)).join(' ｜ '))}</div>`:''}<div class="tags">${tagsH(s)}</div></div>`).join(''):'<p class="note">没有符合条件的课。</p>';
  }
  $('#grid').addEventListener('click',e=>{const c=e.target.closest('.card');if(c)openS(c.dataset.id);});

  function openS(id){
    const s=SES.find(x=>x.id===id);if(!s)return;
    const paces=s.pace.filter(k=>PZ[k]).map(k=>`<li><b>${PN[k]||k}</b>：${esc(paceTxt(k))}</li>`).join('');
    $('#mtxt').innerHTML=`<h2 id="detailTitle">${esc(s.n)}</h2><div class="tags">${tagsH(s)}${s.ph.map(p=>`<span class="tag">${PH[p]}</span>`).join('')}</div>
     <h4>负荷曲线（主体部分）</h4>${pfSVG(s.pf,90)}
     <h4>内容</h4><p class="box">${esc(s.set)}</p>
     <h4>目的</h4><p>${esc(s.goal)}</p>
     ${paces?`<h4>你的配速</h4><ul>${paces}</ul>`:''}
     <h4>练法备注</h4><ul class="how">${s.how.map(h=>`<li>${esc(h)}</li>`).join('')}</ul>
     <h4>进阶</h4><p>${esc(s.prog)}</p>
     <h4>常见错误</h4><p>${esc(s.err)}</p>
     <h4>出处 / 范例</h4><p class="note">${esc(s.src)}</p>`;
    if (onPlan) {
      const button = document.createElement('button')
      button.className = 'btn primary small course-plan'
      button.textContent = '用这节课建计划'
      button.onclick = () => {
        $('#mask').close()
        onPlan({id:s.id, n:s.n, set:s.set})
      }
      $('#mtxt .box').after(button)
    }
    $('#mask').showModal();
    $('#mask').scrollTop=0;
  }
  const reportResults=setupGuide(root, '节课',()=>{
    cur=ev=ph='all';
    q=$('#q').value='';
    renderCats();
    renderGrid();
  });
  // zones table
  const ZT=[[1,'<1.5','60–72','55–69','9–12','—','恢复跑、轻松长跑','e'],[2,'1.5–2.5','73–82','70–79','12–14','马拉松','长跑','lr'],[3,'2.5–4.0','83–87','80–84','14–16','半程马拉松','阈值跑、法特莱克、阈值间歇、渐进跑','lt'],[4,'4.0–8.0','88–92','85–89','16–18','10 000 m','VO2max 间歇、坡道','10k'],[5,'8.0–12.0','>93','90–99','18–20','3000–5000 m','VO2max 间歇、坡道','3k'],[6,'>12','—','100–114','19–20','800–1500 m','乳酸耐受、计时跑','1500'],[7,'>12','—','115–140','19–20','120–600 m','乳酸生成、坡道','400'],[8,'—','—','—','—','60–120 m','渐进跑、最大冲刺','sp'],[9,'—','—','—','—','≤60 m','加速、飞行跑','sp']];
  function renderZones(){$('#ztb').innerHTML=ZT.map(r=>`<tr><td><span class="tag z" style="--tone:${ZC[r[0]]}">${ZN[r[0]]}</span></td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td><td>${esc(paceTxt(r[7],true))}</td></tr>`).join('');}
  $('#zl').innerHTML=Object.keys(ZN).map(z=>`<span><i style="background:${ZC[z]}"></i>${ZN[z]}</span>`).join('');
  try{const v=JSON.parse(localStorage.getItem('runlib')||'null');if(v){$('#i1500').value=v.a||'4:20';$('#i800').value=v.b||'';$('#i400').value=v.c||'';$('#ifly').value=v.d||'';}}catch(e){}
  ['#i1500','#i800','#i400','#ifly'].forEach(s=>$(s).addEventListener('input',compute));
  renderCats();compute();
}
