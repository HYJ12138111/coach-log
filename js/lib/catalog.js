// Alternate titles let athletes find a matching entry without duplicating its timer.
const index=[
["back","杠铃后蹲","Back Squat","max"],
["ref_qsq","高负荷 1/4 深蹲","Heavy Quarter Squat","max"],
["ref_tbdl","六角杠硬拉","Trap-Bar Deadlift","max"],
["barhinge","罗马尼亚硬拉","Romanian Deadlift","max"],
["ref_rfess","后脚抬高分腿蹲","Rear-Foot-Elevated Split Squat","max"],
["ref_stepup","负重高箱登阶（顶端提膝）","Loaded Step-Up + Knee Drive","max"],
["ref_hipthrust","杠铃臀推","Barbell Hip Thrust","max"],
["crossrdl","单腿罗马尼亚硬拉","Single-Leg RDL","max"],
["ref_nordic","北欧腿弯举","Nordic Hamstring Curl","max"],
["ref_slbox","单腿蹲至箱","Single-Leg Squat to Box","max"],
["ref_hpc","悬垂高翻","Hang Power Clean","bal"],
["ref_jshrug","杠铃跳耸肩","Jump Shrug","bal"],
["ref_tbjump","六角杠跳","Trap-Bar Jump","bal"],
["ref_kbswing","壶铃摆（重）","Heavy Kettlebell Swing","bal"],
["ref_sujump","交替登阶跳","Alternating Step-Up Jump","bal"],
["pogo","双脚踝弹跳（Pogo）","Pogo Hops","ply"],
["singlepogo","单腿踝弹跳","Single-Leg Pogo","ply"],
["ref_dj","跳深（反应式）","Drop Jump (Bounce)","ply"],
["minihops","连续栏架跳","Continuous Hurdle Hops","ply"],
["ref_slhop","单腿连续跳远","Single-Leg Hops for Distance","ply"],
["ref_bound","交替跨步跳","Alternate-Leg Bounding","ply"],
["skater","侧向单腿跳（滑冰跳）","Lateral Bound / Skater","ply"],
["box","反向跳上箱","Countermovement Box Jump","ply"],
["ref_splitjump","分腿交换跳","Split Squat Jump","ply"],
["ref_djbroad","跳深接立定跳远","Depth Jump to Broad Jump","ply"],
["ref_isocalf","高强度等长跖屈（3 s 发力/3 s 放松）","Isometric Plantarflexion @90% MVC","iso"],
["ref_spanish","西班牙深蹲（等长）","Spanish Squat Isometric","iso"],
["ref_imtp","等长大腿中段拉","Isometric Mid-Thigh Pull","iso"],
["ref_runiso","跑姿单腿等长推（史密斯）","Running-Position Isometric Push","iso"],
["ref_hambridge","长杠杆腘绳肌等长桥","Long-Lever Hamstring Bridge Hold","iso"],
["ref_hipflexiso","站姿屈髋等长（弹力带）","Standing Hip Flexor Isometric","iso"],
["ref_ecccalf","慢离心单腿提踵（直膝/屈膝）","Slow Eccentric Heel Drop","iso"],
["ref_copen","哥本哈根侧平板（长杠杆）","Copenhagen Plank","uni"],
["starplank","侧平板 + 上腿外展","Side Plank with Hip Abduction","uni"],
["ref_bandwalk","弹力带侧向行走","Banded Lateral Walk","uni"],
["lower","前向下台阶（离心控制）","Forward Step-Down","uni"],
["yreach","单腿多方向伸够（Y 平衡）","Single-Leg Reach (Y-Balance)","uni"],
["ref_rollout","健腹轮跪姿推滚","Ab-Wheel Rollout","core"],
["ref_pallof","帕洛夫推 + 上举","Pallof Press to Overhead","core"],
["dbdead","负重死虫","Loaded Dead Bug","core"],
["ref_suitcase","单侧负重行走","Suitcase Carry","core"],
["ref_hangleg","悬垂直腿举","Hanging Straight-Leg Raise","core"],
["ref_bodysaw","前臂平板滑锯","Body Saw Plank","core"],
["ref_seatcalf","坐姿负重提踵（比目鱼肌）","Heavy Seated Calf Raise","foot"],
["ref_smithcalf","单腿负重直膝提踵","Single-Leg Loaded Calf Raise","foot"],
["tib","靠墙胫骨前肌抬","Tibialis Raise","foot"]
]
const references=[
["ref_qsq","高负荷 1/4 深蹲","髋膝","杠铃 · 带保护杆深蹲架","股四头肌 · 局部角度蹬伸","- 2 4 180","浅蹲/2 站起/1","由教练调好限位，先空杆确认高度。|全脚掌踩稳，屈髋屈膝到可控浅蹲。|保持脊柱自然，蹬地站起。","不要照搬全蹲最大重量或冲击限位。","固定浅蹲深度后再逐步加重。","goblet","髋膝,躯干","杠铃,深蹲架"],
["ref_tbdl","六角杠硬拉","后侧链","六角杠 · 杠铃片","臀腿协同 · 蹬地力量","- 3 4 180","蹬起/1 落杠/2","站在杠架中央，双手握紧把手。|躯干稳定，双脚推地，肩髋一起上移。|伸髋站稳，控制落回，逐次复位。","不要让臀部抢先上升或顶腰。","先能在轻负荷下保持背部稳定。","rdl","髋膝,躯干","六角杠"],
["ref_rfess","哑铃后脚抬高分腿蹲","单腿","一对哑铃 · 稳固训练凳","前腿蹬伸 · 骨盆稳定","B 2 5 150","下蹲/2 站起/1","后脚放在稳固低凳，双手持铃，按前腿计侧。|重心放在前腿，屈髋屈膝。|前脚踩稳，蹬地回到起点。","不靠后脚猛推，避免前膝内扣。","徒手版本全程稳定，再拿轻铃。","bulgarian","髋膝,侧向稳定","哑铃,凳或台阶"],
["ref_stepup","负重高箱登阶（顶端提膝）","单腿","哑铃 · 稳固防滑跳箱","蹬伸与摆腿衔接","B 2 5 120","登阶/1 提膝/1 下台/2","选能不歪髋就踏稳的箱高，双手持铃，按箱上脚计侧。|上方脚掌压实，站起时提另一侧膝。|停稳后控制回到地面。","不靠地面腿蹬跳借力。","低台徒手稳定后，再小幅加高或加重。","drive","髋膝,屈髋,侧向稳定","哑铃,凳或台阶,跳箱"],
["ref_hipthrust","杠铃臀推","后侧链","杠铃 · 稳固训练凳 · 杠铃垫","臀大肌 · 顶端伸髋力量","- 3 6 150","抬髋/1 停稳/1 下放/2","肩胛下缘靠稳长凳，髋部垫好杠铃垫。|双脚压地，抬髋至躯干与大腿接近一线。|停稳后控制下放。","避免挺腰追求高度，凳子必须固定。","先掌握自重臀推。","thrust","髋膝,躯干","杠铃,凳或台阶"],
["ref_nordic","北欧腿弯举","后侧链","瑜伽垫 · 专用踝部固定器或同伴","腘绳肌 · 离心控制","- 2 3 150","前倾/4 手撑/1 辅助回位/2","双膝跪垫，由同伴稳固双踝或使用专用器械。|肩髋膝保持直线，缓慢前倾，提前准备双手支撑。|在还能控制时双手撑地，手臂协助回位。","无可靠固定或膝后疼痛时停练，不追求触地幅度。","从很小的前倾幅度开始，逐步增加可控制的距离。","heelhold","髋膝,躯干","瑜伽垫,固定器或同伴"],
["ref_slbox","单腿蹲至箱","单腿","稳固跳箱或训练凳","单腿离心控制 · 膝髋对线","B 2 5 120","下坐/2 蹬起/2","单腿站在稳定箱体前，另一脚向前悬空。|髋向后，支撑膝朝脚尖方向弯曲，轻触箱面。|支撑脚踩实站起，按支撑腿计侧。","不要跌坐或用悬空脚借力。","先用较高的箱面，能稳住再降低。","mini","髋膝,侧向稳定","跳箱,凳或台阶"],
["ref_hpc","悬垂高翻","髋膝","杠铃 · 举重平台","快速伸髋及接杠协调","- 3 2 180","悬垂/1 蹬伸/0.5 接杠/0.5 站起/1 复位/3","仅由举重教练现场指导，先用技术杆练前架位。|从大腿附近悬垂位迅速伸髋蹬地，保持杠靠近身体。|转肘接杠，稳定站起，按教练指令复位。","手腕或肩活动受限时不强行接杠。","先学会安全接杠与卸杠。","jump","后侧链,上肢,躯干","杠铃,举重平台"],
["ref_jshrug","杠铃跳耸肩","髋膝","杠铃 · 举重平台","髋膝踝快速伸展","- 3 3 150","蹬伸/0.5 缓冲/0.5 复位/3","教练确认落地区，轻杆悬于大腿前方。|用腿和髋启动快速伸展，手臂自然垂直，最后耸肩。|双脚平稳落地，完全复位再做。","不要用手臂抢拉，动作变慢就结束。","徒手纵跳稳定后再学轻杆版本。","jump","足踝,弹跳,上肢","杠铃,举重平台"],
["ref_tbjump","六角杠跳","弹跳","六角杠 · 举重平台","下肢快速发力","- 3 3 150","下沉/1 起跳/0.5 落地/0.5 复位/3","仅在教练指导下使用合适的轻杠，确认落地空间。|双手握稳把手，快速小幅下沉后向上跳。|双脚对称着地，屈髋屈膝缓冲，停稳再练。","不要在握力不足或落地失控时继续。","先完成稳定的徒手纵跳和六角杠硬拉。","jump","髋膝,后侧链,足踝","六角杠,举重平台"],
["ref_kbswing","双手壶铃摆","后侧链","壶铃","伸髋速度 · 躯干稳定","- 3 6 120","伸髋/1 回摆/1","清空前后方，双手抓牢壶铃，屈髋后摆。|快速伸髋带动铃体自然前摆。|铃回落靠近大腿时再折髋。","避免用肩硬抬或过度挺腰。","先能稳定折髋，再学连续摆动。","rdl","髋膝,躯干","壶铃"],
["ref_sujump","交替登阶跳","弹跳","稳固低跳箱","左右换腿 · 单腿蹬伸","- 2 3 150","蹬起/0.5 换腿/0.5 再蹬/0.5 还原/0.5","选择固定低箱，一脚完整踩在箱面。|蹬起后空中交换双腿，轻落并调整平衡。|再换回起始姿势算一次。","箱面过窄、打滑或踩不实就停。","徒手登阶和双脚落地都能控制后再练。","step","单腿,髋膝,屈髋","跳箱,凳或台阶"],
["ref_dj","反应式跳深","弹跳","稳固低跳箱 · 防滑地面","快速触地反弹","- 2 3 180","迈出/1 下落/0.5 反弹/0.5 落稳/1 走回/5","教练确认低箱和落地区，向前迈离箱面，不向上跳。|双脚触地后轻快向上反弹。|再次落地屈膝缓冲，走回箱上再开始。","不用高箱追求刺激，落地变重立即停止。","先掌握地面落地与轻快弹跳。","pogo","髋膝,足踝","跳箱"],
["ref_slhop","单腿连续跳远","弹跳","平整防滑跑道","单腿水平推进与落地","B 2 3 150","蹬地/0.2 腾空/0.5 缓冲/0.3","确认前方和两侧无障碍，按支撑腿计侧。|同一脚小幅向前跳，脚落在可控制的位置。|每落地一次算一次，最后停稳。","不用极限距离换速度，膝内扣时停止。","先能原地单脚落稳，再逐步向前移动。","hopstick","单腿,髋膝,足踝","徒手"],
["ref_bound","交替跨步跳","弹跳","平整防滑跑道","交替伸髋与摆腿配合","- 2 4 150","左脚蹬/0.5 右脚蹬/0.5","预留足够直线距离，先做小幅度。|一脚蹬出，对侧提膝，双臂自然摆动。|左右各落一次算一次，末次减速站稳。","不把脚向前探得过远，节奏散乱就停。","能控制单腿落地后再加跨步幅度。","skater","单腿,屈髋,足踝","徒手"],
["ref_splitjump","分腿交换跳","弹跳","平整防滑地面","前后换腿 · 单腿控制","- 2 3 120","起跳/0.5 换腿/0.5 再跳/0.5 还原/0.5","前后脚保持髋宽，先徒手练。|双腿蹬地，空中交换前后位置，屈膝缓冲。|再换回起始位算一次。","双脚不要落在同一条直线上，失去平衡就停。","先稳定完成原地分腿蹲和落地定住。","lunge","单腿,髋膝,侧向稳定","徒手"],
["ref_djbroad","跳深接立定跳远","弹跳","稳固低跳箱 · 防滑落地区","落地后转为水平推进","- 2 2 180","迈出/1 下落/0.5 蹬跳/0.5 落稳/1 走回/6","先经教练确认，箱前留出完整跳远及缓冲空间。|从低箱迈下，双脚触地后向前上方蹬出。|双脚稳稳落地，走回重新准备。","不能稳定停住时不接跳远，不追求最远距离。","先分别掌握跳深和地面水平跳。","jump","髋膝,足踝,后侧链","跳箱"],
["ref_isocalf","固定式高强度等长跖屈","足踝","限位架 · 固定杠","小腿跖屈等长发力","- 3 4 120","放松/3 发力/3","教练先检查固定装置和肩部垫护。|双脚前掌压地，向固定阻力平稳发力，保持呼吸。|按提示交替放松和发力，两段算一次。","不要自行拼装限位或用未经测量的最大力量百分比。","先掌握徒手保持，强度由教练评估。","calfhold","髋膝","深蹲架,杠铃"],
["ref_spanish","西班牙深蹲等长保持","髋膝","宽厚弹力带 · 稳固锚点","股四头肌持续支撑","H 2 20 90","保持/20","确认锚点稳固，宽带套在双膝后方。|髋向后坐，躯干直立，小腿接近竖直。|在无痛角度稳住，结束时先站稳再解带。","不使用破损窄带或活动家具，膝后压痛立即停止。","先缩小屈膝幅度，稳定后再延长时间。","wall","躯干","弹力带,固定锚点"],
["ref_imtp","等长大腿中段拉","后侧链","专用固定拉力架","髋膝协同等长发力","H 3 4 120","保持/4","由教练将不可移动的横杆固定在大腿中段。|微屈髋膝，握牢横杆，保持背部自然。|平稳增加蹬地和上拉力量，结束时逐步放松。","不突然猛拉，不把普通活动杠当固定杆。","先学会硬拉的发力姿势。","rdl","髋膝,躯干","深蹲架,固定器械"],
["ref_runiso","跑姿单腿等长推","单腿","带固定限位的史密斯机","单腿蹬伸 · 摆动腿定位","BH 3 4 120","保持/4","教练检查限位。肩部接触固定垫，支撑脚放在髋下。|另一膝抬到可控高度，骨盆保持水平。|支撑脚逐渐向下推地，按支撑腿计侧。","不自行顶起活动杠，不屏气。","先徒手站稳，逐步增加推地力量。","hipiso","髋膝,足踝,屈髋","固定器械"],
["ref_hambridge","高台长杠杆腘绳肌等长桥","后侧链","瑜伽垫 · 稳固训练凳","腘绳肌和臀部等长支撑","H 2 15 90","保持/15","仰卧，双脚跟稳放低凳，双膝微屈。|脚跟向下压，抬起骨盆。|保持腰背自然，结束时慢慢落下。","出现抽筋趋势就落髋，避免膝过伸。","先能完成地面长杠杆臀桥。","heelhold","髋膝,躯干","凳或台阶,瑜伽垫"],
["ref_hipflexiso","低位锚点弹力带屈髋保持","屈髋","弹力带 · 低位固定锚点","对抗向后阻力保持提膝","BH 2 12 90","保持/12","身后低位固定弹力带，踝套系在抬起腿。|支撑脚站稳，抬大腿至无需后仰的位置。|持续呼吸，按抬膝侧计时，控制放回。","锚点不牢、站立不稳或腰后仰时停止。","先用轻阻力，能稳住再延长保持。","hipiso","单腿,躯干,侧向稳定","弹力带,固定锚点"],
["ref_ecccalf","台阶单腿慢离心提踵","足踝","防滑台阶 · 固定扶手","小腿离心控制 · 直膝或微屈膝","B 2 6 120","移重/1 慢落/3 落脚/1 顶起/1","轻扶固定支撑，双脚一起提踵。|重心移到练习脚，另一脚抬离，缓慢降到舒适位置。|另一脚落回，双脚再次提起。可单独选直膝或微屈膝完成一组。","不强迫脚跟下探，跟腱或足跟疼痛时停止。","平地慢落稳定后再上台阶。","ecc","单腿","凳或台阶,扶手"],
["ref_copen","长杠杆哥本哈根侧桥","侧向稳定","稳固训练凳 · 瑜伽垫","髋内收肌 · 躯干抗侧屈","BH 2 8 90","保持/8","侧卧，用上方腿内侧靠近脚踝处稳放凳面，下侧前臂支撑。|上腿向下压凳，抬髋，下腿靠向上腿。|按上方支撑腿计时，结束时先放下下腿。","腹股沟疼痛就停，不用可移动凳子。","先由教练指导以膝附近支撑的短杠杆方式。","sideplank","单腿,躯干,髋膝","凳或台阶,瑜伽垫"],
["ref_bandwalk","踝部环带侧向行走","侧向稳定","环形弹力带","髋外展 · 横向移重心","B 2 6 90","迈出/1 跟步/1","将合适的轻环带套在双踝，屈髋屈膝。|向一侧迈步，后脚跟进，保持张力。|迈出并跟进算一步，按方向换侧。","不要摆动躯干带腿或让两脚碰到一起。","先用膝上环带，能稳定再下移至踝。","bandtravel","髋膝,单腿","弹力带"],
["ref_rollout","健腹轮跪姿推滚","躯干","健腹轮 · 瑜伽垫","躯干抗伸展 · 肩部控制","- 2 5 90","推出/2 拉回/2","双膝垫好，握紧轮柄，收住肋骨。|保持腰背稳定，先只向前推出很短距离。|保持髋肩同步，慢慢拉回。","腰部下塌前就停止前伸。","先做稳定平板支撑，再渐增推出距离。","plank","上肢","健腹轮,瑜伽垫"],
["ref_pallof","帕洛夫推与上举","躯干","弹力带 · 胸高固定锚点","抗旋转 · 肩胛控制","B 2 6 90","前推上举/2 收回/2","侧对稳固锚点，双手将带握在胸前。|保持胸口和骨盆朝前，向前推再上举。|控制收回，按锚点所在侧计数。","身体随弹力带旋转或肋骨翻起就减阻。","先做好胸前抗旋转，再加上举。","bird","上肢,侧向稳定","弹力带,固定锚点"],
["ref_suitcase","单侧负重行走","躯干","单只哑铃或壶铃","行走中抗侧屈与握力","BH 2 20 90","保持/20","一手持铃，肩膀保持水平，确认走道安全。|保持正常小步走，躯干直立。|按持铃侧计时，停稳后换手。","避免向一侧歪斜或耸肩，空间不足改原地踏步。","行走稳定后再增加时间或重量之一。","carry","侧向稳定,单腿,上肢","哑铃,壶铃"],
["ref_hangleg","悬垂直腿举","躯干","稳固单杠","髋屈肌 · 骨盆控制","- 2 5 120","举腿/2 下放/3","握稳单杠，双肩主动保持稳定。|腿并拢，缓慢抬到能控制的角度。|控制下放至身体静止再重复。","不靠摆动甩腿，握力不足时停止。","先能稳定悬垂和屈膝举腿。","dead","屈髋,上肢","单杠"],
["ref_bodysaw","前臂平板滑锯","躯干","滑垫或滑盘 · 前臂软垫","动态抗伸展 · 肩带支撑","- 2 6 90","后移/2 拉回/2","前臂支撑，双脚放在滑盘上。|身体整体小幅向后滑，髋部不下沉。|由肩带发力带动躯干回到起始位。","避免只挪动臀部或腰部下塌。","先能完成稳定的前臂平板支撑。","plank","上肢","滑垫"],
["ref_seatcalf","台阶坐姿大负荷提踵","足踝","坐姿提踵机或稳固凳、台阶和杠铃片","屈膝跖屈 · 比目鱼肌","- 3 8 120","提踵/1 顶端/1 慢落/2","坐稳，膝弯曲约直角，前掌稳放踏板。|阻力垫置于大腿靠近膝部的位置，双脚跟抬起。|停稳后缓慢下降到无痛范围。","不用弹震借力，避免重物滚动。","先从无负重屈膝提踵开始。","seat","髋膝","固定器械,凳或台阶,杠铃片"],
["ref_smithcalf","单腿负重直膝提踵","足踝","哑铃或史密斯机 · 稳固台阶与扶手","负重跖屈 · 单脚支撑","B 2 6 120","提起/1 稳住/1 慢落/2","先在教练指导下确定扶手和限位，单脚前掌踩稳。|支撑膝自然伸直，平稳提高脚跟。|顶端停稳，缓慢下落，按支撑脚计侧。","避免脚踝向外翻，不能稳定时回到徒手。","先能在平地完成全程单腿提踵。","sole","单腿","哑铃,固定器械,凳或台阶,扶手"]
]
export function addReferenceExercises(add,moves){
 for(const [id,name,group,gear,target,work,tempo,cues,warning,ready,easier,groups,equipment] of references){
   const [flags,sets,reps,rest]=work.split(' ')
   add(id,name,group,gear,target,flags,+sets,+reps,+rest,tempo,cues,warning)
   Object.assign(moves[id],{path:{why:target,ready,easier},groups:[group,...groups.split(',')],tools:equipment.split(',')})
 }
}

const categories={max:'最大力量',bal:'弹道爆发',ply:'增强式',iso:'等长与肌腱',uni:'单侧稳定',core:'核心控制',foot:'足踝力量'}
const split=s=>s.split(' ')
const methods={
 '最大力量':split('dbsplit goblet rdl kickstand press legcurl loadseat dbcalf ref_seatcalf ref_smithcalf'),
 '弹道爆发':split('jump box skater ref_bound ref_splitjump ref_djbroad'),
 '增强式':split('jump pogo linehop singlepogo stickover minihops ref_tbjump ref_sujump ref_jshrug'),
 '等长与肌腱':split('wall splithold onehold calfhold sideplank plank bear hipiso heelhold bandhold ref_copen'),
 '单侧稳定':split('split sole bulgarian step reverse lunge lower mini drive splithold hingeone kickstand onebridge bentone ecc lateral carry bird march wallmarch hopstick skater adduct onehold dbsplit walkover crossrdl hipiso singlepogo ref_rfess ref_stepup ref_slbox ref_slhop ref_runiso ref_hipflexiso ref_ecccalf ref_suitcase ref_smithcalf'),
 '核心控制':split('sideplank starplank plank bird dead push incline bear climber bandhold bandbridge dbdead carry ref_copen ref_imtp ref_suitcase'),
 '足踝力量':split('calf seat sole calfhold bentone benttwo onehold loadseat dbcalf tib ecc ref_isocalf ref_ecccalf'),
 '离心控制':split('lower ecc slider legcurl ref_nordic ref_ecccalf ref_slbox'),
 '基础力量':split('squat bridge calf seat split goblet rdl lunge loadseat sole march step repeat chair reverse mini drive hingeone kickstand onebridge longbridge slider thrust curl tib bentone benttwo bandwalk lateral abduct hipdrop push incline row wallmarch seatdrive press legcurl bandknee sideleg adduct ballbridge kickback cablerow bandbridge seatout dbsplit dbcalf bandleg bandtravel')
}
const related={
 '髋膝':split('split lunge bulgarian step reverse lower mini drive splithold hingeone kickstand onebridge longbridge thrust lateral dbsplit crossrdl heelhold yreach barhinge rdl bridge legcurl ballbridge jump box snap hopstick stickover skater minihops'),
 '单腿':split('hingeone kickstand crossrdl onebridge bentone sole hipdrop abduct march adduct kickback onehold ecc dbsplit hipiso hopstick singlepogo skater bandbridge'),
 '后侧链':split('squat goblet back split lunge bulgarian reverse step drive lateral dbsplit press ref_rfess ref_stepup'),
 '屈髋':split('drive climber dead dbdead carry march wallmarch bandbridge walkover'),
 '足踝':split('pogo singlepogo linehop jump hopstick stickover minihops skater'),
 '躯干':split('goblet back rdl barhinge hingeone kickstand crossrdl dbsplit hipiso push incline bandhold starplank sideplank onebridge bandbridge'),
 '侧向稳定':split('split bulgarian lunge reverse mini lower hingeone crossrdl dbsplit sideplank starplank skater hipiso yreach singlepogo carry bandtravel onebridge'),
 '弹跳':split('ref_jshrug ref_sujump ref_slhop ref_bound ref_splitjump ref_dj ref_djbroad'),
 '上肢':split('plank sideplank starplank carry bird')
}
const equipmentRules=[
 [/哑铃/,'哑铃'],[/环带|弹力带/,'弹力带'],[/地垫|瑜伽垫/,'瑜伽垫'],[/台阶|座椅|椅子|凳|高台/,'凳或台阶'],
 [/扶手/,'扶手'],[/墙面/,'墙面'],[/跳箱/,'跳箱'],[/锚点/,'固定锚点'],[/保护架/,'深蹲架']
]
const noExtraGear=new Set(split('ref_slhop ref_bound ref_splitjump ref_bandwalk ref_suitcase'))
export function classify(moves){
 for(const [id,title,en,c] of index){
   const m=moves[id]
   m.reference=title
   m.en=en
   m.methods=[categories[c]]
   if(id.startsWith('ref_')){
     m.level=['ref_bandwalk','ref_suitcase'].includes(id)?'基础':'进阶'
     m.kit=noExtraGear.has(id)
     m.equipment=m.tools[0]
   }
 }
 for(const m of Object.values(moves)){
   const tags=table=>Object.keys(table).filter(k=>table[k].includes(m.id))
   m.groups=[...new Set([...(m.groups||[m.group]),...tags(related)])]
   m.methods=[...new Set([...(m.methods||[]),...tags(methods)])]
   if(!m.methods.length)m.methods.push('基础力量')
   m.tools=m.tools||[...new Set([m.equipment,...equipmentRules.filter(([re])=>re.test(m.gear)).map(([,tag])=>tag)])]
   if(m.tools.length>1&&m.tools.includes('徒手')&&!/徒手|地面/.test(m.gear))m.tools=m.tools.filter(x=>x!=='徒手')
 }
}
export const trainingMethods=Object.keys(methods)
