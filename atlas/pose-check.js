// Проверка фактических положений на всём цикле, жёстких звеньев и редактора правок.
function verifyPoseEditor(){
 const test=(ok,message)=>{if(!ok)throw Error(message)};
 const distance=(a,b)=>length3(sub(a,b));
 let poses=0,ends=0,seam=0,error=0;
 const lengths=[
  ['shoulder','elbow',distance(shoulder,elbow)],['elbow','wrist',distance(elbow,wrist)],
  ['wrist','hand',distance(wrist,palmRef)],['hip','knee',distance(hip,knee)],
  ['knee','ankle',distance(knee,ankle)],['ankle','toe',distance(ankle,toeRef)]
 ];
 const inspect=params=>{
  const sample=solveStroke(params);
  for(const s of sides){
   const sign=s==='R'?-1:1;
   const {pts,matrices}=sample[s];
   const at=(reg,v)=>applyMat(matrices[reg],mirror(v,sign));
   const a=at('cl',clavicleBase),b=at('cl',clavicleEnd);
   error=max(error,abs(distance(a,b)-distance(clavicleBase,clavicleEnd)),distance(a,at('c',clavicleBase)),
    distance(b,at('b',clavicleEnd)),distance(pts.shoulder,at('b',shoulder)),distance(pts.shoulder,at('u',shoulder)),
    abs(distance(b,pts.blade)-distance(clavicleEnd,[9.2,39,-9])));
   for(const [u,v,n] of lengths)error=max(error,abs(distance(pts[u],pts[v])-n));
   for(const [name,[,,lo,hi]] of Object.entries(poseFields)){
    const value=trunkField(name)?params[name]:params[s][name];
    test(value>=lo-1e-8&&value<=hi+1e-8,'Диапазон '+name+' '+s+' '+value);
   }
  }
  return sample;
 };
 const project={free:restPose(),keys:poseClips.map(()=>({})),mode:'cycle',index:1,t:0,edit:'both',group:'scapula'};
 for(const [name,[,,lo,hi]] of Object.entries(poseFields))for(const side of destinations(name,'both')){
  const origin=restPose(),before=inspect(origin);
  for(const value of [lo,hi]){
   const p=restPose();poseRoot(p,side)[name]=value;
   const after=inspect(p);ends++;
   if(side!=='body'){
    const other=opposite(side);
    test(JSON.stringify(before[other].matrices)===JSON.stringify(after[other].matrices),'Изменилась противоположная сторона');
    if(poseFields[name][0]==='scapula'){
     test(distance(before[side].pts.blade,after[side].pts.blade)>1e-3,'Неподвижная лопатка');
     test(distance(before[side].pts.shoulder,after[side].pts.shoulder)>1e-3,'Неподвижное плечо');
    }
   }
  }
 }
 const rig=swimmerRig();
 for(const [index,src] of poseClips.entries()){
  const keys=project.keys[index]={
   0:{'R.blade':51,'R.arc':358,'L.tilt':9},650:{'R.arc':14,'R.reach':-1.7},
   4600:{'body.chest':12.5,'L.plane':143,'L.bend':61},9550:{'L.tilt':5,'R.arc':350}
  };
  const edits=compileEdits(keys,index);
  const at=t=>editedStroke(t,index,edits);
  for(let i=0;i<=1000;i++){
   const t=i/1000;
   inspect(strokePose(t,poseOffset(src)));inspect(at(t));poses+=2;
  }
  test(at(0).R.blade===51&&at(.46).L.bend===61&&at(.065).R.reach===-1.7,'Потеря правки');
  const distant=strokePose(.27,poseOffset(src));
  test(JSON.stringify(distant)===JSON.stringify(at(.27)),'Лишняя правка вне интервала');
  const start=inspect(at(0)),end=inspect(at(1)),near=inspect(at(1-1e-7));
  for(const s of sides)for(const key of Object.keys(start[s].pts)){
   seam=max(seam,distance(start[s].pts[key],end[s].pts[key]));
   test(distance(start[s].pts[key],near[s].pts[key])<.005,'Скачок на стыке');
  }
  const base=rig.update(start).list.map(m=>m.points.slice());
  for(let j=0;j<=16;j++){
   const scene=rig.update(inspect(at(j/16)),!!(j%2));
   scene.list.forEach((m,k)=>{
    test(m.points.every(Number.isFinite),'Вершины '+m.key);
    if(j===16)test(m.points.every((v,i)=>v===base[k][i]),'Стык сетки '+m.key);
   });
  }
 }
 const json=JSON.stringify(serializePose(project));
 test(JSON.stringify(serializePose(decodePose(json)))===json,'Чтение сохранённых правок');
 test(error<1e-8&&seam<1e-8,'Разрыв в плечевом поясе или звеньях');
 return {poses,ends,seam,error};
}
