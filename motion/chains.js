// Панель и подсветка используют один набор звеньев для текущего момента.
let routeKey='',detailKey='';
const sideAdverb=s=>s==='R'?'справа':'слева';
const footText=leg=>leg==='up'?'Стопа ↑ вверх':'Стопа ↓ вниз';
const legFocus=pick=>pick==='leg'||!!db.muscles[pick]&&partOf(pick)==='leg';
function sideLabel(side){
 const {tab,mode,chain,pick}=controls;
 const part=tab==='tech'?'arm':mode==='chains'?chain:legFocus(pick)?'leg':db.muscles[pick]?partOf(pick):'arm';
 const word={leg:'нога',arm:'рука',diagonal:'рука',shoulder:'сторона',core:'сторона'}[part];
 return whichName(side)+' '+word;
}
function selectedLink(links){
 return links.find(r=>r.part===controls.part&&(controls.chain==='diagonal'||r.side===controls.side))||links[0];
}
function displayStyle(frame){
 const {pick,side,layer,light,xray,mode,dim}=controls;
 const bySide={R:new Set(),L:new Set()};
 let through=false;
 if(layer==='muscle'&&mode==='chains'){
  for(const link of frame.links)for(const m of link.matches)bySide[link.side].add(m.id);
  through=dim;
 }else if(layer==='muscle'&&light){
  bySide[side]=new Set(db.muscles[pick]?[pick]:groups[frame.group].ids);
  through=xray;
 }
 return {mode:through&&(bySide.R.size||bySide.L.size)?'through':'all',bySide,side,pinOnly:frame.pinOnly,
  layers:{skin:layer==='skin'?1:0,muscle:layer==='muscle'?1:0,deep:layer==='muscle'?1:0,cord:layer==='muscle'?1:0,bone:1}};
}
function chainUpdate(id){
 controls.chain=id;
 controls.part=id==='diagonal'?'arm':id;
 $('chain').value=id;$('dualLabel').hidden=id==='diagonal';
 sideUpdate(controls.side);
}
function selectLink(part,side){
 controls.part=part;
 if(controls.chain!=='diagonal')sideUpdate(side);
 schedule();
}
function returnToChain(){
 const {side,pick,chain}=controls;
 const part=legFocus(pick)?'leg':db.muscles[pick]?partOf(pick):'arm';
 if(chain==='diagonal'&&part==='leg')sideUpdate(opposite(side));
 if(chain!=='diagonal')chainUpdate(part);
 controls.part=part;
 tabUpdate('chains');
}
function initChains(){
 for(const [id,c] of Object.entries(chains))option($('chain'),id,c.title);
 $('chain').onchange=e=>chainUpdate(e.target.value);
 for(const k of ['dim','dual','vectors'])$(k).onchange=()=>{
  controls[k]=$(k).checked;
  if(k==='dim'&&controls.dim)layerUpdate('muscle');
  schedule();
 };
 $('backChain').onclick=returnToChain;
}
function linkName(link){
 const {side:s,part}=link;
 return {arm:whichName(s)+' рука',leg:whichName(s)+' нога',shoulder:whichName(s)+' лопатка',
  core:controls.chain==='diagonal'?'Таз и грудь':'Корпус '+sideAdverb(s)}[part];
}
function linkValue({sample,times},{part,side:s}){
 const current=times[s];
 switch(part){
  case 'leg':return footText(current.leg);
  case 'core':return angleText(sample.pelvis)+' / '+angleText(sample.chest);
  case 'shoulder':return 'Поворот '+angleText(sample[s].blade);
  case 'arm':return stages[current.index][1];
 }
}
function linkNote({sample,times},{part,side:s}){
 const time=times[s],limb=sample[s];
 switch(part){
  case 'leg':
   return 'Сгибание колена '+round(limb.kneeBend)+'°. '+groups[time.leg].help+' Направление стопы дано относительно таза.';
  case 'core':
   return 'Таз '+angleText(sample.pelvis)+', грудь '+angleText(sample.chest)+'. Разность '+angleText(sample.chest-sample.pelvis)+'°. Плюс означает, что правая сторона выше. Сравните в ракурсе «С торца».';
  case 'shoulder':
   return 'Вращение лопатки вверх '+angleText(limb.blade)+', разворот внутрь '+angleText(limb.spin)+', наклон назад '+angleText(limb.tilt)+'. '+(time.index===5?'Следите за её движением при проносе руки.':'Сопоставьте положение лопатки и плеча при развороте корпуса.');
  case 'arm':
   return 'Угол в локте '+round(180-limb.bend)+'°. '+stages[time.index][3];
 }
}
function addSource(parent,key,label){
 const source=db.sources[key],a=document.createElement('a');
 a.href=source.url;a.title=source.title+' · '+source.part;a.target='_blank';a.rel='noreferrer';
 a.textContent=label+' ↗';parent.append(a);
}
function muscleButton(parent,id,s,tag=''){
 const m=db.muscles[id];
 const b=button(parent,(tag?tag+' · ':'')+m.short,()=>selectMuscle(id,s));
 b.title=m.name+' '+sideAdverb(s);return b;
}
function updateLinkMuscles(link,time){
 const {part,side:s,matches}=link;
 const key=[controls.chain,part,s,time.index,time.leg,controls.layer].join('|');
 if(key===detailKey)return;
 detailKey=key;
 const box=$('linkMuscles');box.replaceChildren();
 const chosen=parts[part].example;
 $('example').textContent='Проследить за мышцей · '+db.muscles[chosen].short+' →';
 $('example').onclick=()=>selectMuscle(chosen,s);
 $('example').hidden=matches.some(m=>m.id===chosen);
 const sections=new Map(),codes=new Map();
 for(const {id,marks} of matches)for(const mark of marks){
  sections.set(mark.group||mark.phase,mark);
  if(!codes.has(id))codes.set(id,[]);
  codes.get(id).push(mark);
 }
 if(matches.length){
  const row=document.createElement('div'),list=document.createElement('div');
  row.className='linkGroup';list.className='pills';
  for(const mark of sections.values()){
   const line=document.createElement('div');
   addSource(line,mark.source,(mark.level==='C'?'Т · ':'')+evidenceTitle(mark,s));
   row.append(line);
  }
  for(const [code,marks] of codes)muscleButton(list,code,s,sections.size>1?stamp(marks):'');
  row.append(list);box.append(row);
 }
 if(!matches.length){
  box.textContent=part==='core'&&controls.chain==='diagonal'?
   'В этой фазе гребка нет отметок для корпуса. Для разбора работы ног выберите «Таз · грудная клетка».':
   'Для этого звена в текущей фазе отметок нет. Это не означает расслабление.';
 }
}
function syncChains(frame){
 const {links,times}=frame,focus=selectedLink(links),box=$('chainRows');
 const k=links.map(r=>r.part+r.side).join('/');
 if(routeKey!==k){
  routeKey=k;box.replaceChildren();
  for(const link of links){
   const b=button(box,'',()=>selectLink(link.part,link.side));
   const name=document.createElement('span'),v=document.createElement('strong');
   name.innerHTML='<i class="'+link.side.toLowerCase()+'"></i>'+linkName(link);
   b.append(name,v);
  }
 }
 links.forEach((link,i)=>{
  const b=box.children[i];b.setAttribute('aria-pressed',focus===link);
  b.children[1].textContent=linkValue(frame,link);
 });
 $('linkTitle').textContent=parts[focus.part].title+' · '+sideAdverb(focus.side);
 $('linkNote').textContent=linkNote(frame,focus);
 updateLinkMuscles(focus,times[focus.side]);
 const cross=controls.chain==='diagonal';
 $('chainLegend').textContent=(controls.layer==='muscle'?'Цвет выделяет мышцы для разбора. ':'Включите «Мышцы» для подсветки. ')+
  (controls.vectors?'Стрелки показывают движение в проекции. ':'')+
  (cross?'Пунктир соединяет противоположные стороны. Передача усилия между ними не измерена.':'Углы и ритм ног заданы в модели.');
}
