/* Career v1. Props are pixel drawings; every actor is one atomic atlas produced
   by ChotaAppearance's shared compositor, including temporary work uniforms. */
(() => {
  'use strict';
  const mounts=new Map(),grids={base:[6,4],contextual:[4,4],room:[4,1]},prefix='icons/mascot/chota-v2/career-v1/';
  let roomData=null,roomObserver=null,roomFrame=0;
  const r=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`,ink='#29333e',paper='#e7e8df',blue='#819db1',teal='#5f8981';
  const block=(x,y,w,h,c)=>r(x-1,y-1,w+2,h+2,ink)+r(x,y,w,h,c);
  const lines=(x,y,w,n)=>Array.from({length:n},(_,i)=>r(x,y+i*4,w-(i%2)*3,1,blue)).join('');
  const laptop=()=>block(111,55,34,23,ink)+r(114,58,28,17,blue)+lines(117,62,18,3)+block(108,79,40,3,'#abbac0');
  const book=()=>block(125,76,34,5,teal)+r(128,77,28,2,paper)+block(129,69,27,5,blue)+r(132,70,21,2,paper);
  const letter=()=>`<g class="career-letter">${block(116,57,39,26,paper)}<path d="M116 57L135 69L155 57" fill="none" stroke="${blue}"/>${r(119,75,13,1,blue)}</g><g class="career-letter-page">${block(122,46,27,28,paper)}${lines(126,52,18,4)}</g>`;
  const coin=()=>`<g class="career-pay-coin">${block(131,51,14,14,teal)}${r(136,54,6,2,paper)}${r(134,56,2,5,paper)}${r(136,61,6,2,paper)}</g>${block(123,78,28,6,teal)}${r(127,80,20,1,paper)}`;
  const desk=()=>block(104,84,63,4,'#9a8676')+r(109,89,3,14,ink)+r(160,89,3,14,ink);
  function props(mode,sector){
    if(mode==='studying')return desk()+laptop()+book();
    if(mode==='exam')return desk()+block(115,64,38,18,paper)+lines(119,68,25,3)+r(149,61,2,19,teal)+book();
    if(mode==='passed'||mode==='failed')return desk()+book()+`<g class="career-exam-paper">${block(120,47,29,34,paper)}${lines(124,53,20,4)}<path d="${mode==='passed'?'M126 72l4 4 9-9':'M129 69l9 9m0-9-9 9'}" fill="none" stroke="${ink}" stroke-width="2"/></g>`;
    if(mode==='happy'||mode==='sad')return letter();
    if(mode==='payday')return desk()+coin();
    if(sector==='tecnologia')return desk()+laptop();
    if(sector==='redes')return desk()+block(128,54,17,28,ink)+r(130,57,13,20,blue)+r(135,79,3,1,paper)+r(150,48,2,25,teal)+r(145,47,12,2,teal);
    if(sector==='transporte')return block(116,66,42,25,'#ab8b70')+r(135,66,4,25,paper)+r(122,80,10,2,ink)+r(122,84,7,2,ink);
    if(sector==='hosteleria')return desk()+block(118,71,34,10,'#a9b6b5')+block(116,69,38,3,ink)+r(122,59,2,6,paper)+r(138,54,2,10,paper);
    if(sector==='musica')return desk()+block(113,67,43,15,ink)+[0,1,2,3,4].map(i=>r(118+i*7,71,3,7,blue)+r(119+i*7,69+(i%2)*4,1,4,paper)).join('');
    if(sector==='seguridad')return block(127,65,19,20,ink)+r(131,68,11,9,blue)+r(132,80,3,2,paper)+r(140,80,3,2,paper)+r(140,55,2,11,ink);
    if(sector==='deporte'||sector==='educacion')return desk()+block(120,67,31,15,blue)+r(124,70,23,2,paper)+r(136,72,2,8,paper)+`<path d="M106 52L112 60L117 51" fill="none" stroke="${teal}" stroke-width="2"/>`+block(110,59,8,5,ink);
    if(sector==='oficios')return desk()+block(117,69,36,13,'#8d7060')+r(124,62,21,2,ink)+r(123,64,2,5,ink)+r(143,64,2,5,ink)+r(135,70,2,9,paper);
    return desk()+block(118,64,36,18,ink)+r(130,58,12,2,ink)+r(129,59,2,5,ink)+r(142,59,2,5,ink)+r(134,70,5,5,blue);
  }
  function uniform(mode,sector){
    if(mode!=='work')return [];
    const look=({hosteleria:'hosteleria',negocios:'negocios',oficios:'oficios',transporte:'transporte',musica:'musica',seguridad:'seguridad'})[sector];
    if(!look)return [];
    return [{slot:['hosteleria','negocios','oficios'].includes(look)?'topwear':'careerAccessory',type:'atlas',atlases:Object.fromEntries(['base','directional','contextual','room','talk'].map(sheet=>[sheet,prefix+look+'-'+sheet+'.webp']))}];
  }
  const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function mount(host,{mode='studying',sector='tecnologia',promoted=false}={}){
    if(!host)return ()=>{};
    sector=normalize(sector);const key=mode+':'+sector+':'+!!promoted,old=mounts.get(host);if(old?.key===key)return old.dispose;
    old?.dispose();
    const scene=document.createElement('div');scene.className='chota-career-scene';scene.dataset.mode=mode;scene.dataset.sector=sector;
    scene.setAttribute('role','img');scene.setAttribute('aria-label',({studying:'El Chota estudiando con libros y portátil',exam:'El Chota haciendo un examen',passed:'El Chota celebra su examen aprobado',failed:'El Chota revisa su examen suspenso antes de repetir',happy:'El Chota abre su carta y celebra la respuesta',sad:'El Chota lee su carta y se toma un respiro',payday:'El Chota celebra su sueldo',work:'El Chota en su turno de '+sector})[mode]||'El Chota');
    scene.innerHTML=`<svg class="career-scene-back" viewBox="0 0 192 112" aria-hidden="true" shape-rendering="crispEdges">${r(0,94,192,18,'#b6beb8')}${r(12,94,168,1,blue)}${block(18,23,36,32,'#c8d3d2')}${lines(23,29,24,5)}</svg><i class="career-scene-actor" aria-hidden="true"></i><svg class="career-scene-props" viewBox="0 0 192 112" aria-hidden="true" shape-rendering="crispEdges">${props(mode,sector)}</svg>`;
    if(promoted){const ribbon=document.createElement('strong');ribbon.className='career-promotion-ribbon';ribbon.textContent='¡Ascenso!';scene.append(ribbon);scene.setAttribute('aria-label',scene.getAttribute('aria-label')+' y celebra su ascenso');}
    host.append(scene);const actor=scene.querySelector('.career-scene-actor'),preview=globalThis.ChotaAppearance?.createCareerPreview?.();let disposed=false,timer=0,urls=null;
    const low=()=>!!host.closest('[data-phone-motion="reduced"]')||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches||globalThis.ClubMotion?.quality==='low'||document.documentElement.dataset.motionQuality==='low'||globalThis.ClubMotion?.motionQuality==='low';
    function fit(){const size=Math.max(64,Math.round((scene.getBoundingClientRect().width||256)*.58));actor.style.width=size+'px';actor.style.height=size+'px';}
    function pose(sheet,frame){if(disposed)return;const[cols,rows]=grids[sheet];actor.style.backgroundImage=`url("${urls?.[sheet]||globalThis.ChotaAppearance?.base?.(sheet)||'icons/mascot/chota-v2/chota-poses.webp'}")`;actor.style.backgroundSize=`${cols*100}% ${rows*100}%`;actor.style.backgroundPosition=`${cols===1?0:frame%cols/(cols-1)*100}% ${rows===1?0:Math.floor(frame/cols)/(rows-1)*100}%`;}
    let beat=0;
    function animate(){clearTimeout(timer);scene.classList.toggle('is-still',!!low());if(low()){pose('base',(mode==='sad'||mode==='failed')?13:0);return;}const frames=mode==='happy'||mode==='passed'||mode==='payday'?[0,14,0]:(mode==='sad'||mode==='failed')?[0,13,13]:mode==='studying'||mode==='exam'?[0,12,0]:[0,1,0];pose('base',frames[beat++%frames.length]);timer=setTimeout(animate,mode==='sad'?2500:1900);}
    async function compose(){try{const result=await preview?.render(uniform(mode,sector));if(disposed)return;if(result?.urls)urls=result.urls;animate();}catch{if(!disposed)animate();}}
    const ro=typeof ResizeObserver==='function'?new ResizeObserver(fit):null;ro?.observe(scene);fit();animate();void compose();
    globalThis.addEventListener('chota-appearance-change',compose);globalThis.addEventListener('club-motion-change',animate);
    const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');media?.addEventListener?.('change',animate);
    const dispose=()=>{if(disposed)return;disposed=true;clearTimeout(timer);ro?.disconnect();preview?.dispose();scene.remove();globalThis.removeEventListener('chota-appearance-change',compose);globalThis.removeEventListener('club-motion-change',animate);media?.removeEventListener?.('change',animate);if(mounts.get(host)?.dispose===dispose)mounts.delete(host);};
    mounts.set(host,{key,dispose});return dispose;
  }
  function updateRoom(){
    roomFrame=0;const study=roomData?.studies?.find(course=>course.status==='studying'),shift=roomData?.shift,working=!!shift&&!shift.done&&(!shift.ends_at||Date.parse(shift.ends_at)>Date.now()),active=study||working;
    for(const button of document.querySelectorAll('.clubhouse-room .tigreton-sprite,.chota-viewer-room-scene .tigreton-sprite')){
      button.classList.toggle('has-career-scene',!!active);button.closest('.tigreton-agenda')?.classList.toggle('is-career-active',!!active);
      if(active)mount(button,{mode:working?'work':Date.parse(study.ends_at)-Date.now()<60000?'exam':'studying',sector:roomData.job?.sector});
      else mounts.get(button)?.dispose();
    }
    for(const[host,entry]of mounts)if(!host.isConnected)entry.dispose();
  }
  function syncRoom(data){roomData=data;if(!roomObserver&&typeof MutationObserver==='function'){roomObserver=new MutationObserver(()=>{if(!roomFrame)roomFrame=requestAnimationFrame(updateRoom);});roomObserver.observe(document.body,{childList:true,subtree:true});}updateRoom();}
  function resetRoom(){roomData=null;roomObserver?.disconnect();roomObserver=null;if(roomFrame)cancelAnimationFrame(roomFrame);roomFrame=0;updateRoom();}
  globalThis.addEventListener('pagehide',()=>{resetRoom();for(const entry of [...mounts.values()])entry.dispose();});
  globalThis.BBRChotaCareerScenes=Object.freeze({mount,syncRoom,resetRoom});
})();
