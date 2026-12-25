// Привязка колец к локальным системам выполняется один раз.
// При перемотке вершины всегда вычисляются из исходной сетки.
function swimmerRig(){
 const bindings=[];
 function prepare(m,path,slices,steps){
  const base=m.points.slice(),bands=[],maxRing=(path.length-1)*steps;
  const armShell=m.key==='Контур'&&path[0][5]==='b'&&path.some(p=>p[5]==='u');
  function segment(i){
   const v=path[i], y=v[1];
   if(m.key==='Ключица')return 'cl';
   let key=v[5]||'t';
   if(armShell&&key==='b')key='u';
   if(key==='f'&&y<=-4.5&&!armShell)key='w';
   if(key==='d'&&(y<=-83||m.key==='Предплюсна'||m.key==='Пяточная кость')&&path[0][1]<-60)key='g';
   if(key==='d'&&y<=-84&&(m.key==='Контур'||m.key==='TA'||m.key==='Ахиллово сухожилие'))key='g';
   return key;
  }
  for(let r=0;r<=maxRing;r++){
   const a=min(path.length-2,floor(r/steps)),b=a+1,t=r/steps-a,y=lerp(path[a][1],path[b][1],t);
   let first=segment(a),second=segment(b),w=t;
   if(first==='t'&&second==='t'){
    if(y>55){first='c';second='h';w=smooth01((y-55)/11)}
    else{first='p';second='c';w=smooth01((y-6)/32)}
   }
   if(first==='t')first=path[a][1]<22?'p':'c';
   if(second==='t')second=path[b][1]<22?'p':'c';
   if(first===second||w<1e-8){w=0;second=first}
   if(w>.999999){w=0;first=second}
   const prev=bands[bands.length-1];
   if(prev&&prev.a===first&&prev.b===second&&prev.t===w)prev.end=(r+1)*slices*8;
   else bands.push({a:first,b:second,t:w,start:r*slices*8,end:(r+1)*slices*8});
  }
  // Уменьшенная топология на время проигрывания. Кольца на концах сохранены.
  const use=slices>=12?2:1,jump=steps>=3?2:1,idx=[];
  const last=(maxRing)*slices;
  for(let r=0;r<maxRing;r+=jump){
   const m0=r*slices,m1=min(r+jump,maxRing)*slices;
   for(let j=0;j<slices;j+=use){
    const k=(j+use)%slices;
    idx.push(m0+j,m0+k,m1+j,m1+j,m0+k,m1+k);
   }
  }
  for(let j=use;j<slices-use;j+=use)idx.push(0,j+use,j,last,last+j,last+j+use);
  bindings.push({m,base,bands,full:m.indices,light:new Uint16Array(idx)});
 }
 const scene=anatomy(neutral(),prepare),mixMatrix=new Float64Array(12);
 // Оболочка над шаровидным суставом следует за плечевым поясом.
 for(const side of ['R','L']){
  const cap=Array.from({length:11},(_,i)=>{
   const angle=Math.PI*i/10;
   return [18,52+5.95*cos(angle),0,5.85*sin(angle),6.05*sin(angle),'b'];
  });
  loft(scene.list,frameAt(neutral(),side),side,'Контур','skin',cap,X,20,1);
 }
 function update(sample,fast=false,style=null){
  for(const {m,base:src,bands,full,light} of bindings){
   if(style&&!look(m,style).alpha)continue;
   m.indices=fast?light:full;
   const mats=sample[m.side||'R'].matrices,p=m.points;
   for(const {a,b,t,start,end} of bands){
    let A=mats[a];
    if(t){
     const B=mats[b];
     for(let j=0;j<12;j++)mixMatrix[j]=lerp(A[j],B[j],t);
     A=mixMatrix;
    }
    for(let i=start;i<end;i+=8){
     const x=src[i],y=src[i+1],z=src[i+2],u=src[i+3],v=src[i+4],w=src[i+5];
     p[i]=x*A[0]+y*A[1]+z*A[2]+A[3];
     p[i+1]=x*A[4]+y*A[5]+z*A[6]+A[7];
     p[i+2]=x*A[8]+y*A[9]+z*A[10]+A[11];
     const nx=u*A[0]+v*A[1]+w*A[2],ny=u*A[4]+v*A[5]+w*A[6],nz=u*A[8]+v*A[9]+w*A[10];
     const scale=t?1/(sqrt(nx*nx+ny*ny+nz*nz)||1):1;
     p[i+3]=nx*scale;p[i+4]=ny*scale;p[i+5]=nz*scale;
    }
   }
  }
  return scene;
 }
 return {scene,update};
}
