// Численные проверки движения в локальной системе. Пределы относятся только к этой модели.
function verifyStroke(){
 const test=(ok,message)=>{if(!ok)throw new Error(message)};
 const interval=1000,dist=(a,b)=>length3(sub(a,b));
 const limits={bend:[0,95],flex:[-17,12],turn:[-90,0],lift:[-5,11],kneeBend:[0,22],point:[55,65],blade:[-5,38],away:[0,48],plane:[-9,129]};
 const segments=[
  ['shoulder','elbow',shoulder,elbow],['elbow','wrist',elbow,wrist],['wrist','hand',wrist,palmRef],
  ['hip','knee',hip,knee],['knee','ankle',knee,ankle],['ankle','toe',ankle,toeRef]
 ];
 const rig=swimmerRig(),report=[];
 for(const [a,l,b] of [[254,272,290],[330,348,368]]){
  const shift=(l-a)/(b-a),pose=p=>sampleStroke(p,shift);
  const first=pose(0),end=pose(1),h=1e-6,pre=pose(1-h),post=pose(h);
  let err=0,jump=0,seam=0,dv=0,angleError=0,count=0,ranges={},lastPose=first;
  const extrema={R:0,L:0},toeSeries={R:[],L:[]};
  for(const s of ['R','L'])for(const key of Object.keys(first[s].pts)){
   const x=first[s].pts[key];
   seam=max(seam,dist(x,end[s].pts[key]));
   dv=max(dv,dist(sub(post[s].pts[key],x),sub(x,pre[s].pts[key]))/h);
  }
  for(let i=0;i<=interval;i++){
   const now=pose(i/interval);
   for(const s of ['R','L']){
    const chain=now[s],v=chain.pts;
    toeSeries[s].push(v.toe[2]);
    for(const [key,[lo,hi]] of Object.entries(limits)){
     const x=chain[key];test(x>=lo&&x<=hi,'Выход за диапазон '+key+' в точке '+i);
     const range=ranges[key]||(ranges[key]=[Infinity,-Infinity]);
     range[0]=min(range[0],x);range[1]=max(range[1],x);
    }
    for(const [k,m,u,w] of segments){
     err=max(err,abs(dist(v[k],v[m])-dist(u,w)));count++;
    }
    const elbowAngle=Math.acos(clamp(dot(unit(sub(v.shoulder,v.elbow)),unit(sub(v.wrist,v.elbow))),-1,1))/deg;
    angleError=max(angleError,abs(elbowAngle+chain.bend-180));
    for(const [key,p] of Object.entries(v))jump=max(jump,dist(p,lastPose[s].pts[key]));
    for(const [key,j,ref] of [['u','elbow',elbow],['f','elbow',elbow],['f','wrist',wrist],['w','wrist',wrist],['d','knee',knee],['q','knee',knee],['d','ankle',ankle],['g','ankle',ankle],['b','shoulder',shoulder],['u','shoulder',shoulder]]){
     const p=applyMat(chain.matrices[key],mirror(ref,s==='R'?-1:1));
     test(dist(p,v[j])<1e-8,'Зазор в суставе '+j);
    }
   }
   lastPose=now;
  }
  for(let s of ['R','L']){
   const series=toeSeries[s];
   for(let i=0;i<interval;i++)if(series[i]>series[(i+1)%interval]&&series[i]>series[(i+interval-1)%interval])extrema[s]++;
   test(extrema[s]===3,'Ритм ног');
  }
  test(err<1e-8&&angleError<1e-8,'Длины или локоть');
  test(jump<1.3&&seam<1e-8&&dv<.2,'Непрерывность на границе цикла');
  test(pose(0).R.pts.hand[1]>120&&pose(1).R.pts.hand[1]>120,'Правая рука впереди');
  const meet=pose(shift);
  test(meet.L.q===0&&meet.L.pts.hand[1]>120&&meet.R.pts.hand[2]<0&&meet.R.pts.wrist[1]<10,'Положение при смене рук');
  const at=n=>pose((n-a)/(b-a));
  const catchPose=at(a===254?259:336).R.pts;
  test(catchPose.wrist[2]<catchPose.shoulder[2]&&catchPose.wrist[0]<first.R.pts.wrist[0],'Погружение и смещение наружу');
  const straighten=at(a===254?276:352).R;
  test(straighten.bend<meet.R.bend&&straighten.pts.wrist[1]<0,'Разгибание у бедра');
  if(a===254)test(at(284).L.bend>70,'Сгибание левой руки');
  if(a===330)test(at(354).R.pts.hand[2]<0&&at(356).R.pts.hand[2]>0,'Окно перехода, модель');
  const level=pose(11/38).R.pts;
  test(abs(level.wrist[1]-level.shoulder[1])<1,'Продольная координата запястья');
  test(pose(.62).R.pts.hand[2]<0&&pose(.675).R.pts.hand[2]>0,'Выход кисти');
  test(pose(.806).R.bend<6&&pose(.806).R.pts.hand[2]>68,'Пронос');
  const startMeshes=rig.update(first).list.map(m=>m.points.slice());
  for(let j=0;j<=16;j++){
   const model=rig.update(pose(j/16),!!(j%2));
   model.list.forEach((m,k)=>{
    test(m.points.every(Number.isFinite)&&m.indices.every(n=>n<m.points.length/8),'Сетка '+m.key);
    if(j===16)test(m.points.every((x,i)=>x===startMeshes[k][i]),'Замыкание сетки '+m.key);
   });
  }
  report.push({a,b,l,shift,positions:interval+1,count,err,angleError,seam,jump,dv,extrema,ranges});
 }
 return report;
}

// Сопоставляем каждую полосу с позой, независимо выбираем записи исходной таблицы.
function verifyCoordination(){
 const test=(ok,message)=>{if(!ok)throw Error(message)};
 const entries=Object.keys(db.muscles),count={poses:0,contexts:0,frames:0,links:0,turns:0};
 const dataOnly=new Set(['BRA','GC','SOL','TA']);
 const rig=swimmerRig();
 for(const code of entries){
  test(!!partOf(code),'Нет звена для '+code);
  for(const side of sides)test(rig.scene.list.some(m=>m.key===code&&m.side===side),'Нет поверхности '+code+' '+side);
  test(dataOnly.has(code)===!db.claims.some(r=>r.code===code),'Статус данных '+code);
 }
 const checkRuns=runs=>{
  test(runs[0].start===0&&runs[runs.length-1].stop===1,'Покрытие шкалы');
  runs.forEach((r,i)=>test(r.start<r.stop&&(!i||runs[i-1].stop===r.start),'Разрыв шкалы'));
 };
 for(const clip of clips){
  const shift=(clip.left-clip.start)/(clip.stop-clip.start);
  const pose=t=>sampleStroke(t,shift);
  const rows=[],timeline={};
  for(const side of sides){
   const clock={arm:armIntervals(side,shift),leg:kickIntervals(side)};
   timeline[side]=clock;
   checkRuns(clock.arm);checkRuns(clock.leg);
   test(clock.leg.length===7,'Число разворотов стопы');
   for(const run of clock.leg.slice(1)){
    const before=legGroup(pose(run.start-1e-7)[side]),after=legGroup(pose(run.start+1e-7)[side]);
    test(before!==after&&run.phase===after,'Момент смены направления');count.turns++;
   }
   for(const code of entries)for(const context of contextsFor(code)){
    const runs=muscleIntervals(code,context,clock[context]);
    checkRuns(runs);
    rows.push({code,side,context,runs,data:db.claims.filter(r=>r.code===code)});
   }
  }
  const at=(runs,t)=>runs.find(r=>t>=r.start&&t<r.stop);
  const options={chain:'diagonal',part:'arm',mode:'chains',pick:'',dual:false,side:'R'};
  for(let i=0;i<=1000;i++){
   const p=i/1000,t=wrap(p),frame=describeFrame(pose(p),options);
   count.poses++;
   for(const side of sides){
    const time=frame.times[side];
    test(at(timeline[side].arm,t).phase===time.index,'Шкала руки '+side+' '+p);
    test(at(timeline[side].leg,t).phase===time.leg,'Шкала ноги '+side+' '+p);
   }
   for(const {code,side,context,runs,data} of rows){
    const actual=at(runs,t).marks,time=frame.times[side];
    const expected=data.filter(r=>{
     if(context==='leg')return r.phase===time.leg;
     if(r.level==='A')return r.group==='I'?time.index<2:time.index===5;
     return r.phase===['entry','early','late','','','air'][time.index];
    });
    test(expected.length===actual.length&&expected.every(r=>actual.includes(r)),'Несовпадение отметок '+code+' '+side+' '+p);
    count.contexts++;
   }
  }
  for(let n=clip.start;n<=clip.stop;n++){
   const sample=pose((n-clip.start)/(clip.stop-clip.start));
   count.frames++;
   for(const side of sides)for(const chain of Object.keys(chains)){
    const {times,links}=describeFrame(sample,{...options,chain,side,dual:true});
    test(links.length===(chain==='diagonal'?4:2),'Количество звеньев');
    for(const link of links){
     const {part,matches}=link;
     if(chain==='diagonal')test(link.side===(part==='leg'?opposite(side):side),'Сторона диагонали');
     else test(part===chain&&links[0].side!==links[1].side,'Парные звенья');
     for(const {id,context,marks} of matches){
      test(partOf(id)===part&&marks.length>0&&!dataOnly.has(id),'Состав группы');
      test(marks.every(m=>evidenceFor(id,context,times[link.side]).includes(m)),'Другая фаза');
     }
     count.links++;
    }
   }
  }
  const meet=describeFrame(pose(shift),options);
  test(stamp(evidenceFor('TB','arm',meet.times.R))==='Т','Правая рука при смене');
  test(stamp(evidenceFor('TB','arm',meet.times.L))==='I','Левая рука при смене');
 }
 return count;
}

function verifyPlayback(){
 const test=(ok,msg)=>{if(!ok)throw Error(msg)};
 const report={anchors:0,returns:0,replays:0};
 for(const clip of clips){
  const move=(clip.left-clip.start)/(clip.stop-clip.start),runs={arm:{},leg:{}};
  for(const s of sides){
   runs.arm[s]=armIntervals(s,move);runs.leg[s]=kickIntervals(s);
  }
  const clock=cycleClock(clip,runs);
  for(const t of new Set(clock.anchors)){
   const after=clock.scrub(round(10000*t)/100);
   test(abs(after-t)<1e-10,'Округление ползунка на '+t);
   for(const s of sides){
    const pose=sampleStroke(after,move),state=timingAt(pose[s]);
    test(state.index===runs.arm[s].find(r=>wrap(t)<r.stop).phase,'Фаза руки в точке '+t);
    test(state.leg===runs.leg[s].find(r=>wrap(t)<r.stop).phase,'Направление стопы в точке '+t);
   }
   report.anchors++;
   for(const d of [-1,1]){
    let p=t,steps=0;
    while(steps<18&&p+.01*d>=0&&p+.01*d<=1){p=clock.step(p,d);steps++}
    if(!steps)continue;
    while(steps--)p=clock.step(p,-d);
    test(abs(t-p)<1e-10,'Обратная перемотка через '+t);
    report.returns++;
   }
  }
  for(let n=clip.start;n<=clip.stop;n++){
   test(clock.nearest(clock.at(n))===n&&clock.isFrame(clock.at(n)),'Номер кадра '+n);
  }
  for(const reverse of [false,true])for(const loop of [false,true]){
   for(const [a,b] of [[0,1],[move,clock.at(clip.left+4)]]){
    const seg={a,b},start=reverse?b:a,end=reverse?a:b;
    test(playbackStart(end,reverse,seg)===start,'Перезапуск');
    for(const k of [.25,1,1.125,3.75]){
     const p=advancePlayback(start,k*(b-a),{reverse,loop},seg);
     const value=start+(end-start)*(loop?k%1:min(1,k));
     test(abs(p.t-value)<1e-9&&p.stop===(!loop&&k>=1),'Граница участка А–Б');
     report.replays++;
    }
   }
  }
 }
 return report;
}
