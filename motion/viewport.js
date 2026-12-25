// Для обычных ракурсов габариты берутся по всему циклу. Слежение включается явно.
const rig=swimmerRig(), raster=rasterizer(), samples=120;
const cameras={oblique:[-77,9],side:[-90,0],top:[0,0],below:[-161,-6],end:[-90,89.8]};
let view={pan:[0,0],base:[0,12,4],center:[0,12,4],yaw:-77,pitch:9,roll:-90,zoom:1,span:[250,161]};
let reference=[],bounds=[],fit='full',preset='oblique',surface=null,painted=null;
const colors={R:'#44f4e1',L:'#ffbe61'};
// Размер области вокруг мышцы определяем один раз по исходной сетке. При движении
// меняется только центр. Таким образом сгибание руки не меняет масштаб камеры.
const targetMeshes=new Map();
function boundsOfMeshes(meshes){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const {points:p} of meshes)for(let i=0;i<p.length;i+=8)for(let j=0;j<3;j++){
  lo[j]=min(lo[j],p[i+j]);hi[j]=max(hi[j],p[i+j]);
 }
 return {middle:scale(add(lo,hi),.5),size:length3(sub(hi,lo))};
}
for(const side of sides)for(const id of Object.keys(db.muscles)){
 const meshes=rig.scene.list.filter(m=>m.key===id&&m.side===side);
 if(meshes.length)targetMeshes.set(side+id,{meshes,span:max(42,boundsOfMeshes(meshes).size*1.54)});
}
function prepareCycle(){
 reference=Array.from({length:samples},(_,i)=>sampleStroke(i/samples,offset()));
 bounds=[];
 for(const frame of reference)for(const s of ['R','L']){
  for(const [k,v] of Object.entries(frame[s].pts))bounds.push([v,['knee','ankle','toe'].includes(k)?'legs':'arms']);
 }
 bounds.push([[0,87,-6],'arms'],[[0,-7,-6],'legs']);
}
function placeCenter(){
 const {right,up}=camera(1,1,view);
 view.center=add(view.base,add(scale(right,view.pan[0]),scale(up,view.pan[1])));
}
function trackTarget(frame){
 const link=selectedLink(frame.links),side=link?.side||controls.side;
 const selected=!link&&targetMeshes.get(side+controls.pick);
 let span,name;
 if(selected){
  view.base=boundsOfMeshes(selected.meshes).middle;
  span=selected.span;name=db.muscles[controls.pick].short+' '+sideAdverb(side);
 }else{
  const part=link?.part||(controls.pick==='leg'?'leg':'arm');
  const p=frame.sample[side].pts;
  if(part==='leg'){view.base=p.knee;span=124}
  if(part==='arm'){view.base=p.elbow;span=106}
  if(part==='core'){view.base=applyMat(frame.sample[side].matrices.c,[0,24,0]);span=77}
  if(part==='shoulder'){view.base=mix(p.blade,p.shoulder,.5);span=53}
  name=linkName({part,side});
 }
 view.span=[span,span];placeCenter();
 return name;
}
function fitView(){
 if(fit==='target')return;
 const {right,up}=camera(1,1,view);
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const [v,part] of bounds){
  if(fit==='shoulders'&&(v[1]<30||v[1]>68||abs(v[0])>26||abs(v[2])>27))continue;
  if(fit==='hips'&&(v[1]<-25||v[1]>25||abs(v[0])>22||abs(v[2])>26))continue;
  if((fit==='arms'||fit==='legs')&&fit!==part)continue;
  let x=dot(v,right),y=dot(v,up);
  x0=min(x,x0);x1=max(x,x1);y0=min(y,y0);y1=max(y,y1);
 }
 const close=fit==='shoulders'||fit==='hips';
 const dx=close?18:fit==='legs'?14:10,dy=close?18:fit==='legs'?12:10;
 view.span=[x1-x0+dx*2,y1-y0+dy*2];
 view.base=add(scale(right,(x0+x1)/2),scale(up,(y0+y1)/2));
 placeCenter();
}
function setCamera(id){
 preset=id;[view.yaw,view.pitch]=cameras[id];
 view.pan=[0,0];fitView();markGroup('views','view',id);schedule();
}
function setFocus(area){
 fit=area;$('focus').value=fit;view.zoom=1;view.pan=[0,0];
 for(const k of ['followChain','followMuscle'])$(k).setAttribute('aria-pressed',fit==='target');
 $('followChain').textContent=fit==='target'?'Всё тело':'Приблизить';
 $('followMuscle').textContent=fit==='target'?'Всё тело':db.muscles[controls.pick]?'К мышце':'Приблизить';
 fitView();schedule();
}
function resetCamera(){
 controls.pan=false;$('pan').setAttribute('aria-pressed',false);
 setFocus('full');setCamera('oblique');
}
function bgPlane(ctx,c,W,H){
 ctx.clearRect(0,0,W,H);
 if(!controls.water)return;
 const p=c.project;
 const move=v=>{const q=p(v);ctx.moveTo(q[0],q[1])},line=v=>{const q=p(v);ctx.lineTo(q[0],q[1])};
 ctx.save();
 const facing=abs(c.front[2]);
 if(facing<.06){
  const y=p([0,0,0])[1];
  const g=ctx.createLinearGradient(0,y,0,y+H*.65);
  g.addColorStop(0,'#1e9cbd55');g.addColorStop(1,'#0d679717');
  ctx.fillStyle=g;ctx.fillRect(0,y,W,H);
  ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);
  ctx.strokeStyle='#90f1ffb5';ctx.lineWidth=1.4;ctx.stroke();
 }else{
  ctx.beginPath();move([-103,-450,0]);line([-103,450,0]);line([103,450,0]);line([103,-450,0]);ctx.closePath();
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#1798ac25');g.addColorStop(1,'#1181ab40');ctx.fillStyle=g;ctx.fill();
  ctx.lineWidth=1;ctx.strokeStyle='#79e3ed1f';ctx.stroke();
  ctx.beginPath();
  for(let i=-20;i<=20;i++){move([-103,i*20,0]);line([103,i*20,0])}
  for(let i=-5;i<=5;i++){move([i*20,-400,0]);line([i*20,400,0])}
  ctx.strokeStyle='rgba(152,235,241,'+min(.1,.15*facing)+')';ctx.stroke();
  for(const s of [-1,1]){
   ctx.beginPath();move([s*103,-400,0]);line([s*103,400,0]);ctx.strokeStyle='#92eff45e';ctx.lineWidth=2;
   ctx.setLineDash([11,7]);ctx.stroke();
  }
 }
 ctx.restore();
}
// Глубина берётся из буфера ближайших точек. Окрашивание меняется на плоскости Z=0.
function waterShade(data,frame,c,W){
 const step=c.right[2]/c.k,down=-c.up[2]/c.k,dz=c.front[2]/c.k;
 const offsetZ=-c.origin[0]*step-c.origin[1]*down-c.origin[2]*dz;
 const ids=frame.id,z=frame.depth;
 for(let i=0;i<ids.length;i++){
  if(!ids[i])continue;
  const h=offsetZ+i%W*step+floor(i/W)*down+z[i]*dz;
  if(h>1)continue;
  const pos=i*4,glint=max(0,1-abs(h)*1.23),f=clamp(-h/35);
  const deep=h<0?.09+f*.22:0;
  data[pos]=data[pos]*(1-deep)+glint*38;
  data[pos+1]=data[pos+1]+deep*49+glint*71;
  data[pos+2]=data[pos+2]+deep*96+glint*82;
 }
}
function poly(ctx,c,points,color,lineWidth,dash=[]){
 ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.setLineDash(dash);ctx.beginPath();
 for(let i=0;i<points.length;i++){
  const [x,y]=c.project(points[i]);
  if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
 }
 ctx.stroke();ctx.setLineDash([]);
}
function pointDot(ctx,c,point,r,fill,border){
 const [x,y]=c.project(point);
 ctx.fillStyle=fill;ctx.strokeStyle=border;ctx.lineWidth=1.4;
 ctx.beginPath();ctx.arc(x,y,r,0,cycleAngle);ctx.fill();ctx.stroke();
}
function chainPoints(sample,{side,part}){
 const limb=sample[side],p=limb.pts;
 const rib=applyMat(limb.matrices.c,[side==='R'?-11:11,43,0]);
 switch(part){
  case 'leg':return [p.toe,p.ankle,p.knee,p.hip];
  case 'core':return [sample[controls.chain==='diagonal'?opposite(side):side].pts.hip,rib];
  case 'shoulder':return [rib,p.blade,p.shoulder];
  case 'arm':return [p.shoulder,p.elbow,p.wrist,p.hand];
 }
}
// Производная в экранных координатах, независимо от направления перемотки.
function directionArrow(ctx,c,point,pre,post,color){
 const [x,y]=c.project(point),a=c.project(pre),b=c.project(post);
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
 if(d<.28)return;
 const length=clamp(c.k*9,17,34);
 ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
 ctx.beginPath();ctx.moveTo(5,0);ctx.lineTo(length,0);
 ctx.moveTo(length-6,-4.5);ctx.lineTo(length,0);ctx.lineTo(length-6,4.5);
 ctx.strokeStyle='#061c2de0';ctx.lineWidth=5;ctx.stroke();
 ctx.strokeStyle=color;ctx.lineWidth=2.3;ctx.stroke();ctx.restore();
}
function drawChain(ctx,c,{links,sample}){
 const focus=selectedLink(links),arrows=[];
 const pre=controls.vectors&&sampleStroke(sample.p-.003,offset());
 const post=controls.vectors&&sampleStroke(sample.p+.003,offset());
 for(const link of links){
  const p=chainPoints(sample,link),cross=link.part==='core'&&controls.chain==='diagonal';
  const ink=cross?'#f8f8e5':colors[link.side],dash=cross?[5,5]:[];
  const strong=focus===link||links.length===1;
  poly(ctx,c,p,'#061829a8',strong?4.6:3.4,dash);
  poly(ctx,c,p,ink,strong?2.3:1.4,dash);
  if(!cross)for(const v of p)pointDot(ctx,c,v,strong?3.6:2.7,ink,'#062038');
  if(!controls.vectors||cross&&!strong)continue;
  const indices={leg:[0,2],arm:[2,1],shoulder:[2,1],core:[1,0]}[link.part];
  const past=chainPoints(pre,link),next=chainPoints(post,link);
  for(const i of indices.slice(0,links.length===1?2:1))arrows.push([p[i],past[i],next[i],ink]);
 }
 for(const arrow of arrows)directionArrow(ctx,c,...arrow);
}
function drawAids(ctx,c,frame){
 const {sample,links}=frame;
 const s=controls.trace==='toe'&&links.length&&controls.chain==='diagonal'?opposite(controls.side):controls.side;
 const ink=colors[s],pt=sample[s].pts;
 ctx.lineCap='round';ctx.lineJoin='round';
 if(controls.trace){
  const key=controls.trace;
  const trail=reference.map(f=>f[s].pts[key]);
  poly(ctx,c,[...trail,trail[0]],ink+'9c',1.35,[3,5]);
  const j=floor(sample.p*samples);
  const line=[];
  for(let i=16;i>=0;i--)line.push(trail[(j-i+samples)%samples]);
  poly(ctx,c,[...line,pt[key]],ink,2.6);
  pointDot(ctx,c,pt[key],4,ink,'#053348');
 }
 if(controls.joints){
  for(const id of ['hip','shoulder'])poly(ctx,c,[sample.R.pts[id],sample.L.pts[id]],'#fffad0',1.8,[5,4]);
  for(const k of ['R','L']){
   const pts=sample[k].pts,active=k===s;
   ctx.globalAlpha=active?1:.60;
   for(let path of [['blade','shoulder','elbow','wrist','hand'],['hip','knee','ankle','toe']]){
    const chain=path.map(key=>pts[key]);
    poly(ctx,c,chain,'#052838b0',4.2);poly(ctx,c,chain,colors[k],1.8);
    for(const p of chain)pointDot(ctx,c,p,active?3.5:2.7,colors[k],'#103244');
   }
  }
  ctx.globalAlpha=1;
 }
 if(links.length)drawChain(ctx,c,frame);
 if(controls.water&&abs(c.front[2])<.06){
  const y=c.project([0,0,0])[1];
  ctx.font='11px system-ui';ctx.fillStyle='#adf3fb';ctx.fillText('Вода',12,y-6);
 }
}
function drawModel(frame,quick){
 const canvas=$('athlete'),ctx=canvas.getContext('2d'),box=canvas.getBoundingClientRect();
 if(box.width<1||box.height<1)return;
 const budget=quick?335000:(box.width<560?590000:1390000);
 const r=min(quick?1.15:2,quick?1.15:max(1.5,window.devicePixelRatio||1),sqrt(budget/(box.width*box.height)));
 const w=max(1,floor(box.width*r)),h=max(1,floor(box.height*r));
 if(!surface||surface.width!==w||surface.height!==h){
  canvas.width=w;canvas.height=h;surface=ctx.createImageData(w,h);
 }
 const style=displayStyle(frame);
 // Для камеры нужна актуальная сетка мышцы даже при просмотре скелета.
 const hiddenTarget=fit==='target'&&controls.layer!=='muscle'&&controls.mode==='muscles'&&db.muscles[controls.pick];
 const scene=rig.update(frame.sample,quick,hiddenTarget?null:style);
 const target=fit==='target'?trackTarget(frame):'';
 const info=$('viewInfo');
 info.textContent=(target?'Слежение · '+target+'  /  ':'')+fmt(view.zoom,2)+'×';
 info.hidden=!target&&view.zoom===1;
 painted=raster(surface.data,w,h,scene,view,style,quick);
 if(controls.water)waterShade(surface.data,painted,camera(w,h,view),w);
 ctx.putImageData(surface,0,0);
 const c=camera(box.width,box.height,view);
 const pool=$('pool');
 if(pool.width!==w||pool.height!==h){pool.width=w;pool.height=h}
 const pc=pool.getContext('2d');
 pc.setTransform(w/box.width,0,0,h/box.height,0,0);
 bgPlane(pc,c,box.width,box.height);
 ctx.save();ctx.scale(w/box.width,h/box.height);drawAids(ctx,c,frame);ctx.restore();
}
function pickMesh(x,y){
 const a=$('athlete'),r=a.getBoundingClientRect();
 const col=floor((x-r.left)*a.width/r.width),row=floor((y-r.top)*a.height/r.height);
 if(!painted||col<0||col>=a.width||row<0||row>=a.height)return;
 return rig.scene.list[painted.id[row*a.width+col]-1];
}
function zoomBy(f,x,y){
 const box=$('athlete').getBoundingClientRect(),old=view.zoom;
 const k=camera(box.width,box.height,view).k;
 view.zoom=clamp(old*f,.6,4.5);
 if(k>0&&Number.isFinite(x)&&Number.isFinite(y)){
  const shift=(1-old/view.zoom)/k;
  view.pan[0]+=(x-box.left-box.width/2)*shift;
  view.pan[1]-=(y-box.top-box.height/2)*shift;
  placeCenter();
 }
 schedule(true);
}
function orbit(dx,dy){
 view.pitch=clamp(view.pitch-dx*.35,-89.8,89.8);view.yaw-=dy*.44;
 preset='';markGroup('views','view','');fitView();schedule(true);
}
function shift(dx,dy){
 const box=$('athlete').getBoundingClientRect(),c=camera(box.width,box.height,view);
 if(!c.k)return;
 view.pan[0]-=dx/c.k;view.pan[1]+=dy/c.k;placeCenter();schedule(true);
}
function connectView(){
 const canvas=$('athlete'),active=new Map();
 let dragged=false;
 canvas.onpointerdown=e=>{
  if(e.button!==0&&e.button!==1)return;
  canvas.setPointerCapture(e.pointerId);active.set(e.pointerId,[e.clientX,e.clientY]);
  dragged=active.size>1||e.button!==0||controls.pan||e.shiftKey;
 };
 canvas.onpointermove=e=>{
  const old=active.get(e.pointerId);if(!old)return;
  const pos=[e.clientX,e.clientY],dx=pos[0]-old[0],dy=pos[1]-old[1];
  if(!dragged&&Math.hypot(dx,dy)<4)return;
  dragged=true;
  if(active.size===2){
   const b=Array.from(active.values()).find(pt=>pt!==old);
   const dist=pt=>Math.hypot(pt[0]-b[0],pt[1]-b[1]);
   zoomBy(dist(pos)/max(1,dist(old)),(old[0]+b[0])/2,(old[1]+b[1])/2);shift(dx*.5,dy*.5);
  }else if(e.shiftKey||e.buttons===4||controls.pan)shift(dx,dy);
  else orbit(dx,dy);
  active.set(e.pointerId,pos);
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(!active.delete(e.pointerId))return;
  if(!dragged&&e.type==='pointerup'&&!panelsHidden){
   const m=pickMesh(e.clientX,e.clientY);
   if(m&&db.muscles[m.key])selectMuscle(m.key,m.side);
  }
  if(!active.size)schedule();
 };
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(Math.exp(clamp(-e.deltaY*.0015,-.36,.36)),e.clientX,e.clientY)},{passive:false});
 $('plus').onclick=()=>zoomBy(1.22);$('minus').onclick=()=>zoomBy(1/1.22);
 $('resetCam').onclick=resetCamera;
 $('focus').onchange=e=>setFocus(e.target.value);
 $('followChain').onclick=$('followMuscle').onclick=()=>setFocus(fit==='target'?'full':'target');
}
