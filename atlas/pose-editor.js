const poseProject={mode:'manual',index:1,t:.78,edit:'R',group:'scapula',free:restPose(),keys:poseClips.map(()=>({}))};
const poseRig=swimmerRig();
let poseChannels=[],poseUndo=null,poseRunning=false,poseTime=null,poseRaf=0;
let bladeFocus=false,poseScene=null,poseBounds=null,previousView=null;
const cycleOn=()=>poseProject.mode==='cycle';
const currentKeys=()=>poseProject.keys[poseProject.index];
const poseClock=()=>poseClocks[poseProject.index];
const poseNumber=(v,places=1)=>Number(v.toFixed(places)).toString().replace('.',',');
const currentPose=()=>cycleOn()?editedStroke(poseProject.t,poseProject.index,poseChannels):poseProject.free;
function updatePoseScene(fast){
 poseScene=solveStroke(currentPose());
 scene=poseRig.update(poseScene,fast);
 // Для выбора мышцы, отсечения и центрирования требуется текущая граница сетки.
 for(const m of scene.list){
  const {points:p,lo,hi}=m;lo.fill(Infinity);hi.fill(-Infinity);
  for(let i=0;i<p.length;i+=8)for(let k=0;k<3;k++){
   lo[k]=min(lo[k],p[i+k]);hi[k]=max(hi[k],p[i+k]);
  }
 }
 scene.joints=[];
 if(state.axes)for(const s of sides){
  const local=poseScene[s],sign=s==='R'?-1:1;
  for(const [name,origin,reg] of [['Плечо',shoulder,'u'],['Локоть',elbow,'f'],['Запястье',wrist,'w'],
    ['Тазобедренный',hip,'q'],['Колено',knee,'d'],['Голеностоп',ankle,'g'],['Лопатка',clavicleEnd,'b']]){
   const point=v=>applyMat(local.matrices[reg],mirror(v,sign));
   scene.joints.push({side:s,name,p:point(origin),axes:[X,Y,Z].map(axis=>point(add(origin,scale(axis,4))))});
  }
 }
}
function fitCycle(){
 // Одна рамка для всего оборота без изменения масштаба при каждом движении руки.
 if(!poseBounds){
  poseBounds=[[0,87,-5],[0,-7,-9]];
  const points=new Set(Array.from({length:72},(_,i)=>i/72));
  for(const tick of Object.keys(currentKeys()))points.add(poseClock().scrub(Number(tick)/100));
  for(const t of points){
   const sample=solveStroke(editedStroke(t,poseProject.index,poseChannels));
   for(const s of sides)poseBounds.push(...Object.values(sample[s].pts));
  }
 }
 const {right,up}=camera(1,1,view);
 let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;
 for(const p of poseBounds){
  const x=dot(right,p),y=dot(up,p);
  a=min(a,x);b=max(b,x);c=min(c,y);d=max(d,y);
 }
 view.center=add(scale(right,(a+b)/2),scale(up,(c+d)/2));
 view.span=[b-a+27,d-c+29];
}
function bladeCamera(on){
 if(on===bladeFocus)return;
 bladeFocus=on;
 $('bladeClose').setAttribute('aria-pressed',on);
 $('bladeClose').textContent=on?'Вернуть вид':'К лопаткам';
 if(on){
  previousView={...view,span:view.span.slice(),center:view.center.slice()};
  view={center:[0,48,cycleOn()?-9:0],yaw:180,pitch:0,roll:0,span:[72,50],zoom:1,follow:'blades'};
  press('regions','region','');press('views','view','');
 }else if(previousView){
  view=previousView;previousView=null;
  press('regions','region',view.follow||'');
  press('views','view',view.preset||'');
 }
 queue();
}
function drawBlades(ctx,project,ratio){
 if(!bladeFocus||!poseScene)return;
 for(const s of sides){
  const limb=poseScene[s],color=s==='R'?'#72fff5':'#ffd494';
  const xy=p=>project(p).slice(0,2).map(v=>v/ratio);
  const base=v=>applyMat(limb.matrices.b,mirror(v,s==='R'?-1:1));
  const pts=[base(clavicleEnd),base([6,50,-10]),limb.pts.blade];
  ctx.globalAlpha=poseProject.edit==='both'||poseProject.edit===s?1:.56;
  ctx.strokeStyle=color;ctx.lineWidth=1.7;
  ctx.beginPath();ctx.moveTo(...xy(pts[0]));
  for(const pt of pts.slice(1))ctx.lineTo(...xy(pt));
  ctx.closePath();ctx.stroke();
  for(const pt of pts){
   ctx.beginPath();ctx.arc(...xy(pt),3.4,0,cycleAngle);ctx.fillStyle='#142839';ctx.fill();ctx.stroke();
  }
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(...xy(limb.pts.shoulder),4,0,cycleAngle);ctx.fill();
 }
 ctx.globalAlpha=1;
}
function stopPose(refresh=true){
 poseRunning=false;poseTime=null;cancelAnimationFrame(poseRaf);
 $('strokePlay').textContent='Пуск';$('strokePlay').setAttribute('aria-pressed',false);
 if(refresh)queue();
}
function poseTick(now){
 if(!poseRunning)return;
 if(poseTime!==null){
  const duration=poseClips[poseProject.index].duration;
  poseProject.t=wrap(poseProject.t+max(0,now-poseTime)*Number($('strokeSpeed').value)/(duration*1000));
 }
 poseTime=now;dirtyPose=true;syncPose();render(true);
 poseRaf=requestAnimationFrame(poseTick);
}
function playPose(){
 if(poseRunning){stopPose();return}
 cancelAnimationFrame(raf);clearTimeout(timer);
 poseRunning=true;poseTime=null;
 $('strokePlay').textContent='Пауза';$('strokePlay').setAttribute('aria-pressed',true);
 poseRaf=requestAnimationFrame(poseTick);
}
function seekPose(t,fast=false){
 stopPose(false);poseProject.t=poseClock().exact(t);
 dirtyPose=true;syncPose();queue(fast);
}
function poseHistory(){
 $('poseStatus').textContent='';poseUndo=JSON.stringify(serializePose(poseProject));$('undoEdit').disabled=false;
}
function refreshKeys(){
 poseChannels=compileEdits(currentKeys(),poseProject.index);poseBounds=null;
 const keys=Object.keys(currentKeys()).map(Number).sort((a,b)=>a-b);
 $('poseKeys').replaceChildren();$('poseMarks').replaceChildren();
 $('poseCount').textContent='Точек правки · '+keys.length;
 for(const tick of keys){
  const mark=document.createElement('i'),btn=document.createElement('button');
  mark.style.left=tick/100+'%';$('poseMarks').append(mark);
  btn.dataset.tick=String(tick);btn.textContent=poseNumber(tick/100,2)+'%';
  btn.title=Object.keys(currentKeys()[tick]).map(field=>{
   const [s,k]=field.split('.');
   return (s==='body'?'':labelSide[s]+' · ')+poseFields[k][1];
  }).join(', ');
  btn.onclick=()=>seekPose(poseClock().scrub(tick/100));$('poseKeys').append(btn);
 }
}
function syncPose(){
 const c=cycleOn(),current=currentPose(),side=poseProject.edit;
 const edits=c?currentKeys()[stampOf(poseProject.t)]:null;
 for(const [k,ctrl] of Object.entries(sliders)){
  const [section,,,,,,unit='°']=poseFields[k],shown=section===poseProject.group;
  ctrl.box.hidden=!shown;
  if(!shown)continue;
  const targets=destinations(k,side),values=targets.map(s=>poseRoot(current,s)[k]);
  if(c&&k==='arc'&&poseProject.t===1&&values[0]===0)values[0]=360;
  const changed=targets.some(s=>edits&&Object.hasOwn(edits,fieldKey(s,k)));
  ctrl.box.classList.toggle('changed',changed);
  ctrl.slider.value=values[0];ctrl.out.textContent=values.map(n=>poseNumber(n)+(unit==='см'?' см':'°')).join(' / ');
  ctrl.slider.setAttribute('aria-valuetext',ctrl.out.textContent);
 }
 if(!c)return;
 $('originalStroke').href='swim.html?clip='+poseProject.index+'&t='+poseProject.t+'&side='+(poseProject.edit==='L'?'L':'R');
 $('strokeScrub').value=100*poseProject.t;
 $('posePercent').textContent=poseNumber(100*poseProject.t)+'%';
 $('posePrev').disabled=poseProject.t===0;$('poseNext').disabled=poseProject.t===1;
 const active=phaseOf(current[side==='L'?'L':'R'].q);
 for(const s of sides)$('phase'+s).textContent=labelSide[s]+' · '+stages[phaseOf(current[s].q)][1];
 for(const [i,b] of Array.from($('phaseJumps').children).entries())b.setAttribute('aria-current',i===active);
 $('eraseKey').disabled=!edits;
 for(const b of $('poseKeys').children)b.setAttribute('aria-current',Number(b.dataset.tick)===stampOf(poseProject.t));
}
function syncPosePanel(){
 const c=cycleOn();
 $('cycleDeck').hidden=!c||source!=='local';
 $('cycleEdits').hidden=$('originalStroke').hidden=!c;
 $('poseClip').value=String(poseProject.index);
 $('restorePose').textContent=c?'Сбросить цикл':'Сбросить позу';
 $('copyPose').textContent=c?'Вставить всю свободную позу сюда':'Взять все углы из текущей точки цикла';
 press('poseMode','mode',poseProject.mode);
 press('poseGroups','part',poseProject.group);press('poseSides','arm',poseProject.edit);
 $('poseHelp').textContent={
  scapula:'Три поворота лопатки и два перемещения конца ключицы. Углы отсчитываются от исходной позы. На крупном плане точка у плеча показывает центр сустава.',
  arm:'Дуга 0–360° описывает полный гребок. Направление руки задаётся относительно осей модели. Вращение плеча задаёт плоскость сгибания локтя.',
  body:'Развороты груди и таза общие для всего тела. Бедро, колено и стопа настраиваются раздельно для каждой ноги.'
 }[poseProject.group]+(poseProject.edit==='both'?' Значения идут в порядке «правая / левая».':'');
 syncPose();
}
function setPoseMode(which,orient=true){
 stopPose(false);bladeCamera(false);
 poseProject.mode=which;dirtyPose=true;poseBounds=null;
 syncPosePanel();
 if(orient){
  if(cycleOn())setView('swim');
  else{setView('back');setRegion('body')}
 }
 queue();
}
function editAngle(k,value){
 stopPose(false);
 const targets=destinations(k,poseProject.edit);
 if(cycleOn()){
  const tick=stampOf(poseProject.t);
  if(poseProject.t!==1)poseProject.t=poseClock().scrub(tick/100);
  const values=currentKeys()[tick]||(currentKeys()[tick]={});
  for(const s of targets)values[fieldKey(s,k)]=value;
  refreshKeys();
 }else for(const s of targets)poseRoot(poseProject.free,s)[k]=value;
 dirtyPose=true;syncPose();queue(true);
}
function loadProject(obj){
 stopPose(false);Object.assign(poseProject,obj);
 refreshKeys();setEditSide(obj.edit);setPoseMode(obj.mode);
}
function setEditSide(s){
 poseProject.edit=state.side=s;describe();syncPosePanel();
 if(view.follow==='focus')locateMuscle();
 queue();
}
function initializePose(){
 $('undoEdit').disabled=true;
 for(const [k,[part,title,a,b,negative,positive,unit]] of Object.entries(poseFields)){
  const ctrl=range('angles','angle-'+k,title,a,b,n=>editAngle(k,n));
  ctrl.slider.step=unit==='см'?.1:.5;
  ctrl.slider.onpointerdown=()=>{stopPose();poseHistory()};
  ctrl.slider.onkeydown=e=>{if(!e.repeat&&/^(Arrow|Page|End|Home)/.test(e.key))poseHistory()};
  ctrl.slider.onchange=()=>queue();
  const ticks=document.createElement('div');ticks.className='poseTicks';
  for(const [value,label] of [[a,negative],[b,positive]]){
   const el=document.createElement('span');
   el.textContent=value+(unit?' '+unit:'°')+(label?' · '+label:'');
   ticks.append(el);
  }
  ctrl.box.append(ticks);sliders[k]=ctrl;
 }
 for(const [index,clip] of poseClips.entries()){
  const o=document.createElement('option');o.textContent='Кадры '+clip.start+'–'+clip.stop;o.value=index;$('poseClip').append(o);
 }
 $('poseClip').onchange=()=>{
  stopPose(false);poseProject.index=Number($('poseClip').value);refreshKeys();seekPose(poseProject.t);
 };
 group('poseMode','mode',which=>{if(which!==poseProject.mode)setPoseMode(which)});
 group('poseSides','arm',setEditSide);
 group('poseGroups','part',p=>{poseProject.group=p;syncPosePanel()});
 $('bladeClose').onclick=()=>{poseProject.group='scapula';syncPosePanel();bladeCamera(!bladeFocus)};
 $('strokeScrub').oninput=e=>seekPose(poseClock().scrub(Number(e.target.value)),true);
 $('strokeScrub').onpointerdown=()=>stopPose();
 $('strokeScrub').onchange=()=>queue();
 $('strokePlay').onclick=playPose;
 $('posePrev').onclick=()=>seekPose(poseClock().step(poseProject.t,-1));
 $('poseNext').onclick=()=>seekPose(poseClock().step(poseProject.t,1));
 for(const [t,label] of stages){
  const b=document.createElement('button');b.textContent=label;
  b.onclick=()=>seekPose(wrap(t+(poseProject.edit==='L'?poseOffset(poseClips[poseProject.index]):0)));
  $('phaseJumps').append(b);
 }
 $('eraseKey').onclick=()=>{
  poseHistory();delete currentKeys()[stampOf(poseProject.t)];
  refreshKeys();seekPose(poseProject.t);
 };
 $('copyPose').onclick=()=>{
  stopPose(false);poseHistory();
  if(cycleOn()){
   const tick=stampOf(poseProject.t);
   currentKeys()[tick]=serializePose(poseProject).free;
   refreshKeys();seekPose(poseProject.t===1?1:poseClock().scrub(tick/100));
   $('poseStatus').textContent='Записаны углы корпуса и обеих сторон. Для возврата нажмите «Отменить».';
  }else{
   const sample=editedStroke(poseProject.t,poseProject.index,poseChannels);
   for(const k of Object.keys(poseFields))for(const s of destinations(k,'both')){
    poseRoot(poseProject.free,s)[k]=poseRoot(sample,s)[k];
   }
   dirtyPose=true;syncPose();queue();
   $('poseStatus').textContent='Взяты углы обеих сторон на '+poseNumber(100*poseProject.t)+'% цикла.';
  }
 };
 $('restorePose').onclick=()=>{
  poseHistory();stopPose(false);
  if(cycleOn()){poseProject.keys[poseProject.index]={};refreshKeys()}
  else poseProject.free=restPose();
  dirtyPose=true;syncPose();queue();
 };
 $('undoEdit').onclick=()=>{
  if(!poseUndo)return;
  $('poseStatus').textContent='';
  const prev=decodePose(poseUndo),changed=prev.mode!==poseProject.mode;
  poseUndo=null;$('undoEdit').disabled=true;
  stopPose(false);Object.assign(poseProject,prev);refreshKeys();setEditSide(prev.edit);dirtyPose=true;
  if(changed)setPoseMode(prev.mode);else{syncPosePanel();queue()}
 };
 $('savePose').onclick=()=>{
  stopPose();
  const json=JSON.stringify(serializePose(poseProject),null,2);
  const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='backstroke-pose.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
  $('poseStatus').textContent='Для продолжения откройте сохранённый файл кнопкой «Загрузить».';
 };
 $('loadPose').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  stopPose();
  try{
   if(file.size>12000000)throw Error('Слишком большой файл позы.');
   const parsed=decodePose(await file.text());poseHistory();loadProject(parsed);
   $('poseStatus').textContent='Поза и правки цикла загружены.';
  }catch(error){$('poseStatus').textContent='Загрузить позу не удалось. Проверьте файл редактора.'}
  e.target.value='';
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&poseRunning)stopPose()});
 refreshKeys();syncPosePanel();
}
