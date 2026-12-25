// Закладка существует только в памяти открытой страницы и не содержит видеоданных.
const copyView=source=>JSON.parse(JSON.stringify(source));
function saveReview(){
 pause();
 savedView={clip:clips.indexOf(clip),position,controls:{...controls},view:copyView(view),preset,fit,
  speed:$('speed').value,segment:{...segment},expanded:!$('rangeOptions').hidden,
  details:$('attachments').open,scroll:$('inspector').scrollTop};
 const restore=$('restoreView');
 restore.hidden=false;restore.textContent='К виду · '+frameAtTime(position);
 restore.title='Вернуть ракурс, настройки и '+fmt(100*position,2)+'% цикла '+clip.start+'–'+clip.stop;
 $('saveView').textContent='Обновить вид';
}
function restoreReview(){
 if(!savedView)return;
 pause();
 const saved=savedView;
 Object.assign(controls,saved.controls);
 position=saved.position;
 changeClip(saved.clip);
 setSegment(saved.segment.a,saved.segment.b);expandRange(saved.expanded);
 $('speed').value=saved.speed;$('trace').value=controls.trace;
 $('chain').value=controls.chain;$('dualLabel').hidden=controls.chain==='diagonal';
 for(const k of ['light','xray','dim','dual','vectors'])$(k).checked=controls[k];
 for(const k of ['water','joints','pan','loop'])$(k).setAttribute('aria-pressed',controls[k]);
 $('attachments').open=saved.details;
 setPick(controls.pick,false);tabUpdate(controls.tab);layerUpdate(controls.layer);
 directionUpdate();dockReference();
 setFocus(saved.fit);view=copyView(saved.view);preset=saved.preset;
 markGroup('views','view',preset);
 schedule();
 requestAnimationFrame(()=>{$('inspector').scrollTop=saved.scroll});
}
function expandRange(open){
 $('rangeOptions').hidden=!open;
 $('rangeToggle').setAttribute('aria-expanded',open);
}
function dockReference(){
 const pinned=controls.inset;
 $('inset').setAttribute('aria-pressed',pinned);
 $('inset').title=pinned?'Убрать закреплённый кадр':'Показать кадр рядом с моделью';
 $('pinVideo').textContent=pinned?'Вернуть кадр в панель':'Закрепить кадр на модели';
 $('pinVideo').setAttribute('aria-pressed',pinned);
 $('insetDock').hidden=$('closeInset').hidden=!pinned;
 $(pinned?'insetDock':'filmDock').append($('referenceFrame'));
 schedule();
}
let panelsHidden=false;
const inFullView=()=>!!document.fullscreenElement||$('player').classList.contains('wide');
function togglePanels(hidden){
 panelsHidden=!!hidden&&inFullView();
 $('player').classList.toggle('clean',panelsHidden);
 $('showTools').hidden=!panelsHidden;
 $('hideTools').hidden=!inFullView();
 schedule();
}
function connectReview(){
 $('rangeToggle').onclick=()=>expandRange($('rangeOptions').hidden);
 $('inset').onclick=$('pinVideo').onclick=$('closeInset').onclick=()=>{
  controls.inset=!controls.inset;dockReference();
 };
 $('hideTools').onclick=()=>togglePanels(true);
 $('showTools').onclick=()=>togglePanels(false);
}
