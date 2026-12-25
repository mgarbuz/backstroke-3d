let clock,segment={a:0,b:1},savedView=null;
const frameAtTime=t=>clock.nearest(t);
function frameSeek(n){seek(clock.at(n))}
function frameStep(d){frameSeek(frameAtTime(position)+d)}
function percentStep(d,quick=false){seek(clock.step(position,d),quick)}
function initTransport(){
 clock=cycleClock(clip,intervals);
 const menu=$('frameChoice'),rail=$('landmarks');
 menu.replaceChildren();rail.replaceChildren();option(menu,'','К номеру кадра…');
 for(let n=clip.start;n<=clip.stop;n++){
  const e=clip.events.find(row=>row[0]===n);
  option(menu,n,String(n)+(e?' · '+e[3]:''));
  if(!e)continue;
  const b=button(rail,String(n),()=>frameSeek(n));
  b.title='Кадр '+n+' · '+e[3];b.setAttribute('aria-label',b.title);
  b.style.left=100*clock.at(n)+'%';
  b.dataset.frame=String(n);
 }
 setSegment(0,1);
}
function setSegment(a,b){
 if(b-a<.0001-1e-12){
  $('rangeHint').textContent='Поставьте начало А раньше конца Б.';return;
 }
 segment={a,b};
 const custom=a!==0||b!==1;
 $('rangeHint').textContent=custom?fmt(100*a,2)+' – '+fmt(100*b,2)+'%':'Весь цикл';
 $('rangeReset').hidden=!custom;
 $('rangeToggle').textContent=custom?'А–Б · '+fmt(a*100)+'–'+fmt(b*100)+'%':'Участок А–Б';
 for(const [key,t] of [['A',a],['B',b]]){
  $('set'+key).setAttribute('aria-pressed',key==='A'?a>0:b<1);
  $('set'+key).title=(key==='A'?'Задать начало':'Задать конец')+' здесь. Сейчас '+fmt(100*t,2)+'%';
 }
 $('spanRange').hidden=!custom;
 $('spanRange').style.left=a*100+'%';
 $('spanRange').style.width=(b-a)*100+'%';
}
function syncTransport(n){
 const exact=clock.isFrame(position);
 $('clockFrame').textContent=(exact?'Кадр ':'≈ Кадр ')+n;
 $('frameChoice').value=exact?String(n):'';
 $('frameChoice').title=exact?'Перейти к исходному кадру':'Ближайший исходный кадр. Выберите номер для перехода';
 $('framePrev').disabled=n<=clip.start;
 $('frameNext').disabled=n>=clip.stop;
 for(const b of $('landmarks').children)b.setAttribute('aria-current',Number(b.dataset.frame)===n);
}
function directionUpdate(){
 $('reverse').setAttribute('aria-pressed',controls.reverse);
 $('reverse').title=controls.reverse?'Включить прямой ход':'Включить обратный ход';
 $('reverse').setAttribute('aria-label',$('reverse').title);
 playIcon();
}
function connectTransport(){
 $('frameChoice').onpointerdown=$('event').onpointerdown=pause;
 $('frameChoice').onchange=e=>{if(e.target.value!=='')frameSeek(Number(e.target.value))};
 $('framePrev').onclick=()=>frameStep(-1);$('frameNext').onclick=()=>frameStep(1);
 $('prev').onclick=()=>percentStep(-1);$('next').onclick=()=>percentStep(1);
 $('reverse').onclick=()=>{controls.reverse=!controls.reverse;last=null;directionUpdate()};
 $('setA').onclick=()=>{pause();setSegment(position,segment.b)};
 $('setB').onclick=()=>{pause();setSegment(segment.a,position)};
 $('rangeReset').onclick=()=>{pause();setSegment(0,1)};
 $('scrub').oninput=e=>seek(clock.scrub(Number(e.target.value)),true);
 $('scrub').onpointerdown=pause;$('scrub').onchange=()=>schedule();
 $('saveView').onclick=saveReview;$('restoreView').onclick=restoreReview;
 directionUpdate();
}
