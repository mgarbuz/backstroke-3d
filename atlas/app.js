const $=id=>document.getElementById(id), canvas=$('canvas'), context=canvas.getContext('2d');
const paint=rasterizer(), names=Object.keys(db.muscles);
const initialLayers=()=>({skin:0,muscle:1,deep:1,cord:1,bone:1});
const state={side:'R',mode:'all',layers:initialLayers(),axes:false,code:'LD'};
let lastFast=false,source='local',external=null,panning=false;
let scene=null,frame=null,surface=null,dragging=false,raf=0,timer=0,dirtyPose=false;
let view={center:[0,32,0],yaw:158,pitch:7,roll:0,span:[85,114],zoom:1};
const direction={BB:-24,TB:151,LD:157,PM:-17,IO:-32,EO:-45,RA:0,ES:172,SA:-72,UT:155,LT:170,DEL:-62,SUP:154,INF:166,TM:139,SSC:-26,FCR:-23,ECU:168,BRA:-25,IL:-38,PS:-20,RF:0,VL:-52,VM:19,VI:-25,GM:157,BF:153,ST:163,SM:176,GC:171,SOL:149,TA:-22};
const layerLabels={skin:'Контур тела',muscle:'Поверхностные мышцы',deep:'Глубокие мышцы',cord:'Сухожилия и связки',bone:'Скелет'};
const labelSide={R:'Правая',L:'Левая',both:'Обе стороны'};
const human=n=>n.toLocaleString('ru-RU'),mib=n=>(n/1048576).toFixed(2).replace('.',',');
const controls={},sliders={},sizes={body:[0,108,190],torso:[32,85,114],legs:[-38,77,115]};
function press(id,field,value){
 for(let btn of $(id).children)btn.setAttribute('aria-pressed',btn.dataset[field]===value);
}
function group(id,field,handler){
 for(let btn of $(id).children)btn.onclick=()=>handler(btn.dataset[field]);
}
function tab(name){
 if(name!=='pose'&&bladeFocus)bladeCamera(false);
 if(name==='pose'&&source==='local'){
  poseProject.edit=state.side;syncPosePanel();
  if(!cycleOn()&&view.follow==='torso'){setRegion('body');queue()}
 }
 for(let id of ['muscles','layers','pose'])$(id).hidden=name!==id;
 press('pages','tab',name);
}
group('pages','tab',tab);
function computeScene(fast=false){
 if((dirtyPose||lastFast!==fast)&&source==='local'){
  updatePoseScene(fast);dirtyPose=false;lastFast=fast;
  if(view.follow==='focus')locateMuscle();
 }
}
function activeParts(){
 return scene.list.filter(m=>m.key===state.code&&(state.side==='both'||state.side===m.side));
}
function fillChoices(){
 const present=new Set(scene.list.map(m=>m.key)),groups={};
 $('pick').replaceChildren();
 let total=0;
 for(const id of names){
  if(!present.has(id))continue;
  const muscle=db.muscles[id];
  if(!groups[muscle.region]){
   let g=document.createElement('optgroup');g.label=muscle.region;
   $('pick').append(g);groups[muscle.region]=g;
  }
  const item=document.createElement('option');
  item.value=id;item.textContent=muscle.short+' · '+id;groups[muscle.region].append(item);total++;
 }
 $('nCodes').textContent=total+' из '+names.length;
 if(!present.has(state.code))state.code=names.find(id=>present.has(id));
 if(!activeParts().length)state.side=scene.list.find(m=>m.key===state.code).side;
}
function describe(){
 const id=state.code,m=db.muscles[id];
 $('pick').value=id;
 for(let field of ['name','latin','action','origin','insertion'])$(field).textContent=m[field];
 $('region').textContent=m.region+'  /  '+id;
 $('anatomyRef').href=db.sources[m.anatomy].url;
 $('toMotion').href='swim.html?muscle='+id+'&side='+(state.side==='L'?'L':'R');
 $('toPhases').href='analysis.html?muscle='+id+'#muscles';
 $('roles').replaceChildren();
 const records=db.claims.filter(r=>r.code===id),measure=records.filter(r=>r.level==='A');
 const kinds=[...new Set(records.filter(r=>r.level==='C').map(r=>db.phases[r.phase]))];
 function badge(label,coach){
  const chip=document.createElement('span');chip.textContent=label;
  if(coach)chip.className='training';
  $('roles').append(chip);
 }
 if(measure.length)badge('ЭМГ справа · '+measure.map(r=>r.group).join(' и '));
 if(kinds.length)badge('Разбор · '+kinds.join(' / '),true);
 if(!records.length)badge('Фаза не установлена',true);
 for(const b of $('sides').children){
  const side=b.dataset.side,has=s=>scene.list.some(part=>part.key===id&&part.side===s);
  b.disabled=side==='both'?!(has('R')&&has('L')):!has(side);
 }
 press('sides','side',state.side);press('modes','mode',state.mode);
}
function locateMuscle(){
  let parts=activeParts();
  if(!parts.length)return;
  const lo=[0,1,2].map(i=>min(...parts.map(p=>p.lo[i])));
  const hi=[0,1,2].map(i=>max(...parts.map(p=>p.hi[i])));
  view.center=mix(lo,hi,.5);
  const size=max(37,Math.hypot(...sub(hi,lo))*1.48);
  view.span=[size,size];
}
function fitWhole(){
 if(source==='local'&&cycleOn()){fitCycle();return}
 const {right,up}=camera(1,1,view);
 let w=0,h=0;
 for(const m of scene.list){
  const radius=scale(sub(m.hi,m.lo),.5),d=sub(mix(m.lo,m.hi,.5),view.center);
  const edge=axis=>abs(dot(d,axis))+radius[0]*abs(axis[0])+radius[1]*abs(axis[1])+radius[2]*abs(axis[2]);
  w=max(w,edge(right));h=max(h,edge(up));
 }
 view.span=[2.12*w,2.12*h];
}
function setRegion(which){
 if(bladeFocus)bladeCamera(false);
 computeScene();view.zoom=1;view.follow=which;
 if(which==='focus'){
  locateMuscle();
  view.yaw=direction[state.code]*(state.side==='L'?-1:1);
  view.pitch=state.code==='SUP'?35:5;view.roll=0;
  press('views','view','');
 }else{
  const [y,xSpan,ySpan]=sizes[which];
  view.center=[0,y,0];
  view.span=view.roll?[ySpan,xSpan]:[xSpan,ySpan];
 }
 press('regions','region',which);
}
function setView(which){
 if(bladeFocus)bladeCamera(false);
 view.preset=which;
 const [yaw,pitch,roll]={front:[0,0,0],back:[180,0,0],side:[state.side==='L'?90:-90,0,0],swim:[-73,9,-90]}[which];
 if(!!view.roll!==!!roll)view.span.reverse();
 view.yaw=yaw;view.pitch=pitch;view.roll=roll;
 if(which==='swim')setRegion('body');
 press('views','view',which);queue();
}
function reset(){
 if(bladeFocus)bladeCamera(false);view.preset='';
 view.yaw=158;view.pitch=7;view.roll=0;setRegion('torso');press('views','view','');queue();
}
group('views','view',setView);
group('regions','region',which=>{
 if(which==='focus'&&state.mode==='all'){state.mode='through';describe()}
 setRegion(which);queue();
});
function selectCode(id,side,adjust){
 if(!Object.hasOwn(db.muscles,id))return;
 if(poseRunning)stopPose();
 $('tip').hidden=true;
 state.code=id;state.side=side;
 if(!activeParts().length||side==='both'&&!['R','L'].every(s=>scene.list.some(m=>m.key===id&&m.side===s)))state.side=scene.list.find(m=>m.key===id).side;
 if(adjust){
  if(state.mode!=='only')state.mode='through';
  setRegion('focus');
 }
 tab('muscles');describe();queue();
}
$('pick').onchange=()=>selectCode($('pick').value,state.side,true);
group('sides','side',side=>{
 const near=$('regions').children[3].getAttribute('aria-pressed')==='true';
 state.side=side;if(near)setRegion('focus');describe();queue();
});
group('modes','mode',mode=>{state.mode=mode;describe();queue()});
function range(parent,id,label,low,high,onChange){
 const box=document.createElement('div'),caption=document.createElement('label'),out=document.createElement('output'),slider=document.createElement('input');
 box.className='range';caption.htmlFor=id;caption.textContent=label;slider.type='range';slider.id=id;slider.min=low;slider.max=high;slider.step=1;
 out.setAttribute('for',id);
 box.append(caption,out,slider);$(parent).append(box);
 slider.oninput=()=>onChange(Number(slider.value));
 return {box,caption,out,slider};
}
function layerChange(){
 state.mode='all';syncLayers();describe();queue(true);
}
function syncLayers(){
 for(const [key,c] of Object.entries(controls)){
  let percent=round(state.layers[key]*100);
  c.slider.value=percent;c.out.textContent=percent+'%';c.toggle.setAttribute('aria-pressed',percent>0);
  c.box.hidden=source==='bp'&&['skin','cord'].includes(key);
 }
 $('axeControls').hidden=$('axesHint').hidden=source==='bp';
 $('presets').children[0].hidden=source==='bp';
 press('presets','layer','');
}
for(let [key,label] of Object.entries(layerLabels)){
 const c=range('ranges','opacity-'+key,label,0,100,n=>{state.layers[key]=n/100;layerChange()});
 c.toggle=document.createElement('button');c.toggle.className='swatch';
 c.toggle.setAttribute('aria-label','Показать или скрыть слой «'+label+'»');
 c.toggle.style.backgroundColor='rgb('+pigment[key].join(',')+')';
 c.toggle.onclick=e=>{e.preventDefault();state.layers[key]=state.layers[key]?0:1;layerChange()};
 c.caption.prepend(c.toggle);controls[key]=c;
}
group('presets','layer',which=>{
 state.layers=initialLayers();
 if(which==='outside')state.layers.skin=1;
 else if(which==='deep')state.layers.muscle=0;
 else state.layers.muscle=state.layers.deep=state.layers.cord=0;
 layerChange();press('presets','layer',which);
});
$('restoreLayers').onclick=()=>{state.layers=initialLayers();axes(false);layerChange()};
function axes(value){dirtyPose=true;state.axes=value;$('axis').checked=$('joints').checked=value;queue()}
for(const name of ['axis','joints'])$(name).onchange=()=>axes($(name).checked);
function compass(){
 const {right,up}=camera(60,60,view);
 const names=['Л','Г','П'],colors=['#ff8b77','#7de3a1','#6dc5ff'];
 $('compass').innerHTML=names.map((name,i)=>{
  let x=30+right[i]*20,y=30-up[i]*20;
  if(Math.hypot(x-30,y-30)<7)return '';
  return '<path d="M30 30L'+x+' '+y+'" stroke="'+colors[i]+'" stroke-width="1.6"/><circle cx="'+x+'" cy="'+y+'" r="2.7" fill="'+colors[i]+'"/>';
 }).join('')+'<circle cx="30" cy="30" r="2.4" fill="white"/>';
}
function overlays(w,h,ratio,fast){
 const ctx=context,p=frame.project;
 ctx.save();ctx.scale(ratio,ratio);
 if(state.axes){
  for(const joint of scene.joints){
   const [x,y]=p(joint.p);
   for(let i=0;i<3;i++){
    const [bx,by]=p(joint.axes[i]);
    ctx.beginPath();ctx.moveTo(x/ratio,y/ratio);ctx.lineTo(bx/ratio,by/ratio);
    ctx.strokeStyle=['#fa8068','#6ce499','#69c4ff'][i];ctx.lineWidth=1.8;ctx.stroke();
   }
   ctx.beginPath();ctx.arc(x/ratio,y/ratio,3.6,0,Math.PI*2);
   ctx.fillStyle='#0d2735';ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.4;ctx.stroke();
  }
 }
 drawBlades(ctx,p,ratio);
 if(!bladeFocus&&!fast&&w/ratio>475){
  const visible=frame.styles.map(style=>style.active);
  let sx=0,sy=0,n=0;
  for(let i=0;i<frame.id.length;i+=7)if(visible[frame.id[i]-1]){sx+=i%w;sy+=floor(i/w);n++}
  if(n>7&&state.side!=='both'){
   const x=sx/n/ratio,y=sy/n/ratio,W=w/ratio,H=h/ratio;
   const text=db.muscles[state.code].short,sign=x<W/2?-1:1;
   ctx.font='600 13px "Segoe UI",sans-serif';
   const width=ctx.measureText(text).width+22;
   const tx=sign<0?14:W-16-width,ty=clamp(y-H*.15,22,sign<0?H-35:max(24,H*.5-112));
   const edge=sign<0?tx+width:tx,color=state.side==='R'?'#70f7ea':'#ffd18c';
   if(sign*(edge-x)>26&&!(sign===1&&abs(ty-H*.5)<99)){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(edge-sign*19,ty);ctx.lineTo(edge,ty);ctx.strokeStyle=color;ctx.lineWidth=1.3;ctx.stroke();
    ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle='#093442';ctx.fill();ctx.stroke();
    ctx.fillStyle='#081d2ee8';ctx.fillRect(tx,ty-14,width,28);ctx.fillStyle=color;ctx.fillText(text,tx+11,ty+4);
   }
  }
 }
 ctx.restore();compass();
}
function render(fast=false){
 computeScene(fast);
 if(view.follow==='body')fitWhole();
 const css=canvas.getBoundingClientRect();
 if(css.width<1||css.height<1)return;
 const pixels=fast?310000:(css.width<550?670000:1480000);
 const ratio=min(fast?1:2.1,fast?1:max(1.42,window.devicePixelRatio||1),sqrt(pixels/(css.width*css.height)));
 const w=max(1,floor(css.width*ratio)),h=max(1,floor(css.height*ratio));
 if(canvas.width!==w||canvas.height!==h||!surface){
  canvas.width=w;canvas.height=h;surface=context.createImageData(w,h);
 }
 const appearance=bladeFocus?{...state,code:'Лопатка',side:'both',mode:'through',
  layers:{skin:0,muscle:0,deep:0,cord:0,bone:1}}:state;
 frame=paint(surface.data,w,h,scene,view,appearance,fast);
 context.putImageData(surface,0,0);overlays(w,h,ratio,fast);
 $('factor').textContent=view.zoom.toFixed(1).replace('.',',')+'×';
 let message='';
 if(!frame.styles.some(s=>s.alpha))message='Все слои скрыты. Включите их во вкладке «Слои».';
 else if($('pose').hidden&&!frame.styles.some(s=>s.active&&s.alpha))message='Мышца скрыта. Выберите «Сквозь слои», чтобы увидеть её.';
 else if(!fast&&!frame.id.some(i=>i!==0))message='Модель вне кадра. Верните общий ракурс кнопкой ↺.';
 else if(!fast&&$('pose').hidden&&state.mode==='all'){
  let visible=false;
  for(let i=0;i<frame.id.length&&!visible;i++)if(frame.id[i])visible=frame.styles[frame.id[i]-1].active;
  if(!visible)message='Выбранная мышца не видна. Нажмите «К мышце».';
 }
 $('warning').hidden=!message;$('warning').textContent=message;
 if(fast)return;
 let mem=0,count=0;
 for(let m of scene.list){mem+=m.points.byteLength+m.indices.byteLength;count+=m.indices.length/3}
 $('stats').textContent=human(scene.list.length)+' поверхностей · '+human(count)+' треугольников';
 $('budget').textContent='Сетки '+mib(mem)+' МиБ · буферы кадра '+mib(frame.bytes)+' МиБ';
}
function queue(fast=false){
 if(poseRunning)return;
 clearTimeout(timer);cancelAnimationFrame(raf);
 raf=requestAnimationFrame(()=>render(fast));
 if(fast)timer=setTimeout(()=>queue(false),145);
}
function zoom(factor){
 view.zoom=clamp(view.zoom*factor,.42,5);queue(true);
}
function rotate(dx,dy){
 view.preset='';
 const r=view.roll*deg;
 view.yaw-=(dx*cos(r)+dy*sin(r))*.45;
 view.pitch=clamp(view.pitch+(dy*cos(r)-dx*sin(r))*.43,-86,86);
 press('views','view','');queue(true);
}
function pan(dx,dy){
 view.follow='';press('regions','region','');
 const {width,height}=canvas.getBoundingClientRect();
 const c=camera(width,height,view);
 view.center=add(view.center,add(scale(c.right,-dx/c.k),scale(c.up,dy/c.k)));
 queue(true);
}
function hit(x,y){
 if(!frame)return null;
 const rect=canvas.getBoundingClientRect();
 const u=floor((x-rect.left)*canvas.width/rect.width),v=floor((y-rect.top)*canvas.height/rect.height);
 if(u<0||v<0||u>=canvas.width||v>=canvas.height)return null;
 return scene.list[frame.id[u+v*canvas.width]-1];
}
function showTip(event,part){
 $('tip').hidden=!part;
 if(!part)return;
 const rect=canvas.getBoundingClientRect(),tip=$('tip');
 tip.textContent=(part.side?labelSide[part.side]+' · ':'')+(db.muscles[part.key]?.short||part.key);
 tip.style.left=clamp(event.clientX-rect.left+12,5,rect.width-tip.offsetWidth-6)+'px';
 tip.style.top=clamp(event.clientY-rect.top-37,5,rect.height-tip.offsetHeight-6)+'px';
}
const pointers=new Map();
let start=null;
canvas.onpointerdown=e=>{
 if(e.button!==0&&e.button!==1)return;
 canvas.setPointerCapture(e.pointerId);
 pointers.set(e.pointerId,[e.clientX,e.clientY]);start=[e.clientX,e.clientY];
 dragging=pointers.size>1;$('tip').hidden=true;
};
canvas.onpointermove=e=>{
 const old=pointers.get(e.pointerId),x=e.clientX,y=e.clientY;
 if(!old){
  if(!pointers.size&&e.pointerType==='mouse')showTip(e,hit(x,y));
  return;
 }
 const dx=x-old[0],dy=y-old[1];
 if(pointers.size===2){
  const other=Array.from(pointers.values()).find(p=>p!==old);
  const dist=p=>Math.hypot(p[0]-other[0],p[1]-other[1]);
  zoom(dist([x,y])/max(1,dist(old)));pan(dx*.5,dy*.5);dragging=true;
 }else if(dragging||Math.hypot(x-start[0],y-start[1])>4){
  dragging=true;
  if(panning||e.shiftKey||e.buttons===4)pan(dx,dy);else rotate(dx,dy);
 }else return;
 pointers.set(e.pointerId,[x,y]);
};
function finish(e){
 if(!pointers.delete(e.pointerId))return;
 if(!dragging&&e.type==='pointerup'){
  const m=hit(e.clientX,e.clientY);
  if(bladeFocus&&m&&m.key==='Лопатка'){setEditSide(m.side)}
  else if(m&&db.muscles[m.key]&&!bladeFocus)selectCode(m.key,m.side,false);
  else showTip(e,m);
 }
 if(!pointers.size){dragging=false;queue()}
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=finish;
canvas.onpointerleave=()=>{$('tip').hidden=true};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.0015,-.4,.4)))},{passive:false});
canvas.onkeydown=e=>{
 const action={ArrowLeft:()=>rotate(-16,0),ArrowRight:()=>rotate(16,0),ArrowUp:()=>rotate(0,-16),ArrowDown:()=>rotate(0,16),'+':()=>zoom(1.16),'=':()=>zoom(1.16),'-':()=>zoom(1/1.16),Home:reset}[e.key];
 if(action){e.preventDefault();action()}
};
$('plus').onclick=()=>zoom(1.2);$('minus').onclick=()=>zoom(1/1.2);$('reset').onclick=reset;
$('move').onclick=()=>{panning=!panning;$('move').setAttribute('aria-pressed',panning);canvas.classList.toggle('moving',panning)};
$('theme').onclick=()=>document.documentElement.classList.toggle('dark');
const viewer=$('viewer');
function syncFull(){
 const full=!!document.fullscreenElement||viewer.classList.contains('wide');
 $('full').title=full?'Выйти из полноэкранного режима':'На весь экран';
 $('full').setAttribute('aria-label',$('full').title);queue();
}
$('full').onclick=async()=>{
 if(document.fullscreenElement)await document.exitFullscreen();
 else if(viewer.classList.contains('wide'))viewer.classList.remove('wide');
 else{
  try{await viewer.requestFullscreen()}catch{viewer.classList.add('wide')}
 }
 syncFull();
};
document.addEventListener('fullscreenchange',syncFull);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&viewer.classList.contains('wide')){viewer.classList.remove('wide');syncFull()}});
function chooseSource(s){
 if(s==='bp'&&!external)return;
 stopPose(false);bladeCamera(false);
 source=s;dirtyPose=true;scene=s==='bp'?external:poseRig.scene;
 if(s==='local')computeScene();syncPosePanel();
 state.layers=initialLayers();state.mode='all';axes(false);
 $('poseControls').hidden=s==='bp';$('staticNote').hidden=s==='local';
 $('source').textContent=s==='bp'?'BodyParts3D 4.0':'Учебная модель';
 press('models','model',source);syncLayers();fillChoices();describe();tab('muscles');reset();
 if(s==='bp'){view.yaw=direction[state.code];setRegion('body')}
}
group('models','model',chooseSource);
$('zip').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 const msg=$('importStatus');
 $('zip').disabled=true;msg.textContent='Проверка архива…';
 try{
  const incoming=await sourceModel(f,(n,total)=>{msg.textContent='Загружено '+n+' из '+total});
  const keys=new Set(incoming.list.filter(m=>db.muscles[m.key]).map(m=>m.key));
  if(!keys.size)throw Error('В архиве нет распознанных мышц.');
  external=incoming;
  const none=names.filter(id=>!keys.has(id)).map(id=>db.muscles[id].short.toLowerCase());
  msg.textContent='Загружено объектов — '+incoming.list.length+'. Без совпадений — '+none.join(', ')+'.';
  $('models').hidden=false;chooseSource('bp');
 }catch(error){
  msg.textContent='Импорт не завершён. '+error.message+' Встроенная модель доступна без архива.';
 }finally{$('zip').disabled=false;$('zip').value=''}
};
window.addEventListener('resize',()=>queue(true));
if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>queue()).observe(canvas);
initializePose();
dirtyPose=true;computeScene();
fillChoices();tab('muscles');syncLayers();reset();describe();
const query=new URLSearchParams(location.search);
if(names.includes(query.get('muscle')))selectCode(query.get('muscle'),query.get('side')==='L'?'L':'R',true);
if(query.has('pose')){
 const index=Number(query.get('clip'));
 if(query.has('clip')&&Number.isInteger(index)&&poseClips[index])poseProject.index=index;
 const t=Number(query.get('t'));
 if(query.has('t')&&Number.isFinite(t))poseProject.t=clamp(t);
 setEditSide(query.get('side')==='L'?'L':'R');
 refreshKeys();tab('pose');setPoseMode(query.get('pose')==='manual'?'manual':'cycle');
}
