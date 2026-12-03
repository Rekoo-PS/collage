'use strict';
const $=id=>document.getElementById(id);
const configKeys=['width','height','min','margin','gap','dpi','background','sizeMode','layoutMode'];
let photos=[],layout=null,active=-1,busy=false,dragIndex=null;
let viewZoom=100,viewLeft=0,viewTop=0,viewWidth=0,viewHeight=0;
let handMode=false,spaceHeld=false,pan=null,suppressPanClick=false,previewTimer;
function refreshPreview(){
  const cfg=config();
  $('tiles').querySelectorAll('canvas').forEach((canvas,i)=>{
    const p=layout?.positions[i];if(!p)return;
    const scale=Math.min(1200/Math.max(p.width,p.height),viewWidth/cfg.width*Math.min(devicePixelRatio||1,2));
    const w=Math.max(1,Math.round(p.width*scale)),h=Math.max(1,Math.round(p.height*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'),photos[i],0,0,w,h);}
  });
}
function positionPaper(){ $('paper').style.transform=`translate(${viewLeft}px,${viewTop}px)`; }
function updateView(reset=false,anchor=null){
  const viewport=$('workspace'),paper=$('paper'),cfg=config();
  if(!(cfg.width>0&&cfg.height>0))return;
  const point=anchor||{x:viewport.clientWidth/2,y:viewport.clientHeight/2};
  const x=viewWidth?(point.x-viewLeft)/viewWidth:.5,y=viewHeight?(point.y-viewTop)/viewHeight:.5;
  const availableWidth=Math.max(1,viewport.clientWidth-48),availableHeight=Math.max(1,viewport.clientHeight-48);
  viewWidth=Math.min(availableWidth,availableHeight*cfg.width/cfg.height)*viewZoom/100;
  viewHeight=viewWidth*cfg.height/cfg.width;
  viewLeft=reset?(viewport.clientWidth-viewWidth)/2:point.x-x*viewWidth;
  viewTop=reset?(viewport.clientHeight-viewHeight)/2:point.y-y*viewHeight;
  paper.style.width=`${viewWidth}px`;paper.style.height=`${viewHeight}px`;positionPaper();
  $('viewZoom').value=viewZoom;$('viewZoomValue').textContent=`${viewZoom}%`;
  $('viewZoomOut').disabled=viewZoom<=25;$('viewZoomIn').disabled=viewZoom>=400;
  clearTimeout(previewTimer);previewTimer=setTimeout(refreshPreview,120);
}
function setViewZoom(value,reset=false,anchor=null){viewZoom=Math.max(25,Math.min(400,Math.round(value)));updateView(reset,anchor);}
function updateHand(){
  $('workspace').classList.toggle('hand-mode',handMode||spaceHeld);
  $('viewHand').setAttribute('aria-pressed',String(handMode));
}
function endPan(){
  if(pan){const id=pan.id;pan=null;if($('workspace').hasPointerCapture(id))$('workspace').releasePointerCapture(id);}
  $('workspace').classList.remove('panning');
  setTimeout(()=>{suppressPanClick=false;},0);
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const clamp=n=>Math.max(0,Math.min(1,n));
function config(){return Object.fromEntries(configKeys.map(k=>[k,['background','sizeMode','layoutMode'].includes(k)?$(k).value:Number($(k).value)]));}
function bindReorder(element,index){
  element.draggable=true;
  element.ondragstart=e=>{dragIndex=index;element.classList.add('is-dragging');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(index));};
  element.ondragend=()=>{dragIndex=null;document.querySelectorAll('.drop-target,.is-dragging').forEach(el=>el.classList.remove('drop-target','is-dragging'));};
  element.ondragover=e=>{if(dragIndex!==null){e.preventDefault();e.dataTransfer.dropEffect='move';element.classList.add('drop-target');}};
  element.ondragleave=()=>element.classList.remove('drop-target');
  element.ondrop=e=>{if(dragIndex===null)return;e.preventDefault();e.stopPropagation();photos=CollageLayout.movePhoto(photos,dragIndex,index);dragIndex=null;render();};
  element.onkeydown=e=>{if(e.altKey&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const to=index+(e.key==='ArrowRight'?1:-1);if(to>=0&&to<photos.length){photos=CollageLayout.movePhoto(photos,index,to);render();$('thumbnails').children[to]?.focus();}}};
}
function status(message){$('notice').textContent=message;$('notice').hidden=!message;}
function setBusy(value,text='جارٍ العمل…'){busy=value;$('busy').hidden=!value;$('busyText').textContent=text;}
function draw(ctx,photo,x,y,width,height=width){const r=CollageLayout.cropRect(photo.image.width,photo.image.height,photo.crop,width/height);ctx.drawImage(photo.image,r.x,r.y,r.width,r.height,x,y,width,height);}
function thumbnail(photo,size,aspect=1){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(size));c.height=Math.max(1,Math.round(size/aspect));draw(c.getContext('2d'),photo,0,0,c.width,c.height);return c;}
function pixels(cfg){return {w:Math.round(cfg.width/2.54*cfg.dpi),h:Math.round(cfg.height/2.54*cfg.dpi)};}
function exportProblem(cfg){const {w,h}=pixels(cfg);return w>16000||h>16000||w*h>90000000?'التصدير بهذا المقاس والدقة كبير جدًا. قلّل الدقة أو المقاس (الحد 90 مليون بكسل و16000 بكسل للضلع).':'';}
function render(){
  const cfg=config();layout=CollageLayout.layoutFor(photos,cfg);
  $('tiles').replaceChildren();$('thumbnails').replaceChildren();$('count').textContent=photos.length;
  $('empty').hidden=photos.length>0;
  $('save').disabled=$('clear').disabled=$('shuffle').disabled=!photos.length;
  $('paper').style.background=cfg.background;
  const valid=Number.isFinite(cfg.width)&&Number.isFinite(cfg.height)&&cfg.width>0&&cfg.height>0;
  if(valid)$('paper').style.aspectRatio=`${cfg.width}/${cfg.height}`;
  $('paperSize').textContent=valid?`${cfg.width} × ${cfg.height} سم`:'';
  const px=pixels(cfg);$('resolution').textContent=valid?`${px.w.toLocaleString('en')} × ${px.h.toLocaleString('en')} بكسل`:'تحقق من المقاسات';
  $('sizeMode').disabled=cfg.layoutMode!=='grid';
  const issue=layout.error || (layout.variable&&layout.tooSmall?`أصغر ضلع في هذا الترتيب ${layout.size.toFixed(2)} سم، أقل من الحد ${cfg.min} سم. كبّر اللوحة أو قلّل الحد الأدنى أو عدد الصور لتفعيل التصدير.`:'') || (layout.tooSmall?`المعاينة الآن بحجم ${cfg.min} × ${cfg.min} سم. ${layout.overflow} صورة خارج اللوحة ومعلّمة في الشريط. السعة القصوى ${layout.capacity} صورة. كبّر اللوحة أو قلّل حجم الصور أو عددها. التصدير متوقف حتى تتسع جميع الصور.`:'') || exportProblem(cfg);
  status(issue);
  $('export').disabled=!photos.length||!!issue;
  $('summary').textContent=layout.variable?`${photos.length} صورة • ${cfg.layoutMode==='masonry'?'Masonry':'Mosaic'} • أصغر ضلع ${layout.size.toFixed(2)} سم`:photos.length&&!layout.error?`${photos.length} صورة • ${layout.cols} أعمدة × ${layout.rows} صفوف • كل صورة ${layout.size.toFixed(2)} × ${layout.size.toFixed(2)} سم`:'بانتظار الصور والمقاسات';
  $('sizeHint').textContent=cfg.layoutMode!=='grid'?'الأحجام متنوعة وتُحسب تلقائيًا. الحد الأدنى ينطبق على أقصر ضلع لكل خانة. مرّر المؤشر فوق الصورة لمعرفة مقاسها.':photos.length&&!layout.error?`الضلع الفعلي الآن: ${layout.size.toFixed(2)} سم.${cfg.sizeMode==='exact'?' الحجم يتبع القيمة مباشرة.':' التلقائي يختار أكبر حجم ممكن؛ لتصغير الصور اختر الحجم المحدد.'}`:'التلقائي يكبّر الصور لتناسب اللوحة. اختر الحجم المحدد للتحكم بالحجم مباشرة.';
  let lowQuality=0;
  photos.forEach((photo,i)=>{
    if(layout.positions?.[i]){
      const p=layout.positions[i],tile=document.createElement('div');tile.className='tile';
      tile.style.cssText=`left:${p.x/cfg.width*100}%;top:${p.y/cfg.height*100}%;width:${p.width/cfg.width*100}%;height:${p.height/cfg.height*100}%`;
      const cropButton=document.createElement('button');cropButton.className='tile-crop';cropButton.type='button';
      cropButton.setAttribute('aria-label',`تعديل قص الصورة ${i+1}: ${photo.name}`);
      cropButton.title=`${p.width.toFixed(2)} × ${p.height.toFixed(2)} سم — تعديل القص`;
      cropButton.append(thumbnail(photo,Math.min(500,Math.max(100,Math.ceil(p.width/cfg.width*650))),p.width/p.height));
      const label=document.createElement('span');label.textContent=i+1;cropButton.append(label);cropButton.onclick=()=>openEditor(i);tile.append(cropButton);
      const removeButton=document.createElement('button');removeButton.className='tile-remove';removeButton.type='button';removeButton.textContent='×';removeButton.title='حذف الصورة';
      removeButton.setAttribute('aria-label',`حذف الصورة ${i+1}: ${photo.name}`);
      removeButton.draggable=false;removeButton.onpointerdown=e=>e.stopPropagation();removeButton.ondragstart=e=>{e.preventDefault();e.stopPropagation();};
      removeButton.onclick=e=>{e.stopPropagation();const keyboard=e.detail===0;photos.splice(i,1);render();if(keyboard){const buttons=$('tiles').querySelectorAll('.tile-remove');(buttons[Math.min(i,buttons.length-1)]||$('add')).focus();}};
      tile.append(removeButton);$('tiles').append(tile);
      bindReorder(tile,i);
      const source=CollageLayout.cropRect(photo.image.width,photo.image.height,photo.crop,p.width/p.height);
      if(source.width/(p.width/2.54)<cfg.dpi*.8)lowQuality++;
    }
    const thumb=document.createElement('button');thumb.className='thumb';thumb.draggable=true;thumb.title=`${i+1} — ${photo.name}`;thumb.setAttribute('aria-label',`الصورة ${i+1}: ${photo.name}`);thumb.append(thumbnail(photo,100));
    const n=document.createElement('span');n.textContent=i+1;thumb.append(n);thumb.onclick=()=>openEditor(i);
    bindReorder(thumb,i);
    if(layout.overflow&&!layout.positions[i]){thumb.classList.add('overflow-photo');thumb.title+=' — خارج اللوحة';n.textContent=`${i+1} خارج اللوحة`;}
    $('thumbnails').append(thumb);
  });
  if(!issue&&lowQuality)status(`${lowQuality} من الصور دقتها أقل من دقة الطباعة المختارة بعد القص؛ قد تظهر أقل حدة. يمكنك التصدير أو تقليل التكبير.`);
  updateView();
}
function readData(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('تعذرت قراءة الملف'));reader.readAsDataURL(file);});}
function loadImage(source){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('صيغة غير مدعومة أو صورة تالفة'));img.src=source;});}
async function addFiles(files){
  if(busy)return;
  setBusy(true);let rejected=[];
  try{for(const [i,file] of Array.from(files).entries()){
    $('busyText').textContent=`جارٍ تحميل الصورة ${i+1} من ${files.length}`;await tick();
    try{if(!/^image\/(jpeg|png|webp|avif|bmp)$/.test(file.type)&&! /\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name))throw Error();
      const source=await readData(file),image=await loadImage(source);photos.push({name:file.name,source,image,crop:{x:.5,y:.5,zoom:1}});
    }catch{rejected.push(file.name);}
  }render();if(rejected.length)status(`تعذر فتح ${rejected.length} ملف: ${rejected.slice(0,4).join('، ')}. حوّل HEIC إلى JPG أولًا.`);
  }finally{setBusy(false);$('files').value='';}
}
function openEditor(i){active=i;updateEditor();if(!$('editor').open)$('editor').showModal();}
function updateEditor(){const p=photos[active];if(!p)return;const cell=layout.positions?.[active]||{width:1,height:1};const aspect=cell.width/cell.height;const area=$('cropCanvas').parentElement;area.style.aspectRatio=String(aspect);area.style.width=`${Math.min(360,360*aspect)}px`;area.style.maxWidth='100%';$('cropCanvas').width=Math.round(600*Math.min(1,aspect));$('cropCanvas').height=Math.round(600/Math.max(1,aspect));$('photoName').textContent=`${active+1} / ${photos.length} — ${p.name} — ${cell.width.toFixed(2)} × ${cell.height.toFixed(2)} سم`;$('zoom').value=p.crop.zoom;$('cropX').value=p.crop.x;$('cropY').value=p.crop.y;$('previous').disabled=active===0;$('next').disabled=active===photos.length-1;drawEditor();}
function drawEditor(){const c=$('cropCanvas'),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);draw(ctx,photos[active],0,0,c.width,c.height);}
for(const [id,key] of [['zoom','zoom'],['cropX','x'],['cropY','y']])$(id).oninput=()=>{photos[active].crop[key]=Number($(id).value);drawEditor();};
let pointer=null;
$('cropCanvas').onpointerdown=e=>{pointer={x:e.clientX,y:e.clientY,crop:{...photos[active].crop}};$('cropCanvas').setPointerCapture(e.pointerId);};
$('cropCanvas').onpointermove=e=>{
  if(!pointer)return;const p=photos[active],r=CollageLayout.cropRect(p.image.width,p.image.height,p.crop,$('cropCanvas').width/$('cropCanvas').height),scale=r.width/$('cropCanvas').getBoundingClientRect().width;
  p.crop.x=p.image.width>r.width?clamp(pointer.crop.x-(e.clientX-pointer.x)*scale/(p.image.width-r.width)):.5;
  p.crop.y=p.image.height>r.height?clamp(pointer.crop.y-(e.clientY-pointer.y)*scale/(p.image.height-r.height)):.5;
  $('cropX').value=p.crop.x;$('cropY').value=p.crop.y;drawEditor();
};
$('cropCanvas').onpointerup=$('cropCanvas').onpointercancel=()=>pointer=null;
$('reset').onclick=()=>{photos[active].crop={x:.5,y:.5,zoom:1};updateEditor();};
$('previous').onclick=()=>openEditor(active-1);$('next').onclick=()=>openEditor(active+1);
$('deletePhoto').onclick=()=>{photos.splice(active,1);layout=CollageLayout.layoutFor(photos,config());if(photos.length)openEditor(Math.min(active,photos.length-1));else $('editor').close();};
$('done').onclick=()=>$('editor').close();$('editor').onclose=()=>{active=-1;pointer=null;render();};
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function jpegDensity(buffer,dpi){
  const bytes=new Uint8Array(buffer);
  // Add a JFIF segment if the browser did not supply one; density uses dots/inch.
  let pos=2;
  while(pos+4<bytes.length&&bytes[pos]===255){
    const marker=bytes[pos+1];if(marker===218||marker===217)break;
    const len=(bytes[pos+2]<<8)|bytes[pos+3];if(len<2)break;
    if(marker===224&&bytes[pos+4]===74&&bytes[pos+5]===70&&bytes[pos+6]===73&&bytes[pos+7]===70&&len>=16){bytes[pos+11]=1;bytes[pos+12]=dpi>>8;bytes[pos+13]=dpi&255;bytes[pos+14]=dpi>>8;bytes[pos+15]=dpi&255;return bytes;}
    pos+=2+len;
  }
  const segment=new Uint8Array([255,224,0,16,74,70,73,70,0,1,1,1,dpi>>8,dpi&255,dpi>>8,dpi&255,0,0]);
  const out=new Uint8Array(bytes.length+segment.length);out.set(bytes.subarray(0,2));out.set(segment,2);out.set(bytes.subarray(2),20);return out;
}
$('export').onclick=async()=>{
  if(busy||$('export').disabled)return;setBusy(true,'جارٍ تجهيز ملف الطباعة بالحجم الكامل…');await tick();
  let canvas;
  try{
    const cfg=config(),{w,h}=pixels(cfg);canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error();ctx.fillStyle=cfg.background;ctx.fillRect(0,0,w,h);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    const scale=cfg.dpi/2.54;
    for(let i=0;i<photos.length;i++){const p=layout.positions[i];draw(ctx,photos[i],p.x*scale,p.y*scale,p.width*scale,p.height*scale);if(i%5===0){$('busyText').textContent=`تجهيز الصورة ${i+1} من ${photos.length}…`;await tick();}}
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.97));if(!blob)throw Error();
    const result=jpegDensity(await blob.arrayBuffer(),cfg.dpi);download(new Blob([result],{type:'image/jpeg'}),`collage-${cfg.width}x${cfg.height}cm-${cfg.dpi}dpi.jpg`);
    status('تم تجهيز ملف الطباعة. عند طباعته اختر الحجم الفعلي 100% دون ملاءمة للورقة.');
  }catch{status('تعذر التصدير. جرّب دقة أقل أو مقاسًا أصغر لتقليل استهلاك الذاكرة.');}
  finally{if(canvas){canvas.width=canvas.height=1;}setBusy(false);}
};
$('save').onclick=async()=>{if(busy)return;setBusy(true,'جارٍ حفظ الصور والقصّات في المشروع…');await tick();try{const project={version:1,config:config(),photos:photos.map(({name,source,crop})=>({name,source,crop}))};download(new Blob([JSON.stringify(project)],{type:'application/json'}),'collage-project.json');}catch{status('تعذر حفظ المشروع؛ قد تكون الصور أكبر من الذاكرة المتاحة.');}finally{setBusy(false);}};
$('load').onclick=()=>$('projectInput').click();
$('projectInput').onchange=async e=>{
  const file=e.target.files[0];if(!file||busy)return;
  if(photos.length&&!confirm('فتح المشروع سيستبدل الصور الحالية. هل تريد المتابعة؟')){e.target.value='';return;}
  setBusy(true,'جارٍ فتح المشروع…');
  try{
    const data=JSON.parse(await file.text());
    if(data.version!==1||!Array.isArray(data.photos)||data.photos.length>2000||!data.config)throw Error();
    const cfg={...data.config,sizeMode:data.config.sizeMode||'auto',layoutMode:data.config.layoutMode||'grid'};
    if(!['auto','exact'].includes(cfg.sizeMode)||!['grid','masonry','mosaic'].includes(cfg.layoutMode))throw Error();
    if(CollageLayout.arrange(0,cfg).error||![150,300,400].includes(cfg.dpi)||!/^#[0-9a-f]{6}$/i.test(cfg.background))throw Error();
    const loaded=[];
    for(const [i,p] of data.photos.entries()){
      if(typeof p.name!=='string'||!/^data:image\/(jpeg|png|webp|avif|bmp);base64,/.test(p.source)||!p.crop||!['x','y','zoom'].every(k=>Number.isFinite(p.crop[k]))||p.crop.x<0||p.crop.x>1||p.crop.y<0||p.crop.y>1||p.crop.zoom<1||p.crop.zoom>4)throw Error();
      $('busyText').textContent=`فتح الصورة ${i+1} من ${data.photos.length}`;loaded.push({...p,image:await loadImage(p.source)});
    }
    photos=loaded;for(const k of configKeys)$(k).value=cfg[k];render();
  }catch{status('تعذر فتح المشروع. اختر ملف مشروع JSON محفوظ من هذا التطبيق. الصور الحالية لم تتغير.');}
  finally{setBusy(false);e.target.value='';}
};
configKeys.forEach(k=>$(k).addEventListener('input',render));
$('swap').onclick=()=>{const w=$('width').value;$('width').value=$('height').value;$('height').value=w;render();};
for(const id of ['add','choose'])$(id).onclick=()=>$('files').click();
$('files').onchange=e=>addFiles(e.target.files);
$('shuffle').onclick=()=>{for(let i=photos.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[photos[i],photos[j]]=[photos[j],photos[i]];}render();};
$('clear').onclick=()=>{if(confirm('إزالة جميع الصور من اللوحة؟')){photos=[];render();}};
document.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer.types).includes('Files')){e.preventDefault();$('workspace').classList.add('dragging');}});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('workspace').classList.remove('dragging');});
document.addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();$('workspace').classList.remove('dragging');if(!$('editor').open)addFiles(e.dataTransfer.files);}});
window.addEventListener('beforeunload',e=>{if(photos.length){e.preventDefault();e.returnValue='';}});
$('viewZoomIn').onclick=()=>setViewZoom(viewZoom+25);
$('viewZoomOut').onclick=()=>setViewZoom(viewZoom-25);
$('viewZoom').oninput=e=>setViewZoom(Number(e.target.value));
$('viewFit').onclick=()=>setViewZoom(100,true);
$('workspace').addEventListener('wheel',e=>{
  e.preventDefault();if(pan||!e.deltaY)return;
  const rect=$('workspace').getBoundingClientRect();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?300:1);
  setViewZoom(viewZoom*Math.exp(-Math.max(-100,Math.min(100,delta))*.002),false,{x:e.clientX-rect.left-$('workspace').clientLeft,y:e.clientY-rect.top-$('workspace').clientTop});
},{passive:false});
$('viewHand').onclick=()=>{handMode=!handMode;updateHand();};
$('workspace').addEventListener('pointerdown',e=>{
  if(busy||!e.isPrimary||![0,1].includes(e.button))return;
  const background=!e.target.closest('button,input,select,.tile');
  if(!(handMode||spaceHeld||e.button===1||background))return;
  e.preventDefault();e.stopImmediatePropagation();
  suppressPanClick=true;pan={id:e.pointerId,x:e.clientX,y:e.clientY,left:viewLeft,top:viewTop};
  $('workspace').setPointerCapture(e.pointerId);$('workspace').classList.add('panning');
},true);
$('workspace').addEventListener('pointermove',e=>{
  if(!pan||e.pointerId!==pan.id)return;e.preventDefault();
  viewLeft=pan.left+e.clientX-pan.x;viewTop=pan.top+e.clientY-pan.y;positionPaper();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])$('workspace').addEventListener(event,endPan);
$('workspace').addEventListener('click',e=>{if(suppressPanClick){e.preventDefault();e.stopImmediatePropagation();}},true);
$('workspace').addEventListener('dragstart',e=>{if(pan||spaceHeld||handMode){e.preventDefault();e.stopImmediatePropagation();}},true);
window.addEventListener('keydown',e=>{
  if(e.code!=='Space'||e.target.closest('input,textarea,select,[contenteditable="true"]')||$('editor').open)return;
  if(!$('workspace').matches(':hover')&&!$('workspace').contains(document.activeElement))return;
  e.preventDefault();spaceHeld=true;updateHand();
});
window.addEventListener('keyup',e=>{if(e.code==='Space'){spaceHeld=false;updateHand();}});
window.addEventListener('blur',()=>{spaceHeld=false;endPan();updateHand();});
new ResizeObserver(()=>updateView()).observe($('workspace'));
render();

