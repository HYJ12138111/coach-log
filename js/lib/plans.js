// Built-in training plans. Lesson ids are permanent: adding a plan twice, or after
// importing the same plan from a file, must not create duplicates.
import {build,clock,describe,days} from './designer.js'
import {moves} from './exercises.js'
import {cleanRep} from './model.js'

const AEROBIC='有氧耐力区',STEADY='有氧动力区',THRESHOLD='乳酸阈区',RECOVERY='恢复区'
const STRENGTH='力量训练',BODY='身体练习'
const zone=goal=>({metric:'%乳酸阈心率',goal})

// Reference paces (seconds per km) only estimate weekly distance. Athletes follow the
// described effort or the pace calculator.
const PACES={
  base:{wu:320,easy:301,rec:324,lt:228,fast:216,float:330,stride:180,test:204,prog:270},
  bridge:{wu:330,easy:312,rec:336,lt:239,sub:254,fast:232,float:345,stride:190},
  recover:{wu:345,easy:327,rec:352,lt:251,sub:266,fast:248,float:360,stride:200}
}

// Each part returns {steps, sec, m}: what to do, estimated seconds and metres.
function parts(p){
  const run=(type,sec,pace,extra={})=>({steps:[{type,unit:'时间',value:clock(sec),...extra}],sec,m:sec/pace*1000})
  const pause=sec=>({type:'恢复',unit:'时间',value:clock(sec)})
  const intervals=(n,m,pace,rest,extra={})=>({
    steps:[{type:'重复',count:n,skip:true,parts:[{type:'训练',unit:'距离',value:m/1000,...extra},pause(rest)]}],
    sec:n*m/1000*pace+(n-1)*rest,m:n*m})
  const gap=sec=>({steps:[pause(sec)],sec,m:0})
  return {
    run,intervals,gap,
    warm:()=>run('热身',900,p.wu),
    cool:()=>run('放松',600,p.wu),
    easy:min=>run('训练',min*60,p.easy,zone(AEROBIC)),
    recovery:min=>run('训练',min*60,p.rec,zone(RECOVERY)),
    strides:(n,m)=>[gap(120),intervals(n,m,p.stride,60)],
    fartlek:n=>({
      steps:[{type:'重复',count:n,skip:true,parts:[{type:'训练',unit:'时间',value:clock(60),...zone(STEADY)},pause(60)]}],
      sec:(2*n-1)*60,m:n*60/p.fast*1000+(n-1)*60/p.float*1000}),
    distance:(m,pace)=>({steps:[{type:'训练',unit:'距离',value:m/1000}],sec:m/1000*pace,m})
  }
}
function move(exerciseType,id,sets,n){
  const m=moves[id],each=m.hold?n:n*m.sec
  return {steps:[{type:'动作',name:m.name,unit:m.hold?'时间':'次数',value:m.hold?clock(n):n,side:!!m.side,sets,weight:0,rest:m.rest,exerciseType,moveId:id}],
    sec:sets*(each*(m.side?2:1)+m.rest),m:0}
}
const strength=list=>list.map(x=>move(STRENGTH,...x))
const body=list=>list.map(x=>move(BODY,...x))
const drill=(name,sets)=>({steps:[{type:'动作',name:name+' 20 米',unit:'次数',value:1,side:false,sets,weight:0,rest:30,exerciseType:BODY}],sec:sets*45,m:0})
const hip=()=>({steps:[{type:'动作',name:'半跪髋屈肌拉伸',unit:'时间',value:clock(30),side:true,sets:2,weight:0,rest:15,exerciseType:BODY}],sec:150,m:0})

function recover(add,x,p){
  const A=[[['squat',1,6],['bridge',1,8],['calf',1,8],['dead',1,4]],
    [['squat',2,6],['bridge',2,8],['calf',2,8],['dead',1,5]],
    [['goblet',2,6],['rdl',2,6],['calf',2,8],['dead',2,5]],
    [['goblet',1,6],['rdl',1,6],['calf',1,8],['dead',1,5]]]
  const B=[[['split',1,5],['bridge',1,8],['sideplank',1,10]],
    [['split',2,5],['bridge',1,8],['sideplank',2,10]],
    [['split',2,6],['onebridge',2,6],['sideplank',2,15]],
    [['split',1,5],['onebridge',1,6],['sideplank',1,15]]]
  const fast=[0,6,7,0],easy=[30,30,30,25],long=[40,45,50,0]
  for(let w=0;w<4;w++){
    if(fast[w])add(w,0,'轻法特莱克 1′/1′×'+fast[w]+' ＋力量A',w===2?'6':'5–6',
      '快段只到稍快，不冲。跑后做力量 A，'+(w<2?'徒手做':'深蹲和硬拉用轻重量')+'，每组留 3 次以上余力。昨晚睡眠不足 6 小时就全改慢跑。',
      x.warm(),x.fartlek(fast[w]),x.cool(),...strength(A[w]))
    else add(w,0,'轻松跑 '+(w?25:30)+' 分 ＋力量A','3',
      w?'本周减量，不做法特莱克。跑后做力量 A，用轻重量，每项 1 组。':'第一周不做强度。跑后做力量 A，徒手做，每项 1 组，做完应觉得还有余力。',
      x.easy(w?25:30),...strength(A[w]))
    const rec=w===3?20:25
    add(w,1,'恢复跑 '+rec+' 分 ＋技术核心','2','宁慢勿快，累了可以改快走。技术练习每趟 20 米，走回，动作变形就停。',
      x.recovery(rec),hip(),drill('A 式行进',2),drill('小步跑',2),...body([['bird',1,w<2?4:5]]))
    add(w,2,'轻松跑 '+easy[w]+' 分 ＋力量B','3','全程轻松。跑后做力量 B，徒手做，先做弱侧。腿部还有酸痛就跳过力量。',
      x.easy(easy[w]),...strength(B[w]))
    if(w===2)add(w,4,'1000 米稳态×3','6','比阈值慢 10–20 秒/公里，三组用时接近，结束时应还能再跑 2 组。今天不练力量。',
      x.warm(),x.intervals(3,1000,p.sub,90,zone(STEADY)),x.cool())
    else add(w,4,'轻松跑 '+(w===3?20:30)+' 分 ＋加速跑','3','加速跑逐渐加到约八成速度，放松不冲刺。小腿或跟腱发紧就不做加速跑。今天不练力量。',
      x.easy(w===3?20:30),...x.strides(4,80))
    if(w<3)add(w,5,'长距离 '+long[w]+' 分','3–4','全程轻松，优先土路或草地。需要时可以中途走 1–2 分钟。',x.easy(long[w]))
    else add(w,5,'20 分钟控制跑','6','不是全力测试。记录距离、平均心率和 RPE，下个月用同样的跑法对比。有疼痛或晨脉偏高就改为轻松跑。',
      x.warm(),x.run('训练',1200,p.sub,zone(STEADY)),x.cool())
  }
}

function bridge(add,x,p){
  // Weeks 4 and 8 unload. A sixth day and the 400 m session only arrive in week 5.
  const fast=[7,8,9,0,9,10,11,8],tue=[25,30,35,25,30,35,35,30],n400=[0,0,0,0,6,8,10,0]
  const rec=[0,0,0,0,20,25,30,20],n1000=[3,3,4,3,4,4,5,3],long=[45,50,55,45,50,55,60,45]
  for(let w=0;w<8;w++){
    const down=w===3||w===7,sets=down?1:2
    const A=strength([['goblet',sets,6],['rdl',sets,6],w<4?['calf',sets,10]:['dbcalf',sets,8],['dead',sets,5]])
    const B=strength([w<5?['split',sets,6]:['dbsplit',sets,5],['onebridge',sets,6],...(w>5?[['kickstand',sets,5]]:[]),['carry',sets,5]])
    if(fast[w])add(w,0,'法特莱克 1′/1′×'+fast[w]+' ＋力量A','6','快段不超过 10 公里配速，慢段慢跑不走。跑后做力量 A，用轻重量，每组留 3 次余力。',
      x.warm(),x.fartlek(fast[w]),x.cool(),...A)
    else add(w,0,'轻松跑 30 分 ＋力量A','3','本周减量，不做法特莱克。力量每项 1 组。',x.easy(30),...A)
    add(w,1,'轻松跑 '+tue[w]+' 分 ＋加速跑 ＋核心','3','轻松跑能完整说话。加速跑渐快到放松的快，不冲刺。',
      x.easy(tue[w]),...x.strides(4,100),...body([['sideplank',sets,15],['bird',sets,5]]))
    if(n400[w])add(w,2,'400 米阈值×'+n400[w]+' ＋力量B','6','每圈按阈值配速，不冲 400，结束时应还能再跑 3 组。前两天还累就改轻松跑 30 分。跑后做力量 B。',
      x.warm(),x.intervals(n400[w],400,p.lt,30,zone(THRESHOLD)),x.cool(),...B)
    else add(w,2,'轻松跑 30 分 ＋力量B','3','全程轻松。跑后做力量 B，先做弱侧。腿部还有酸痛就跳过力量。',x.easy(30),...B)
    if(rec[w])add(w,3,'恢复跑 '+rec[w]+' 分 ＋技术','2','比轻松跑再慢。累就直接休息，不用补。技术练习每趟 20 米，走回。',
      x.recovery(rec[w]),hip(),drill('A 式行进',2),drill('小步跑',2))
    const steady=w<2
    add(w,4,'1000 米'+(steady?'稳态':'阈值')+'×'+n1000[w],steady||down?'6':'6–7',
      (steady?'比阈值慢 10–20 秒/公里':'阈值配速，各组相差 2 秒以内')+'，结束时应还能再跑 1–2 组。今天不练力量。',
      x.warm(),x.intervals(n1000[w],1000,steady?p.sub:p.lt,steady?90:60,zone(steady?STEADY:THRESHOLD)),x.cool())
    add(w,5,'长距离 '+long[w]+' 分','4','全程轻松，优先土路或草地。',x.easy(long[w]))
  }
}

function base(add,x,p){
  const fast=[14,16,18,10],easy=[40,45,50,35],strides=[6,6,8,4],n400=[12,14,16,10],rec=[30,30,30,25],n1000=[5,6,7,0],long=[60,65,70,0]
  const A=[[['goblet',2,6],['rdl',2,6],['dbcalf',2,8],['dead',2,5]],
    [['goblet',3,6],['rdl',3,6],['dbcalf',3,8],['dead',2,6]],
    [['goblet',3,8],['rdl',3,8],['dbcalf',3,10],['dead',3,6]],
    [['goblet',2,6],['rdl',2,6],['dbcalf',2,8],['dead',2,5]]]
  const B=[[['dbsplit',2,5],['kickstand',2,6],['onebridge',2,6],['carry',2,5]],
    [['dbsplit',3,5],['kickstand',2,6],['onebridge',2,8],['carry',2,6]],
    [['dbsplit',3,6],['kickstand',3,6],['onebridge',3,8],['carry',2,8]],
    [['dbsplit',2,5],['onebridge',2,6]]]
  const C=[[['sideplank',2,15],['bird',2,5]],
    [['pogo',2,10],['sideplank',2,20],['bird',2,6]],
    [['pogo',3,10],['sideplank',3,20],['bird',3,6]],
    [['sideplank',2,15],['bird',2,5]]]
  for(let w=0;w<4;w++){
    const last=w===3,jump=w===1||w===2
    add(w,0,'法特莱克 1′/1′×'+fast[w]+' ＋力量A',last?'6':'7','快段 5–10 公里配速，慢段慢跑不走，越跑越快就是开头太快。跑后做力量 A，每组留 2–3 次余力。',
      x.warm(),x.fartlek(fast[w]),x.cool(),...strength(A[w]))
    add(w,1,'轻松跑 '+easy[w]+' 分 ＋加速跑 ＋核心','3–4','轻松跑能完整说话。加速跑渐快到放松的快，不冲刺。'+(jump?'踝跳在腿新鲜时先做，落地变重就停。':''),
      x.easy(easy[w]),...x.strides(strides[w],100),...body(C[w]))
    add(w,2,'400 米阈值×'+n400[w]+' ＋力量B',last?'6':'6–7','阈值课，不是冲 400。每圈只比阈值快 1–2 秒，结束时应还能再跑 3 组。'+
      (last?'本周力量 B 减到两项，用轻重量或徒手。':'跑后做力量 B，先做弱侧。'),
      x.warm(),x.intervals(n400[w],400,p.lt-4,30,zone(THRESHOLD)),x.cool(),...strength(B[w]))
    add(w,3,'恢复跑 '+rec[w]+' 分 ＋技术','2–3','比轻松跑再慢，宁慢勿快。技术练习每趟 20 米，走回，动作变形就停。',
      x.recovery(rec[w]),hip(),drill('A 式行进',2),drill('小步跑',2),...(jump?[drill('A 式跳',2)]:[]),...body([['tib',2,10]]))
    if(last){
      add(w,4,'赛前激活 20 分 ＋加速跑','3','为明天测试唤醒双腿，不加量，不练力量。',x.easy(20),...x.strides(4,100))
      add(w,5,'3000 米测试','9–10','均匀配速，第一圈不抢。成绩填进配速计算器，更新下个月的配速。有疼痛或身体不适就改为轻松跑。',
        x.warm(),x.intervals(3,100,p.stride,60),x.gap(300),x.distance(3000,p.test),x.cool())
      continue
    }
    add(w,4,'1000 米阈值×'+n1000[w],'7','阈值配速，各组相差 2 秒以内，后几组心率不持续上漂。今天不练力量。',
      x.warm(),x.intervals(n1000[w],1000,p.lt,60,zone(THRESHOLD)),x.cool())
    if(w===2)add(w,5,'长距离 70 分（末 15 分渐快）','5','前 55 分轻松，最后 15 分自然渐快到次阈值，不冲刺。',
      x.easy(55),x.run('训练',900,p.prog,zone(STEADY)))
    else add(w,5,'长距离 '+long[w]+' 分','4','全程轻松，优先土路或草地。',x.easy(long[w]))
  }
}

export const readyPlans=[
  {key:'recover',prefix:'recover4w-2026-',name:'恢复期四周 · 减量版',weeks:4,fill:recover,
    fit:'停训后恢复，或练习不到 1 年',about:'第 1 周只跑轻松，力量从徒手开始，第 4 周用 20 分钟控制跑检查恢复情况。'},
  {key:'bridge',prefix:'bridge8w-2026-',name:'过渡期八周 · 逐步加量',weeks:8,fill:bridge,
    fit:'已完成恢复期，四周内没有疼痛',about:'第 5 周起加入 400 米阈值课和第 6 个训练日，第 4、8 周减量。'},
  {key:'base',prefix:'base4w-2026-',name:'基础期四周 · 跑步＋素质',weeks:4,fill:base,
    fit:'周跑量已稳定在 50 公里左右',about:'每周三节强度课、两次力量，第 4 周减量并测 3000 米。'}
]

export function planLessons(plan,now=new Date()){
  const list=[],p=PACES[plan.key]
  plan.fill((w,day,name,rpe,text,...items)=>{
    const steps=items.flatMap(x=>x.steps),sum=k=>items.reduce((n,x)=>n+x[k],0)
    const design={plan:plan.name,week:w+1,day,sport:'跑步',description:'目标 RPE '+rpe+'。'+text,steps,load:null,
      estimate:{time:Math.round(sum('sec')/60)*60,km:Math.round(sum('m')/100)/10}}
    const i=list.length
    list.push({id:plan.prefix+'w'+(w+1)+'d'+(day+1),name:'第'+(w+1)+'周 '+days[day]+' '+name,
      reps:build(design).reps.map(cleanRep),archived:false,
      // The library lists newest first and the designer opens on the oldest edit:
      // keep week 1 at the front of both.
      createdAt:new Date(now-i*1000).toISOString(),updatedAt:new Date(+now+i).toISOString(),
      design,courseSet:describe(steps)})
  },parts(p),p)
  return list
}
export function weeklyKm(lessons){
  const weeks=[]
  for(const {design:d} of lessons)weeks[d.week-1]=(weeks[d.week-1]||0)+d.estimate.km
  return weeks.map(Math.round)
}
