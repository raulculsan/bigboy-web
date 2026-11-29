/* Living economy. Prices and balances are authoritative RPC values. */
(() => {
  'use strict';
  const bankRate=()=>{const server=Number(data?.bank_rate);if(server)return server;const e=globalThis.BBRChotaCareer?.electionsSnapshot?.();return Number(e?.parties?.find(p=>p.id===e.government?.party)?.measures?.bank_rate??.6)||.6;};
  // Selling n copies: each one at the price the previous one left, like the server (bank_sale_total).
  const saleTotal=(price,copies)=>{const rate=bankRate();let total=0,p=Number(price)||0;for(let i=0;i<copies;i++){total+=Math.max(1,Math.round(p*rate));p=Math.max(1,p-Math.max(1,Math.round(p*.04)));}return total;};
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = value => new Intl.NumberFormat('es-ES', {maximumFractionDigits:2}).format(value);
  const money = value => globalThis.ClubCoins.render(value, {label:''});
  const design = id => globalThis.CardCollection?.catalog?.find(card => card.id === id);
  const delta = (now, before) => before != null && Number(before) > 0 ? (Number(now) / Number(before) - 1) * 100 : null;
  const change = value => value == null ? '<span class="bolsa-muted">Sin referencia de 24 h</span>' : `<span class="${value > 0 ? 'bolsa-up' : value < 0 ? 'bolsa-down' : 'bolsa-muted'}">${value > 0 ? '▲ +' : value < 0 ? '▼ −' : ''}${fmt(Math.abs(value))} % <small>24 h</small></span>`;
  const standalone = document.createElement('dialog'), standaloneSheet = document.createElement('dialog');
  let dialog=standalone, sheet=standaloneSheet, phone=null, lastLoad=0, pendingLoad=null;
  dialog.className = 'bolsa-dialog'; dialog.setAttribute('aria-labelledby','bolsaTitle');
  sheet.className = 'bolsa-dialog bolsa-sheet'; sheet.setAttribute('aria-labelledby','bolsaCardTitle');
  document.body.append(dialog, sheet);
  let config, inventory = [], data = null, epoch = 0, request = 0, busy = false, loading = false;
  let filter = 'up', period = 'week', query = '', selected = '', copies = 1, confirmation = '', notice = '', error = false;
  const owned = id => Number(inventory.find(item => item.card_id === id)?.quantity) || 0;
  const available = id => Math.max(0, Math.min(owned(id) - 1, (data?.limits?.sell || 0) - (data?.today?.sold || 0)));
  const cardRow = () => data?.cards?.find(card => card.id === selected);
  const closeButton = attr => `<button type="button" class="bolsa-close" ${attr} aria-label="Cerrar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>`;
  const art = card => card ? `<img src="${esc(globalThis.CardCollection.thumbnail(card))}" alt="" loading="lazy" decoding="async" width="80" height="132">` : '<span class="bolsa-placeholder" aria-hidden="true">BB</span>';
  async function rpc(name, args = {}) {
    if (!config?.session?.()) throw new Error('Inicia sesión para abrir la Bolsa.');
    const result = await config.rpc(name, args);
    if (result.error) throw result.error;
    return result.data;
  }
  function status() {
    for (const root of [dialog, sheet]) {
      const node = root.querySelector('[data-bolsa-status]');
      if (node) { node.textContent = notice; node.hidden = !notice; node.setAttribute('role', error ? 'alert' : 'status'); }
    }
  }
  const periods = {day:['Día','hoy'],week:['Semana','esta semana'],month:['Mes','este mes']};
  const indexFormat = value => new Intl.NumberFormat('es-ES',{maximumFractionDigits:1,minimumFractionDigits:1}).format(value);
  const madridDate = (iso,options) => new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',...options}).format(new Date(iso)).replace(/\./g,'');
  let chartModel = null, animateChart = false, chartSerial = 0;
  function periodPoints() {
    const now=Date.now();
    return ((period==='month'?data?.daily:data?.hourly)||[])
      .filter(point=>Array.isArray(point)&&Number.isFinite(Date.parse(point[0]))&&point[1]!=null&&Number.isFinite(Number(point[1]))&&(period!=='day'||(Date.parse(point[0])>=now-86400000&&Date.parse(point[0])<=now)))
      .map(point=>[point[0],Number(point[1])]).sort((a,b)=>Date.parse(a[0])-Date.parse(b[0]));
  }
  function chart() {
    const valid=periodPoints(), values=valid.map(point=>point[1]), enough=valid.length>=2;
    const variation=enough?delta(data.index,values[0]):null;
    const tone=variation>0?'bolsa-up':variation<0?'bolsa-down':'bolsa-muted';
    const comparison=variation==null?'Sin referencia del periodo':`${variation>0?'+':variation<0?'−':''}${indexFormat(Math.abs(variation))} % ${periods[period][1]}`;
    const quote=`<div class="bolsa-quote"><strong data-bolsa-index>${fmt(Number(data.index))}</strong><span data-bolsa-variation class="${tone}">${comparison}</span></div><p class="bolsa-chart-reading" data-bolsa-reading aria-live="polite">Índice actual</p>${enough?`<p class="bolsa-extremes">Máx. <strong>${fmt(Math.max(...values))}</strong><span>·</span>Mín. <strong>${fmt(Math.min(...values))}</strong></p>`:''}`;
    chartModel=null;
    if(!enough)return `${quote}<p class="bolsa-empty">Aún no hay datos suficientes para este periodo</p>`;
    // Two equal, rounded steps keep all three Y labels simple, including flat histories.
    const minimum=Math.min(...values),maximum=Math.max(...values), rough=Math.max((maximum-minimum)/2,1);
    const magnitude=10**Math.floor(Math.log10(rough));
    let step=[1,2,5,10].map(n=>n*magnitude).find(n=>n>=rough), low=Math.floor(minimum/step)*step;
    while(low+step*2<maximum){step=step<2*magnitude?2*magnitude:step<5*magnitude?5*magnitude:step*2;low=Math.floor(minimum/step)*step;}
    const high=low+step*2, start=Date.parse(valid[0][0]), span=Date.parse(valid.at(-1)[0])-start||1;
    const x=point=>34+(Date.parse(point[0])-start)/span*316, y=value=>166-(value-low)/(high-low)*148;
    const path=valid.map((point,i)=>`${i?'L':'M'}${x(point).toFixed(2)},${y(point[1]).toFixed(2)}`).join(' ');
    chartModel={valid,x,y};
    const tickCount=period==='day'?4:3;
    // Día: round Madrid hours (00:00, 06:00, 12:00, 18:00) inside the range; the other periods spread evenly.
    const madridHour=time=>Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/Madrid'}).format(time));
    const roundHours=[];if(period==='day')for(let time=Math.ceil(start/3600000)*3600000;time<=start+span;time+=3600000)if(madridHour(time)%6===0)roundHours.push([new Date(time).toISOString()]);
    const ticks=roundHours.length>=2?roundHours.slice(0,4):Array.from({length:tickCount},(_,i)=>[new Date(start+i*span/(tickCount-1)).toISOString()]);
    const label=iso=>madridDate(iso,period==='day'?{hour:'2-digit',minute:'2-digit'}:period==='week'?{weekday:'short',day:'numeric'}:{day:'numeric',month:'short'});
    const gradient=`bolsa-area-${++chartSerial}`, animation=animateChart&&document.documentElement.dataset.motionQuality!=='low'&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    animateChart=false;
    return `${quote}<svg class="bolsa-chart ${tone}" viewBox="0 0 360 204" role="slider" tabindex="0" aria-label="Historial del Índice BB: ${periods[period][0]}. Usa las flechas para recorrerlo" aria-valuemin="0" aria-valuemax="${valid.length-1}" aria-valuenow="${valid.length-1}" aria-valuetext="Índice actual: ${fmt(Number(data.index))}" data-bolsa-chart data-point-count="${valid.length}"><defs><linearGradient id="${gradient}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="currentColor" stop-opacity=".19"/><stop offset="100%" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>${[low,low+step,high].map(value=>`<path class="bolsa-grid" d="M34 ${y(value)}H350"/><text x="25" y="${y(value)+4}" text-anchor="end">${fmt(value)}</text>`).join('')}${low<=100&&high>=100?`<path class="bolsa-base" d="M34 ${y(100)}H350"/>`:''}<path d="${path} L350,166 L34,166 Z" fill="url(#${gradient})"/><path class="bolsa-line${animation?' bolsa-line-draw':''}" pathLength="1" d="${path}"/>${ticks.map((point,i)=>`<text x="${x(point)}" y="194" text-anchor="${i===0?'start':i===ticks.length-1?'end':'middle'}">${esc(label(point[0]))}</text>`).join('')}<g class="bolsa-crosshair" hidden><path class="bolsa-cursor" d="M350 18V166"/><circle class="bolsa-dot" cx="350" cy="${y(values.at(-1))}" r="4"/></g></svg><p class="bolsa-chart-help">${globalThis.matchMedia?.('(pointer: fine)').matches?'Mueve el ratón o usa ← → para explorar':'Desliza el dedo por la gráfica para explorar'}</p>`;
  }
  function bindChart() {
    const svg=dialog.querySelector('[data-bolsa-chart]'), model=chartModel;
    if(!svg||!model)return;
    const quote=dialog.querySelector('[data-bolsa-index]'), reading=dialog.querySelector('[data-bolsa-reading]'), crosshair=svg.querySelector('.bolsa-crosshair');
    let active=null, gesture=null;
    const restore=()=>{active=null;gesture=null;crosshair.setAttribute('hidden','');quote.textContent=fmt(Number(data.index));reading.textContent='Índice actual';svg.setAttribute('aria-valuenow',model.valid.length-1);svg.setAttribute('aria-valuetext',`Índice actual: ${fmt(Number(data.index))}`);};
    const show=index=>{active=Math.max(0,Math.min(model.valid.length-1,index));const point=model.valid[active],date=madridDate(point[0],{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});quote.textContent=fmt(point[1]);reading.textContent=date;crosshair.removeAttribute('hidden');crosshair.querySelector('path').setAttribute('d',`M${model.x(point)} 18V166`);crosshair.querySelector('circle').setAttribute('cx',model.x(point));crosshair.querySelector('circle').setAttribute('cy',model.y(point[1]));svg.setAttribute('aria-valuenow',active);svg.setAttribute('aria-valuetext',`${fmt(point[1])}, ${date}`);};
    const follow=event=>{const rect=svg.getBoundingClientRect();if(!rect.width)return;const position=(event.clientX-rect.left)/rect.width*360;let nearest=0;for(let i=1;i<model.valid.length;i++)if(Math.abs(model.x(model.valid[i])-position)<Math.abs(model.x(model.valid[nearest])-position))nearest=i;show(nearest);};
    svg.addEventListener('pointerdown',event=>{if(event.button>0)return;gesture={id:event.pointerId,x:event.clientX,y:event.clientY,horizontal:false};follow(event);});
    svg.addEventListener('pointermove',event=>{if(gesture){const dx=Math.abs(event.clientX-gesture.x),dy=Math.abs(event.clientY-gesture.y);if(!gesture.horizontal&&Math.max(dx,dy)>7){if(dy>dx){restore();return;}gesture.horizontal=true;svg.setPointerCapture?.(event.pointerId);}if(gesture.horizontal||event.pointerType!=='touch')follow(event);}else if(event.pointerType==='mouse')follow(event);});
    for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave','blur'])svg.addEventListener(name,restore);
    svg.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Escape'].includes(event.key)){event.preventDefault();if(event.key==='Escape'){restore();return;}show(event.key==='Home'?0:event.key==='End'?model.valid.length-1:(active??model.valid.length-1)+(['ArrowLeft','ArrowDown'].includes(event.key)?-1:1));}});
  }
  function render() {
    if (!dialog.open) return;
    if (!dialog.querySelector('[data-bolsa-content]')) dialog.innerHTML = `<header class="bolsa-head"><h2 id="bolsaTitle" tabindex="-1">Bolsa</h2>${closeButton('data-bolsa-close')}</header><p data-bolsa-status class="bolsa-status" aria-live="polite" hidden></p><div data-bolsa-content></div>`;
    const wallet = dialog.querySelector('[data-bolsa-wallet]');
    const root = dialog.querySelector('[data-bolsa-content]');
    if (!data) { root.innerHTML = `<p class="bolsa-empty">${loading ? 'Abriendo la Bolsa…' : 'No se han podido cargar las cotizaciones.'}</p><button type="button" data-bolsa-refresh ${loading ? 'disabled' : ''}>Actualizar</button>`; status(); return; }
    root.innerHTML = `<div class="bolsa-overview"><section class="bolsa-index" aria-labelledby="bolsaIndexTitle"><div class="bolsa-section-head"><h3 id="bolsaIndexTitle">Índice BB</h3><div class="bolsa-segments" role="group" aria-label="Periodo del índice">${Object.entries(periods).map(([key,labels])=>`<button type="button" data-bolsa-period="${key}" aria-pressed="${period===key}">${labels[0]}</button>`).join('')}</div></div>${chart()}<p class="bolsa-index-note bolsa-muted">Si el índice baja, la tienda cuesta más monedas. Base 100 · se actualiza cada hora.</p></section><section class="bolsa-news" aria-labelledby="bolsaNewsTitle"><h3 id="bolsaNewsTitle" tabindex="-1">En el club</h3><ol>${[...(data.events || [])].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(event=>`<li><div><strong>${esc(event.title)}</strong>${event.active ? '<span class="bolsa-active">Activo</span>' : ''}</div><p>${esc(event.body)}</p><small>${[Number(event.index_effect) ? `Índice ${Number(event.index_effect)>0?'+':'−'}${fmt(Math.abs(event.index_effect))} %` : '',event.sector && Number(event.sector_effect) ? `${esc(({hosteleria:'Hostelería',transporte:'Transporte',musica:'Música',tecnologia:'Tecnología',seguridad:'Seguridad',educacion:'Educación',redes:'Redes',negocios:'Negocios',oficios:'Oficios',deporte:'Deporte'})[event.sector] || event.sector)} ${Number(event.sector_effect)>0?'+':'−'}${fmt(Math.abs(event.sector_effect))} %` : '',event.edition && Number(event.card_effect) ? `${esc(({halloween:'Halloween',meme:'Meme',common:'Comunes',special:'Especiales',epic:'Épicas',legendary:'Legendarias',full_art:'Full Art',vice_city:'Vice City',retro:'Retro'})[event.edition] || event.edition)} ${Number(event.card_effect)>0?'+':'−'}${fmt(Math.abs(event.card_effect))} %` : ''].filter(Boolean).join(' · ') || 'Sin efecto en precios'} · <time datetime="${esc(event.at)}">${esc(new Date(event.at).toLocaleDateString('es-ES',{day:'numeric',month:'short'}))}</time></small></li>`).join('') || '<li class="bolsa-muted">El club está tranquilo. Aún no hay noticias.</li>'}</ol></section></div><section class="bolsa-portfolio" aria-labelledby="bolsaPortfolioTitle"><h3 id="bolsaPortfolioTitle">Mi cartera</h3><dl><div><dt>Valor de mi colección</dt><dd>${money(data.portfolio)}</dd></div><div><dt>Mi saldo</dt><dd data-bolsa-wallet></dd></div><div><dt>Hoy · ventas / compras</dt><dd>${Number(data.today?.sold)||0}/${Number(data.limits?.sell)||0} <span>·</span> ${Number(data.today?.bought)||0}/${Number(data.limits?.buy)||0}</dd></div></dl><p class="bolsa-muted">Valor a precio de mercado. El banco paga el ${Math.round(bankRate()*100)} % por tus repetidas.</p></section><section class="bolsa-market" aria-labelledby="bolsaMarketTitle"><div class="bolsa-section-head"><h3 id="bolsaMarketTitle">Cotizaciones</h3><button type="button" data-bolsa-refresh ${loading||busy?'disabled':''}>${loading?'Actualizando…':'Actualizar'}</button></div><label class="bolsa-search"><span>Buscar carta</span><input type="search" data-bolsa-search placeholder="Nombre de la carta" value="${esc(query)}" enterkeyhint="search"></label><nav class="bolsa-filters" aria-label="Filtrar cotizaciones">${[['up','Suben'],['down','Bajan'],['sell','Puedo vender'],['bank','En el banco']].map(([key,label])=>`<button type="button" data-bolsa-filter="${key}" aria-pressed="${filter===key}">${label}</button>`).join('')}</nav><div data-bolsa-rows></div></section>`;
    if (wallet) dialog.querySelector('[data-bolsa-wallet]').replaceWith(wallet);
    globalThis.ClubCoins.set(dialog.querySelector('[data-bolsa-wallet]'),data.balance,{size:'wallet'});
    const government=globalThis.BBRChotaCareer?.electionsSnapshot?.();
    if(government){const party=government.parties.find(p=>p.id===government.government.party),line=document.createElement('p'),link=document.createElement('button');line.className='bolsa-government bolsa-muted';link.type='button';link.textContent=`Gobierno: ${party?.name||'Partido del Sofá'}`;link.dataset.bolsaGovernment='';link.addEventListener('click',()=>{if(!phone&&dialog.open)dialog.close();globalThis.BBRChotaCareer?.openElections?.(link);});line.append(link);root.prepend(line);}
    renderRows(); status(); bindChart();
    if(phone){
      root.querySelector('.bolsa-index').hidden=phone.tab!=='market';
      root.querySelector('.bolsa-news').hidden=phone.tab!=='news';
      for(const node of root.querySelectorAll('.bolsa-portfolio,.bolsa-market'))node.hidden=phone.tab!=='portfolio';
      if(phone.tab==='market'&&phone.job){const note=document.createElement('p');note.className='bolsa-sector';const factor=Number(phone.job.sector_factor)||1;note.textContent=`Tu sector: ${phone.job.sector} · ${factor>1?'en alza':factor<1?'en crisis':'estable'} (${fmt((factor-1)*100)} %).`;root.querySelector('.bolsa-index').append(note);for(const event of data.events||[]){if(event.active&&event.sector===phone.job.sectorId){const line=document.createElement('p');line.className='bolsa-muted';line.textContent=event.title;root.querySelector('.bolsa-index').append(line);}}}
    }
  }
  function renderRows() {
    const root = dialog.querySelector('[data-bolsa-rows]'); if (!root) return;
    const cards = (data?.cards || []).filter(card => {
      const d = delta(card.price,card.day_ago), name = design(card.id)?.name || card.id;
      return name.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es')) && (filter==='up' ? d>0 : filter==='down' ? d<0 : filter==='sell' ? owned(card.id)>1 : card.stock>0);
    }).sort((a,b)=> filter==='down' ? delta(a.price,a.day_ago)-delta(b.price,b.day_ago) : filter==='up' ? delta(b.price,b.day_ago)-delta(a.price,a.day_ago) : b.price-a.price);
    root.innerHTML = cards.map(card=>{ const d=design(card.id); return `<button type="button" class="bolsa-row" data-bolsa-card="${esc(card.id)}">${art(d)}<span class="bolsa-row-name"><strong>${esc(d?.name || card.id)}</strong><small>${esc(d?.edition || d?.rarity || 'Carta')} · Banco: ${Number(card.stock)||0}${owned(card.id)>1?` · ${owned(card.id)-1} repetidas`:''}</small></span><span class="bolsa-row-price">${money(card.price)}<small>${change(delta(card.price,card.day_ago))}</small></span></button>`; }).join('') || '<p class="bolsa-empty">No hay cartas en este filtro. Prueba otro o cambia la búsqueda.</p>';
  }
  function renderSheet() {
    if (!sheet.open) return;
    const card=cardRow(); if (!card) { sheet.close(); return; }
    const d=design(card.id), max=available(card.id); copies=Math.min(Math.max(1,copies),Math.max(1,max));
    const canBuy=card.stock>0 && data.today.bought<data.limits.buy && Number(data.balance)>=card.price;
    sheet.innerHTML = `<header class="bolsa-head"><h2 id="bolsaCardTitle" tabindex="-1">${esc(d?.name || card.id)}</h2>${closeButton('data-bolsa-sheet-close')}</header><p data-bolsa-status class="bolsa-status" aria-live="polite" hidden></p><div class="bolsa-card-detail">${art(d)}<div><p>${esc(d?.edition || d?.rarity || 'Carta')}</p><strong>${money(card.price)}</strong><p>${change(delta(card.price,card.day_ago))}</p><p class="bolsa-muted">${owned(card.id)} en tu colección · ${Number(card.stock)||0} en el banco</p></div></div><section class="bolsa-trade"><h3>Vender repetidas</h3><p class="bolsa-muted">${owned(card.id)>1?`${owned(card.id)-1} repetidas. `:''}Siempre conservas una copia. El banco paga ${money(card.sell)} por copia (${Math.round(bankRate()*100)} %).</p><div class="bolsa-stepper"><button type="button" data-bolsa-step="-1" aria-label="Quitar una repetida" ${busy||copies<=1||!max?'disabled':''}>−</button><output aria-live="polite">${max?copies:0}</output><button type="button" data-bolsa-step="1" aria-label="Añadir una repetida" ${busy||copies>=max?'disabled':''}>+</button><span>Total ${money(max?saleTotal(card.price,copies):0)}</span></div><button type="button" class="bolsa-primary" data-bolsa-sell ${busy||!max?'disabled':''}>Vender ${max?copies:0} ${(max?copies:0)===1?'repetida':'repetidas'}</button>${!max?`<p class="bolsa-muted">${owned(card.id)<=1?'No tienes copias repetidas para vender.':'Has usado tu límite diario de ventas.'}</p>`:''}</section><section class="bolsa-trade"><h3>Comprar al banco</h3><p class="bolsa-muted">${card.stock>0?'Una copia vuelve a tu colección.':'No quedan copias en el banco.'}</p><button type="button" class="bolsa-primary" data-bolsa-buy ${busy||!canBuy?'disabled':''}>Comprar · ${money(card.price)}</button>${card.stock>0&&!canBuy?`<p class="bolsa-muted">${data.today.bought>=data.limits.buy?'Has usado tu límite diario de compras.':'No tienes suficientes monedas.'}</p>`:''}</section>${confirmation?`<section class="bolsa-confirm" aria-labelledby="bolsaConfirmTitle"><h3 id="bolsaConfirmTitle" tabindex="-1">¿${confirmation==='sell'?`Vender ${copies} ${copies===1?'repetida':'repetidas'} por ${money(saleTotal(card.price,copies))}`:`Comprar una copia por ${money(card.price)}`}?</h3><p>El precio se comprueba al confirmar.</p><div><button type="button" data-bolsa-cancel ${busy?'disabled':''}>Cancelar</button><button type="button" class="bolsa-primary" data-bolsa-confirm ${busy?'disabled':''}>${busy?'Procesando…':'Confirmar '+(confirmation==='sell'?'venta':'compra')}</button></div></section>`:''}`;
    for(const node of sheet.querySelectorAll('.bolsa-trade,.bolsa-card-detail,.bolsa-head'))node.inert=!!confirmation;
    status();
  }
  async function load() {
    const token=epoch, id=++request; loading=true; render();
    try { const result=await rpc('get_economy'); if(token===epoch&&id===request){data=result;lastLoad=Date.now();document.dispatchEvent(new CustomEvent('bb:economy-updated',{detail:data}));} }
    catch(e) { if(token===epoch&&id===request) { notice=e.message || 'No se pudo cargar la Bolsa.'; error=true; } }
    finally { if(token===epoch&&id===request) { loading=false; render(); renderSheet(); } }
  }
  async function trade() {
    const card=cardRow(), action=confirmation;
    if(busy||!card||!action) return;
    if(action==='sell' && (copies<1 || copies>available(card.id))) return;
    if(action==='buy' && (!card.stock||data.today.bought>=data.limits.buy||Number(data.balance)<card.price)) return;
    const token=epoch, count=copies; busy=true; notice=''; error=false; renderSheet();
    try {
      const result=await rpc(action==='sell'?'sell_card_to_bank':'buy_card_from_bank',action==='sell'?{target_card_id:card.id,sell_copies:count,expected_price:card.sell}:{target_card_id:card.id,expected_price:card.price});
      if(token!==epoch) return;
      inventory=inventory.filter(item=>item.card_id!==card.id).concat({card_id:card.id,quantity:owned(card.id)+(action==='sell'?-count:1)});
      data.balance=result.balance;if(phone)phone.back(); confirmation=''; notice=action==='sell'?'Venta completada.':'Compra completada.';
      globalThis.ClubCoins.set(dialog.querySelector('[data-bolsa-wallet]'),result.balance,{size:'wallet'});
      globalThis.ClubCoins.effect(action==='sell'?result.earned:-result.paid,sheet.querySelector('.bolsa-card-detail'));
      await config.refreshInventory?.();
      if(token!==epoch) return;
      globalThis.ClubCoinMissions?.activity?.({refreshWallet:true});
    } catch(e) { if(token!==epoch)return; notice=e.message || 'No se pudo completar la operación.'; error=true;if(phone)phone.back(); confirmation=''; }
    finally { if(token===epoch) { await load(); if(token===epoch) { busy=false; render(); renderSheet(); } } }
  }
  function open(opener,options={}) { phone=null;dialog=standalone;sheet=standaloneSheet; dialog._opener=opener || document.activeElement; notice=''; error=false; if(!dialog.open){period='week';dialog.showModal();} render(); dialog.querySelector('h2')?.focus({preventScroll:true}); void load(); if(options.news)dialog.querySelector('.bolsa-news')?.scrollIntoView?.({block:'start'}); }
  document.addEventListener('click',event=>{ const button=event.target.closest('[data-bolsa-open]'); if(button)open(button); });
  document.addEventListener('input',event=>{ if(!dialog.contains(event.target))return; if(event.target.matches('[data-bolsa-search]')){query=event.target.value;renderRows();} });
  document.addEventListener('click',event=>{ if(!dialog.contains(event.target))return;
    if(event.target.closest('[data-bolsa-close]'))dialog.close();
    const p=event.target.closest('[data-bolsa-period]'); if(p&&periods[p.dataset.bolsaPeriod]){animateChart=period!==p.dataset.bolsaPeriod;period=p.dataset.bolsaPeriod;render();dialog.querySelector(`[data-bolsa-period="${period}"]`)?.focus({preventScroll:true});}
    const f=event.target.closest('[data-bolsa-filter]'); if(f){filter=f.dataset.bolsaFilter;render();dialog.querySelector(`[data-bolsa-filter="${filter}"]`)?.focus({preventScroll:true});}
    if(event.target.closest('[data-bolsa-refresh]')){notice='';error=false;void load();}
    const c=event.target.closest('[data-bolsa-card]'); if(c){selected=c.dataset.bolsaCard;sheet._opener=c;copies=1;confirmation='';notice='';if(!sheet.open)sheet.showModal();renderSheet();sheet.querySelector('h2')?.focus({preventScroll:true});}
  });
  document.addEventListener('click',event=>{ if(!sheet.contains(event.target))return;
    const button=event.target.closest('button'); if(!button||button.disabled)return;
    if(button.matches('[data-bolsa-sheet-close]'))sheet.close();
    if(busy)return;
    if(button.matches('[data-bolsa-step]')){copies=Math.max(1,Math.min(available(selected),copies+Number(button.dataset.bolsaStep)));confirmation='';renderSheet();sheet.querySelector(`[data-bolsa-step="${button.dataset.bolsaStep}"]`)?.focus({preventScroll:true});}
    if(button.matches('[data-bolsa-sell],[data-bolsa-buy]')){confirmation=button.hasAttribute('data-bolsa-sell')?'sell':'buy';if(phone)phone.navigate('confirm');renderSheet();sheet.querySelector('#bolsaConfirmTitle')?.focus();}
    if(button.matches('[data-bolsa-cancel]')){confirmation='';if(phone)phone.back();renderSheet();sheet.querySelector('[data-bolsa-sell]')?.focus({preventScroll:true});}
    if(button.matches('[data-bolsa-confirm]'))void trade();
  });
  for(const root of [dialog,sheet])root.addEventListener('close',()=>{if(root._opener?.isConnected)root._opener.focus({preventScroll:true});});
  document.addEventListener('bb:chota-elections-updated',()=>render());
  document.addEventListener('bb:card-catalog-updated',()=>{render();renderSheet();});

  const embedded=document.createElement('div'), embeddedSheet=document.createElement('section');
  embedded.className='bolsa-dialog bolsa-embedded';embedded.open=true;
  embeddedSheet.className='bolsa-dialog bolsa-embedded bolsa-inline-sheet';
  embeddedSheet.showModal=()=>{embeddedSheet.open=true;phone?.navigate('card');};
  embeddedSheet.close=()=>{embeddedSheet.open=false;phone?.back();};
  function mount(host,options){
    if(!standalone.open)standalone.replaceChildren();if(!standaloneSheet.open)standaloneSheet.replaceChildren();
    phone=options;dialog=embedded;sheet=embeddedSheet;
    const route=options.route;sheet.open=route==='card'||route==='confirm';sheet.hidden=!sheet.open;
    if(route!=='confirm')confirmation='';
    embedded.hidden=sheet.open;host.append(embedded,embeddedSheet);render();renderSheet();
  }
  sheet.addEventListener('cancel',event=>{if(confirmation){event.preventDefault();confirmation='';renderSheet();}});
  document.addEventListener('keydown',event=>{if(event.key!=='Tab'||!confirmation||!sheet.contains(event.target))return;const controls=[...sheet.querySelectorAll('.bolsa-confirm button:not(:disabled)')];if(event.shiftKey&&document.activeElement===controls[0]){event.preventDefault();controls.at(-1)?.focus();}else if(!event.shiftKey&&document.activeElement===controls.at(-1)){event.preventDefault();controls[0]?.focus();}});
  function unmount(){if(!phone)return;phone=null;dialog=standalone;sheet=standaloneSheet;}
  async function ensure(){if(pendingLoad)return pendingLoad;if(!data||Date.now()-lastLoad>60000){const pending=load();pendingLoad=pending;try{await pending;}finally{if(pendingLoad===pending)pendingLoad=null;}}return data;}
  globalThis.EconomyMarket=Object.freeze({mount,unmount,ensure,snapshot:()=>data,initialize(options){config=options;},update(cards){inventory=cards||[];if(!busy){render();renderSheet();}},open,reset(){unmount();pendingLoad=null;lastLoad=0;period='week';epoch++;request++;inventory=[];data=null;document.dispatchEvent(new CustomEvent('bb:economy-reset'));busy=false;loading=false;query='';selected='';confirmation='';notice='';sheet.close();dialog.close();}});
})();
