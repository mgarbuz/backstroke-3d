// Механические пределы интерфейса. Углы в градусах, перемещения в сантиметрах модели.
const poseFields={
 blade:['scapula','Вращение вверх',-20,65,'Вниз','Вверх'],
 spin:['scapula','Разворот лопатки',-25,25,'Наружу','Внутрь'],
 tilt:['scapula','Наклон лопатки',-20,25,'Передний','Задний'],
 elevation:['scapula','Высота плечевого пояса',-3,6,'Опускание','Подъём','см'],
 reach:['scapula','Скольжение по грудной клетке',-5,5,'К позвоночнику','Вперёд','см'],
 arc:['arm','Дуга гребка',0,360,'Вход','Новый вход'],
 away:['arm','Отведение плеча',-20,90,'Внутрь','В сторону'],
 plane:['arm','Вращение плеча',-180,180,'Плоскость сгибания локтя',''],
 bend:['arm','Сгибание локтя',0,150,'Прямая рука','Сгибание'],
 turn:['arm','Поворот предплечья',-105,105,'Пронация','Супинация'],
 flex:['arm','Наклон кисти',-75,75,'Разгибание','Сгибание'],
 chest:['body','Разворот грудной клетки',-65,65,'Левая выше','Правая выше'],
 pelvis:['body','Разворот таза',-50,50,'Левая выше','Правая выше'],
 lift:['body','Сгибание бедра',-35,100,'Разгибание','Сгибание'],
 kneeBend:['body','Сгибание колена',0,140,'Прямая нога','Сгибание'],
 point:['body','Стопа',-25,80,'К голени','Вытянуть']
};
const trunkField=name=>name==='chest'||name==='pelvis';
const destinations=(name,side)=>trunkField(name)?['body']:side==='both'?sides:[side];
const fieldKey=(side,k)=>side+'.'+k;
const poseRoot=(p,side)=>side==='body'?p:p[side];
const poseOffset=clip=>(clip.left-clip.start)/(clip.stop-clip.start);
const turnDelta=value=>360*wrap((value+180)/360)-180;
const turnField=key=>key==='arc'||key==='plane';
const stampOf=t=>round(wrap(t)*10000)%10000;
function restPose(){
 const a={q:0,k:0,arc:187,away:12,plane:90,bend:6,turn:0,flex:0,
  blade:0,spin:0,tilt:0,elevation:0,reach:0,lift:0,kneeBend:0,point:0};
 return {p:0,incline:0,height:0,chest:0,pelvis:0,R:{...a},L:{...a}};
}
function makePoseClock(src){
 const shift=poseOffset(src),runs={arm:{},leg:{}};
 for(const s of sides){
  runs.arm[s]=armIntervals(s,shift);
  runs.leg[s]=kickIntervals(s);
 }
 return cycleClock(src,runs);
}
const poseClocks=poseClips.map(makePoseClock);
// Правки хранятся отдельно для каждого параметра. Нет правки — остаётся исходная кривая.
// Через границу 100/0 интерполируются отклонения от образца, включая круговые координаты.
function compileEdits(keys,index){
 const channels=new Map();
 for(const tick of Object.keys(keys).map(Number).sort((a,b)=>a-b)){
  const t=poseClocks[index].scrub(tick/100),base=strokePose(t,poseOffset(poseClips[index]));
  for(const [field,value] of Object.entries(keys[tick])){
   const [side,key]=field.split('.');
   if(!channels.has(field))channels.set(field,{side,key,knots:[]});
   const d=value-poseRoot(base,side)[key];
   channels.get(field).knots.push({t,value,d:turnField(key)?turnDelta(d):d});
  }
 }
 return [...channels.values()];
}
function editedStroke(t,index,channels){
 const pose=strokePose(t,poseOffset(poseClips[index])),p=pose.p;
 for(const {side,key,knots} of channels){
  const target=poseRoot(pose,side);
  const i=knots.findIndex(a=>a.t>=p);
  const right=knots[i<0?0:i],left=knots[i>0?i-1:knots.length-1];
  if(abs(right.t-p)<1e-10){target[key]=right.value;continue}
  const from=wrap(p-left.t),to=wrap(right.t-p),length=from+to;
  let correction;
  if(length<=.25+1e-9){
   const delta=right.d-left.d;
   correction=left.d+smooth01(from/length)*(turnField(key)?turnDelta(delta):delta);
  }else{
   correction=left.d*smooth01(1-from/.125)+right.d*smooth01(1-to/.125);
  }
  if(!correction)continue;
  const [, ,low,high]=poseFields[key],raw=target[key]+correction;
  target[key]=turnField(key)?low+360*wrap((raw-low)/360):clamp(raw,low,high);
 }
 return pose;
}
function serializePose(project){
 const free={};
 for(const name of Object.keys(poseFields))for(const side of destinations(name,'both')){
  free[fieldKey(side,name)]=poseRoot(project.free,side)[name];
 }
 return {format:'backstroke-pose-v1',index:project.index,t:project.t,mode:project.mode,
  edit:project.edit,group:project.group,keys:project.keys,free};
}
function decodePose(json){
 const invalid=()=>{throw Error('Проверьте формат файла позы и значения ползунков.')};
 const obj=JSON.parse(json);
 if(!obj||obj.format!=='backstroke-pose-v1'||!Number.isInteger(obj.index)||!poseClips[obj.index]||
   !Number.isFinite(obj.t)||obj.t<0||obj.t>1||!['manual','cycle'].includes(obj.mode)||
   !['both',...sides].includes(obj.edit)||!['scapula','arm','body'].includes(obj.group)||
   !Array.isArray(obj.keys)||obj.keys.length!==poseClips.length)invalid();
 const free=restPose(),known=new Map();
 for(const k of Object.keys(poseFields))for(const s of destinations(k,'both'))known.set(fieldKey(s,k),[s,k]);
 function validate(values){
  if(!values||typeof values!=='object'||Array.isArray(values)||!Object.keys(values).length)invalid();
  for(const [id,x] of Object.entries(values)){
   if(!known.has(id)||!Number.isFinite(x))invalid();
   const [, ,lo,hi]=poseFields[known.get(id)[1]];
   if(x<lo||x>hi)invalid();
  }
 }
 validate(obj.free);
 for(const [id,[s,k]] of known){
  if(!Object.hasOwn(obj.free,id))invalid();
  poseRoot(free,s)[k]=obj.free[id];
 }
 for(const rows of obj.keys){
  if(!rows||typeof rows!=='object'||Array.isArray(rows))invalid();
  for(const [key,values] of Object.entries(rows)){
   if(!/^(0|[1-9][0-9]{0,3})$/.test(key))invalid();
   validate(values);
  }
 }
 return {index:obj.index,t:obj.t,mode:obj.mode,edit:obj.edit,group:obj.group,keys:obj.keys,free};
}
