// BodyParts3D 4.0 IS-A. В список разрешённых файлов входят только выбранные FJ-идентификаторы.
// На диск ничего не распаковывается. Данные браузер читает по одному объекту.
const externalIds=__BP3D__;
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 for(let n=0;n<8;n++)i=i&1?0xedb88320^(i>>>1):i>>>1;
 return i>>>0;
});
function checkSum(data){
 let c=0xffffffff;
 for(let n=0;n<data.length;n++)c=crcTable[(c^data[n])&255]^(c>>>8);
 return (~c)>>>0;
}
async function zipMeshes(file){
 const part=async(pos,len)=>{
  if(pos<0||pos+len>file.size)throw Error('Архив повреждён или загружен не полностью.');
  return new DataView(await file.slice(pos,pos+len).arrayBuffer());
 };
 const size=min(file.size,65557),tail=await part(file.size-size,size);
 let i=size-22;
 while(i>=0&&tail.getUint32(i,true)!==0x06054b50)i--;
 if(i<0)throw Error('Выберите полный ZIP из раздела IS-A Tree.');
 const len=tail.getUint32(i+12,true),offset=tail.getUint32(i+16,true);
 if(len>8000000)throw Error('Размер каталога не соответствует архиву 4.0.');
 const dir=await part(offset,len),rows=new Map(),decode=new TextDecoder();
 let total=0;
 for(let n=0;n<len;){
  if(dir.getUint32(n,true)!==0x02014b50)throw Error('Не удалось прочесть каталог ZIP.');
  const l=dir.getUint16(n+28,true),name=decode.decode(new Uint8Array(dir.buffer,n+46,l));
  const id=name.match(/(?:^|[\\/])(FJ\d+M?)\.obj$/i)?.[1].toUpperCase();
  if(id&&externalIds[id]&&!rows.has(id)){
   const method=dir.getUint16(n+10,true),crc=dir.getUint32(n+16,true),compressed=dir.getUint32(n+20,true);
   const raw=dir.getUint32(n+24,true),pos=dir.getUint32(n+42,true);
   total+=raw;
   if(raw>16000000||compressed>16000000||total>210000000)throw Error('Превышен бюджет импорта. Выберите вариант 99%.');
   rows.set(id,async()=>{
    const h=await part(pos,30);
    if(h.getUint32(0,true)!==0x04034b50||![0,8].includes(method))throw Error('Неизвестный формат записи ZIP.');
    const start=pos+30+h.getUint16(26,true)+h.getUint16(28,true);
    let stream=file.slice(start,start+compressed).stream();
    if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
    const reader=stream.getReader(),data=new Uint8Array(raw);
    let j=0;
    while(true){
     const {done,value}=await reader.read();
     if(done)break;
     if(j+value.length>raw){await reader.cancel();throw Error('Ошибка размера OBJ.')}
     data.set(value,j);j+=value.length;
    }
    if(j!==raw||checkSum(data)!==crc)throw Error('Архив повреждён. Ошибка в '+id+'.');
    return decode.decode(data);
   });
  }
  n+=46+l+dir.getUint16(n+30,true)+dir.getUint16(n+32,true);
 }
 return rows;
}
function readMesh(id,content){
 const [key,side,number]=externalIds[id],v=[],f=[];
 for(let row of content.split('\n')){
  row=row.trim();
  if(!/^[vf]\s/.test(row))continue;
  let a=row.split(/\s+/);
  if(a[0]==='v'){
   let x=Number(a[1]),y=Number(a[2]),z=Number(a[3]);
   if(!Number.isFinite(x+y+z)||max(abs(x),abs(y),abs(z))>100000)throw Error('Недопустимая координата в '+id);
   v.push(x,y,z,0,0,0,0,0);
  }else{
   const ids=[];
   for(const field of a.slice(1)){
    if(field[0]==='#')break;
    const k=Number(field.split('/')[0]),index=k<0?v.length/8+k:k-1;
    if(!Number.isInteger(index)||index<0||index>=v.length/8)throw Error('Неизвестная вершина в '+id);
    ids.push(index);
   }
   for(let n=2;n<ids.length;n++)f.push(ids[0],ids[n-1],ids[n]);
  }
  if(v.length>1600000||f.length>1200000)throw Error('Объект выходит за бюджет сцены.');
 }
 if(!f.length||!v.length)throw Error('Пустой объект '+id);
 const m=newMesh(key,side,db.muscles[key]?layerOf(key):'bone',v,f);
 return {...m,imported:true,file:id,number};
}
function alignMeshes(list){
 // Оси восстанавливаются по парным плечевым костям, тазу, грудине и лопаткам.
 const center=(name,side)=>{const m=list.find(v=>v.key===name&&v.side===side);if(!m)throw Error('Для ориентации нужна структура «'+name+'». Проверьте версию файла IS-A.');return mix(m.lo,m.hi,.5)};
 const avg=key=>mix(center(key,'R'),center(key,'L'),.5);
 const major=a=>a.map(abs).indexOf(max(...a.map(abs)));
 const pelvis=avg('Тазовая кость'),height=sub(avg('Ключица'),pelvis);
 const width=sub(center('Плечевая кость','L'),center('Плечевая кость','R'));
 const forward=sub(center('Грудина',''),avg('Лопатка'));
 const x=major(width),y=major(height),z=3-x-y;
 if(x===y||abs(height[y])<.01||abs(width[x])<.01||abs(forward[z])<.01)throw Error('Не удалось определить оси тела.');
 const k=52/abs(height[y]),factors=[Math.sign(width[x])*k,Math.sign(height[y])*k,Math.sign(forward[z])*k];
 const refs=[pelvis[x],pelvis[y],avg('Плечевая кость')[z]];
 for(let m of list){
  const p=m.points,f=m.indices;
  m.lo=[Infinity,Infinity,Infinity];m.hi=scale(m.lo,-1);
  for(let n=0;n<p.length;n+=8){
   const a=[p[n+x],p[n+y],p[n+z]];
   for(let i=0;i<3;i++){
    let val=(a[i]-refs[i])*factors[i]+(i===1?3:0);
    p[n+i]=val;m.lo[i]=min(m.lo[i],val);m.hi[i]=max(m.hi[i],val);
   }
  }
  for(let n=0;n<f.length;n+=3){
   const a=f[n]*8,b=f[n+1]*8,c=f[n+2]*8;
   const dx=p[b]-p[a],dy=p[b+1]-p[a+1],dz=p[b+2]-p[a+2],ex=p[c]-p[a],ey=p[c+1]-p[a+1],ez=p[c+2]-p[a+2];
   for(const j of [a,b,c]){p[j+3]+=dy*ez-dz*ey;p[j+4]+=dz*ex-dx*ez;p[j+5]+=dx*ey-dy*ex}
  }
  for(let n=0;n<p.length;n+=8){
   const t=Math.hypot(p[n+3],p[n+4],p[n+5])||1;
   for(let a=3;a<=5;a++)p[n+a]/=t;
  }
 }
 return {list,joints:[]};
}
async function sourceModel(file,show){
 const entries=await zipMeshes(file),list=[];
 if(!entries.size)throw Error('Нужен архив isa_BP3D_4.0_obj_99.zip с сетками в формате OBJ.');
 let memory=0;
 for(const [id,get] of entries){
  const m=readMesh(id,await get());
  memory+=m.points.byteLength+m.indices.byteLength;
  if(memory>56*1048576)throw Error('Превышен лимит 56 МиБ для полигональных сеток.');
  list.push(m);
  if(list.length%8===0){show(list.length,entries.size);await new Promise(ok=>setTimeout(ok,0))}
 }
 return alignMeshes(list);
}
