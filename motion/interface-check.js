// Запускается только по явной ссылке «Проверить управление» при открытии страницы.
function verifyInterface(){
 const notice=$('testStatus');
 notice.hidden=false;
 const test=(ok,what)=>{if(!ok)throw Error(what)};
 const tab=id=>Array.from($('tabs').children).find(b=>b.dataset.tab===id).click();
 const update=()=>sync(describeFrame(sampleStroke(position,offset()),controls));
 const state=()=>JSON.stringify([position,view,fit,controls,segment,
  $('percent').textContent,$('clockFrame').textContent,$('caption').textContent,
  $('stepLabel').textContent,$('stripStatus').textContent,$('rElbow').textContent,
  $('lElbow').textContent,chartRows.map(row=>row.now.textContent)]);
 let camerasChecked=0,tabsChecked=0,stepsChecked=0;
 saveReview();
 const original=savedView;
 try{
  tab('chains');chainUpdate('diagonal');sideUpdate('R');selectLink('leg','L');
  for(const [i,source] of clips.entries()){
   changeClip(i);
   for(let n=source.start;n<=source.stop;n++){
    frameSeek(n);update();
    const t=position;
    for(const b of $('views').children){
     b.click();
     test(t===position&&Number.isFinite(view.center[0]),'Смена камеры на кадре '+n);
     camerasChecked++;
    }
    for(const id of ['video','tech','muscles','video','tech','chains']){
     tab(id);
     test(t===position&&pinSide()==='L'&&stepLeg(),'Переход во вкладку '+id+' на кадре '+n);
     tabsChecked++;
    }
    update();
    const baseline=state(),back=n>source.start;
    $(back?'framePrev':'frameNext').click();update();
    test(frameAtTime(position)===n+(back?-1:1),'Шаг от кадра '+n);
    $(back?'frameNext':'framePrev').click();update();
    test(baseline===state(),'Возврат на кадр '+n);
    stepsChecked++;
   }
  }
  resetCamera();selectMuscle('TB','R');setFocus('target');
  frameSeek(348);$('setA').click();frameSeek(352);$('setB').click();
  frameSeek(348);$('reverse').click();render(false);
  test(surface&&surface.data.some(v=>v!==0),'Отрисовка модели');
  const expected=state(),pixels=surface.data.slice();
  $('saveView').click();
  changeClip(0);setCamera('below');sideUpdate('L');seek(.12);tab('chains');render(false);
  $('restoreView').click();render(false);
  test(state()===expected,'Восстановление вида');
  test(pixels.length===surface.data.length&&pixels.every((v,i)=>surface.data[i]===v),'Совпадение изображения модели');
  notice.textContent='Проверка пройдена. Смен ракурса — '+camerasChecked+
    ', переходов между вкладками — '+tabsChecked+', возвратов к кадру — '+stepsChecked+
    '. Изображение после возврата к закладке совпало.';
 }catch(error){
  notice.textContent='Проверка остановлена. '+error.message;
  notice.classList.add('error');
 }finally{
  savedView=original;restoreReview();
  savedView=null;$('restoreView').hidden=true;$('saveView').textContent='Запомнить вид';
 }
}
