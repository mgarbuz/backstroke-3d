const $=id=>document.getElementById(id);
const controls={layer:'muscle',side:'R',trace:'',water:true,joints:false,pan:false,loop:true,light:true,xray:false,pick:'',tab:'chains',mode:'chains',
 reverse:false,inset:false,
 chain:'diagonal',part:'arm',dual:false,dim:false,vectors:true};
let clip=clips[1],position=.78,playing=false,last=null,raf=0,timer=0,photoKey='',cardKey='';
const offset=()=>(clip.left-clip.start)/(clip.stop-clip.start);
const fmt=(value,n=1)=>Number(value).toFixed(n).replace('.',',');
const whichName=s=>s==='R'?'Правая':'Левая';
const angleText=a=>(round(a)>0?'+':'')+round(a)+'°';
const groups={
 I:{name:'Рука и корпус',title:'ЭМГ · Группа I',help:'В начале гребка разберите совместную работу мышц руки, спины, груди и живота.',ids:db.claims.filter(r=>r.group==='I').map(r=>r.code)},
 II:{name:'Рука и лопатка',title:'ЭМГ · Группа II',help:'Во время проноса сопоставьте положение лопатки и почти прямого локтя. Эта группа заметна уже к концу подводного движения.',ids:db.claims.filter(r=>r.group==='II').map(r=>r.code)},
 late:{name:'Завершение гребка',title:'Тренерский разбор',help:'Рассмотрите приведение плеча, положение кисти и роль трицепса при разгибании локтя.'},
 transition:{name:'Переход у бедра',title:'Момент выхода скрыт',help:'Для этого короткого перехода отдельный состав группы не установлен. Выберите мышцу из списка, чтобы проследить её положение.',ids:[]},
 up:{name:'Стопа вверх',title:'Ноги · Тренерский разбор',help:'Сопоставьте подъём бедра, сгибание колена и последующее разгибание. Отдельно проследите положение таза.'},
 down:{name:'Стопа вниз',title:'Ноги · Тренерский разбор',help:'Обратите внимание на опускание бедра и положение колена. В модели ноги работают попеременно.'}
};
for(const key of ['late','up','down'])groups[key].ids=db.claims.filter(r=>r.phase===key&&r.level==='C').map(r=>r.code);
function markGroup(id,field,value){
 for(const item of $(id).children)item.setAttribute('aria-pressed',item.dataset[field]===value);
}
function group(id,field,onClick){
 for(const item of $(id).children)item.onclick=()=>onClick(item.dataset[field]);
}
function button(container,title,click){
 const el=document.createElement('button');el.textContent=title;el.onclick=click;container.append(el);return el;
}
function option(container,value,title){
 const el=document.createElement('option');el.value=value;el.textContent=title;container.append(el);
}
function sideUpdate(side){
 controls.side=side;markGroup('sides','side',side);
 sides.forEach((s,i)=>$('sides').children[i].innerHTML='<i class="'+s.toLowerCase()+'"></i>'+sideLabel(s));
 schedule();
}
function tabUpdate(id){
 if(controls.tab!==id)$('inspector').scrollTop=0;
 if(id==='chains'||id==='muscles')controls.mode=id;
 controls.tab=id;markGroup('tabs','tab',id);
 for(const k of ['tech','muscles','video','chains'])$(k).hidden=k!==id;
 $('sides').hidden=id==='video';sideUpdate(controls.side);
}
// Техника и кадр заменяют только пояснение. Сторона и подсветка сохраняются.
function showTab(id){
 if(id==='chains'&&controls.mode==='muscles'){returnToChain();return}
 if(id==='muscles'&&controls.mode==='chains'){
  const {pick,part}=controls,side=pinSide();
  const previous=db.muscles[pick]&&partOf(pick)===part;
  const code=previous?pick:part==='leg'?'leg':part==='arm'?'':exampleCode();
  controls.side=side;
  setPick(code,false);
 }
 tabUpdate(id);
}
function layerUpdate(id){
 controls.layer=id;markGroup('layers','layer',id);schedule();
}
function setPick(code,highlight){
 controls.pick=code;$('pick').value=code;
 $('followMuscle').textContent=fit==='target'?'Всё тело':db.muscles[code]?'К мышце':'Приблизить';
 if(highlight){
  controls.light=$('light').checked=true;
  controls.xray=$('xray').checked=!!db.muscles[code];
 }
}
function selectMuscle(code,side){
 pause();setPick(code,true);
 controls.side=side;tabUpdate('muscles');layerUpdate('muscle');
}
function updateCard({times,group:groupName}){
 const {side,pick}=controls,time=times[side],cue=groups[groupName],m=db.muscles[pick];
 const key=[side,pick,groupName,time.index,m?time.leg:''].join('|');if(cardKey===key)return;cardKey=key;
 const choices=$('choices'),basis=$('basis');
 choices.replaceChildren();basis.replaceChildren();
 $('latin').textContent=m?m.latin:'';
 $('muscleName').textContent=m?m.name:cue.name;
 $('groupTitle').textContent=m?m.region+' · '+pick+' · '+sideAdverb(side):cue.title;
 $('muscleRole').textContent=m?m.action:cue.help;
 $('attachments').hidden=!m;
 if(m){
  $('origin').textContent='Начало — '+m.origin+'.';
  $('insertion').textContent='Прикрепление — '+m.insertion+'.';
  $('sourceAnatomy').href=db.sources[m.anatomy].url;
  const related=new Set();
  for(const context of contextsFor(pick)){
   const block=document.createElement('div'),title=document.createElement('b');
   const marks=evidenceFor(pick,context,time);
   title.textContent=context==='arm'?'Гребок · '+stages[time.index][1]:'Нога · '+footText(time.leg);
   block.append(title);
   if(!marks.length)block.append('Нет отметки для этой фазы. Активность неизвестна.');
   for(const mark of marks){
    const p=document.createElement('div');
    addSource(p,mark.source,evidenceTitle(mark,side));
    p.append(' '+(mark.level==='A'?m.studyNote:mark.role));block.append(p);
    for(const r of db.claims){
     if(r.code===pick||r.level!==mark.level)continue;
     if(mark.level==='A'?r.group===mark.group:r.phase===mark.phase&&r.role===mark.role)related.add(r.code);
    }
   }
   basis.append(block);
  }
  if(related.size){
   const label=document.createElement('b');label.textContent='В той же группе';choices.append(label);
   for(const id of related)muscleButton(choices,id,side);
  }
 }else{
  for(const id of cue.ids)muscleButton(choices,id,side);
  const measured=groupName==='I'||groupName==='II';
  basis.textContent=measured?(side==='R'?'ЭМГ правой стороны в исследовании Matsuura.':'Для левой стороны показана аналогия с записью ЭМГ справа.')+' Цвет отмечает состав группы. Время отдельных пиков неизвестно. '
   :pick==='leg'?'Направление определено по движению стопы относительно таза модели. Шесть ударов заданы для примера. '
   :'Видеозапись показывает движение. По ней нельзя измерить активность мышцы. ';
  if(cue.ids.length)addSource(basis,measured?'M':pick==='leg'?'K':'P','Источник');
 }
 $('more').href=m?'analysis.html?muscle='+pick+'#muscles':'analysis.html#muscles';
 $('anatomy').href=m?'anatomy.html?muscle='+pick+'&side='+side:'anatomy.html';
}
function makeUI(){
 initChains();
 for(const [i,[,title,color]] of stages.entries()){
  const el=document.createElement('span');el.innerHTML='<i style="background:'+color+'"></i>'+title;$('key').append(el);
  button($('steps'),title,()=>jumpStep(i));
 }
 for(const select of [$('pick'),$('chartPick')]){
  const regions={};
  for(const [code,m] of Object.entries(db.muscles)){
   if(!regions[m.region]){
    const el=document.createElement('optgroup');el.label=m.region;regions[m.region]=el;select.append(el);
   }
   option(regions[m.region],code,m.short+' · '+code);
  }
 }
 for(const [id,rows] of [['elbows',[['rElbow','Правый'],['lElbow','Левый']]],['angles',[['chest','Грудь'],['pelvis','Таз'],['difference','Разность']]]]){
  for(let [k,name] of rows){
   const div=document.createElement('div'),small=document.createElement('small'),num=document.createElement('b');
   small.textContent=name;num.id=k;div.append(small,num);$(id).append(div);
  }
 }
}
function updateFilm(n){
 if(controls.tab!=='video'&&!controls.inset)return;
 const [f,a,b,title,note]=clip.events.reduce((best,e)=>abs(e[0]-n)<abs(best[0]-n)?e:best);
 $('event').value=clock.isFrame(position)&&n===f?String(f):'';
 if(photoKey===n)return;
 photoKey=n;
 $('closeInset').textContent='Кадр '+n+'  ×';
 $('frameNumber').textContent='Кадр '+n;
 $('before').disabled=n<=clip.start;$('after').disabled=n>=clip.stop;
 $('observation').textContent=(n>=a&&n<=b?'':'Ближайшее событие · ')+title+' ('+f+'). '+note;
 const pts=clip.arm[n],feet=clip.feet[n];
 $('missing').hidden=!!(pts||feet);
 $('mark').innerHTML=pts?'<polyline points="'+pts.map(p=>p.join(',')).join(' ')+'" stroke="#142433" stroke-width="10" fill="none"/><polyline points="'+pts.map(p=>p.join(',')).join(' ')+'" stroke="#fff" stroke-width="5" fill="none"/>'+
  pts.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="10" stroke="#123141" stroke-width="3" fill="'+['#ffda72','#ff8162','#57ffe0'][i]+'"/>').join(''):'';
 if(feet)for(const [x,y] of feet)$('mark').innerHTML+='<circle cx="'+x+'" cy="'+y+'" r="10" stroke="#123141" stroke-width="3" fill="#95d9ff"/>';
 if(pts){
  const [a,b,c]=pts,r=unit([a[0]-b[0],a[1]-b[1],0]),v=unit([c[0]-b[0],c[1]-b[1],0]);
  $('marked').textContent='Локоть справа в кадре ≈ '+5*round(Math.acos(clamp(dot(r,v),-1,1))/deg/5)+'° · ручная разметка 2D';
 }else $('marked').textContent='На этом кадре нет ручных отметок локтя.';
 $('openVideo').href='analysis.html?frame='+n;
}
function changeClip(id){
 clip=clips[id];$('clip').value=String(id);
 photoKey='';prepareCycle();fitView();drawTracks();initTransport();
 $('event').replaceChildren();option($('event'),'','Перейти к событию…');
 for(const [n,,,label] of clip.events)option($('event'),n,n+' · '+label);
 schedule();
}
function stepLeg(){
 if(controls.mode==='chains')return controls.part==='leg';
 return legFocus(controls.pick);
}
function jumpStep(i){
 if(stepLeg())seek(intervals.leg[pinSide()][i+1].start+1e-8);
 else seek(wrap(stages[i][0]+(controls.side==='L'?offset():0)));
}
function syncSteps(index){
 const leg=stepLeg(),s=leg?pinSide():controls.side;
 const runs=intervals.leg[s];
 if(leg){
  const i=runs.findIndex(run=>wrap(position)<run.stop);
  index=i===0?5:i-1;
 }
 for(let j=0;j<6;j++){
  const b=$('steps').children[j];
  const title=leg?(runs[j+1].phase==='up'?'↑ Вверх ':'↓ Вниз ')+(floor(j/2)+1):stages[j][1];
  if(b.textContent!==title)b.textContent=title;
  b.setAttribute('aria-current',index===j);
 }
 $('stepLabel').textContent=whichName(s)+(leg?' стопа · смена направления':' рука · фазы гребка');
}
function sync(frame){
 const {sample,links,times}=frame;
 const side=controls.side,other=opposite(side),q=sample[side].q,i=times[side].index,stage=stages[i];
 const n=frameAtTime(position);
 $('editPose').href='anatomy.html?pose=cycle&clip='+clips.indexOf(clip)+'&t='+position+'&side='+pinSide();
 $('scrub').value=100*position;$('percent').textContent=fmt(100*position)+'%';
 $('time').textContent=fmt(clip.duration*position,2)+' / '+fmt(clip.duration,2)+' с';
 syncTransport(n);
 $('needle').style.setProperty('--phase',position);
 $('prev').disabled=position<=0;$('next').disabled=position>=1;
 $('scrub').setAttribute('aria-valuetext',fmt(100*position)+'%, кадр '+n);
 syncSteps(i);
 $('focusName').textContent=whichName(side)+' рука · '+fmt(q*100)+'% её цикла';
 $('phaseTitle').textContent=stage[1];$('lesson').textContent=stage[3];
 $('other').textContent=whichName(other)+' рука · '+stages[phaseOf(sample[other].q)][1].toLowerCase();
 $('rElbow').textContent=round(180-sample.R.bend)+'°';$('lElbow').textContent=round(180-sample.L.bend)+'°';
 $('chest').textContent=angleText(sample.chest);$('pelvis').textContent=angleText(sample.pelvis);
 $('difference').textContent=angleText(sample.chest-sample.pelvis);
 if(links.length){
  const focus=selectedLink(links);
  $('caption').textContent=controls.chain==='diagonal'?
   whichName(side)+' рука · '+stage[1]+'  /  '+whichName(other)+' стопа '+(times[other].leg==='up'?'↑':'↓'):
   linkName(focus)+' · '+linkValue(frame,focus);
  $('caption').style.color=colors[focus.side];
  syncChains(frame);
 }else{
  const show=controls.layer==='muscle'&&controls.light;
  const m=db.muscles[controls.pick],leg=legFocus(controls.pick);
  const focus=m?m.short:groups[frame.group].name;
  const phase=leg?footText(times[side].leg):stage[1];
  $('caption').textContent=(side==='R'?'Справа':'Слева')+' · '+phase+(show&&(!leg||m)?'  /  '+focus:'');
  $('caption').style.color=show&&frame.pinOnly?'#e1c9ff':colors[side];
  $('pinMeaning').hidden=!m||!show;
  $('pinMeaning').textContent=frame.pinOnly?'Лиловым показано расположение мышцы. Данных об активности в этой фазе нет.':'Цвет показывает выбранную мышцу. Интенсивность и тип сокращения неизвестны.';
  if(controls.tab==='muscles')updateCard(frame);
 }
 syncTracks(frame);updateFilm(n);
}
function render(quick){
 const frame=describeFrame(sampleStroke(position,offset()),controls);
 drawModel(frame,quick);sync(frame);
}
function schedule(quick=false){
 clearTimeout(timer);
 if(playing)return;
 cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>render(quick));
 if(quick)timer=setTimeout(()=>schedule(false),135);
}
function playIcon(){
 $('play').innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(playing?'M5 3h5v18H5zM14 3h5v18h-5z':'M5 3l16 9-16 9z')+'"/></svg>';
 $('play').setAttribute('aria-label',playing?'Пауза':controls.reverse?'Воспроизвести назад':'Воспроизвести');
 $('play').title=$('play').getAttribute('aria-label');
 $('play').classList.toggle('backward',controls.reverse);
}
function pause(){
 playing=false;last=null;clearTimeout(timer);cancelAnimationFrame(raf);playIcon();schedule();
}
function seek(t,quick=false){
 if(playing)pause();
 position=clock.exact(t);schedule(quick);
}
function tick(now){
 if(!playing)return;
 if(last!==null){
  const dt=max(0,now-last)*Number($('speed').value)/(clip.duration*1000);
  const result=advancePlayback(position,dt,controls,segment);
  position=clock.exact(result.t);
  if(result.stop){pause();return}
 }
 last=now;
 render(true);raf=requestAnimationFrame(tick);
}
function toggle(){
 if(playing){pause();return}
 position=playbackStart(position,controls.reverse,segment);
 clearTimeout(timer);cancelAnimationFrame(raf);
 playing=true;last=null;playIcon();raf=requestAnimationFrame(tick);
}
function fullChange(){
 const full=inFullView();
 togglePanels(false);
 $('full').title=full?'Выйти из полноэкранного режима':'На весь экран';$('full').setAttribute('aria-label',$('full').title);schedule();
}
function connect(){
 group('tabs','tab',showTab);
 group('sides','side',sideUpdate);group('layers','layer',layerUpdate);group('views','view',setCamera);
 $('theme').onclick=()=>document.documentElement.classList.toggle('dark');
 $('clip').onchange=e=>{pause();changeClip(Number(e.target.value))};
 $('play').onclick=toggle;connectTransport();connectReview();
 $('speed').onchange=()=>{last=null};
 $('event').onchange=e=>{if(e.target.value!=='')frameSeek(Number(e.target.value))};
 $('before').onclick=()=>frameStep(-1);
 $('after').onclick=()=>frameStep(1);
 for(const name of ['water','joints','pan','loop']){
  $(name).onclick=()=>{controls[name]=!controls[name];$(name).setAttribute('aria-pressed',controls[name]);schedule()};
 }
 for(const name of ['light','xray'])$(name).onchange=()=>{
  controls[name]=$(name).checked;
  if(controls[name]){controls.light=$('light').checked=true;layerUpdate('muscle')}
  schedule();
 };
 $('pick').onchange=e=>selectMuscle(e.target.value,controls.side);
 $('chartPick').onchange=e=>selectMuscle(e.target.value,pinSide());
 $('pinChart').onclick=()=>selectMuscle(chartId,pinSide());
 $('stripMuscle').onclick=$('pinChart').onclick;
 $('clear').onclick=()=>selectMuscle(legFocus(controls.pick)?'leg':'',controls.side);
 $('openMuscles').onclick=()=>selectMuscle('',controls.side);
 $('end').onclick=()=>{setCamera('end');controls.joints=true;$('joints').setAttribute('aria-pressed',true)};
 $('trace').onchange=e=>{controls.trace=e.target.value;schedule()};
 $('full').onclick=async()=>{
  if(document.fullscreenElement)await document.exitFullscreen();
  else if($('player').classList.contains('wide'))$('player').classList.remove('wide');
  else try{await $('player').requestFullscreen()}catch{$('player').classList.add('wide')}
  fullChange();
 };
 document.addEventListener('fullscreenchange',fullChange);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('player').classList.contains('wide')){$('player').classList.remove('wide');fullChange();return}
  if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||['SELECT','SUMMARY','TEXTAREA'].includes(e.target.tagName)||e.target.isContentEditable)return;
  if(e.target.tagName==='INPUT'&&e.target.type!=='checkbox'&&e.target.id!=='scrub')return;
  if(e.code==='KeyH'&&inFullView()){
   if(!e.repeat)togglePanels(!panelsHidden);
   return;
  }
  if(e.code==='Space'){
   if(!e.repeat&&!['BUTTON','A'].includes(e.target.tagName)&&e.target.type!=='checkbox'){e.preventDefault();toggle()}
   return;
  }
  const step=d=>e.shiftKey?frameStep(d):percentStep(d,true);
  const action={ArrowLeft:()=>step(-1),ArrowRight:()=>step(1),Home:()=>seek(0),End:()=>seek(1),
   '+':()=>zoomBy(1.2),'=':()=>zoomBy(1.2),'-':()=>zoomBy(1/1.2),'0':resetCamera,
   '1':()=>setCamera('oblique'),'2':()=>setCamera('side'),'3':()=>setCamera('top'),
   '4':()=>setCamera('below'),'5':()=>setCamera('end')}[e.key];
  if(action){e.preventDefault();action()}
 });
 window.addEventListener('resize',()=>schedule(true));
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>schedule()).observe($('space'));
 connectView();
}
function initMotion(){
 makeUI();connect();playIcon();
 const params=new URLSearchParams(location.search),f=Number(params.get('frame'));
 const idx=clips.findIndex(c=>f>=c.start&&f<=c.stop&&Number.isInteger(f));
 if(idx>=0)position=(f-clips[idx].start)/(clips[idx].stop-clips[idx].start);
 const fromEditor=params.has('t')&&Number.isFinite(Number(params.get('t')))&&idx<0;
 if(fromEditor)position=clamp(Number(params.get('t')));
 changeClip(idx>=0?idx:fromEditor&&params.get('clip')==='0'?0:1);setCamera('oblique');
 const route=params.get('chain'),hasChain=Object.hasOwn(chains,route);
 chainUpdate(hasChain?route:'diagonal');
 sideUpdate(params.get('side')==='L'?'L':'R');tabUpdate(idx>=0&&!hasChain?'video':'chains');layerUpdate('muscle');
 if(Object.hasOwn(db.muscles,params.get('muscle')))selectMuscle(params.get('muscle'),controls.side);
 schedule();
 if(params.get('check')==='1')requestAnimationFrame(verifyInterface);
}
initMotion();
