// Полосы перестраиваются только при смене отрезка или мышцы.
let intervals,chartId='',chartRows=[],stripKey='';
function diagramRow(container,side,short,name,context,code=''){
 const row=document.createElement('div'),label=document.createElement('b');
 const rail=document.createElement('div'),now=document.createElement('small');
 row.className='track';rail.className='rail';label.title=name;
 label.innerHTML='<i class="'+side.toLowerCase()+'"></i>'+short;
 label.append(now);row.append(label,rail);container.append(row);
 rail.id=(code?'band'+context:context==='arm'?'track':'kick')+side;
 const data={rail,now,row,side,name,context,code,regions:[]};
 chartRows.push(data);return data;
}
function trackJump(row,t){
 const {side,code,context}=row;
 if(code){
  if(controls.pick!==code||controls.tab!=='muscles')selectMuscle(code,side);
  else sideUpdate(side);
 }else if(controls.mode==='chains'){
  const cross=controls.chain==='diagonal';
  sideUpdate(cross&&context==='leg'?opposite(side):side);
  if(cross)controls.part=context;
  else if(context==='leg'&&controls.chain!=='leg'||context==='arm'&&controls.chain==='leg')chainUpdate(context);
 }else sideUpdate(side);
 seek(t);
}
function drawInterval(row,run,txt,title,css,fill){
 const {rail}=row,{start,stop}=run,w=stop-start;
 const b=button(rail,txt,e=>{
  const rect=rail.getBoundingClientRect();
  const time=e.detail===0?(start+stop)/2:clamp((e.clientX-rect.left)/rect.width,start,stop);
  trackJump(row,time);
 });
 b.className=css;
 b.style.left=(start*100)+'%';b.style.width=(w*100)+'%';
 if(fill)b.style.setProperty('--fill',fill);
 b.title=row.name+' · '+title+' · '+fmt(start*100)+'–'+fmt(stop*100)+'%';
 b.setAttribute('aria-label',b.title);
 row.regions.push({start,stop,b});
}
function drawTracks(){
 const move=offset();
 $('timing').textContent='Левая впереди · кадр '+clip.left+' · '+fmt(100*move)+'%';
 const box=$('movementTracks');box.replaceChildren();chartRows=[];chartId='';
 intervals={arm:{},leg:{}};
 for(const context of ['arm','leg'])for(const s of sides){
  const arm=context==='arm',label=whichName(s)+(arm?' рука':' стопа');
  const row=diagramRow(box,s,label,label,context);
  const runs=arm?armIntervals(s,move):kickIntervals(s);
  intervals[context][s]=runs;
  for(const run of runs){
   if(arm){
    const [,title,color]=stages[run.phase],w=run.stop-run.start;
    drawInterval(row,run,w>=.12?title:'',title,'armRun',color);
   }else{
    const up=run.phase==='up',wide=run.stop-run.start>.08;
    drawInterval(row,run,wide?(up?'↑':'↓'):'',up?'Вверх':'Вниз',up?'rise':'fall');
   }
  }
 }
}
function drawMuscleTracks(code){
 chartId=code;stripKey='';$('chartPick').value=code;
 const box=$('muscleTracks'),contexts=contextsFor(code),m=db.muscles[code];
 chartRows=chartRows.filter(row=>!row.code);box.replaceChildren();
 for(const context of contexts)for(const s of sides){
  const tag=contexts.length===2?(context==='arm'?' · гребок':' · нога'):'';
  const row=diagramRow(box,s,code+' '+(s==='R'?'П':'Л')+tag,m.name+' '+sideAdverb(s)+tag,context,code);
  fillEvidenceRail(row);
 }
 const absent=!records[code].arm.length&&!records[code].leg.length;
 $('chartNote').textContent=(absent?'Для этой мышцы доступно только анатомическое описание. ':
  contexts.length===2?'Отдельные строки показывают связь с гребком и с движением ноги. ':'')+
  'I и II — примеры фаз для групп ЭМГ справа. Слева показана аналогия с полосатой заливкой. Ритм ног условный. Штриховка без буквы означает отсутствие данных. Индивидуальные пики и сила не измерены.';
}
function fillEvidenceRail(row){
 const {code,context,side:s}=row;
 for(const run of muscleIntervals(code,context,intervals[context][s])){
   const label=stamp(run.marks);
   const title=run.marks.map(r=>evidenceTitle(r,s)).join(' / ')||'Нет сведений для этой фазы';
   const a=run.marks.find(r=>r.level==='A');
   const css=a?'band'+a.group:run.marks.length?'coach':'unknown';
   drawInterval(row,run,label,title,css+(a&&s==='L'?' analog':'')+(run.stop-run.start<.042?' tiny':''));
 }
}
function syncStrip(frame,code,pinned){
 const strip=$('strip'),bands=$('stripBands'),side=pinSide();
 strip.hidden=false;
 const contexts=contextsFor(code),m=db.muscles[code],key=[code,side,pinned].join('/');
 if(stripKey!==key){
  stripKey=key;bands.replaceChildren();
  $('stripMuscle').textContent=(pinned?'':'Пример · ')+m.short+' '+sideAdverb(side);
  $('stripMuscle').title=m.name+' · Выбрать мышцу на модели';
  for(const context of contexts){
   const rail=document.createElement('div');rail.className='rail';bands.append(rail);
   const name=m.name+' '+sideAdverb(side)+(context==='arm'?' · гребок':' · нога');
   fillEvidenceRail({code,side,context,name,rail,regions:[]});
  }
 }
 bands.style.setProperty('--phase',position);
 $('stripStatus').textContent=contexts.map(c=>{
  const marks=evidenceFor(code,c,frame.times[side]);
  if(contexts.length>1)return (c==='arm'?'Гребок ':'Нога ')+stamp(marks);
  if(!marks.length)return 'Нет отметки';
  if(marks[0].level==='C')return 'Т · тренерский разбор';
  return marks[0].group+(side==='R'?' · ЭМГ справа':' · аналогия')+(marks.length>1?' + Т':'');
 }).join('  /  ');
}
function exampleCode(){
 const {mode,pick,part}=controls;
 if(mode==='chains')return db.muscles[pick]&&partOf(pick)===part?pick:parts[part].example;
 return db.muscles[pick]?pick:pick==='leg'?'RF':'TB';
}
function pinSide(){
 return controls.mode==='chains'&&controls.chain==='diagonal'&&controls.part==='leg'?opposite(controls.side):controls.side;
}
function syncTracks(frame){
 const code=exampleCode(),pinned=controls.mode==='muscles'&&controls.pick===code;
 if(chartId!==code)drawMuscleTracks(code);
 syncStrip(frame,code,pinned);
 $('chartLabel').textContent=pinned?'Выбрана мышца':'Пример на шкале';
 $('pinChart').hidden=pinned;
 for(const {side,now,context,code,row,regions} of chartRows){
  const time=frame.times[side];
  now.textContent=code?stamp(evidenceFor(code,context,time)):context==='arm'?stages[time.index][1]:time.leg==='up'?'↑ Вверх':'↓ Вниз';
  const current=frame.links.length?frame.links.some(link=>link.side===side&&(code?partOf(code)===link.part:(link.part==='leg')===(context==='leg'))):controls.side===side;
  row.classList.toggle('chosen',current);
  const t=wrap(position);
  for(const region of regions){
   const inside=t>=region.start&&t<region.stop;
   if(inside!==region.selected){
    region.selected=inside;region.b.setAttribute('aria-current',inside);
   }
  }
 }
}
