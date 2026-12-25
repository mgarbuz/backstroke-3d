const {db,links}=__ACTIVITY__;
const codes=Object.keys(db.muscles), topics={...db.phases,transition:'Переход между фазами',unknown:'Фаза не определена'};
const records=id=>db.claims.filter(r=>r.code===id);
const groups=id=>records(id).filter(r=>r.level==='A').map(r=>r.group);
const channels=group=>db.claims.filter(r=>r.group===group).map(r=>r.code);
const ref=id=>'<a href="'+db.sources[id].url+'" target="_blank" rel="noopener noreferrer">'+db.sources[id].title+' ↗</a>';
let currentMuscle='TB',pinned=null,otherSide=false,lessonKey=null,lessonClip=null;
const titleFor=side=>side==='R'?'Правая рука':'Левая рука';
function showMode(guide,leg=false){
 $('legPane').hidden=!leg;
 $('legMode').setAttribute('aria-pressed',leg);
 $('title').textContent=leg?'Бедро, колено и стопа':c?c.title+' · '+c.side.toLowerCase()+' рука':'';
 $('guidePane').hidden=!guide;
 $('eventsPane').hidden=guide||leg;
 $('guideMode').setAttribute('aria-pressed',guide);
 $('eventsMode').setAttribute('aria-pressed',!guide&&!leg);
}
$('guideMode').onclick=()=>showMode(true);
$('eventsMode').onclick=()=>showMode(false);
$('legMode').onclick=()=>{pause();showMode(false,true)};
function legLesson(direction){
 const up=direction==='up';
 $('up').setAttribute('aria-pressed',up);$('down').setAttribute('aria-pressed',!up);
 $('kickText').textContent=up?'Бедро начинает подниматься к поверхности. Колено слегка сгибается, затем разгибается, и стопа догоняет бедро.':'Бедро опускается, колено остаётся почти прямым. Сравните работу ягодичных мышц и задней группы бедра.';
 for(const area of ['kickPick','corePick'])$(area).replaceChildren();
 for(const claim of db.claims.filter(rec=>rec.phase===direction)){
   const id=claim.code,m=db.muscles[id];
   button(m.short,()=>inspectMuscle(id),m.region==='Корпус'?'corePick':'kickPick');
 }
}
$('up').onclick=()=>legLesson('up');
$('down').onclick=()=>legLesson('down');
for(const n of Object.keys(clips[0].feet)){
 button(n,()=>{
   if(!pressed('marks'))$('marks').setAttribute('aria-pressed',true);
   choose(0,+n);$('stage').scrollIntoView({block:'center'});
 },'pairFrames');
}
legLesson('up');
function scene(n,lo,hi,title,description){
 const main=links[n],item=otherSide&&main.other?main.other:main;
 const inside=lo<=frame&&frame<=hi;
 $('armLabel').textContent=(inside?'Ориентир':'Ближайший ориентир')+' · '+n+' · '+title;
 $('linksNote').textContent=description;
 $('kinematics').textContent=topics[item.phase]+' · '+titleFor(item.side).toLowerCase();
 if(lessonClip===selected&&lessonKey===n)return;
 lessonClip=selected;lessonKey=n;
 $('sideChoices').replaceChildren();
 $('sideChoices').hidden=!main.other;
 if(main.other){
   [main,main.other].forEach((side,i)=>{
     const b=button(titleFor(side.side),()=>{
       pause();otherSide=!!i;lessonKey=null;render(frame);
     },'sideChoices');
     b.setAttribute('aria-pressed',item===side);
   });
 }
 $('sceneBody').textContent=item.comment;
 $('activeNames').replaceChildren();
 $('pickLabel').hidden=!item.muscles.length;
 for(const code of item.muscles){
   const b=button(db.muscles[code].short,()=>inspectMuscle(code),'activeNames');
   b.title=db.muscles[code].name;
 }
 $('armHelp').textContent=item.side==='L'?'Слева дана учебная аналогия. В исследовании ЭМГ записывали справа.':
    item.phase==='unknown'?'Без уверенного ориентира список мышц не назначается.':
    'Это мышцы для изучения по движению. На видео нет датчиков ЭМГ.';
}
function addOption(id,key,title){
 const opt=document.createElement('option');opt.value=key;opt.textContent=title;$(id).append(opt);
}
for(const region of new Set(codes.map(id=>db.muscles[id].region)))addOption('part',region,region);
for(const [phase,title] of Object.entries(db.phases))addOption('movement',phase,title);
const norm=s=>s.toLowerCase().replaceAll('ё','е').trim();
function filtered(){
 const term=norm($('query').value),level=$('evidence').value,part=$('part').value,phase=$('movement').value;
 return codes.filter(id=>{
   const m=db.muscles[id],rs=records(id);
   if(part&&m.region!==part)return false;
   if(term&&!norm([id,m.short,m.name,m.latin,m.region].join(' ')).includes(term))return false;
   if(level==='none')return !rs.length&&!phase;
   if(!level&&!phase)return true;
   return rs.some(r=>(!level||level===r.level)&&(!phase||phase===r.phase));
 });
}
function renderMatrix(){
 const matched=filtered();
 $('count').textContent='Показано '+matched.length+' из '+codes.length;
 $('empty').hidden=!!matched.length;
 $('matrix').replaceChildren();
 for(const id of matched){
  const m=db.muscles[id],tr=document.createElement('tr'),header=document.createElement('th');
  tr.dataset.code=id;
  header.scope='row';
  const b=document.createElement('button');b.textContent=m.short;b.title=m.name;
  b.setAttribute('aria-pressed',id===currentMuscle||id===pinned);
  header.append(b);tr.append(header);
  for(const [phase,label] of Object.entries(db.phases)){
    const td=document.createElement('td'),list=records(id).filter(r=>r.phase===phase);
    td.innerHTML=list.map(r=>'<span class="badge '+r.level+'">'+(r.group||'Т')+'</span>').join('')||'·';
    td.title=label+' · '+(list.map(r=>r.role).join(' / ')||'Нет отметки');
    td.setAttribute('aria-label',td.title);
    tr.append(td);
  }
  tr.onclick=()=>inspectMuscle(id,false);
  $('matrix').append(tr);
 }
 highlightRows();
}
function highlightRows(){
 for(const row of $('matrix').children){
   const id=row.dataset.code;
   row.className=(id===currentMuscle?'selected ':'')+(id===pinned?'pinned':'');
   row.children[0].children[0].setAttribute('aria-pressed',id===currentMuscle||id===pinned);
 }
}
function clearFilter(){
 for(const el of ['part','movement','evidence','query'])$(el).value='';
 renderMatrix();
}
function examples(code){
 const items=[];
 clips.forEach((clip,idx)=>{
  for(const [n] of clip.events){
   const item=links[n];
   for(const side of item.other?[item,item.other]:[item]){
     if(side.muscles.includes(code)&&!items.some(e=>e.idx===idx&&e.side===side.side)){
       items.push({idx,n,side:side.side,alternate:side!==item});
     }
   }
  }
 });
 return items;
}
function profile(id){
 const muscle=db.muscles[id],card=document.createElement('article'),obs=records(id),gs=groups(id);
 card.className='profile';
 let html='<div class="kicker">'+id+' &nbsp; / &nbsp; '+muscle.region+'</div><h3>'+muscle.name+'</h3><i lang="la">'+muscle.latin+'</i><p>'+muscle.action+'</p>'+
   '<details><summary>Начало и прикрепление</summary><p><b>Начало.</b> '+muscle.origin+'.</p><p><b>Прикрепление.</b> '+muscle.insertion+'.</p>'+ref(muscle.anatomy)+'</details>';
 if(gs.length){
   html+='<div class="role"><b class="badge A">A · ЭМГ справа</b><p>'+muscle.studyNote+'</p>';
   for(const key of gs){
     const group=db.study.groups[key];
     html+='<p><b>Группа '+key+' · '+group.name+'</b><br>'+group.timing+'</p>'+
      '<p class="small">Также в группе — '+channels(key).filter(peer=>peer!==id).map(peer=>db.muscles[peer].short.toLowerCase()).join(', ')+'.</p>';
   }
   html+=ref('M')+'</div>';
 }
 const coach=new Map();
 for(const row of obs.filter(r=>r.level==='C')){
   if(!coach.has(row.role))coach.set(row.role,{src:row.source,titles:[]});
   coach.get(row.role).titles.push(db.phases[row.phase]);
 }
 if(coach.size){
  html+='<div class="role"><b class="badge C">Т · тренерский разбор</b>';
  for(const [role,group] of coach)html+='<p><b>'+group.titles.join(' · ')+'</b><br>'+role+'</p>'+ref(group.src);
  html+='</div>';
 }
 if(!obs.length)html+='<p class="role">Нет надёжной привязки к фазе плавания в отобранных источниках. По функции мышцы нельзя установить момент её включения.</p>';
 html+='<p><a href="anatomy.html?muscle='+id+'">Показать мышцу в 3D →</a></p>';
 html+='<p><a href="swim.html?muscle='+id+'">Проследить мышцу в движении →</a></p>';
 if(gs.length)html+='<p><a href="cycle.html?muscle='+id+'&amp;p='+(gs.includes('I')?15:78)+'#card">Открыть в хронограмме →</a></p>';
 card.innerHTML=html;
 const ex=examples(id);
 if(ex.length){
  const prompt=document.createElement('p');
  prompt.className='small';prompt.textContent='Примеры для наблюдения движения';
  const div=document.createElement('div');div.className='examples';
  for(const {idx,n,side,alternate} of ex){
   const b=document.createElement('button');b.textContent=(side==='R'?'Правая':'Левая')+' · '+n;
   b.title=clips[idx].title;
   b.onclick=()=>{
     showMode(true);choose(idx,n,alternate);
     $('stage').scrollIntoView({block:'center'});
   };
   div.append(b);
  }
  card.append(prompt,div);
 }
 return card;
}
function renderDetails(){
 $('profiles').replaceChildren();
 $('pair').textContent='';
 $('compare').setAttribute('aria-pressed',!!pinned);
 $('compare').textContent=pinned?(currentMuscle===pinned?'Отменить выбор':'Завершить сравнение'):'Сравнить две мышцы';
 $('compareHint').textContent=pinned?'Первая мышца — '+db.muscles[pinned].short+'. Для сравнения выберите ещё одну строку.':'Выберите строку таблицы, чтобы открыть карточку мышцы.';
 if(pinned&&currentMuscle!==pinned){
   const same=groups(pinned).filter(g=>groups(currentMuscle).includes(g));
   const common=Object.values(db.phases).filter((v,i)=>[pinned,currentMuscle].every(id=>records(id).some(r=>r.level==='C'&&r.phase===Object.keys(db.phases)[i])));
   $('pair').textContent=(same.length?'Общая группа по ЭМГ справа — '+same.join(', ')+'.':'Общая группа по ЭМГ в базе не указана.')+
    (common.length?' Общие темы тренерского разбора — '+common.join(', ').toLowerCase()+'.':'')+' Одновременность пиков неизвестна.';
   $('profiles').append(profile(pinned));
 }else if(pinned)$('pair').textContent='Первая мышца — '+db.muscles[pinned].short+'. Выберите вторую в таблице.';
 $('profiles').append(profile(currentMuscle));highlightRows();
}
function inspectMuscle(code,reset=true){
 pause();currentMuscle=code;
 if(reset)clearFilter();
 renderDetails();
 if(reset){
   const row=Array.from($('matrix').children).find(r=>r.dataset.code===code);
   if(row)$('scrollTable').scrollTop=Math.max(0,row.offsetTop-$('scrollTable').offsetTop-100);
 }
 if(reset||window.innerWidth<=905)$('detail').scrollIntoView({block:'start'});
}
$('compare').onclick=()=>{
 pinned=pinned?null:currentMuscle;
 renderDetails();
};
$('query').oninput=renderMatrix;
for(const id of ['part','movement','evidence'])$(id).onchange=renderMatrix;
$('clearFilters').onclick=clearFilter;
$('returnList').onclick=()=>$('muscles').scrollIntoView({block:'start'});
$('toMatrix').onclick=pause;
$('sourceList').innerHTML=Object.keys(db.sources).map(id=>'<p>'+ref(id)+' · '+db.sources[id].part+'</p>').join('');
function initActivity(){
 const query=new URLSearchParams(location.search);
 if(codes.includes(query.get('muscle')))currentMuscle=query.get('muscle');
 clearFilter();renderDetails();showMode(true);
 const target=Number(query.get('frame'));
 const idx=clips.findIndex(c=>Number.isInteger(target)&&target>=c.start&&target<=c.stop);
 if(idx>=0)choose(idx,target);else choose(0);
 if(query.has('muscle'))inspectMuscle(currentMuscle);
}
