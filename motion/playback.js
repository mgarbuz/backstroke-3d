// Время хранится как доля отрезка. Один шаг ползунка равен 0,01 процентного пункта.
// Точные положения кадров и границ фаз нельзя восстанавливать из подписи с одним знаком.
function cycleClock(src,runs){
 const frames=src.stop-src.start;
 const at=n=>clamp((n-src.start)/frames);
 const nearest=t=>src.start+round(clamp(t)*frames+1e-10);
 const anchors=[],ticks=new Map();
 function register(t){
  const tick=round(10000*t);
  if(!ticks.has(tick))ticks.set(tick,t);
  anchors.push(t);
 }
 for(let n=src.start;n<=src.stop;n++)register(at(n));
 for(const s of sides){
  for(const r of runs.arm[s])register(r.start);
  for(const r of runs.leg[s].slice(1))register(r.start+1e-8);
 }
 function exact(t){
  const p=clamp(t);
  for(const anchor of anchors)if(abs(anchor-p)<1e-11)return anchor;
  return p;
 }
 function scrub(percent){
  const tick=round(clamp(percent,0,100)*100);
  return ticks.get(tick)??tick/10000;
 }
 return {at,nearest,exact,scrub,anchors,
  isFrame:t=>abs(t-at(nearest(t)))<1e-10,
  step:(t,direction)=>exact((round(t*1e12)+direction*1e10)/1e12)};
}
function playbackStart(t,reverse,{a,b}){
 return reverse?(t<=a||t>b?b:t):(t>=b||t<a?a:t);
}
function advancePlayback(t,delta,{reverse,loop},{a,b}){
 const next=t+(reverse?-delta:delta);
 if(reverse?next>a:next<b)return {t:next,stop:false};
 if(!loop)return {t:reverse?a:b,stop:true};
 const length=b-a;
 const excess=reverse?a-next:next-b;
 const carry=excess%length;
 return {t:reverse?b-carry:a+carry,stop:false};
}
