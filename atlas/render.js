// Ортографическая камера и буфер глубины. Только Canvas 2D, внешние модули не нужны.
function camera(w,h,view){
 const a=view.yaw*deg,b=view.pitch*deg,r=view.roll*deg;
 const front=[sin(a)*cos(b),sin(b),cos(a)*cos(b)],u=[cos(a),0,-sin(a)],v=cross(front,u);
 const right=add(scale(u,cos(r)),scale(v,sin(r))),up=add(scale(u,-sin(r)),scale(v,cos(r)));
 const k=view.zoom*min(w/view.span[0],h/view.span[1]);
 const origin=[w/2-k*dot(right,view.center),h/2+k*dot(up,view.center),-k*dot(front,view.center)];
 function project(p){return [origin[0]+dot(right,p)*k,origin[1]-dot(up,p)*k,origin[2]+dot(front,p)*k]}
 return {right,up,front,origin,k,project};
}
const pigment={
 bone:[226,211,182],cord:[160,210,208],skin:[94,148,167],deep:[164,65,67],muscle:[187,74,69],
 'Шапочка':[28,82,106],'Голова':[117,157,163],'Шорты':[23,68,92],'Очки':[13,42,60],'Линзы':[25,162,180],
 'UT':[199,89,74],'LT':[180,66,56],'LD':[175,62,56],'EO':[193,89,71],'PM':[203,81,67],'RA':[188,68,62],'DEL':[197,76,65],
 'SA':[221,101,78],'TB':[195,77,64],'Грудино-ключично-сосцевидная':[157,66,63],'GM':[192,77,73],
 'R':[31,198,190],'L':[252,166,57]
};
function look(m,s){
 const active=s.bySide?!!s.bySide[m.side]?.has(m.key):
  (s.activeCodes?s.activeCodes.has(m.key):m.key===s.code)&&(m.side===s.side||s.side==='both');
 let alpha=s.layers[m.layer];
 const head=m.layer==='skin'&&['Голова','Шапочка','Линзы','Очки'].includes(m.key);
 if(head&&s.layers.muscle>0)alpha=1;
 if(!m.imported&&((s.layers.skin===1&&m.layer!=='skin')||((s.layers.muscle||s.layers.skin)&&['Череп','Челюсть'].includes(m.key))))alpha=0;
 if(s.mode==='only'&&!active)alpha=0;
 if(s.mode==='through'&&!active)alpha*=m.layer==='bone'?.46:.24;
 if(active&&s.mode!=='all')alpha=1;
 let color=pigment[m.key]||pigment[m.layer];
 if(active)color=s.pinOnly?[189,147,248]:pigment[m.side]||pigment.R;
 return {alpha,active,color,fiber:(m.layer==='muscle'||m.layer==='deep')&&!m.imported};
}
function rasterizer(){
 let memory,vertex=new Float32Array(0);
 function paint(bytes,w,h,scene,view,s,fast=false){
  const {right,up,front,origin,k,project}=camera(w,h,view),N=w*h;
  if(memory?.n!==N)memory={n:N,z:new Float32Array(N),id:new Uint16Array(N),colors:new Uint32Array(N)};
  const {z,id,colors}=memory;
  const target=new Uint32Array(bytes.buffer,bytes.byteOffset,N);
  id.fill(0); z.fill(-1e8); target.fill(0);
  const items=scene.list,styles=items.map(m=>look(m,s));
  function draw(mesh,index,style){
   const {points:p,indices:f}=mesh, {color,active,fiber}=style;
   if(vertex.length<p.length)vertex=new Float32Array(p.length);
   const v=vertex;
   for(let i=0;i<p.length;i+=8){
    let x=p[i],y=p[i+1],zz=p[i+2];
    v[i]=origin[0]+k*(x*right[0]+y*right[1]+zz*right[2]);
    v[i+1]=origin[1]-k*(x*up[0]+y*up[1]+zz*up[2]);
    v[i+2]=origin[2]+k*(x*front[0]+y*front[1]+zz*front[2]);
    x=p[i+3]; y=p[i+4]; zz=p[i+5];
    let nx=x*right[0]+y*right[1]+zz*right[2],ny=x*up[0]+y*up[1]+zz*up[2],nz=x*front[0]+y*front[1]+zz*front[2];
    if(mesh.imported&&nz<0){nx=-nx;ny=-ny;nz=-nz}
    const diff=nx*(-.43)+ny*.59+nz*.68;
    const gloss=max(0,ny*.31-nx*.21+nz*.926),rim=1-clamp(nz);
    v[i+3]=.44+.68*max(0,diff)+.11*ny+.08*max(0,-nx);
    v[i+4]=gloss**26*(fiber?41:32)+rim*rim*32;
    v[i+5]=p[i+6]; v[i+6]=p[i+7];
   }
   const R=color[0],G=color[1],B=color[2],tex=!fast&&fiber&&k>3.2;
   for(let t=0;t<f.length;t+=3){
    const ia=f[t]*8,ib=f[t+1]*8,ic=f[t+2]*8;
    const ax=v[ia],ay=v[ia+1],bx=v[ib],by=v[ib+1],cx=v[ic],cy=v[ic+1];
    const x0=max(0,Math.ceil(min(ax,bx,cx))),x1=min(w-1,floor(max(ax,bx,cx)));
    if(x1<x0)continue;
    const y0=max(0,Math.ceil(min(ay,by,cy))),y1=min(h-1,floor(max(ay,by,cy)));
    if(y1<y0)continue;
    const abx=bx-ax,aby=by-ay,acx=cx-ax,acy=cy-ay,D=abx*acy-aby*acx;
    if(abs(D)<.00001)continue;
    const dx=acy/D,ex=-aby/D,dy=-acx/D,ey=abx/D;
    for(let y=y0;y<=y1;y++){
     let u=(x0-ax)*dx+(y-ay)*dy,q=(x0-ax)*ex+(y-ay)*ey,off=y*w+x0;
     for(let x=x0;x<=x1;x++,u+=dx,q+=ex,off++){
      if(u<-.00001||q<-.00001||u+q>1.00001)continue;
      const a=1-u-q,d=a*v[ia+2]+u*v[ib+2]+q*v[ic+2];
      if(d<=z[off]||(s.mode==='through'&&target[off]))continue;
      z[off]=d; id[off]=index+1;
      let l=a*v[ia+3]+u*v[ib+3]+q*v[ic+3];
      const spec=a*v[ia+4]+u*v[ib+4]+q*v[ic+4];
      const cord=active?0:a*v[ia+5]+u*v[ib+5]+q*v[ic+5];
      if(tex){
       const uv=(a*v[ia+6]+u*v[ib+6]+q*v[ic+6])*24;
       l+=.035*sin(uv)+.021*sin(uv*1.713)+.009*cos(uv*3.11);
      }
      let r=min(255,(R+(221-R)*cord)*l+spec*.82);
      let g=min(255,(G+(207-G)*cord)*l+spec);
      let b=min(255,(B+(185-B)*cord)*l+spec*1.12);
      colors[off]=(r|0)|(g<<8)|(b<<16);
     }
    }
   }
  }
  // Непрозрачные объекты и ближайшая полупрозрачная поверхность перед ними.
  const top=s.layers.skin>0&&s.layers.skin<1;
  for(let pass=0;pass<(top?3:2);pass++){
   if(pass===2)z.fill(-1e8);
   let count=0;
   for(let j=0;j<items.length;j++){
    const a=styles[j].alpha;
    if(!a)continue;
    const stage=a===1?0:top&&items[j].layer==='skin'?2:1;
    if(pass!==stage)continue;
    draw(items[j],j,styles[j]);count++;
   }
   if(!count)continue;
   const step=min(10,max(2,round(k*.85))),radii=[1,-1,w,-w,step,-step,w*step,-w*step,(w+1)*step,(w-1)*step,(-w-1)*step,(1-w)*step];
   for(let i=0;i<N;i++){
    if(!id[i])continue;
    let {alpha,active}=styles[id[i]-1];
    if(pass&&alpha===1||pass===2&&z[i]===-1e8)continue;
    let shade=1,occ=0;
    if(!fast){
     const depth=z[i];
     for(let j=0;j<12;j++){
      const dz=z[i+radii[j]]-depth;
      if(dz>(j<4?1.3:step*.72)&&dz<k*26)occ+=min(1,dz/(j<4?3:step*2));
     }
     shade-=min(.45,occ*(active?.038:.055));
    }
    const rgb=colors[i],old=target[i],weight=pass&&old?alpha:1;
    const opacity=old?255:round(255*alpha);
    const r=(rgb&255)*shade*weight+(1-weight)*(old&255);
    const g=((rgb>>8)&255)*shade*weight+(1-weight)*((old>>8)&255);
    const b=((rgb>>16)&255)*shade*weight+(1-weight)*((old>>16)&255);
    target[i]=(r|0)|(g<<8)|(b<<16)|(opacity<<24);
   }
  }
  return {id,depth:z,project,styles,bytes:N*14+vertex.byteLength};
 }
 return paint;
}
