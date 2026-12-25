// Те же оси, что в atlas/shape.js. X к левой стороне, Y к голове, Z вверх от воды.
// 0 и 1 — соседние появления правой руки впереди. Доли задают время файла.
const cycleAngle=Math.PI*2;
const wrap=t=>t-floor(t);
const length3=a=>Math.hypot(...a);
const smooth01=x=>{let u=clamp(x);return u*u*(3-2*u)};
// Периодический эрмитов сплайн с общими производными на стыке.
// В 1-м столбце после времени продольная дуга руки проходит 360° за цикл.
function evaluate(keys,phase,winding=0){
 const t=wrap(phase),n=keys.length-1;
 let j=0;while(j<n-1&&keys[j+1][0]<t)j++;
 const a=keys[j],b=keys[j+1],pre=keys[j?j-1:n-1],post=keys[j+2>n?1:j+2];
 const h=b[0]-a[0],u=(t-a[0])/h;
 return a.slice(1).map((x,i)=>{
  const y=b[i+1],shift=i===0?winding:0;
  const first=h*(y-pre[i+1]+(j?0:shift))/(b[0]-pre[0]+(j?0:1));
  const last=h*(post[i+1]-x+(j===n-1?shift:0))/(post[0]-a[0]+(j===n-1?1:0));
  return lerp(x,y,smooth01(u))+u*(1-u)*((1-u)*first-u*last);
 });
}
// Доля, дуга плеча, отклонение наружу, сгиб локтя, плоскость сгиба,
// поворот предплечья, сгиб кисти, поворот лопатки. Углы заданы в градусах.
// Контрольные точки 11/38, 18/38, 22/38 и 25/38 принадлежат второму циклу.
const stroke=[
 [0,    -7, 2, 4,  4,  -2, -5, 36],
 [.055,  3, 9, 6, -2,  -9, -8, 36],
 [.125, 17,19,14, -6, -18,-10, 32],
 [.185, 33,30,32, -7, -27, -8, 24],
 [.245, 51,39,59, -3, -41, -7, 18],
 [11/38,68,43,86,  5, -64, -4, 14],
 [.334, 87,46,87, 40, -66,  6, 10],
 [.383,109,42,73, 85, -62,  9,  6],
 [.424,129,33,56,112, -48, 10,  3],
 [18/38,145,23,36,126,-37, 10,  0],
 [.524,155,15,20,122, -34,  5, -3],
 [22/38,162,10, 9,111,-45, -4, -4],
 [.616,168, 8, 6,103, -65,-10, -3],
 [25/38,179,7, 4, 93, -84,-14,  0],
 [.71,  209,7, 4, 81, -85,-15,  6],
 [.765, 244,7, 3, 64, -67, -9, 14],
 [.806, 268,7, 3, 49, -44, -3, 21],
 [.857, 298,6, 4, 31, -26,  5, 28],
 [.914, 327,4, 5, 16, -12,  7, 32],
 [.966, 346,2, 5,  7,  -4,  1, 35],
 [1,    353,2, 4,  4,  -2, -5, 36]
];
// Иллюстративный шестиударный ритм. Доля периода ноги, бедро, колено, стопа.
const kickKeys=[[0,-4,5,57],[.11,-1,13,60],[.22,5,20,63],[.35,10,15,62],
 [.47,9,5,59],[.54,7,3,57],[.7,2,3,56],[.88,-3,3,57],[1,-4,5,57]];
const kickPhase=(p,side)=>wrap(p*3+.065+(side==='R'?0:.5));
// Жёсткое движение из системы покоя в текущую, формат 3×4.
function transform(fn){
 const t=fn([0,0,0]),a=sub(fn(X),t),b=sub(fn(Y),t),c=sub(fn(Z),t);
 return [a[0],b[0],c[0],t[0],a[1],b[1],c[1],t[1],a[2],b[2],c[2],t[2]];
}
function applyMat(m,[x,y,z]){
 return [m[0]*x+m[1]*y+m[2]*z+m[3],m[4]*x+m[5]*y+m[6]*z+m[7],m[8]*x+m[9]*y+m[10]*z+m[11]];
}
function basis(axis,normal){
 const y=scale(unit(axis),-1),x=unit(cross(y,normal)),z=cross(x,y);
 return [x,y,z];
}
function attach(origin,destination,axis,normal,direction,front){
 const a=basis(axis,normal),b=basis(direction,front);
 return p=>{
  const d=sub(p,origin);
  return add(destination,add(scale(b[0],dot(d,a[0])),add(scale(b[1],dot(d,a[1])),scale(b[2],dot(d,a[2])))));
 };
}
const palmRef=[25.5,-21,4.4],toeRef=[8,-86.6,18.2];
// Редактор и проигрыватель используют одну цепь преобразований.
// В редакторе дуга отсчитывается от первого вытяжения, исходный наклон составляет −7°.
const clavicleBase=[1,54,6.6],clavicleEnd=[18,56,-1];
function strokePose(t,offset){
 const p=wrap(t),chest=-32*cos(cycleAngle*(p-.173)),pelvis=-19*cos(cycleAngle*(p-.204));
 function angles(side){
  const q=wrap(p-(side==='L'?offset:0)),k=kickPhase(p,side);
  const [angle,away,bend,plane,turn,flex,blade]=evaluate(stroke,q,360);
  const [lift,kneeBend,point]=evaluate(kickKeys,k);
  // Пример согласованного движения плечевого пояса. Эти кривые не измерены на видео.
  const ratio=blade/36,phase=cycleAngle*q;
  return {q,k,arc:angle+7,away,bend,plane,turn,flex,blade,lift,kneeBend,point,
   tilt:5*ratio,spin:-4*ratio+2*sin(phase),elevation:3.6*ratio,reach:-2.8*ratio+.5*sin(phase)};
 }
 return {p,chest,pelvis,incline:3.15,height:-10+.36*sin(2*cycleAngle*(p-.07)),R:angles('R'),L:angles('L')};
}
// Два перемещения центра акромиального конца ключицы задаём по сфере.
// Заданная длина ключицы сохраняется. Повороты лопатки происходят вокруг точки её связи с ключицей.
function scapularFrame({blade,tilt,spin,elevation,reach}){
 const base=sub(clavicleEnd,clavicleBase),radius=Math.hypot(base[0],base[2]);
 const y=base[1]+elevation,radial=sqrt(max(0,dot(base,base)-y*y));
 const horiz=ry([base[0],0,base[2]],-reach/radius);
 const shaft=add([0,y,0],scale(horiz,radial/radius)),end=add(clavicleBase,shaft);
 const clavicle=attach(clavicleBase,clavicleBase,base,Z,shaft,Z);
 // Плоскость учебной сетки наклонена к фронтальной. Углы задаются относительно неё.
 const baseAngle=30*deg;
 const scapula=v=>{
  const relative=ry(sub(v,clavicleEnd),baseAngle);
  const turned=rx(rz(relative,blade*deg),-tilt*deg);
  return add(end,ry(turned,-baseAngle-spin*deg));
 };
 return {clavicle,scapula};
}
function solveStroke(params){
 const {p,chest,pelvis,incline,height}=params;
 const body=(v,twist)=>add(rx(ry(v,twist*deg),incline*deg),[0,0,height]);
 const core={c:transform(v=>body(v,chest)),p:transform(v=>body(v,pelvis)),h:transform(v=>body(v,0))};
 function limb(side){
  const s=side==='R'?-1:1,settings=params[side];
  const {arc,away,bend,plane,turn,flex,lift,kneeBend,point}=settings,angle=arc-7;
  const {scapula,clavicle}=scapularFrame(settings);
  const toChest=fn=>v=>body(mirror(fn(mirror(v,s)),s),chest);
  const scap=toChest(scapula);
  const start=scap(mirror(shoulder,s)),root=mirror(start,s);
  const a=angle*deg,b=away*deg,f=bend*deg,z=plane*deg;
  const u=[sin(b),cos(b)*cos(a),-cos(b)*sin(a)];
  const outward=[cos(b),-sin(b)*cos(a),sin(b)*sin(a)],sweepTangent=[0,-sin(a),-cos(a)];
  const v=add(scale(outward,cos(z)),scale(sweepTangent,sin(z)));
  const fore=add(scale(u,cos(f)),scale(v,sin(f))),front=add(scale(v,cos(f)),scale(u,-sin(f)));
  const radial=unit(cross(front,fore)),palm=add(scale(front,cos(turn*deg)),scale(radial,sin(turn*deg)));
  const hand=add(scale(fore,cos(flex*deg)),scale(palm,sin(flex*deg)));
  const e=add(root,scale(u,length3(sub(elbow,shoulder)))),w=add(e,scale(fore,length3(sub(wrist,elbow))));
  const upper=attach(shoulder,root,sub(elbow,shoulder),Z,u,v);
  const lower=attach(elbow,e,sub(wrist,elbow),Z,fore,palm);
  const brush=attach(wrist,w,sub(palmRef,wrist),Z,hand,palm);
  const paired=fn=>transform(x=>mirror(fn(mirror(x,s)),s));
  // Вращения ноги наследуют поворот таза. Левый и правый удары чередуются.
  const leg=v=>applyMat(core.p,mirror(add(hip,rx(sub(v,hip),-lift*deg)),s));
  const shin=v=>leg(add(knee,rx(sub(v,knee),kneeBend*deg)));
  const foot=v=>shin(add(ankle,rx(sub(v,ankle),point*deg)));
  const matrices={...core,cl:transform(toChest(clavicle)),b:transform(scap),u:paired(upper),f:paired(lower),w:paired(brush),
    q:transform(x=>leg(mirror(x,s))),d:transform(x=>shin(mirror(x,s))),g:transform(x=>foot(mirror(x,s)))};
  const pts={shoulder:start,elbow:mirror(e,s),wrist:mirror(w,s),hand:mirror(brush(palmRef),s),
   blade:scap(mirror([9.2,39,-9],s)),hip:leg(hip),knee:shin(knee),ankle:foot(ankle),toe:foot(toeRef)};
  return {...settings,matrices,pts,angle};
 }
 return {p,chest,pelvis,R:limb('R'),L:limb('L')};
}
function sampleStroke(t,offset){
 return solveStroke(strokePose(t,offset));
}
