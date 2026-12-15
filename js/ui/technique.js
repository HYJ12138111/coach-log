import { attachPlayer } from './drill-player.js'
import { setupGuide } from './guides.js'
import { esc } from './dom.js'

const TY={act:['激活·活动度','#5fb08a'],tech:['技术练习','#2f6fd0'],tran:['跑中迁移','#d64534'],str:['力量','#a3263a'],plyo:['跳跃','#e8a23a']};
const TD={act:'课前 5 分钟：松开紧的地方、唤醒要用的肌肉，为技术练习做准备。',tech:'动作分解练习，每个 2–3 × 20 米，走回恢复。质量优先，一变形就停。',tran:'把技术带进正常跑步：加速跑、节拍器、坡道、疲劳下的保持。只给一句外部口令。',str:'撑住姿势的力量基础。每周 2 次，先动作合格再加重。',plyo:'提高下肢刚度和蹬伸能力。从低量开始，以着地质量为准。'};
const GR={A:['A 组 · 坐着跑','#d64534'],B:['B 组 · 着地与步频','#e07a2e'],C:['C 组 · 上肢与躯干','#2f6fd0'],D:['D 组 · 下肢力线','#2f8f9d'],E:['E 模块 · 弯道与冲刺','#6b3fa0']};
const PR={sit:['坐着跑 / 重心低','A'],push:['后蹬不足','A'],over:['跨步过大','B'],shuffle:['拖地小碎步','B'],bounce:['起伏过大','B'],heavy:['落地沉重','B'],arm:['摆臂横晃','C'],shrug:['耸肩握拳','C'],sway:['躯干侧晃','C'],head:['低头仰头','C'],knee:['膝内扣 / 骨盆侧倾','D'],flick:['小腿外甩 / 折叠差','D'],toe:['外八字','D'],asym:['左右不对称','D'],curve:['弯道技术差','E'],kick:['冲刺动作变形','E']};
const PHN=['1–4 周','5–8 周','9–12 周'];
const CP='教练实践（Mach 练习体系 / 中长跑常用技术练习），证据等级低于下方研究，按学生反应调整。';
const D=[
{id:'hipflex',t:'act',n:'半跪髋屈肌拉伸',p:['sit','push'],ph:[0,1,2],d:'2 × 30 秒/侧',g:'久坐让髋屈肌变紧，蹬离时大腿到不了身体后方。先松开前侧，后面的髋伸练习才做得出来。',h:['后腿膝跪地，前腿屈膝 90°','先夹紧后侧臀部，再让骨盆往回卷（尾骨往下）','感觉后腿大腿前侧被拉开即可，腰不往前顶','同侧手臂上举可加强'],pr:'进阶：后脚放在凳上（沙发拉伸）。',e:'塌腰往前推，拉到的是腰不是髋。',c:'“尾巴往下卷”',s:'Folland 等 2017：髋、膝角度与跑动能耗相关；拉伸本身为教练实践。'},
{id:'bridge',t:'str',n:'臀桥 → 单腿臀桥',p:['sit','push','knee','asym'],ph:[0,1],d:'3 × 10–12（单腿 3 × 10/侧）',g:'髋伸力量，让蹬伸时“推得远”，支撑期髋不往下掉。',h:['仰卧屈膝，脚跟发力把髋推起','顶端停 2 秒，膝、髋、肩成一线','单腿时骨盆保持水平，不向一侧掉','腘绳肌抽筋：脚离臀部近一点'],pr:'退阶：双腿；进阶：单腿 → 肩垫凳 → 负重髋推。',e:'用腰顶起来，肋骨外翻。',c:'“把髋顶向天花板”',s:'力量训练荟萃分析（Blagrove 2018；Balsalobre-Fernández 2016）；Willy 与 Davis 2011。'},
{id:'calf',t:'str',n:'提踵（直膝 / 屈膝 / 单腿）',p:['sit','bounce','heavy','over'],ph:[0,1,2],d:'3 × 12–15；单腿 3 × 12/侧；第三阶段负重 3 × 10/侧',g:'小腿三头肌的离心力量和刚度，让触地后“不沉下去”，着地更轻更快。',h:['台阶上做，脚跟下放到最低','上起 1 秒，慢放 3 秒','直膝练腓肠肌，屈膝约 30° 练比目鱼肌','单腿时扶墙保持平衡'],pr:'双腿 → 单腿 → 手持哑铃单腿。',e:'弹着做、幅度不全。',c:'“慢慢放下去”',s:'Folland 2017：支撑期最小膝角与能耗相关；力量荟萃分析。'},
{id:'deadbug',t:'str',n:'死虫',p:['sit','sway','arm'],ph:[0,1],d:'3 × 8/侧',g:'躯干前侧的抗伸展能力，防止跑步时后坐、腰塌，也减少上体晃动。',h:['仰卧，手臂上举，髋膝 90°','对侧手脚同时慢慢伸远','腰始终贴地，呼气时伸出','动作慢，每次 3–4 秒'],pr:'进阶：手持轻哑铃或脚踝挂弹力带。',e:'腰离地、憋气。',c:'“腰贴住地面”',s:CP},
{id:'sideplank',t:'str',n:'侧桥',p:['sway','knee','arm','sit'],ph:[0,1,2],d:'3 × 20–40 秒/侧',g:'侧向稳定，减少单脚支撑时骨盆下沉和上体左右晃。',h:['肘在肩正下方，身体成一直线','上侧髋往上顶，不往后坐','从屈膝版本开始'],pr:'屈膝 → 直腿 → 上侧腿抬起。',e:'髋往下掉或屁股后坐。',c:'“身体是一块板”',s:CP},
{id:'pallof',t:'str',n:'Pallof 抗旋推',p:['arm','sway','knee'],ph:[1,2],d:'3 × 10/侧',g:'抗旋转。摆臂本来就是在抵消下肢摆动带来的躯干旋转，躯干扛不住，手臂就会横着甩。',h:['弹力带固定在胸高的侧面','双手握带贴胸，向正前方推直','推出时肩和骨盆都不转','停 2 秒收回'],pr:'加阻力；改单膝跪姿或分腿站姿。',e:'推出时身体跟着转向弹力带。',c:'“胸口始终朝前”',s:'Arellano 与 Kram 2014：摆臂减少躯干旋转；练习本身为教练实践。'},
{id:'goblet',t:'str',n:'高脚杯深蹲',p:['sit','push'],ph:[0],d:'3 × 10',g:'下肢基础力量和深蹲模式，为后面的分腿蹲和硬拉打底。',h:['哑铃或壶铃抱在胸前','膝对脚尖方向下蹲','脚跟不离地，背挺直'],pr:'加重；改分腿蹲。',e:'膝内扣、脚跟离地。',c:'“膝盖往外推”',s:'力量荟萃分析（Blagrove 2018）。'},
{id:'bss',t:'str',n:'保加利亚分腿蹲',p:['sit','push','knee','asym'],ph:[1,2],d:'3 × 8/侧；第三阶段 3 × 4–6/侧（大负荷）',g:'单腿力量与稳定，是跑步专项性很强的力量动作。',h:['后脚背放在凳上，前脚距凳约一大步','垂直下蹲，前膝对第二脚趾','躯干略前倾','先做弱侧'],pr:'自重 → 哑铃 → 杠铃。大负荷仅限动作合格的高中及以上。',e:'前膝内扣、骨盆歪。',c:'“膝盖对准脚尖”',s:'Eihara 2022：大负荷对跑步经济性效果更好；Llanos-Lagos 2024。'},
{id:'trapdl',t:'str',n:'六角杠硬拉',p:['sit','push'],ph:[1,2],d:'3 × 8（中等）；第三阶段 3 × 4–6（大负荷）',g:'髋伸主导的整体力量。荟萃分析显示，接近最大负荷的力量训练改善跑步经济性的效果最好。',h:['站在杠中间，屈髋屈膝握把','背平，胸挺起，脚推地站起','站直时夹臀，不后仰'],pr:'从轻负荷练动作；大负荷仅限高中及以上、动作合格者。',e:'弓背拉、站直后仰。',c:'“把地面推开”',s:'Eihara 2022；Llanos-Lagos 2024；Balsalobre-Fernández 2016。'},
{id:'sldl',t:'str',n:'单腿硬拉',p:['knee','asym','push'],ph:[0,1,2],d:'3 × 8/侧',g:'单腿髋稳定与腘绳肌、臀肌力量，改善支撑期骨盆下沉和膝内扣。',h:['支撑腿微屈，身体像跷跷板前倾','后腿和躯干成一直线','骨盆保持水平，不向外翻','先做弱侧'],pr:'徒手 → 对侧手持哑铃 → 加重。',e:'骨盆外翻、支撑膝内扣。',c:'“髋对着地面，不翻开”',s:CP},
{id:'suitcase',t:'str',n:'单侧提壶铃行走',p:['sway','arm'],ph:[0,1,2],d:'3 × 20–30 米/侧',g:'抗侧屈，让上体在单脚支撑时不往一边歪。',h:['一侧手提壶铃或哑铃','正常步速行走，身体不向负重侧倾','肩保持水平'],pr:'加重或加距离。',e:'身体歪向负重侧、耸肩。',c:'“两边肩膀一样高”',s:CP},
{id:'bandrow',t:'str',n:'弹力带划船',p:['shrug','arm','head'],ph:[1],d:'3 × 12',g:'肩胛后缩、下沉，改善含胸耸肩的上体姿态。',h:['弹力带固定在胸前高度','拉向肋骨，肩胛向后向下夹','颈部放松，不耸肩'],pr:'加阻力；改单臂。',e:'耸肩拉、身体后仰借力。',c:'“肩胛往后口袋里放”',s:CP},
{id:'sidelying',t:'str',n:'侧卧抬腿',p:['knee'],ph:[0,1],d:'2–3 × 15/侧',g:'髋外展肌（臀中肌）力量，支撑期骨盆不往下掉。',h:['侧卧，上腿伸直略向后','脚跟领先、脚尖略朝下抬起','慢放，不靠甩'],pr:'脚踝挂弹力带。',e:'腿往前抬变成用髋屈肌。',c:'“脚跟往后上方推”',s:'Willy 与 Davis 2011：单练髋力量不改跑姿，须配跑中练习。'},
{id:'monster',t:'act',n:'弹力带侧向走',p:['knee'],ph:[0,1,2],d:'2 × 10 步/方向',g:'课前唤醒臀中肌，让后面的技术练习里髋“有感觉”。',h:['弹力带套在膝上或踝上','半蹲，脚尖朝前，侧向迈步','膝不内扣，上体不晃'],pr:'弹力带下移到踝，或加阻力。',e:'站直走、脚并拢。',c:'“膝盖往外撑”',s:CP},
{id:'slsquat',t:'tech',n:'镜前单腿蹲',p:['knee','asym'],ph:[0,1,2],d:'3 × 6–8/侧，慢速',g:'在镜子反馈下练单腿支撑时膝、骨盆的位置，是 Willy 与 Davis 试验中唯一被改善的动作模式。',h:['面对镜子单腿站，另一腿抬起','慢蹲到约 60°，膝对第二脚趾','骨盆保持水平','先弱侧'],pr:'加深度 → 手持哑铃 → 下台阶单腿蹲。',e:'膝往里倒、对侧髋往下掉。',c:'“膝盖对准第二个脚趾”',s:'Willy 与 Davis 2011。'},
{id:'mirrorarm',t:'tech',n:'镜前原地摆臂',p:['arm','shrug'],ph:[0,1],d:'3 × 20 秒，快慢交替',g:'建立以肩为轴前后摆的本体感觉。摆臂本身有用，问题在手越过中线、肩跟着扭。',h:['面对镜子站立或坐姿','手从裤缝摆到胸口，不越过胸骨中线','后摆肘到躯干后方','手半握，肩下沉'],pr:'坐姿 → 站姿 → 弓步姿 → 加快频率。',e:'以肘为轴横甩小臂。',c:'“手在裤缝和胸口之间走直线”',s:'Arellano 与 Kram 2014；Yegian 2019；练习为教练实践。'},
{id:'slarm',t:'tech',n:'单腿站立摆臂',p:['arm','sway','knee'],ph:[0,1],d:'2 × 20 秒/侧',g:'把摆臂和单腿支撑结合，练骨盆稳定下的上肢动作。上下肢是联动的，锁住手臂会改变下肢力学。',h:['单腿站，支撑腿微屈','按跑步节奏前后摆臂','髋和骨盆不动'],pr:'闭眼；站在软垫上。',e:'摆臂时骨盆跟着转。',c:'“髋不动，手在动”',s:'Agresta 等 2018：限制一侧手臂会增加膝、髋冠状面角度。'},
{id:'shake',t:'act',n:'肩部抖动放松',p:['shrug'],ph:[0,1,2],d:'20 秒，跑前和跑中各一次',g:'让肩颈先松下来。',h:['双臂自然垂下，快速抖动手和肩','耸肩到最高再一口气放下，重复 3 次','轻松跑中每 2 分钟呼气沉肩一次'],pr:'—',e:'—',c:'“呼气，肩掉下去”',s:CP},
{id:'wall',t:'tech',n:'靠墙前倾换腿',p:['sit'],ph:[0,1],d:'3 × 6 次快换',g:'体会从踝开始的整体前倾和“髋在高位”，与坐着跑的后坐相反。',h:['双手扶墙，身体从踝到头一条线前倾约 45°','一腿抬到大腿水平','听口令快速换腿，脚落在髋下方','髋不往后坐'],pr:'单次换 → 连续 2 次 → 连续 3 次。',e:'弯腰屁股撅起来。',c:'“像一块板子靠在墙上”',s:CP},
{id:'amarch',t:'tech',n:'A 式行进',p:['sit','shuffle','over'],ph:[0],d:'2–3 × 20 米',g:'慢速建立“髋高位、脚向下踩在身下”的动作模式。',h:['大腿带到水平附近，踝背屈','支撑腿脚跟离地，身体高','脚向下踩在髋下方，不往前伸','对侧手配合前后摆'],pr:'行进 → A 式跳 → A 式跑。',e:'后仰、支撑腿弯。',c:'“踩在身体下面”',s:'Gerard Mach 的 A 系列练习；中长跑使用时重点放在着地位置而不是抬膝高度。'},
{id:'askip',t:'tech',n:'A 式跳',p:['sit','over','shuffle','arm'],ph:[1,2],d:'2–3 × 20 米',g:'在弹跳节奏里练积极下压着地和髋高位。',h:['在 A 式行进基础上加入小跳','支撑腿积极向下向后“扒地”','触地短而轻','摆臂前后走直线'],pr:'加快频率 → A 式跑。',e:'追求抬膝高度、身体后仰。',c:'“脚向下踩，不往前够”',s:'Mach 练习（Speed Endurance；SimpliFaster）。'},
{id:'highknee',t:'tech',n:'高抬腿跑',p:['sit','shuffle'],ph:[1],d:'2 × 20 米',g:'快速节奏下保持髋高、身体直。',h:['步幅小、频率快','身体不后仰','落地在前脚掌，膝微屈'],pr:'原地 → 行进 → 转加速跑。',e:'身体后坐。',c:'“跑在高处”',s:CP},
{id:'straightleg',t:'tech',n:'直腿跑',p:['push','sit'],ph:[1,2],d:'2 × 20 米',g:'强调髋伸和刚性着地：腿几乎不弯，靠髋往后扒。',h:['膝几乎伸直，脚在身下着地','着地后向后扒','身体高，不后仰'],pr:'加快速度。',e:'着地在身前，腘绳肌被拉伤风险高。腘绳肌不适立即停。',c:'“往后扒地”',s:CP},
{id:'smallstep',t:'tech',n:'小步跑',p:['heavy','over','bounce','sit'],ph:[0,1],d:'2–3 × 20 米',g:'以踝为主的快速触地，练轻、快的着地。',h:['膝微屈，步幅很小','前脚掌快速点地','身体略前倾，顺势前移'],pr:'加快频率 → 接加速跑。',e:'坐着做、脚跟着地。',c:'“地面是烫的”',s:CP},
{id:'pogo',t:'plyo',n:'踝跳（Pogo）',p:['heavy','sit','bounce'],ph:[0,1,2],d:'3 × 15–20 次',g:'下肢刚度和最短触地时间。触地时“撑得住”，人就不沉下去。',h:['双脚原地连续小跳','膝几乎不弯，靠踝弹','触地尽量短，声音轻'],pr:'双脚 → 前进 → 单脚。',e:'屈膝缓冲变成深蹲跳。',c:'“像弹簧一样”',s:'增强式训练荟萃分析（Llanos-Lagos 2024）。'},
{id:'wheel',t:'tech',n:'车轮跑（单腿划圈）',p:['flick'],ph:[1,2],d:'2 × 20 米/侧',g:'练后摆腿的折叠和向前带膝，纠正小腿外甩。',h:['一侧腿连续做“抬膝—前伸—下扒—折叠”的圆周动作','另一侧正常小跳前进','脚跟贴着臀部下方往前带'],pr:'单侧 → 交替。',e:'小腿向外画弧。',c:'“脚跟擦着屁股往前带”',s:CP},
{id:'wallcycle',t:'tech',n:'靠墙单腿划圈',p:['flick'],ph:[0],d:'2 × 10/侧',g:'在固定姿势下慢速体会后摆腿的正确轨迹。',h:['单手扶墙，外侧腿做跑步的圆周动作','脚跟往臀部收，膝向前带','轨迹在矢状面内，不往外甩'],pr:'加快 → 车轮跑。',e:'支撑腿弯、身体晃。',c:'“轨迹是一个竖着的圆”',s:CP},
{id:'buttkick',t:'tech',n:'踢臀跑',p:['flick'],ph:[1],d:'2 × 20 米',g:'快速折叠小腿，缩短摆动半径。',h:['脚跟踢向臀部正下方','膝不要过分往前冲，也不往外翻','快频小步'],pr:'加快频率。',e:'脚跟往外侧踢。',c:'“脚跟找屁股”',s:CP},
{id:'carry',t:'tran',n:'持轻物跑',p:['shrug','arm'],ph:[0,1],d:'2 × 60–80 米',g:'让手放松：手里拿着东西，就不会握拳，肩也跟着松。',h:['每只手捏一张纸或一小截短棍','不攥紧也不掉落','保持正常摆臂方向'],pr:'由慢跑到加速跑。',e:'攥紧不放。',c:'“手里捏着薯片，别捏碎”',s:CP},
{id:'strides',t:'tran',n:'加速跑（带一个口令）',p:['sit','push','over','arm','knee','shrug','bounce'],ph:[0,1,2],d:'4–6 × 80–100 米，走回',g:'把技术练习里的动作带到正常速度，是“迁移”的核心环节。最后一条拍视频当场看。',h:['前 30 米逐渐加速，中间最快，最后 20 米放松','跑前只说一个口令，跑中不再讲','第三阶段逐条加到 1500 米比赛配速'],pr:'4 → 6 条；从轻松跑速度到比赛配速。',e:'一次给好几个口令；跑成冲刺。',c:'按学生的问题选一个外部口令',s:'Schücker 2009、2019；Hill 2017：外部注意焦点下跑步经济性更好。'},
{id:'metronome',t:'tran',n:'节拍器跑',p:['over','bounce'],ph:[0,1,2],d:'轻松跑中 2 × 5–8 分钟',g:'把步频提高 5%–10%。步频提高后，膝关节吸收能量、峰值屈膝角、重心起伏和制动冲量都下降。',h:['先数出学生轻松跑 10 秒步数 × 6 = 自然步频','节拍器设为 +5%，戴耳机跟着跑','适应 2–3 周后可到 +10%','第三阶段去掉节拍器，每 5 分钟自数一次 10 秒步数'],pr:'+5% → +10% → 去掉节拍器自查。',e:'追求统一的 180 步/分；步频上去了速度掉了。',c:'“跟上节拍”',s:'Heiderscheit 等 2011；Doyle 等 2022。'},
{id:'markers',t:'tran',n:'标志碟间距跑',p:['over','shuffle'],ph:[1,2],d:'4 × 40 米；第三阶段 3 × 60 米',g:'用场地约束步长，不用学生去“想”脚放在哪。',h:['在跑道上按步长摆一排标志碟','跨步过大的学生：碟距比自然步长短 10–15 厘米','拖地的学生：碟距比自然步长长 10–15 厘米','眼睛看前方，不盯着碟'],pr:'第三阶段逐条加速到比赛配速。',e:'低头看碟；跳过碟。',c:'“落在碟和碟之间”',s:CP},
{id:'smalltoacc',t:'tran',n:'小步跑转加速跑',p:['over'],ph:[1],d:'3 × (20 米小步跑 + 40 米加速跑)',g:'把小步跑的快频、身下着地，直接延续到正常跑步。',h:['先做 20 米小步跑','不停顿，逐渐放大步幅转为加速跑','保持着地在身下的感觉'],pr:'加速段延长到 60 米。',e:'转加速时一下子大步往前够。',c:'“频率不掉”',s:CP},
{id:'line',t:'tran',n:'沿跑道白线跑',p:['flick','toe','knee'],ph:[0,1],d:'2–4 × 60 米',g:'用线做外部参照，纠正脚的落点和小腿轨迹。',h:['以跑道分道线为中线','双脚落在线两侧，不踩线也不交叉','脚尖朝前'],pr:'慢跑 → 加速跑。',e:'低头盯线。',c:'“脚尖朝前，沿着线走”',s:CP},
{id:'lookrun',t:'tran',n:'目视标志物跑',p:['head','sit'],ph:[1],d:'2–4 × 100 米',g:'纠正低头或仰头：头的位置定了，躯干也跟着摆正。',h:['跑道上每 30 米放一个标志物','眼睛一直看下一个标志物','下巴不前探'],pr:'加速。',e:'—',c:'“看着前面的标志”',s:CP},
{id:'barefoot',t:'tran',n:'草地赤脚加速跑',p:['heavy','over'],ph:[0],d:'4 × 60 米',g:'赤脚时人会自然减小步幅、着地更轻，用来体会轻着地。',h:['只在平整、干净、确认无杂物的草地上做','速度适中，不冲刺','量要小，逐渐增加'],pr:'—',e:'在硬地上做；一次量太大导致小腿酸痛。',c:'“落地声音要轻”',s:CP},
{id:'hill',t:'tran',n:'上坡跑',p:['sit','push','shuffle','arm'],ph:[2],d:'6–8 × 8–10 秒，走回',g:'坡道会自动逼出前倾、髋伸和抬膝，是纠正坐着跑最好用的迁移手段之一。',h:['坡度约 4%–8%','全力的 85%–90%，不冲刺','摆臂幅度随坡度加大，但仍前后走直线','走回完全恢复'],pr:'6 → 8 次；延长到 15 秒。',e:'弯腰低头、步子拖地。',c:'“把坡往身后推”',s:CP},
{id:'resisted',t:'tran',n:'阻力跑（弹力带 / 阻力伞）',p:['push'],ph:[1,2],d:'4 × 20 米',g:'增加蹬伸需求，练“推到底再收腿”。',h:['同伴用弹力带在腰后施加适度阻力','身体整体前倾','每步推到髋完全伸展'],pr:'阻力过大会改变跑姿，以能保持动作为准。',e:'阻力太大，变成弓腰拉车。',c:'“推远一点再收”',s:CP},
{id:'bound',t:'plyo',n:'跨步跳（后蹬跑）',p:['push'],ph:[2],d:'3 × 30 米',g:'蹬伸力量和腾空，强化后蹬“推到底”。',h:['每步用力向前上方蹬出','腾空时前腿大腿抬平','着地在身下，立即再次蹬出','配合大幅摆臂'],pr:'加距离 → 单腿跳。小学不做。',e:'着地在身前刹车；量太大。',c:'“推远，飞远”',s:'增强式训练荟萃分析（Eihara 2022；Llanos-Lagos 2024）。'},
{id:'hop',t:'plyo',n:'单脚跳',p:['push','asym','knee'],ph:[1,2],d:'2 × 10 次/侧 → 2 × 15 米/侧',g:'单腿蹬伸力量和着地稳定，同时暴露左右差异。',h:['原地单脚连续跳 → 单脚向前跳','着地时膝对脚尖，骨盆水平','先做弱侧，弱侧多 1 组'],pr:'原地 → 行进 → 距离加长。',e:'膝内扣着地。',c:'“膝盖对准脚尖”',s:CP},
{id:'hoplanding',t:'plyo',n:'单脚跳落地稳定',p:['knee','asym'],ph:[1],d:'3 × 6/侧，落地停 2 秒',g:'练落地瞬间的膝、髋控制，是连续单脚跳之前的必要一步。',h:['单脚向前跳一小步','落地屈膝缓冲后定住 2 秒','膝不内扣，骨盆不歪'],pr:'向前 → 侧向 → 斜向。',e:'落地晃、膝往里倒。',c:'“落地像钉子一样钉住”',s:CP},
{id:'hurdlehops',t:'plyo',n:'低栏架连跳',p:['push','heavy'],ph:[2],d:'3 × 6 个栏',g:'快速、有弹性的连续蹬伸。',h:['栏高 15–30 厘米，间距约 1 米','双脚连续跳过，触地短','着地安静'],pr:'加栏高或改单脚。小学不做。',e:'每跳之间停顿。',c:'“地面是烫的”',s:'增强式训练荟萃分析。'},
{id:'rope',t:'plyo',n:'跳绳',p:['heavy','bounce','shuffle'],ph:[0],d:'3 × 30 秒',g:'低负荷的快速触地入门练习，适合所有学段。',h:['低高度、快频率','前脚掌着地，膝微屈','身体直'],pr:'双脚 → 交替 → 单脚。',e:'跳太高。',c:'“轻、快”',s:CP},
{id:'curve',t:'tran',n:'弯道加速跑 / 比赛配速弯道跑',p:['curve'],ph:[1,2],d:'5–8 周：4 × 100 米弯道；9–12 周：3 × 200 米比赛配速，覆盖整个弯道',g:'弯道上身体不内倾就会被甩向外道，多跑距离。',h:['身体整体向内倾，从踝开始倾，不是只歪上身','右臂摆幅略大、略向内，左臂摆幅略小','右脚落地略内扣，左脚用前脚掌外侧'],pr:'加速跑 → 比赛配速。',e:'只歪头或只歪肩。',c:'“往圆心靠”',s:'田径教材常规弯道跑技术要点（教练实践）。'},
{id:'fatigue',t:'tran',n:'疲劳状态加速跑',p:['kick','sit','arm','knee'],ph:[2],d:'间歇课后 3 × 80 米',g:'很多学生平时动作没问题，最后一圈才“坐下去”、手乱摆。这一项专门练疲劳下保持姿势。',h:['接在间歇课最后一组之后','速度约 1500 米配速，不冲刺','只给一个口令，拍最后一条视频'],pr:'3 → 4 条。',e:'冲刺到动作全变形。',c:'“手往前后摆，身体往前倒”',s:CP},
{id:'lastcue',t:'tran',n:'变速跑最后 100 米口令',p:['kick'],ph:[2],d:'变速跑或间歇的最后 100 米',g:'在比赛最像的时刻提醒，把技术和冲刺连在一起。',h:['教练站在最后 100 米处','学生经过时喊一个口令','只喊外部口令'],pr:'—',e:'喊太多、喊身体部位。',c:'“推、摆、往前倒”',s:CP}
];

export const count = D.length

export function mount(root) {
  root.innerHTML = `<nav aria-label="本页内容"><div class="in">
 <button class="on" data-t="lib">动作库</button>
 <button data-t="plan">分组课表</button>
 <button data-t="diag">诊断与验收</button>
 <button data-t="src">依据与来源</button>
</div></nav>

<section id="lib">
 <details class="assistant">
  <summary><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7a4 4 0 1 1 8 0 4 4 0 1 1-8 0M4 21v-2a8 5 0 0 1 16 0v2Z"/></svg><strong>问题配课</strong><span id="preview"></span><span class="expand"></span><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></summary>
 <div class="calc">
  <div>
   <h3>选出问题，查看分组与本阶段课表</h3>
   <div id="pick"></div>
   <label>阶段 <select id="phase"><option value="0">第 1–4 周 打底子</option><option value="1">第 5–8 周 建动作、迁移</option><option value="2">第 9–12 周 提速度、抗疲劳</option></select></label>
   <label>学段 <select id="age"><option value="p">小学</option><option value="j">初中</option><option value="s" selected>高中</option><option value="u">大学 / 专项队</option></select></label>
  </div>
  <div id="out" class="out"></div>
 </div>
 </details>
 <div class="search">
  <label><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 16l5 5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0"/></svg><input type="search" class="q" id="q" aria-label="搜索练习" placeholder="搜练习或摆臂"></label>
  <button id="filter" aria-controls="filters" aria-expanded="false"><svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0"/></svg>筛选<span id="count"></span></button>
 </div>
 <div id="filters" hidden>
  <div class="tools"><span class="lbl">类别</span><span id="cats"></span></div>
  <div class="tools"><span class="lbl">问题组</span><span id="grs"></span></div>
  <div class="tools"><span class="lbl">阶段</span><span id="phs"></span></div>
 </div>
 <div class="results">
  <h2 id="matches" role="status"></h2>
  <button id="reset" hidden>清除筛选</button>
  <button id="guide" aria-expanded="false" aria-controls="key">阶段与分组说明 <svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>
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
   <div><b>先力量，后动作</b>坐着跑和摆臂横晃多数同源：髋伸肌、小腿和躯干抗旋转能力不足，支撑期撑不住，骨盆下沉扭转，上肢只好横向代偿。</div>
   <div><b>力量要配专门练习</b>只练 6 周髋部力量，力量涨了，跑步动作却没变（Willy 与 Davis 2011）。所以每节课都按“激活 → 技术 → 跑中迁移 → 力量”的顺序走。</div>
   <div><b>一次只改一个点</b>每个学生最多挑 2 个主要问题，连续两次视频达标再换下一个。</div>
   <div><b>跑的时候用外部口令</b>盯着自己的动作跑，耗氧和上下起伏都会变大；技术练习时可以讲身体细节，加速跑和正课只给一句外部口令。</div>
   <div><b>步频只加 5%–10%</b>在学生自己的自然步频上加，不追求统一的 180 步/分。步频提高后，膝关节负荷、重心起伏和制动都会下降。</div>
   <div><b>预期要实际</b>技术改动短期内不一定马上提高成绩，但能降低着地负荷；成绩收益主要来自 8–12 周以上的力量训练和长期技术稳定。</div>
  </div>
 </div>

 <div class="sec">
  <h2>一周三次课怎么放</h2>
  <p>全体共用热身和跑步主课，只有“技术 + 迁移 + 力量”部分按组进行。以周三为间歇课、其余为轻松跑日为例：</p>
  <div class="bar"><span style="flex:3;background:#d64534">周二 课 A · 技术 + 迁移 30 min</span><span style="flex:1.2;background:#e07a2e">周三 课 B 10 min</span><span style="flex:2.5;background:#2f8f9d">周四 / 周六 课 C · 力量 + 跳跃 25 min</span></div>
  <p class="note">学生同时有两个问题时，以 A 组或 D 组为主，另一个问题的技术练习放进课 B。第 4、8、12 周的课 A 改为测评课。单侧练习一律从弱侧开始，弱侧多做 1 组。比赛前 7–10 天不引入新动作、不加力量负荷。</p>
 </div>
 <div id="gtables"></div>

 <div class="sec">
  <h2>口令：少用内部的，多用外部的</h2>
  <div class="scroll"><table class="stack">
   <thead><tr><th>问题</th><th>少用（内部口令）</th><th>多用（外部口令）</th></tr></thead>
   <tbody>
   <tr><td>坐着跑、下沉</td><td>“伸髋”“膝别弯”</td><td>“头顶有根绳子往上提”“跑在高处”“把跑道往身后推”</td></tr>
   <tr><td>着地前伸、制动</td><td>“脚落在身体下面”</td><td>“像踩在烫的地面上，一碰就走”“落地声音要轻”“跟上节拍器”</td></tr>
   <tr><td>躯干后坐或弓腰</td><td>“收腹”“挺胸”</td><td>“看前面 30 米的标志”“整个人像一块板子往前倒”</td></tr>
   <tr><td>摆臂横晃</td><td>“以肩为轴”“肘角 90°”</td><td>“手在裤缝和胸口之间走直线”“肘子往后撞身后的墙”</td></tr>
   <tr><td>耸肩、握拳</td><td>“肩放松”</td><td>“手里捏着薯片，别捏碎”“耳朵和肩膀拉开距离”</td></tr>
   <tr><td>膝内扣</td><td>“臀中肌发力”</td><td>“膝盖对准第二个脚趾”“髋别掉”</td></tr>
   </tbody>
  </table></div>
  <p class="note">反馈逐步减少：第一阶段几乎每条都提醒，第二阶段隔条提醒，第三阶段只在姿势明显变形时提醒。每次课最后一条加速跑拍慢动作，先让学生自己说出一个问题。</p>
 </div>

 <div class="sec">
  <h2>分学段调整</h2>
  <div class="scroll"><table class="stack">
   <thead><tr><th>学段</th><th>技术练习</th><th>力量与跳跃</th><th>注意</th></tr></thead>
   <tbody>
   <tr><td>小学</td><td>游戏化：“踩烫地面”“镜子摆臂”“小火车高抬腿”；每次只练一个点</td><td>自重为主：臀桥、提踵、动物爬、跳绳、跳房子</td><td>不做负重最大力量；不刻意改步频，用节奏游戏代替节拍器</td></tr>
   <tr><td>初中</td><td>完整动作库，加速跑迁移</td><td>自重 → 轻负荷（药球、壶铃、弹力带）；跳跃每课 50–80 次触地</td><td>生长高峰期留意膝前、足跟疼痛，减少跳跃量</td></tr>
   <tr><td>高中</td><td>完整方案</td><td>第三阶段可上中到大负荷，前提是动作合格</td><td>力量课与高强度跑课错开</td></tr>
   <tr><td>大学 / 专项队</td><td>完整方案，可加动捕或测力台量化</td><td>可用接近最大负荷（≥80%–90% 1RM），叠加跳跃</td><td>按比赛周期安排，赛前减量</td></tr>
   </tbody>
  </table></div>
  <p class="note">青少年力量训练在有人指导、技术优先的前提下是安全的（2014 年青少年抗阻训练国际共识）。要调整的是负荷和形式，不是练不练。</p>
 </div>
</section>

<section id="diag" hidden>
 <div class="sec">
  <h2>先拍视频，再分组</h2>
  <div class="kp">
   <div><b>什么时候拍</b>第 0、4、8、12 周各拍一次：同一场地、同一机位、同一速度，前后才能比。</div>
   <div><b>机位</b>手机 240 fps 慢动作，三脚架固定，高度与髋齐平；侧面机位距跑道中线约 5 米，正面或后面机位在直道延长线上。</div>
   <div><b>标记</b>在肩峰、大转子、膝外侧、外踝贴黑色胶带，方便画角度。</div>
   <div><b>速度</b>一条轻松跑配速、一条 800/1500 米比赛配速；间歇课最后一组后再补一条，看疲劳下姿态掉多少。</div>
   <div><b>分析</b>Mac 可用免费的 Tracker（Open Source Physics）逐帧量角度，Windows 可用 Kinovea；有实验室条件时用动捕 + Visual3D。</div>
   <div><b>打分</b>没有适合所有学生的统一常模，以每个人自己的基线为准；班级筛查时按“明显问题 / 基本正确 / 正确”三级打分。</div>
  </div>
 </div>
 <div class="sec">
  <h2>视频里量什么</h2>
  <div class="scroll"><table class="stack">
   <thead><tr><th>视角</th><th>指标</th><th>怎么量</th><th>改善方向</th><th>对应问题组</th></tr></thead>
   <tbody>
   <tr><td>侧面</td><td>支撑期最小膝角</td><td>支撑期大腿与小腿夹角的最小值</td><td>变大（撑得住）</td><td>A</td></tr>
   <tr><td>侧面</td><td>髋部垂直起伏</td><td>大转子一步内最高与最低点之差 ÷ 身高</td><td>不增加或略减</td><td>A、B</td></tr>
   <tr><td>侧面</td><td>触地小腿角</td><td>触地帧小腿与垂线的夹角</td><td>更接近垂直</td><td>B</td></tr>
   <tr><td>侧面</td><td>离地髋伸角</td><td>离地帧大腿与躯干延长线的夹角</td><td>大腿更靠后</td><td>A</td></tr>
   <tr><td>侧面</td><td>躯干前倾角</td><td>肩峰—大转子连线与垂线夹角</td><td>稳定，不后坐不弓腰</td><td>A、C</td></tr>
   <tr><td>侧面</td><td>步频</td><td>10 秒内步数 × 6</td><td>比基线高 5%–10%</td><td>B</td></tr>
   <tr><td>正面</td><td>手跨中线</td><td>前摆最内侧时手腕是否越过胸骨中线</td><td>不越过</td><td>C</td></tr>
   <tr><td>正面 / 后面</td><td>膝与骨盆</td><td>支撑腿膝是否内倒、对侧骨盆是否下沉</td><td>减小</td><td>D</td></tr>
   <tr><td>后面</td><td>小腿轨迹</td><td>后摆腿小腿是否向外画弧</td><td>走直线</td><td>D</td></tr>
   </tbody>
  </table></div>
  <p class="note">依据：Folland 等（2017）测了 97 名耐力跑者，支撑期骨盆垂直振幅、最小膝角和骨盆最低水平速度合起来解释了跑动能耗差异的 39%。但单个生物力学变量只能解释个体间跑步经济性差异的 4%–12%（Van Hooren 等 2024），所以目标是去掉明显的低效动作，不是让所有人跑成一个样。</p>
 </div>
 <div class="sec">
  <h2>第 12 周验收</h2>
  <p>和第 0 周同速度、同机位的视频对比：所选问题对应的指标全部改善，且疲劳后不明显退回，即达标。成绩只作参考。</p>
  <div class="scroll"><table class="stack">
   <thead><tr><th>类别</th><th>验收项</th><th>达标</th></tr></thead>
   <tbody>
   <tr><td>A 坐着跑</td><td>最小膝角、髋部起伏、离地髋伸角、躯干前倾</td><td>膝角变大；起伏不大于基线；大腿更靠后；无后坐或弓腰</td></tr>
   <tr><td>B 着地</td><td>触地小腿角、步频、着地声音</td><td>小腿更接近垂直；步频保持在基线 +5% 以上；着地变轻</td></tr>
   <tr><td>C 上肢</td><td>比赛配速下手跨中线、肩部扭转</td><td>手腕不越过胸骨中线；正面看无明显扭转和侧倾</td></tr>
   <tr><td>D 力线</td><td>膝内倒、骨盆下沉、小腿外甩</td><td>三项均减小；左右差异缩小</td></tr>
   <tr><td>疲劳保持</td><td>间歇课最后一组后的视频</td><td>以上各项退回幅度小于基线时</td></tr>
   <tr><td>力量</td><td>单腿提踵次数、单腿臀桥次数、侧桥时间</td><td>均高于基线，左右差异缩小</td></tr>
   <tr><td>成绩（参考）</td><td>800 / 1000 / 1500 米计时</td><td>记录变化即可</td></tr>
   </tbody>
  </table></div>
 </div>
</section>

<section id="src" hidden>
 <div class="sec">
  <h2>研究文献（检索自 PubMed）</h2>
  <ol class="src">
   <li>Folland J.P. 等 (2017). Running technique is an important component of running economy and performance. <i>Med Sci Sports Exerc</i>. <a href="https://doi.org/10.1249/MSS.0000000000001245" target="_blank">DOI</a> —— 诊断指标</li>
   <li>Heiderscheit B.C. 等 (2011). Effects of step rate manipulation on joint mechanics during running. <i>Med Sci Sports Exerc</i>. <a href="https://doi.org/10.1249/MSS.0b013e3181ebedf4" target="_blank">DOI</a> —— 步频 +5%–10%</li>
   <li>Warrener A. 等 (2021). The effect of trunk flexion angle on lower limb mechanics during running. <i>Hum Mov Sci</i>. <a href="https://doi.org/10.1016/j.humov.2021.102817" target="_blank">DOI</a> —— 躯干前屈的代价</li>
   <li>Van Hooren B. 等 (2024). The relationship between running biomechanics and running economy: a systematic review and meta-analysis. <i>Sports Med</i>. <a href="https://doi.org/10.1007/s40279-024-01997-3" target="_blank">DOI</a></li>
   <li>Moore I.S. (2016). Is there an economical running technique? <i>Sports Med</i>. <a href="https://doi.org/10.1007/s40279-016-0474-4" target="_blank">DOI</a></li>
   <li>Arellano C.J., Kram R. (2014). The metabolic cost of human running: is swinging the arms worth it? <i>J Exp Biol</i>. <a href="https://doi.org/10.1242/jeb.100420" target="_blank">DOI</a> —— 摆臂减少躯干旋转</li>
   <li>Agresta C. 等 (2018). The effect of unilateral arm swing motion on lower extremity running mechanics. <i>Sports Biomech</i>. <a href="https://doi.org/10.1080/14763141.2016.1269186" target="_blank">DOI</a> —— 上下肢联动</li>
   <li>Yegian A.K. 等 (2019). Straight arm walking, bent arm running. <i>J Exp Biol</i>. <a href="https://doi.org/10.1242/jeb.197228" target="_blank">DOI</a> —— 肘角不必死守 90°</li>
   <li>Willy R.W., Davis I.S. (2011). The effect of a hip-strengthening program on mechanics during running and during a single-leg squat. <i>J Orthop Sports Phys Ther</i>. <a href="https://doi.org/10.2519/jospt.2011.3470" target="_blank">DOI</a> —— 力量需配专门练习</li>
   <li>Doyle E. 等 (2022). The effectiveness of gait retraining in distance runners: a systematic review with meta-analysis. <i>J Orthop Sports Phys Ther</i>. <a href="https://doi.org/10.2519/jospt.2022.10585" target="_blank">DOI</a></li>
   <li>Balsalobre-Fernández C. 等 (2016). Effects of strength training on running economy in highly trained runners. <i>J Strength Cond Res</i>. <a href="https://doi.org/10.1519/JSC.0000000000001316" target="_blank">DOI</a> —— 每周 2–3 次、8–12 周</li>
   <li>Blagrove R.C. 等 (2018). Effects of strength training on the physiological determinants of middle- and long-distance running performance. <i>Sports Med</i>. <a href="https://doi.org/10.1007/s40279-017-0835-7" target="_blank">DOI</a></li>
   <li>Llanos-Lagos C. 等 (2024). Effect of strength training programs on running economy at different speeds. <i>Sports Med</i>. <a href="https://doi.org/10.1007/s40279-023-01978-y" target="_blank">DOI</a></li>
   <li>Llanos-Lagos C. 等 (2024). The effect of strength training methods on middle- and long-distance runners' performance. <i>Sports Med</i>. <a href="https://doi.org/10.1007/s40279-024-02018-z" target="_blank">DOI</a></li>
   <li>Eihara Y. 等 (2022). Heavy resistance training versus plyometric training for improving running economy. <i>Sports Med Open</i>. <a href="https://doi.org/10.1186/s40798-022-00511-1" target="_blank">DOI</a></li>
   <li>Schücker L. 等 (2009). The effect of attentional focus on running economy. <i>J Sports Sci</i>. <a href="https://doi.org/10.1080/02640410903150467" target="_blank">DOI</a></li>
   <li>Schücker L. 等 (2019). Thinking about your running movement makes you less efficient. <i>J Sports Sci</i>. <a href="https://doi.org/10.1080/02640414.2018.1522697" target="_blank">DOI</a></li>
   <li>Hill A. 等 (2017). Further evidence for an external focus of attention in running. <i>J Sport Exerc Psychol</i>. <a href="https://doi.org/10.1123/jsep.2016-0272" target="_blank">DOI</a></li>
   <li>Lloyd R.S. 等 (2014). Position statement on youth resistance training: the 2014 International Consensus. <i>Br J Sports Med</i>. <a href="https://doi.org/10.1136/bjsports-2013-092952" target="_blank">DOI</a></li>
  </ol>
  <h2>教练与高水平运动员资料</h2>
  <ol class="src">
   <li>COROS：Jakob Ingebrigtsen 的力量与 drill 安排（每周 4 次力量类课，周一、周三以 drill、灵活性和跳跃为主）. <a href="https://coros.com/stories/more-than-splits/jakob-ingebrigtsen-strength-training" target="_blank">链接</a></li>
   <li>Speed Endurance：Sprint Drills: Gerard Mach Revisited. <a href="https://speedendurance.com/2012/10/19/sprint-drills-gerard-mach-revisited/" target="_blank">链接</a></li>
   <li>Brianmac：Vern Gambetta 谈 Mach 练习. <a href="https://brianmac.co.uk/articles/scni40a4.htm" target="_blank">链接</a></li>
   <li>SimpliFaster：Are Track Sprint Drills Still Worth Doing?（A-skip、A-run 教法）. <a href="https://simplifaster.com/articles/effective-track-sprint-drills/" target="_blank">链接</a></li>
   <li>iRunFar：Hip Hinge: Sustainable Body Position for Efficient Running. <a href="https://irunfar.com/2019/12/hip-hinge-sustainable-body-position-for-efficient-running.html" target="_blank">链接</a></li>
   <li>新浪体育 · 慧跑实验室：王田在不同速度下的跑姿测试. <a href="https://sports.sina.cn/others/2017-11-30/detail-ifyphtze2881607.d.html?vt=4" target="_blank">链接</a></li>
  </ol>
  <p class="note">视频：在世界田联官方 YouTube 频道或 B 站搜索“Ingebrigtsen drills”“Faith Kipyegon 1500m slow motion”“Mach drills A skip”，优先看侧面慢镜头，对照动作卡片逐项看。动作库中标为“教练实践”的练习，证据等级低于步频和力量训练研究，请按学生反应调整。中文文献未检索知网，建议补充检索“中长跑 技术 运动学分析”“跑步经济性 力量训练”“步态再训练”。</p>
 </div>
</section>



<dialog id="mask" aria-labelledby="detailTitle"><div class="modal"><button class="close" id="close" aria-label="关闭">×</button><div id="mtxt"></div></div></dialog>`

  const $=s=>root.querySelector(s);
  const lk=s=>s.replace(/\[\[(\w+)\|([^\]]+)\]\]/g,(m,id,t)=>`<span class="ex" data-id="${id}" tabindex="0">${t}</span>`);
  const GT={
  A:{probs:'坐着跑、重心低、后蹬不足',rows:[
  ['激活：[[hipflex|半跪髋屈肌拉伸]] 2 × 30 秒/侧、[[bridge|臀桥]] 2 × 12。技术：[[wall|靠墙前倾换腿]] 3 × 6、[[amarch|A 式行进]] 3 × 20 米、[[smallstep|小步跑]] 2 × 20 米。迁移：[[strides|加速跑]] 4 × 80 米，口令“头顶有根绳子往上提”','[[amarch|A 式行进]] 2 × 20 米、[[smallstep|小步跑]] 2 × 20 米；口令“跑在高处”','[[bridge|臀桥 → 单腿臀桥]] 3 × 10/侧、[[calf|提踵]] 3 × 15、[[goblet|高脚杯深蹲]] 3 × 10、[[deadbug|死虫]] 3 × 8/侧；[[rope|跳绳]] 3 × 30 秒'],
  ['激活同上。技术：[[askip|A 式跳]] 3 × 20 米、[[highknee|高抬腿跑]] 2 × 20 米、[[straightleg|直腿跑]] 2 × 20 米。迁移：[[strides|加速跑]] 6 × 80 米，口令“把跑道往身后推”；[[metronome|节拍器跑]] +5% 2 × 5 分钟','[[askip|A 式跳]] 2 × 20 米、[[straightleg|直腿跑]] 2 × 20 米；口令“把跑道往身后推”','[[bss|保加利亚分腿蹲]] 3 × 8/侧、[[calf|单腿提踵]] 3 × 12/侧、[[trapdl|六角杠硬拉]] 3 × 8（中等负荷）、[[sideplank|侧桥]] 3 × 30 秒；[[pogo|踝跳]] 3 × 15、[[hop|单脚跳]] 2 × 10/侧'],
  ['技术：[[askip|A 式跳]] 2 × 20 米、[[hill|上坡跑]] 6–8 × 8–10 秒。迁移：[[strides|加速跑]] 6 × 100 米，逐条加到 1500 米配速','[[askip|A 式跳]] 2 × 20 米；间歇最后 1/3 每组前一个口令；课后 [[fatigue|疲劳状态加速跑]] 3 × 80 米','[[bss|分腿蹲]]、[[trapdl|硬拉]] 3 × 4–6（大负荷，限动作合格的高中及以上）、[[calf|负重单腿提踵]] 3 × 10/侧；[[bound|跨步跳]] 3 × 30 米、[[hurdlehops|低栏架连跳]] 3 × 6']]},
  B:{probs:'跨步过大、拖地小碎步、起伏过大、落地沉重',rows:[
  ['激活：[[rope|跳绳]] 2 × 30 秒。技术：[[smallstep|小步跑]] 3 × 20 米、[[pogo|踝跳]] 3 × 15、[[amarch|A 式行进]] 2 × 20 米。迁移：测出自然步频，[[metronome|节拍器跑]] +5% 2 × 5 分钟；[[barefoot|草地赤脚加速跑]] 4 × 60 米（场地安全时）','[[smallstep|小步跑]] 2 × 20 米；口令“落地声音要轻”','[[calf|提踵]] 3 × 15、[[calf|单腿提踵]] 2 × 12/侧、[[bridge|臀桥]] 3 × 12、[[goblet|高脚杯深蹲]] 3 × 10；[[rope|跳绳]] 3 × 30 秒'],
  ['技术：[[markers|标志碟间距跑]] 4 × 40 米、[[askip|A 式跳]] 3 × 20 米、[[smalltoacc|小步跑转加速跑]] 3 × (20 + 40 米)。迁移：[[metronome|节拍器跑]] +5%–10% 2 × 8 分钟；[[strides|加速跑]] 6 × 80 米，口令“像踩在烫的地面上”','[[askip|A 式跳]] 2 × 20 米；口令“跟上节奏，落地要快”','[[calf|单腿提踵]] 3 × 12/侧、[[bss|分腿蹲]] 3 × 8/侧、[[bridge|单腿臀桥]] 3 × 10/侧；[[pogo|踝跳]] 3 × 20、[[hop|单脚跳]] 2 × 10/侧'],
  ['技术：[[markers|标志碟间距跑]] 3 × 60 米，逐条加到比赛配速；[[hill|上坡跑]] 6 × 8 秒。迁移：去掉节拍器，轻松跑中每 5 分钟自数一次 10 秒步数，核对新步频是否保住','间歇后半段口令“往前跑，不往上跳”；课后 [[fatigue|疲劳状态加速跑]] 3 × 80 米','[[bss|分腿蹲]]、[[trapdl|硬拉]] 3 × 4–6（条件同 A 组）、[[calf|负重单腿提踵]] 3 × 10/侧；[[bound|跨步跳]] 3 × 30 米、[[hurdlehops|低栏架连跳]] 3 × 6']]},
  C:{probs:'摆臂横晃、耸肩握拳、躯干侧晃、低头仰头',rows:[
  ['激活：[[shake|肩部抖动放松]] 20 秒、[[deadbug|死虫]] 2 × 8/侧。技术：[[mirrorarm|镜前原地摆臂]] 3 × 20 秒、[[slarm|单腿站立摆臂]] 2 × 20 秒/侧、[[carry|持轻物]]摆臂行进 2 × 20 米。迁移：[[strides|加速跑]] 4 × 80 米，口令“手在裤缝和胸口之间走直线”','[[mirrorarm|原地摆臂]] 2 × 20 秒、[[carry|持轻物跑]] 1 × 80 米；口令“手里捏着薯片”','[[sideplank|侧桥]] 3 × 30 秒、[[deadbug|死虫]] 3 × 8/侧、[[suitcase|单侧提壶铃行走]] 3 × 20 米/侧、[[bridge|臀桥]] 3 × 12；[[rope|跳绳]] 3 × 30 秒'],
  ['技术：[[carry|持轻物跑]] 2 × 80 米、[[askip|A 式跳]]配合摆臂 3 × 20 米、[[lookrun|目视标志物跑]] 2 × 100 米。迁移：[[strides|加速跑]] 6 × 80 米，口令“肘子往后撞身后的墙”，最后一条拍正面视频','[[carry|持轻物跑]] 1 × 80 米；口令“耳朵和肩膀拉开距离”','[[pallof|Pallof 抗旋推]] 3 × 10/侧、[[suitcase|单侧提壶铃行走]] 3 × 30 米/侧、[[bandrow|弹力带划船]] 3 × 12、[[bss|分腿蹲]] 3 × 8/侧；[[pogo|踝跳]] 3 × 15'],
  ['技术：[[hill|上坡跑]] 6 × 8 秒，摆幅随坡度加大但仍走直线。迁移：[[strides|加速跑]] 6 × 100 米，逐条加到比赛配速，配速越快摆幅越大','间歇最后 1/3 每组前一个口令；课后 [[fatigue|疲劳状态加速跑]] 3 × 80 米，保持摆臂方向','[[pallof|Pallof 抗旋推]]加阻力 3 × 10/侧、[[suitcase|提壶铃行走]]加重、[[bss|分腿蹲]]加重；[[bound|跨步跳]] 3 × 30 米，配合大幅摆臂']]},
  D:{probs:'膝内扣、骨盆侧倾、小腿外甩、外八字、左右不对称',rows:[
  ['激活：[[monster|弹力带侧向走]] 2 × 10 步/方向、[[sidelying|侧卧抬腿]] 2 × 15/侧。技术：[[slsquat|镜前单腿蹲]] 3 × 6/侧、[[wallcycle|靠墙单腿划圈]] 2 × 10/侧、[[line|沿白线跑]] 2 × 60 米。迁移：沿白线 [[strides|加速跑]] 4 × 60 米，口令“膝盖对准第二个脚趾”','[[monster|弹力带侧向走]] 1 × 10 步/方向、[[wheel|车轮跑]] 2 × 20 米/侧；口令“髋别掉”','[[sideplank|侧桥]] 3 × 30 秒、[[bridge|单腿臀桥]] 3 × 10/侧、[[sldl|徒手单腿硬拉]] 3 × 8/侧、[[sidelying|侧卧抬腿]] 3 × 15/侧；[[rope|跳绳]] 3 × 30 秒'],
  ['技术：[[wheel|车轮跑]] 2 × 20 米/侧、[[buttkick|踢臀跑]] 2 × 20 米、[[slsquat|镜前单腿蹲]] 3 × 8/侧。迁移：沿白线 [[strides|加速跑]] 6 × 80 米，拍正面和后面视频，口令“髋别掉”','[[wheel|车轮跑]] 2 × 20 米/侧；口令“膝盖对准脚尖”','[[sldl|哑铃单腿硬拉]] 3 × 8/侧、[[bss|分腿蹲]] 3 × 8/侧、[[pallof|Pallof 抗旋推]] 3 × 10/侧；[[hoplanding|单脚跳落地稳定]] 3 × 6/侧'],
  ['技术：负重 [[slsquat|单腿蹲]] 3 × 6/侧、[[hop|单脚连续跳]] 2 × 15 米/侧。迁移：[[strides|加速跑]] 6 × 100 米，逐条加到比赛配速','[[wheel|车轮跑]] 1 × 20 米/侧；课后 [[fatigue|疲劳状态加速跑]] 3 × 80 米，保持膝的方向','[[sldl|单腿硬拉]]、[[bss|分腿蹲]]加重 3 × 6/侧；[[hop|单脚跳]] 2 × 15 米/侧、[[bound|跨步跳]] 3 × 30 米']]}
  };
  const EM=[['1–4 周','不做（先打好主组的基础）','—'],['5–8 周','[[curve|弯道加速跑]] 4 × 100 米：身体整体内倾，右臂摆幅略大、略向内','“往圆心靠”'],['9–12 周','[[curve|比赛配速弯道跑]] 3 × 200 米；[[lastcue|变速跑最后 100 米口令]]；[[fatigue|疲劳状态加速跑]] 3 × 80 米','“手往前后摆，身体往前倒”']];

  // ---- group tables ----
  $('#gtables').innerHTML=['A','B','C','D'].map(g=>`<div class="sec"><h2 style="display:flex;align-items:center;gap:8px"><i style="width:14px;height:14px;border-radius:3px;background:${GR[g][1]};display:inline-block"></i>${GR[g][0]}：${GT[g].probs}</h2>
  <div class="scroll"><table class="stack"><thead><tr><th>周次</th><th>课 A · 技术 + 迁移</th><th>课 B · 间歇课热身 + 口令</th><th>课 C · 力量 + 跳跃</th></tr></thead><tbody>
  ${GT[g].rows.map((r,i)=>`<tr><td>${PHN[i]}</td>${r.map(c=>`<td>${lk(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`).join('')+
  `<div class="sec"><h2 style="display:flex;align-items:center;gap:8px"><i style="width:14px;height:14px;border-radius:3px;background:${GR.E[1]};display:inline-block"></i>${GR.E[0]}（全员加练，放在课 B，每次 5–8 分钟）</h2>
  <div class="scroll"><table class="stack"><thead><tr><th>周次</th><th>内容</th><th>口令</th></tr></thead><tbody>${EM.map(r=>`<tr><td>${r[0]}</td><td>${lk(r[1])}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div></div>`;

  // ---- library filters ----
  let cur='all',gr='all',ph='all',q='';
  function renderCats(){
    const cnt=t=>t==='all'?D.length:D.filter(d=>d.t===t).length;
    $('#cats').innerHTML=[['all','全部'],...Object.entries(TY).map(([k,v])=>[k,v[0]])].map(([k,n])=>`<button class="chip ${cur===k?'on':''}" data-c="${k}">${n}<span class="n">${cnt(k)}</span></button>`).join('');
    $('#grs').innerHTML=[['all','全部'],...Object.entries(GR).map(([k,v])=>[k,v[0]])].map(([k,n])=>`<button class="chip ${gr===k?'on':''}" data-g="${k}">${n}</button>`).join(' ');
    $('#phs').innerHTML=['all',0,1,2].map(k=>`<button class="chip ${String(ph)===String(k)?'on':''}" data-p="${k}">${k==='all'?'全部':'第 '+PHN[k]}</button>`).join(' ');
    $('#catdesc').textContent=cur==='all'?'点开任意练习，可以看到目的、动作要点、剂量、口令、进退阶和出处。卡片上的三格条表示这个练习用在 12 周的哪个阶段。':TD[cur];
  }
  const gOf=d=>[...new Set(d.p.map(p=>PR[p][1]))];
  function list(){return D.filter(d=>(cur==='all'||d.t===cur)&&(gr==='all'||gOf(d).includes(gr))&&(ph==='all'||d.ph.includes(+ph))&&(!q||[d.n,d.d,d.g,d.h.join(''),d.p.map(p=>PR[p][0]).join('')].join(' ').toLowerCase().includes(q)));}
  function wk(d){return `<div class="wk">${PHN.map((w,i)=>`<span class="${d.ph.includes(i)?'on':''}" style="${d.ph.includes(i)?'--tone:'+TY[d.t][1]:''}">${w}</span>`).join('')}</div>`;}
  function tagsH(d){return `<span class="tag z" style="--tone:${TY[d.t][1]}">${TY[d.t][0]}</span>${gOf(d).map(g=>`<span class="tag z" style="--tone:${GR[g][1]}">${g}</span>`).join('')}`;}
  function renderGrid(){
    const L=list();
    reportResults(L.length, [cur,gr,ph].filter(k=>k!=='all').length, q);
    $('#grid').innerHTML=L.length?L.map(d=>`<div class="card" role="button" aria-haspopup="dialog" data-id="${d.id}" tabindex="0">${wk(d)}<h3>${esc(d.n)}</h3><div class="set">${esc(d.d)}</div><div class="pc">针对：${d.p.map(p=>PR[p][0]).join('、')}</div><div class="tags">${tagsH(d)}<span class="drill-label">▷ 3D 演示</span></div></div>`).join(''):'<p class="note">没有符合条件的练习。</p>';
  }
  $('#zl').innerHTML=Object.values(GR).map(v=>`<span><i style="background:${v[1]}"></i>${v[0]}</span>`).join('');

  // ---- modal ----
  let disposePlayer
  $('#mask').addEventListener('close',()=>{
    if(!$('#mask').open){disposePlayer?.();disposePlayer=null}
  })
  function openS(id){
    const d=D.find(x=>x.id===id);if(!d)return;
    disposePlayer?.()
    $('#mtxt').innerHTML=`<h2 id="detailTitle">${esc(d.n)}</h2><div class="tags">${tagsH(d)}${d.ph.map(p=>`<span class="tag">第 ${PHN[p]}</span>`).join('')}</div>
     <div class="st-stage drill-stage"></div>
     <h4>剂量</h4><p class="box">${esc(d.d)}</p>
     <h4>针对的问题</h4><p>${d.p.map(p=>PR[p][0]).join('、')}</p>
     <h4>为什么练</h4><p>${esc(d.g)}</p>
     <h4>动作要点</h4><ul class="how">${d.h.map(h=>`<li>${esc(h)}</li>`).join('')}</ul>
     <h4>跑中口令</h4><p>${esc(d.c)}</p>
     <h4>进阶 / 退阶</h4><p>${esc(d.pr)}</p>
     <h4>常见错误</h4><p>${esc(d.e)}</p>
     <h4>出处 / 依据</h4><p class="note">${esc(d.s)}</p>`;
    $('#mask').showModal();
    $('#mask').scrollTop=0;
    disposePlayer=attachPlayer($('.drill-stage'),d);
  }

  // ---- diagnosis ----
  let sel=new Set(['sit','arm']);
  try{const v=JSON.parse(localStorage.getItem('runfix')||'null');if(v){sel=new Set(v.s||[]);$('#phase').value=v.ph??'0';$('#age').value=v.a||'s';}}catch(e){}
  function renderPick(){
    $('#pick').innerHTML=Object.entries(GR).map(([g,v])=>`<div class="g"><i style="background:${v[1]}"></i>${v[0]}</div><div class="pb">${Object.entries(PR).filter(([k,p])=>p[1]===g).map(([k,p])=>`<button class="${sel.has(k)?'on':''}" data-pk="${k}" aria-pressed="${sel.has(k)}">${p[0]}</button>`).join('')}</div>`).join('');
  }
  const HEAVY=['trapdl','bound','hurdlehops','straightleg'];
  function renderOut(){
    const p=+$('#phase').value,a=$('#age').value;
    $('#preview').textContent='已选 '+sel.size+' 项 · 第 '+PHN[p];
    try{localStorage.setItem('runfix',JSON.stringify({s:[...sel],ph:String(p),a}));}catch(e){}
    const cnt={A:0,B:0,C:0,D:0,E:0};sel.forEach(k=>cnt[PR[k][1]]++);
    if(!sel.size){$('#out').innerHTML='<h4>还没有勾选问题</h4><p>在左边点选学生视频里看到的问题，这里会给出他该进哪一组、本阶段三次课练什么。</p>';return;}
    let main=null;
    if(cnt.A||cnt.D)main=cnt.D>cnt.A?'D':'A';
    else if(cnt.B||cnt.C)main=cnt.C>cnt.B?'C':'B';
    const others=['A','B','C','D'].filter(g=>g!==main&&cnt[g]);
    let h='';
    if(main){
      const r=GT[main].rows[p];
      h+=`<h4>主组：${GR[main][0]}（第 ${PHN[p]}）</h4>
      <div class="row"><b>课 A</b><div>${lk(r[0])}</div></div>
      <div class="row"><b>课 B</b><div>${lk(r[1])}${others.map(g=>`<br>＋ 副问题（${GR[g][0]}）：${lk(GT[g].rows[p][1])}`).join('')}${cnt.E&&p>0?`<br>＋ E 模块：${lk(EM[p][1])}`:''}</div></div>
      <div class="row"><b>课 C</b><div>${lk(r[2])}</div></div>`;
    }else{
      h+=`<h4>只勾选了 E 模块的问题</h4><div class="row"><b>课 B</b><div>${p>0?lk(EM[p][1]):'第 1–4 周先不做，打好基础后从第 5 周开始。'}</div></div>`;
    }
    const rec=D.filter(d=>d.ph.includes(p)&&d.p.some(k=>sel.has(k))&&!(a==='p'&&HEAVY.includes(d.id)));
    h+=`<div class="row"><b>可替换</b><div>本阶段针对这些问题的全部练习：${rec.map(d=>`<span class="ex" data-id="${d.id}" tabindex="0">${esc(d.n)}</span>`).join('、')}</div></div>`;
    const W={p:'小学：表中的负重力量一律换成自重版本；跨步跳、栏架跳、硬拉、直腿跑不做，已从推荐里去掉；用节奏游戏代替节拍器。',j:'初中：力量用自重到轻负荷（药球、壶铃、弹力带），第三阶段的“大负荷”换成中等负荷；跳跃每课 50–80 次触地。',s:'高中：第三阶段的大负荷只给动作已经合格的学生。',u:''};
    if(W[a])h+=`<div class="warn">${W[a]}</div>`;
    if(sel.size>2)h+=`<div class="warn">选了 ${sel.size} 个问题。建议一次只改最主要的 2 个，改好再换。</div>`;
    $('#out').innerHTML=h;
  }
  $('#phase').addEventListener('change',renderOut);$('#age').addEventListener('change',renderOut);

  root.addEventListener('click',e=>{
    const c=e.target.closest('[data-c]'),g=e.target.closest('[data-g]'),p=e.target.closest('[data-p]'),pk=e.target.closest('[data-pk]');
    if(c){cur=c.dataset.c;renderCats();renderGrid();}
    if(g){gr=g.dataset.g;renderCats();renderGrid();}
    if(p){ph=p.dataset.p;renderCats();renderGrid();}
    if(pk){const k=pk.dataset.pk;sel.has(k)?sel.delete(k):sel.add(k);renderPick();renderOut();}
    const x=e.target.closest('.ex,.card');if(x&&x.dataset.id)openS(x.dataset.id);
  });
  $('#q').addEventListener('input',e=>{q=e.target.value.trim().toLowerCase();renderGrid();});
  const reportResults=setupGuide(root, '个练习',()=>{
    cur=gr=ph='all';
    q=$('#q').value='';
    renderCats();
    renderGrid();
  });
  for(const c of root.querySelectorAll('.stack td')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}
  renderCats();renderGrid();renderPick();renderOut();
}
