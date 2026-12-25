// Границы учебных фаз общие для 3D, карточек и хронограммы.
const stages=[
 [0,'Вытяжение','#357b8d','Рука впереди, кисть погружается. Посмотрите, как плечо опускается вслед за разворотом грудной клетки.'],
 [6/38,'Подтягивание','#106a69','Локоть сгибается, кисть смещается наружу и к ногам. С торца видно, как предплечье меняет направление относительно плеча.'],
 [11/38,'Отталкивание','#285080','Запястье проходит уровень плеча и движется к бедру. На второй половине этого участка локоть постепенно разгибается.'],
 [22/38,'У бедра','#8c6140','Рука почти прямая. Кисть приближается к бедру, а другая рука уже впереди. Точная длительность перехода по видео неизвестна.'],
 [.615,'Подъём','#875878','Кисть поднимается к поверхности. На исходных кадрах пальцы скрываются за брызгами. Момент выхода задан в модели.'],
 [.65,'Пронос','#5e5890','Почти прямая рука идёт над водой. Приблизьте плечи и проследите, как поворачивается кисть перед входом.']
];
const phaseOf=q=>{
 let i=0;while(i<stages.length-1&&q+1e-9>=stages[i+1][0])i++;
 return i;
};
function legHeight(k){
 const [a,b,c]=evaluate(kickKeys,k);
 const shin=add(sub(ankle,knee),rx(sub(toeRef,ankle),c*deg));
 return rx(add(sub(knee,hip),rx(shin,b*deg)),-a*deg)[2];
}
const legGroup=limb=>legHeight(limb.k+.0001)>legHeight(limb.k-.0001)?'up':'down';
const sides=['R','L'];
const opposite=s=>s==='R'?'L':'R';
const parts={
 leg:{title:'Стопа · голень · бедро',example:'RF',regions:['Голень','Бедро']},
 core:{title:'Таз · грудная клетка',example:'EO',regions:['Корпус']},
 shoulder:{title:'Грудная клетка · лопатка · плечо',example:'SA',regions:['Лопатка','Манжета плеча']},
 arm:{title:'Рука · гребок и пронос',example:'TB',regions:['Рука','Плечевой сустав','Предплечье']}
};
const chains={diagonal:{title:'Диагональ · рука и другая нога'},...parts};
const partOf=id=>Object.keys(parts).find(p=>parts[p].regions.includes(db.muscles[id].region));
const legPhase=phase=>phase==='up'||phase==='down';
const phaseKeys=['entry','early','late',null,null,'air'];
const bandKeys=['I','I','late','transition','transition','II'];
function timingAt(limb){
 const index=phaseOf(limb.q);
 return {index,arm:phaseKeys[index],band:bandKeys[index],leg:legGroup(limb)};
}
// Разделяем контексты мышц туловища. Одна отметка ЭМГ может соседствовать с тренерской.
function evidenceIndex(){
 const records={};
 for(const id of Object.keys(db.muscles))records[id]={arm:[],leg:[]};
 for(const record of db.claims)records[record.code][legPhase(record.phase)?'leg':'arm'].push(record);
 return records;
}
const records=evidenceIndex();
function contextsFor(code){
 const info=records[code];
 if(info.arm.length&&info.leg.length)return ['arm','leg'];
 return [info.leg.length||partOf(code)==='leg'?'leg':'arm'];
}
function evidenceFor(code,context,time){
 return records[code][context].filter(r=>r.level==='A'?r.group===time.band:r.phase===time[context]);
}
function stamp(matches){
 return matches.map(r=>r.level==='A'?r.group:'Т').join(' + ')||'·';
}
function evidenceTitle(r,side){
 if(r.level==='C')return 'Тренерское объяснение · '+db.phases[r.phase].toLowerCase();
 return 'Группа '+r.group+(side==='R'?' · ЭМГ справа':' · аналогия с ЭМГ справа');
}
function routeSides(chain,side,dual){
 if(chain==='diagonal')return Object.keys(parts).map(part=>[part,part==='leg'?opposite(side):side]);
 return (dual?sides:[side]).map(s=>[chain,s]);
}
function chainLinks(times,{chain,side,dual}){
 return routeSides(chain,side,dual).map(([part,s])=>{
  const matches=[];
  for(const id of Object.keys(records)){
   if(partOf(id)!==part)continue;
   for(const context of contextsFor(id)){
    // У диагонали две разные стороны. Не переносим данные о ноге на мышцы живота другой стороны.
    if(chain==='diagonal'&&part==='core'&&context==='leg')continue;
    const marks=evidenceFor(id,context,times[s]);
    if(marks.length)matches.push({id,context,marks});
   }
  }
  return {part,side:s,matches};
 });
}
function describeFrame(sample,settings){
 const times={R:timingAt(sample.R),L:timingAt(sample.L)};
 const {side,pick,mode}=settings,group=pick==='leg'?times[side].leg:times[side].band;
 const links=mode==='chains'?chainLinks(times,settings):[];
 const pinOnly=mode!=='chains'&&!!db.muscles[pick]&&!contextsFor(pick).some(c=>evidenceFor(pick,c,times[side]).length);
 return {sample,times,group,links,pinOnly};
}
// Время разворотов стопы находим из той же функции высоты, что и в текущей позе.
function kickIntervals(side){
 const direction=t=>legGroup({k:kickPhase(t,side)});
 const runs=[];
 let first=0,phase=direction(0);
 for(let i=1;i<=180;i++){
  const now=direction(i/180);
  if(phase===now)continue;
  let lo=(i-1)/180,hi=i/180;
  for(let n=0;n<36;n++){
   const mid=(lo+hi)/2;
   if(direction(mid)===phase)lo=mid;else hi=mid;
  }
  runs.push({start:first,stop:hi,phase});
  first=hi;phase=now;
 }
 runs.push({start:first,stop:1,phase});
 return runs;
}
function armIntervals(side,shift){
 const delta=side==='L'?shift:0;
 const cuts=stages.map(([t])=>wrap(t+delta)).filter(t=>t>1e-10&&t<1-1e-10).sort((a,b)=>a-b);
 return [0,...cuts].map((start,i)=>{
  const stop=cuts[i]??1;
  return {start,stop,phase:phaseOf(wrap((start+stop)/2-delta))};
 });
}
function muscleIntervals(id,context,runs){
 const result=[];
 for(const {start,stop,phase} of runs){
  const state=context==='leg'?{leg:phase}:{band:bandKeys[phase],arm:phaseKeys[phase]};
  const marks=evidenceFor(id,context,state);
  const last=result[result.length-1];
  if(last&&last.marks.length===marks.length&&marks.every((r,i)=>r===last.marks[i]))last.stop=stop;
  else result.push({start,stop,marks});
 }
 return result;
}
