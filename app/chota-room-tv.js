/* Quiet, shared Chota television. No polling or per-room animation loops. */
(() => {
  'use strict';
  const ids=['sumachota','pscho','chotular','chox','sofa'];
  const names=['Lila Zarza','Bruno Miga','Nora Junco','Teo Brote','Olmo Siesta'];
  // Adverts between bulletins (user, 2026-11-29). Art by Gemini: icons/clubhouse/tv-v1/ads.webp,
  // one row per advert, four frames each. Invented brands only; club members are teased kindly.
  const ADS=[
    {id:'iglesia-daniel',brand:'Iglesia del Pastor Daniel',slogan:'Los domingos, sermón y café. Amén y a merendar.'},
    {id:'dembow-felipe',brand:'Discoteca Dembow de Felipe',slogan:'Esta noche, dembow hasta que salga el sol.'},
    {id:'pecausa',brand:'Pecausa · cocina peruana',slogan:'Causa, ceviche y lomo saltado. ¡Buen provecho, causa!'},
    {id:'borox',brand:'Visitas guiadas por Borox',slogan:'El pueblo más bonito de Toledo. Pregunta por la iglesia.'},
    {id:'doble-raya',brand:'Test Doble Raya',slogan:'Resultado en tres minutos. Respira hondo.'},
    {id:'crema-eterna',brand:'Crema Eterna',slogan:'Una noche y amaneces con veinte años menos.'},
    {id:'chotamatch',brand:'ChotaMatch · app de citas',slogan:'Desliza, haz match y quedad en la sede.'},
    {id:'chotacore',brand:'ChotaCore',slogan:'Abdominales de catálogo en cinco minutos al día.'}
  ].map((ad,row)=>({...ad,row}));
  // «Pasión de Gitanos» (user, 2026-11-29): an original telenovela parody, art by Gemini in
  // icons/clubhouse/tv-v1/serie.webp (one row per scene, four frames). It airs whole, line by line,
  // once per programme. Invented characters; it celebrates the rumba, never a stereotype.
  const SERIE='Pasión de Gitanos';
  const EPISODE=[
    [0,'Narrador','Tres hermanos, tres caballos y una sola camisa planchada.'],
    [0,'Narrador','Esto es… Pasión de Gitanos.'],
    [1,'Valeria','Otra tarde mirando olivos… y ni un hombre a caballo.'],
    [1,'Doña Remedios','Aparta de la ventana, que se te va a poner cara de pueblo.'],
    [2,'Manuel','¡Una rumbita pa la plaza, que venimos de lejos!'],
    [2,'Curro','¡Palmas, que se me enfrían las manos!'],
    [3,'Rafael','Tus ojos son verdes como una aceituna sin hueso.'],
    [3,'Valeria','Y los tuyos, negros como mi destino.'],
    [4,'Doña Remedios','¿Mi hija con un guitarrista? ¡Antes vendo la hacienda!'],
    [4,'Doña Remedios','Jamás. JA-MÁS.'],
    [5,'Curro','¡Que viva la prima Lola y que viva el novio!'],
    [5,'Manuel','¡Más leña, que esta boda no se apaga hasta el lunes!'],
    [6,'Doña Remedios','¡Esto por mirar a mi hija!'],
    [6,'Rafael','Señora… me ha despeinado el sombrero.'],
    [7,'Abuela Candela','Las cartas no mienten, Rafael…'],
    [7,'Abuela Candela','Veo una boda… y veo que no es la tuya.'],
    [8,'Don Gonzalo','Si alguien se opone, que hable ahora o calle para siempre…'],
    [8,'Rafael','¡ME OPONGO! Y el caballo está aparcado en la puerta.'],
    [9,'Valeria','Rafael… ¿por qué has tardado tanto?'],
    [9,'Narrador','CONTINUARÁ…']
  ].map(([row,who,text],i)=>({kind:'serie',row,title:`${who} · ${SERIE}`,body:text,who,key:`serie:${i}`}));
  const advert=k=>{const ad=ADS[k%ADS.length];return {kind:'ad',ad:ad.id,row:ad.row,title:ad.brand,body:ad.slogan,key:`ad:${ad.id}`};};
  // An advert after every second segment, cycling the seven so the same one never airs twice in a row.
  function withAds(list,start=0){
    const out=[];let k=start;
    list.forEach((segment,i)=>{out.push(segment);if((i+1)%2===0)out.push(advert(k++));});
    if(k===start&&list.length)out.push(advert(k++));
    return out;
  }
  // With a random source (the live TV), every lap airs in a new order and the episode drops in at a
  // random point, always whole; without one (tests, previews) the order is the plain one.
  function shuffle(list,random){
    const out=[...list];if(!random)return out;
    for(let i=out.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}
    return out;
  }
  function withEpisode(list,random){
    const at=random?Math.floor(random()*(list.length+1)):list.length;
    return [...list.slice(0,at),...EPISODE,...list.slice(at)];
  }
  const rooms=new Map(), seen=new Set();
  let index=0, timer=null, idleRequested=false;
  const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const quiet=()=>!!(media?.matches||navigator.connection?.saveData||document.documentElement.dataset.reducedMotion==='true'||globalThis.BBRChotaCareer?.roomState?.().battery);
  const n=value=>new Intl.NumberFormat('es-ES',{maximumFractionDigits:1}).format(Number(value)||0);
  function measures(p){
    const m=p?.measures||{},out=[];
    if(p?.id==='sofa')return ['Que no cambie nada. Desde aquí se gobierna cómodamente.'];
    out.push(Number(m.tax_rate)>0?`Impuesto a los ricos: ${n(m.tax_rate*100)} % de lo que pase de ${n(m.tax_threshold)} monedas. Se reparte cada lunes.`:'Impuesto a los ricos: sin impuesto.');
    out.push(`Renta diaria: ${n(m.basic_income)} monedas.`);
    for(const [key,label] of [['salaries','Sueldos'],['housing','Muebles de la sede'],['hiring','Contratación en ChotaJobs'],['course_fees','Matrículas'],['clothing_vat','IVA de la ropa'],['pack_prices','Sobres temáticos'],['interest','Intereses de ChotaBank'],['study_time','Duración de los cursos']]){
      if(m[key]==null)continue;const d=Math.round((Number(m[key])-1)*100);out.push(`${label}: ${d>0?'+':''}${n(d)} %.`);
    }
    if(m.shifts!=null)out.push(`Jornada: hasta ${n(m.shifts)} turnos al día.`);
    if(m.bank_rate!=null)out.push(`El banco paga el ${n(m.bank_rate*100)} % del precio.`);
    if(m.bank_fees!=null)out.push(Number(m.bank_fees)===0?'Comisiones bancarias prohibidas.':`Comisiones bancarias: ${n(m.bank_fees*100)} % de la tarifa habitual.`);
    if(m.tax_shelter!=null)out.push(`El Banco Suizo oculta un ${n((1-m.tax_shelter)*100)} % menos.`);
    if(m.promotion_every!=null)out.push(`Reforma laboral: un ascenso cada ${n(m.promotion_every)} turnos.`);
    if(m.market_drift!=null)out.push(`Bolsa: ${m.market_drift>0?'tiende a subir':m.market_drift<0?'tiende a bajar':'sin cambios'}.`);
    return out;
  }
  function programme(snapshot,events=[],adStart=0,random=null){
    const parties=snapshot?.parties||[],government=parties.find(p=>p.id===(snapshot?.government?.party||'sofa'));
    const result=[],add=(party,kind='speech',item=null)=>{
      if(!party)return;
      const phrases=item?[item.body||item.title]:measures(party);
      result.push(...phrases.map((body,i)=>({kind,party:party.id,color:party.color,name:party.name,short:party.short,leader:names[ids.indexOf(party.id)]||'Portavoz',title:item?.title||party.slogan||party.name,body,key:`${kind}:${party.id}:${item?.id||item?.title||''}:${i}`})));
    };
    const active=(snapshot?.decrees||[]).filter(d=>d.active);
    const urgent=active.find(d=>d.scandal)||active[0];
    if(urgent)add(government,urgent.scandal?'scandal':'decree',urgent);
    const bulletins=result.splice(0);
    if(snapshot?.election?.open){
      // One candidate per turn, then the next measure: equal airtime for all five.
      const lists=ids.map(id=>{const p=parties.find(p=>p.id===id);return p?measures(p).map((body,i)=>({kind:'speech',party:p.id,color:p.color,name:p.name,short:p.short,leader:names[ids.indexOf(id)],title:p.slogan||p.name,body,key:`vote:${id}:${i}`})):[];});
      for(let i=0;i<Math.max(0,...lists.map(l=>l.length));i++)for(const list of lists)if(list.length)result.push(list[i%list.length]);
    }else add(government);
    const news=[...events].filter(e=>typeof e?.title==='string').sort((a,b)=>(Date.parse(b.at)||0)-(Date.parse(a.at)||0)).map(e=>({kind:'market',title:e.title,body:e.body||'',key:`market:${e.at}:${e.title}`}));
    if(!result.length)return withEpisode(withAds(shuffle(news.length?news:[{kind:'market',title:'El mundo del club',body:'Toca para leer las noticias de la Bolsa.',key:'empty'}],random),adStart),random);
    // Outside the vote, the opposition answers too: up to three proposals from each other party,
    // one party per turn, so the screen never loops on a single speech.
    const opposition=[];
    if(!snapshot?.election?.open){
      const lists=ids.filter(id=>id!==government?.id).map(id=>parties.find(p=>p.id===id)).filter(Boolean)
        .map(p=>measures(p).slice(0,3).map((body,i)=>({kind:'opposition',party:p.id,color:p.color,name:p.name,short:p.short,leader:names[ids.indexOf(p.id)]||'Portavoz',title:p.slogan||p.name,body,key:`opposition:${p.id}:${i}`})));
      for(let i=0;i<Math.max(0,...lists.map(l=>l.length));i++)for(const list of lists)if(list[i])opposition.push(list[i]);
    }
    // Government, opposition and headlines take turns; urgent bulletins return every few segments.
    const mixed=[...bulletins],queues=[result,opposition,news],cursor=[0,0,0];let n=0;
    while(queues.some((q,k)=>cursor[k]<q.length)){
      for(let k=0;k<queues.length;k++)if(cursor[k]<queues[k].length){mixed.push(queues[k][cursor[k]++]);if(++n%6===0&&bulletins.length)mixed.push(bulletins[0]);}
    }
    return withEpisode(withAds(shuffle(mixed,random),adStart),random);
  }
  const snapshot=()=>globalThis.BBRChotaCareer?.electionsSnapshot?.();
    // The programme is built once per change of data and then walked whole, so every advert,
  // headline and speech gets its turn (rebuilding it on every scene replayed the same few).
  // Each lap starts on the next advert (from a random first one), so all of them air even when a lap has fewer slots.
  let cached={sig:null,list:[],lap:0,ads:0};
  function schedule(){
    const snap=snapshot(),events=globalThis.EconomyMarket?.snapshot?.()?.events||[];
    const sig=JSON.stringify([snap?.government?.party,snap?.election?.open,(snap?.parties||[]).map(p=>p.id),(snap?.decrees||[]).map(d=>[d.key||d.title,d.active]),events.map(e=>[e.at,e.title])]);
    if(sig!==cached.sig){const first=Math.floor(Math.random()*ADS.length),list=programme(snap,events,first,Math.random);cached={sig,list,lap:Math.floor(index/list.length),ads:list.filter(s=>s.kind==='ad').length,first};}
    const lap=Math.floor(index/cached.list.length);
    if(lap!==cached.lap){cached.lap=lap;cached.list=programme(snap,events,cached.first+lap*cached.ads,Math.random);}
    return cached.list;
  }
  function paint(){
    const list=schedule(),segment=list[index%list.length],reduced=quiet();
    for(const [room,state] of rooms){
      const tv=state.tv,serie=segment.kind==='serie',ad=segment.kind==='ad'||serie,political=segment.kind!=='market'&&!ad;state.segment=segment;
      tv.dataset.kind=segment.kind;tv.dataset.ad=segment.ad||'';tv.dataset.motion=reduced?'reduced':'full';
      tv.style.setProperty('--tv-party',/^#[\da-f]{3,8}$/i.test(segment.color||'')?segment.color:'#637c8b');
      tv.style.setProperty('--tv-column',String(Math.max(0,ids.indexOf(segment.party))*25)+'%');
      tv.style.setProperty('--tv-ad-row',String((segment.row||0)*100/(ADS.length-1))+'%');
      tv.style.setProperty('--tv-serie-row',String((serie?segment.row:0)*100/9)+'%');
      tv.querySelector('[data-tv-channel]').textContent=serie?'TELENOVELA':ad?'PUBLICIDAD':segment.kind==='opposition'?'OPOSICIÓN':segment.kind==='scandal'?'ÚLTIMA HORA':segment.kind==='decree'?'DECRETO':political?(snapshot()?.election?.open?'ELECCIONES':'GOBIERNO'):'BOLSA';
      tv.querySelector('[data-tv-title]').textContent=ad?segment.body:political?(['speech','opposition'].includes(segment.kind)?segment.body:`${segment.title}: ${segment.body}`):segment.title;
      tv.querySelector('[data-tv-body]').textContent=ad?segment.title:political?`${segment.short||segment.name} · ${segment.leader}`:segment.body;
      const label=serie?`Tele Chota. Telenovela ${SERIE}. ${segment.who}: ${segment.body}`:ad?`Tele Chota. Publicidad: ${segment.title}. ${segment.body}`:`Tele Chota. ${political?segment.name+'. ':''}${segment.kind==='scandal'?'Última hora. ':segment.kind==='decree'?'Decreto. ':''}${segment.title}. ${segment.body}. Abrir ${political?'Elecciones':'Noticias de la Bolsa'}.`;
      tv.setAttribute('aria-label',label);
      // A repeated programme is still named correctly, but never announced in a loop.
      const live=tv.querySelector('[data-tv-live]');
      if(state.visible&&!document.hidden&&!seen.has(segment.key)){live.textContent=label;}
      else live.textContent='';
      tv.classList.toggle('is-playing',state.visible&&!document.hidden&&!reduced);
    }
    if([...rooms.values()].some(s=>s.visible)&&!document.hidden)seen.add(segment.key);
  }
  const current=()=>{const list=schedule();return list[index%list.length];};
  // Frequent signals (the corner phone publishes its state on every render) only repaint: the
  // scene keeps its own turn, so the programme really moves on every few seconds.
  function run(){
    paint();
    if(document.hidden||![...rooms.values()].some(s=>s.visible&&s.tv.isConnected)){clearTimeout(timer);timer=null;return;}
    if(!timer)timer=setTimeout(()=>{timer=null;index++;run();},quiet()?30000:current()?.kind==='serie'?6000:10000);
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries){const s=rooms.get(e.target);if(s)s.visible=e.isIntersecting;}run();},{threshold:.05}):null;
  function mount(room,canLoad=()=>false){
    if(rooms.has(room))return;
    const tv=document.createElement('button');tv.type='button';tv.className='chota-room-tv';
    tv.innerHTML='<span class="chota-tv-picture" aria-hidden="true"><span class="chota-tv-leader"></span><span class="chota-tv-ad"></span><span class="chota-tv-serie"></span><span class="chota-tv-channel" data-tv-channel></span><strong data-tv-title></strong><span data-tv-body></span></span><span class="chota-tv-live" data-tv-live aria-live="polite" aria-atomic="true"></span>';
    const state={tv,visible:!observer,segment:null};rooms.set(room,state);room.append(tv);observer?.observe(room);
    tv.addEventListener('click',()=>{if(['ad','serie'].includes(state.segment?.kind))return;if(state.segment?.kind==='market'){if(globalThis.BBRChotaCareer?.openNews)globalThis.BBRChotaCareer.openNews(tv);else globalThis.EconomyMarket?.open?.(tv,{news:true});}else globalThis.BBRChotaCareer?.openElections?.(tv);});
    run();
    if(!idleRequested&&canLoad()){
      idleRequested=true;const load=()=>{if(!room.isConnected||!canLoad())return;if(!globalThis.EconomyMarket?.snapshot?.())void globalThis.EconomyMarket?.ensure?.();if(!globalThis.BBRChotaCareer?.electionsSnapshot?.())void globalThis.BBRChotaCareer?.refreshElections?.();};
      if(globalThis.requestIdleCallback)requestIdleCallback(load,{timeout:4000});else setTimeout(load,1000);
    }
  }
  for(const type of ['bb:economy-updated','bb:chota-elections-updated'])document.addEventListener(type,run);
  document.addEventListener('bb:economy-reset',()=>{index=0;idleRequested=false;seen.clear();run();});
  document.addEventListener('visibilitychange',run);globalThis.addEventListener('chota-phone-state',run);
  media?.addEventListener?.('change',run);navigator.connection?.addEventListener?.('change',run);
  globalThis.BBRChotaRoomTV=Object.freeze({mount,unmount(room){observer?.unobserve(room);rooms.get(room)?.tv.remove();rooms.delete(room);run();},programme,measures,ads:ADS.map(a=>({...a})),episode:EPISODE.map(e=>({...e})),refresh:run});
})();
