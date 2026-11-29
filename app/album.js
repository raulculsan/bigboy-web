/* The catalog defines slots; only the server inventory fills them. */
(() => {
  const rarities = [{key:'common',label:'Común',capacity:[12,4,4]}, {key:'retro',label:'Retro',capacity:[8,6,6]}, {key:'special',label:'Especial',capacity:[6,7,7]}, {key:'epic',label:'Épica',capacity:[6,7,7]}, {key:'legendary',label:'Legendaria',capacity:[6,7,7]}, {key:'full_art',label:'Full Art',capacity:[10,5,5]}, {key:'vice_city',label:'Vice City',capacity:[10,5,5]}, {key:'halloween',label:'Halloween',capacity:[10,5,5]}, {key:'wip',label:'WIP',capacity:[10,5,5]}, {key:'meme',label:'Memes',capacity:[0,12,0]}];
  const kinds = [{key:'miembros',label:'Miembros'}, {key:'ubicaciones',label:'Ubicaciones'}, {key:'objetos',label:'Objetos'}];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rarityOf = item => ({common:'common',comun:'common',retro:'retro',special:'special',especial:'special',epic:'epic',epica:'epic',legendary:'legendary',legendaria:'legendary','full art':'full_art',full_art:'full_art','vice city':'vice_city',vice_city:'vice_city',halloween:'halloween',wip:'wip',meme:'meme'}[normalize(item.rarity || item.edition)] || 'common');
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15M5 8h4M5 11h4M15 8h4M15 11h4"/></svg>';
  let collections = [{id:'los-nuestros-01',name:'Los nuestros · Colección 01'}], selectedCollection = 'los-nuestros-01';
  let query = '', kindFilter = '', rarityFilter = '', ownershipFilter = '', allSlots = [], collectibleIds = null;
  let savedAt = 0, isolatedOffline = false, resultsMode = false, albumPage = 0;
  const hasFilters = () => !!(query || kindFilter || rarityFilter || ownershipFilter);
  const slotsPerPage = 9;
  let inventory = null, loading = false, failure = '', page = 0, slots = [], pages = [], refresh, navigate, opener, returnSection = 'sobres', renderedSlots = '';
  const dialog = document.createElement('section');
  dialog.id = 'album'; dialog.className = 'page-section card-album-page'; dialog.hidden = true; dialog.setAttribute('aria-labelledby','cardAlbumTitle');
  dialog.innerHTML = `<div class="card-album"><header class="card-album-header"><div><span class="eyebrow"><span data-album-collection-name>LOS NUESTROS · COLECCIÓN 01</span></span><div class="card-album-title-row"><h2 id="cardAlbumTitle" tabindex="-1">Mi álbum</h2><p id="cardAlbumSummary" class="card-album-summary"></p></div></div><button type="button" class="duplicate-cards-trigger" data-duplicates-open aria-label="Gestionar cartas repetidas" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h13v17H7zM4 7H2v15h13v-2"/></svg><span data-duplicates-count>0</span></button><button type="button" class="packs-back" data-album-close aria-label="Volver de álbum">←</button></header><div class="album-chota" data-mood="wave"><i class="album-chota-sprite" aria-hidden="true"></i><div class="album-chota-copy"><p class="album-chota-line"></p><div class="album-chota-meter"><span data-album-rarity-label></span><span class="album-chota-bar"><i data-album-rarity-bar></i></span></div></div></div><div id="cardAlbumStatus" role="status" aria-live="polite"><span data-album-status-message></span><button type="button" data-album-retry hidden>Reintentar</button></div><div class="card-album-tools"><label class="album-collection-select"><span>Colección</span><select data-album-collection aria-label="Colección"></select></label><label class="album-card-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" data-album-search placeholder="Buscar carta" aria-label="Buscar carta por nombre" autocomplete="off" enterkeyhint="search"></label><details class="album-filter-panel"><summary>Filtros<span data-album-filter-count></span></summary><div class="album-filter-fields"><label>Rareza<select data-album-filter="rarity"><option value="">Todas</option>${rarities.map(r => `<option value="${r.key}">${r.label}</option>`).join('')}</select></label><label>Tipo<select data-album-filter="kind"><option value="">Todos</option><option value="Miembro">Miembros</option><option value="Personaje">Personajes</option><option value="Ubicación">Ubicaciones</option><option value="Objeto">Objetos</option></select></label><label>Estado<select data-album-filter="ownership"><option value="">Todas las cartas</option><option value="missing">Me faltan</option><option value="owned">Conseguidas</option></select></label><button type="button" data-album-clear>Limpiar filtros</button></div></details></div><p class="album-search-count" data-album-search-count role="status" aria-live="polite" aria-atomic="true"></p><nav class="card-album-tabs" aria-label="Rarezas del álbum">${rarities.map(r => `<button type="button" data-album-rarity="${r.key}"><i aria-hidden="true"></i>${r.label}<small data-album-rarity-count></small></button>`).join('')}</nav><div class="card-album-page-viewport"><section id="cardAlbumLeaf" class="card-album-leaf" aria-labelledby="cardAlbumPageTitle"><h3 id="cardAlbumPageTitle"></h3><div id="cardAlbumSlots" class="card-album-slots"></div></section></div><nav class="card-album-page-controls" aria-label="Páginas del álbum"><div class="card-album-compass-heading"><span>PÁGINAS</span><span id="cardAlbumPageCount" class="card-album-page-count" role="status" aria-live="polite"></span></div><div class="card-album-compass"><span class="card-album-compass-needle" aria-hidden="true"></span><div id="cardAlbumPageCompass" class="card-album-compass-track" aria-label="Seleccionar página"></div></div></nav></div>`;
  const main = document.querySelector('main.app') || document.body.appendChild(Object.assign(document.createElement('main'),{className:'app'}));
  main.append(dialog);
  const isOpen = () => dialog.classList.contains('active') && !dialog.hidden;
  // One lookup per inventory: loading and balance updates reuse it on every render.
  let ownedSource, ownedCache = new Map();
  function ownedCards() {
    if (ownedSource !== inventory) {ownedSource = inventory; ownedCache = new Map((inventory || []).map(item => [item.card_id,Number(item.quantity)]));}
    return ownedCache;
  }
  // The cover shows real cards: owned ones in colour, missing ones as their shadow.
  const coverRarity = ['meme','wip','vice_city','full_art','halloween','legendary','epic','special','retro','common'];
  let coverKey = '';
  function renderCover() {
    // Same cards the album counts (main collection, obtainable ones), so the cover and the album agree.
    const holders = [...document.querySelectorAll('.bb2-album-card')], catalog = (globalThis.CardCollection?.catalog || []).filter(card => card.front && (card.collection || 'los-nuestros-01') === 'los-nuestros-01' && (!collectibleIds || collectibleIds.has(card.id)));
    if (!holders.length || !catalog.length) return;
    const owned = ownedCards(), rank = card => coverRarity.indexOf(rarityOf(card));
    const have = catalog.filter(card => owned.get(card.id) > 0).length;
    document.querySelectorAll('[data-album-progress-label]').forEach(node => {node.textContent = `${have} de ${catalog.length} cartas`;});
    document.querySelectorAll('[data-album-progress-bar]').forEach(node => {node.style.width = `${catalog.length ? Math.round(have / catalog.length * 100) : 0}%`;});
    const ranked = [...catalog].sort((a,b) => (owned.get(b.id) > 0) - (owned.get(a.id) > 0) || rank(a) - rank(b) || ((b.folder || 'miembros') === 'miembros') - ((a.folder || 'miembros') === 'miembros') || (a.id < b.id ? -1 : 1));
    const seen = new Set(), picks = [];
    for (const card of ranked) if (!seen.has(rarityOf(card)) && picks.length < holders.length) {seen.add(rarityOf(card)); picks.push(card);}
    for (const card of ranked) if (!picks.includes(card) && picks.length < holders.length) picks.push(card);
    // The most valuable card sits on top, in the middle of the fan.
    const fan = [picks[3],picks[1],picks[0],picks[2],picks[4]].filter(Boolean);
    const key = fan.map(card => `${card.id}:${owned.get(card.id) > 0}`).join();
    if (key === coverKey) return;
    coverKey = key;
    holders.forEach((holder,index) => {
      const card = fan[index]; if (!card) return;
      const src = globalThis.CardCollection.thumbnail(card), image = holder.querySelector('img') || holder.appendChild(Object.assign(new Image(),{alt:'',decoding:'async',loading:'lazy',width:948,height:1659,draggable:false}));
      if (image.getAttribute('src') !== src) image.src = src;
      holder.classList.toggle('is-missing',!(owned.get(card.id) > 0));
    });
  }
  function buildSlots() {
    const catalog = (globalThis.CardCollection?.catalog || []).filter(item => (item.collection || 'los-nuestros-01') === selectedCollection && (!collectibleIds || collectibleIds.has(item.id)));
    // Partition once: the former nested filters repeatedly normalized every
    // design for all 24 rarity/kind combinations on each album opening.
    const grouped = new Map();
    for (const design of catalog) {
      const key = `${rarityOf(design)}:${design.folder || 'miembros'}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(design);
    }
    allSlots = rarities.flatMap(rarity => kinds.flatMap((kind, index) => {
      const designs = (grouped.get(`${rarity.key}:${kind.key}`) || []).sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      return Array.from({length:Math.max(rarity.capacity[index], designs.length)}, (_, position) => ({rarity,kind,design:designs[position] || null}));
    })).map((slot,index) => ({...slot,number:index + 1,searchName:normalize(slot.design?.name || ''),searchKind:normalize(slot.design?.kind || '')}));
    applyFilters();
  }
  function applyFilters() {
    const owned = ownedCards();
    const filtering = hasFilters();
    if (filtering !== resultsMode) {
      if (filtering) {albumPage = page; page = 0;} else page = albumPage;
      resultsMode = filtering;
    }
    dialog.classList.toggle('has-search-results', resultsMode);
    const normalizedQuery = normalize(query), normalizedKind = normalize(kindFilter);
    slots = filtering ? allSlots.filter(slot => slot.design && (!query || slot.searchName.includes(normalizedQuery)) && (!kindFilter || slot.searchKind === normalizedKind) && (!rarityFilter || slot.rarity.key === rarityFilter) && (!ownershipFilter || (ownershipFilter === 'owned' ? owned.get(slot.design.id) > 0 : !(owned.get(slot.design.id) > 0)))) : allSlots;
    // Every rarity starts a fresh leaf, including when filters leave only a
    // few cards. Slot numbers and collection totals stay independent of pages.
    pages = [];
    for (const slot of slots) {
      let leaf = pages[pages.length - 1];
      if (!leaf || leaf.length === slotsPerPage || leaf[0].rarity.key !== slot.rarity.key) {
        leaf = [];
        pages.push(leaf);
      }
      leaf.push(slot);
    }
    if (filtering) {
      slots.sort((a,b) => rarities.indexOf(a.rarity) - rarities.indexOf(b.rarity) || a.design.name.localeCompare(b.design.name,'es',{sensitivity:'base'}) || a.design.id.localeCompare(b.design.id));
      pages = slots.length ? [slots] : [];
    }
    const selector = dialog.querySelector('[data-album-collection]');
    const options = collections.map(c => `<option value="${escape(c.id)}">${escape(c.name)}</option>`).join('');
    if (selector.innerHTML !== options) selector.innerHTML = options;
    selector.value = selectedCollection;
    selector.parentElement.hidden = collections.length < 2;
    dialog.querySelector('[data-album-collection-name]').textContent = collections.find(c => c.id === selectedCollection)?.name || 'Colección';
    const resultCount = slots.reduce((count,slot) => count + !!slot.design,0);
    dialog.querySelector('[data-album-search-count]').textContent = `${resultCount} ${resultCount === 1 ? 'carta' : 'cartas'}`;
    dialog.querySelector('[data-album-filter-count]').textContent = [kindFilter,rarityFilter,ownershipFilter].filter(Boolean).length || '';
  }
  function changeFilters() {stopTurn(); compassQueued = null; renderedSlots = ''; applyFilters(); render();}
  // Built pages keep their decoded images, so turning back never reloads them.
  const pageNodes = new Map();
  function pageNode(markup) {
    let node = pageNodes.get(markup);
    if (node) pageNodes.delete(markup);
    else {node = document.createElement('div'); node.className = 'card-album-page-grid'; node.innerHTML = markup;}
    pageNodes.set(markup,node);
    if (pageNodes.size > 5) pageNodes.delete(pageNodes.keys().next().value);
    return node;
  }
  function pageMarkup(index, owned, offline) {
    return (pages[index] || []).map(slot => {
      const quantity = slot.design && owned.get(slot.design.id), number = String(slot.number).padStart(3,'0');
      const mark = slot.design ? (!offline ? globalThis.CollectionSocial?.actions(slot.design.id,quantity > 0) : '') || '' : '';
      const finish = quantity > 0 ? globalThis.PackExtras?.bestFinish(slot.design.id) : null;
      const face = quantity > 0 ? `<button type="button" class="card-album-slot is-owned" data-album-card="${escape(slot.design.id)}"${finish ? ` data-finish="${escape(finish)}"` : ''} aria-label="Ver ${escape(slot.design.name)}, ${escape(slot.rarity.label)}, ${quantity} copias"><img data-card-original="${escape(slot.design.front)}" src="${escape(globalThis.CardCollection.thumbnail(slot.design))}" alt="${escape(slot.design.name)}" width="948" height="1659" loading="${resultsMode ? 'lazy' : 'eager'}" decoding="async">${quantity > 1 ? `<span class="card-album-copies">×${quantity}</span>` : ''}<strong>${escape(slot.design.name)}</strong></button>` : `<div class="card-album-slot is-empty" role="img" aria-label="Hueco ${number}, ${slot.rarity.label}, ${slot.kind.label}, ${slot.design ? 'carta por conseguir' : 'reservado para una nueva carta'}"><div class="card-album-silhouette"><span>${number}</span></div><strong>${slot.design ? escape(slot.design.name) : 'Próximamente'}</strong></div>`;
      return `<article class="card-album-cell">${face}${resultsMode ? `<small class="album-result-rarity">${escape(slot.rarity.label)}</small>` : ''}${mark}</article>`;
    }).join('') || '<p class="album-empty-results">Prueba otro nombre o limpia los filtros.</p>';
  }
  let warmGeneration = 0, warmTimer = 0;
  // Prepare both neighbours once the page is idle: the next turn then has its images ready.
  function warmNeighbors(owned, offline) {
    const generation = ++warmGeneration;
    clearTimeout(warmTimer);
    warmTimer = setTimeout(() => {
      if (generation !== warmGeneration || !isOpen() || document.hidden || turning) return;
      for (const index of [page + 1,page - 1]) {
        if (!pages[index]) continue;
        pageNode(pageMarkup(index,owned,offline)).querySelectorAll('img').forEach(image => {void image.decode?.().catch(() => {});});
      }
    },160);
  }
  let pageAnimations = [], pageGhost = null, pageMotionToken = 0, turning = false, pendingRender = false, pageOrderTimer = 0;
  const motionMedia = globalThis.ClubMotion?.media || window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducedMotion = () => motionMedia.matches;
  function stopTurn() {
    pageMotionToken++; clearTimeout(pageOrderTimer); pageOrderTimer = 0; pageAnimations.forEach(animation => animation.cancel()); pageAnimations = [];
    pageGhost?.remove(); pageGhost = null; turning = false;
    const viewport = dialog.querySelector('.card-album-page-viewport');
    viewport.classList.remove('is-turning'); viewport.style.removeProperty('height');
    const leaf = document.getElementById('cardAlbumLeaf');
    leaf.inert = false; leaf.removeAttribute('aria-hidden');
    dialog.querySelectorAll('[data-album-prev],[data-album-next],[data-album-rarity]').forEach(button => button.removeAttribute('aria-busy'));

  }
  function render(prepare = false) {
    if (!isOpen() && !prepare) return;
    if (turning) {pendingRender = true; return;}
    const owned = ownedCards();
    const totalPages = Math.max(1,pages.length);
    page = Math.min(page, Math.max(0,totalPages - 1));
    const visible = pages[page] || [], rarity = visible[0]?.rarity;
    const designs = allSlots.filter(slot => slot.design), collected = designs.filter(slot => owned.get(slot.design.id) > 0).length;
    const summary = document.getElementById('cardAlbumSummary');
    summary.textContent = `${inventory ? collected : '—'} / ${designs.length} cartas`;
    summary.setAttribute('aria-label',inventory ? `${collected} de ${designs.length} cartas conseguidas` : `Colección pendiente de sincronización. ${designs.length} cartas disponibles`);
    const status = document.getElementById('cardAlbumStatus');
    // Refreshing a populated album must not insert a new row and move the page.
    const offline = isolatedOffline || navigator.onLine === false;
    dialog.querySelector('[data-duplicates-open]').disabled = offline;
    const cachedLabel = savedAt ? `Última sincronización: ${new Date(savedAt).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}.` : '';
    const message = offline && inventory ? `${isolatedOffline ? 'Álbum guardado en este dispositivo' : 'Sin conexión'} · Solo lectura. ${cachedLabel}` : failure && inventory ? `${failure} ${cachedLabel}` : failure || (!inventory ? (offline ? 'Sin conexión. Conéctate para cargar tu álbum.' : loading ? 'Cargando tu colección…' : 'Consulta tu colección para ver tus cartas.') : '');
    status.querySelector('[data-album-status-message]').textContent = message;
    status.hidden = !message; status.classList.toggle('is-error',!!failure);
    const retry = status.querySelector('[data-album-retry]');
    retry.hidden = !failure && (loading || !!inventory || offline);
    retry.disabled = loading || offline; retry.textContent = loading ? 'Actualizando…' : 'Reintentar';
    dialog.setAttribute('aria-busy',String(loading));
    document.getElementById('cardAlbumPageTitle').textContent = visible.length ? resultsMode ? 'Resultados' : `${rarity?.label || ''} · ${[...new Set(visible.map(slot => slot.kind.label))].join(' / ')}` : query ? 'Ninguna carta con ese nombre' : 'No hay cartas con estos filtros';
    document.getElementById('cardAlbumLeaf').dataset.rarity = rarity?.key;
    if (rarity && dialog.dataset.rarity !== rarity.key) {
      dialog.dataset.rarity = rarity.key;
      // Keep the selected rarity in view when the page turns into another one.
      const tabs = dialog.querySelector('.card-album-tabs'), tab = tabs.querySelector(`[data-album-rarity="${rarity.key}"]`);
      if (tab && tabs.scrollWidth > tabs.clientWidth) tabs.scrollTo({left:tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2,behavior:reducedMotion() ? 'instant' : 'smooth'});
    }
    paintAlbumChota(rarity,owned);
    const markup = pageMarkup(page,owned,offline);
    // Keep decoded image elements across loading/balance updates and reopening.
    if (markup !== renderedSlots) {document.getElementById('cardAlbumSlots').replaceChildren(pageNode(markup)); renderedSlots = markup;}
    if (!resultsMode) warmNeighbors(owned,offline);
    document.getElementById('cardAlbumPageCount').textContent = `${page + 1} / ${totalPages}`;
    renderCompass(totalPages);
    const available = new Set(slots.map(slot => slot.rarity.key));
    dialog.querySelectorAll('[data-album-rarity]').forEach(button => {button.setAttribute('aria-pressed',String(button.dataset.albumRarity === rarity?.key)); button.disabled = !available.has(button.dataset.albumRarity);});
  }
  // El Chota comments on the rarity on screen; the tabs show how far each one goes.
  const rarityPlural = {common:'comunes',retro:'retro',special:'especiales',epic:'épicas',legendary:'legendarias',full_art:'Full Art',vice_city:'Vice City',halloween:'de Halloween',wip:'WIP',meme:'memes'};
  function paintAlbumChota(rarity, owned) {
    const tally = new Map(rarities.map(r => [r.key,{have:0,total:0}]));
    for (const slot of allSlots) if (slot.design) {const row = tally.get(slot.rarity.key); row.total++; if (owned.get(slot.design.id) > 0) row.have++;}
    dialog.querySelectorAll('[data-album-rarity]').forEach(button => {
      const row = tally.get(button.dataset.albumRarity), count = button.querySelector('[data-album-rarity-count]');
      const text = inventory && row?.total ? `${row.have}/${row.total}` : '';
      if (count.textContent !== text) count.textContent = text;
      button.toggleAttribute('data-complete',!!inventory && !!row?.total && row.have === row.total);
    });
    const node = dialog.querySelector('.album-chota'), row = rarity && tally.get(rarity.key);
    node.hidden = !inventory || !row?.total;
    if (node.hidden) return;
    const {have,total} = row, left = total - have, plural = rarityPlural[rarity.key] || rarity.label;
    const [mood,line] = have === total ? ['cheer',`¡Tienes todas las ${plural}! Qué máquina.`]
      : !have ? ['calm',`Aún no tienes ninguna ${rarity.label.toLowerCase()}. Ya caerá.`]
      : left <= 2 ? ['cheer',`¡Solo te ${left === 1 ? 'falta 1' : `faltan ${left}`}! Ya casi las tienes todas.`]
      : ['wave',`Te faltan ${left} ${plural}. ¡A por ellas!`];
    node.dataset.mood = mood;
    const text = node.querySelector('.album-chota-line');
    if (text.textContent !== line) text.textContent = line;
    node.querySelector('[data-album-rarity-label]').textContent = `${rarity.label} · ${have} de ${total}`;
    node.querySelector('[data-album-rarity-bar]').style.width = `${Math.round(have / total * 100)}%`;
  }
  const compass = document.getElementById('cardAlbumPageCompass');
  let compassTimer = 0, compassDragging = false, compassQueued = null, compassMouse = null, compassSuppressClick = 0;
  function centerCompass(index) {
    const tick = compass.children[index];
    if (tick && compass.clientWidth) compass.scrollLeft = tick.offsetLeft + tick.offsetWidth / 2 - compass.clientWidth / 2;
  }
  function renderCompass(totalPages) {
    if (compass.children.length !== totalPages) {
      compass.innerHTML = Array.from({length:totalPages}, (_, index) => `<button type="button" class="card-album-compass-tick" data-album-page="${index}" aria-label="Página ${index + 1}"><span>${String(index + 1).padStart(2,'0')}</span></button>`).join('');
    }
    [...compass.children].forEach((tick,index) => {
      tick.setAttribute('aria-current',index === page ? 'page' : 'false');
      tick.tabIndex = index === page ? 0 : -1;
    });
    if (!compassDragging && compassQueued === null) centerCompass(page);
  }
  async function selectCompass(index) {
    if (!isOpen()) return;
    if (turning) {
      compassQueued = index;
      pageAnimations.forEach(animation => { try { animation.playbackRate = 2; } catch {} });
      return;
    }
    await turn(index);
    if (compassQueued !== null && isOpen()) {
      const next = compassQueued; compassQueued = null;
      void selectCompass(next);
    }
  }
  function settleCompass() {
    clearTimeout(compassTimer);
    if (!isOpen() || compassDragging || !compass.clientWidth) return;
    const center = compass.scrollLeft + compass.clientWidth / 2;
    const nearest = [...compass.children].reduce((best,tick) => Math.abs(tick.offsetLeft + tick.offsetWidth / 2 - center) < Math.abs(best.offsetLeft + best.offsetWidth / 2 - center) ? tick : best,compass.firstElementChild);
    if (nearest) void selectCompass(Number(nearest.dataset.albumPage));
  }
  compass.addEventListener('scroll',() => {
    clearTimeout(compassTimer);
    compassTimer = setTimeout(settleCompass,160);
  },{passive:true});
  compass.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.button !== 0) return;
    clearTimeout(compassTimer); compassDragging = true;
    if (event.pointerType === 'mouse') compassMouse = {id:event.pointerId,x:event.clientX,left:compass.scrollLeft,moved:false};
  });
  compass.addEventListener('pointermove',event => {
    if (!compassMouse || compassMouse.id !== event.pointerId) return;
    const distance = event.clientX - compassMouse.x;
    if (Math.abs(distance) > 5) {
      compassMouse.moved = true; compass.classList.add('is-dragging');
      if (!compass.hasPointerCapture(event.pointerId)) compass.setPointerCapture(event.pointerId);
      compass.scrollLeft = compassMouse.left - distance;
      event.preventDefault();
    }
  });
  function releaseCompass(event) {
    if (compassMouse && compassMouse.id !== event.pointerId) return;
    if (compassMouse?.moved) compassSuppressClick = Date.now() + 350;
    compassMouse = null; compassDragging = false; compass.classList.remove('is-dragging');
    if (compass.hasPointerCapture(event.pointerId)) compass.releasePointerCapture(event.pointerId);
    clearTimeout(compassTimer); compassTimer = setTimeout(settleCompass,180);
  }
  compass.addEventListener('pointerup',releaseCompass);
  compass.addEventListener('pointercancel',releaseCompass);
  compass.addEventListener('lostpointercapture',event => {if (event.target === compass && compassDragging) releaseCompass(event);});
  compass.addEventListener('click',event => {
    const tick = event.target.closest('[data-album-page]');
    if (!tick) return;
    event.preventDefault(); event.stopPropagation();
    if (Date.now() < compassSuppressClick) return;
    clearTimeout(compassTimer); compassQueued = null;
    centerCompass(Number(tick.dataset.albumPage));
    void selectCompass(Number(tick.dataset.albumPage));
  });
  compass.addEventListener('keydown',event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const current = Number(event.target.closest('[data-album-page]')?.dataset.albumPage ?? page);
    const next = Math.max(0,Math.min(compass.children.length - 1,event.key === 'Home' ? 0 : event.key === 'End' ? compass.children.length - 1 : current + (event.key === 'ArrowRight' ? 1 : -1)));
    compassQueued = null; centerCompass(next); void selectCompass(next);
    compass.children[next]?.focus({preventScroll:true});
  });
  if (globalThis.ResizeObserver) new ResizeObserver(() => {if (isOpen() && !compassDragging && compassQueued === null) centerCompass(page);}).observe(compass);
  function copyLeaf(leaf, extraClass = '') {
    const copy = leaf.cloneNode(true);
    copy.removeAttribute('id'); copy.removeAttribute('aria-labelledby');
    copy.setAttribute('aria-hidden','true'); copy.inert = true;
    copy.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
    copy.classList.add('card-album-sheet-face');
    if (extraClass) copy.classList.add(extraClass);
    return copy;
  }
  function makeSheet(leaf, className, height) {
    const sheet = document.createElement('div'); sheet.className = `card-album-turn-sheet ${className}`;
    sheet.setAttribute('aria-hidden','true'); sheet.inert = true; sheet.style.height = `${height}px`; sheet.dataset.scrollTop = String(leaf.scrollTop);
    const face = copyLeaf(leaf); face.scrollTop = leaf.scrollTop;
    const back = document.createElement('div'); back.className = 'card-album-sheet-back';
    back.innerHTML = `<span>${icon}</span><small>${escape(collections.find(c => c.id === selectedCollection)?.name)}</small>`;
    const shade = document.createElement('div'); shade.className = 'card-album-fold-shade';
    sheet.append(face,back,shade); return sheet;
  }
  async function turn(destination) {
    const target = Math.max(0,Math.min(pages.length - 1,destination));
    if (turning) {if (isOpen()) compassQueued = target; return;}
    if (target === page || !isOpen()) return;
    stopTurn();
    const leaf = document.getElementById('cardAlbumLeaf'), forward = target > page;
    const viewport = dialog.querySelector('.card-album-page-viewport');
    const oldHeight = leaf.getBoundingClientRect().height;
    const outgoing = makeSheet(leaf,'is-outgoing',oldHeight);
    const animateTurn = !reducedMotion();
    // Conceal the stationary destination before updating it. Only the moving
    // paper faces are painted until the incoming sheet reaches its final pose.
    if (animateTurn) {viewport.classList.add('is-turning'); leaf.inert = true; leaf.setAttribute('aria-hidden','true');}
    page = target; render(); leaf.scrollTop = 0;
    if (!animateTurn) return;
    const newHeight = leaf.getBoundingClientRect().height;
    const incoming = makeSheet(leaf,'is-incoming',newHeight);
    const layer = document.createElement('div'); layer.className = 'card-album-turn-layer';
    layer.setAttribute('aria-hidden','true'); layer.inert = true;
    layer.append(outgoing,incoming); viewport.append(layer);
    // A detached clone cannot retain scrollTop until it has layout. Restore the
    // position after mounting, so a scrolled page does not jump during its turn.
    outgoing.querySelector('.card-album-sheet-face').scrollTop = Number(outgoing.dataset.scrollTop);
    incoming.querySelector('.card-album-sheet-face').scrollTop = 0;
    pageGhost = layer; turning = true;
    viewport.style.height = `${Math.max(oldHeight,newHeight)}px`;
    viewport.classList.add('is-turning');
    const token = pageMotionToken;
    dialog.querySelectorAll('[data-album-prev],[data-album-next],[data-album-rarity]').forEach(button => button.setAttribute('aria-busy','true'));
    // A right-hand page leaves the left spine; reversing returns it from that spine.
    const origin = forward ? 'left center' : 'right center', sign = forward ? -1 : 1;
    outgoing.style.transformOrigin = incoming.style.transformOrigin = origin;
    // Begin the turn on this input frame. The incoming sheet stays transparent
    // for the first quarter of the turn, allowing its thumbnails to decode
    // without holding the entire gesture behind a network/image timeout.
    try {
    for (const image of incoming.querySelectorAll('img')) void image.decode?.().catch(() => {});
    // Both leaves share one continuous timeline. The departing paper keeps
    // moving and becomes transparent before it can linger beside the spine.
    incoming.style.zIndex = '4';
    const options = {duration:globalThis.CollectionMotion?.timings?.page || 480,easing:'cubic-bezier(.4,0,.2,1)',fill:'both'};
    pageAnimations = [
      outgoing.animate([
        {transform:'rotateY(0deg)',opacity:1,offset:0},
        {transform:`rotateY(${sign * 42}deg)`,opacity:1,offset:.38},
        {transform:`rotateY(${sign * 82}deg)`,opacity:.75,offset:.68},
        {transform:`rotateY(${sign * 94}deg)`,opacity:0,offset:.88},
        {transform:`rotateY(${sign * 102}deg)`,opacity:0,offset:1}
      ],options),
      incoming.animate([
        {transform:`rotateY(${-sign * 96}deg)`,opacity:0,offset:0},
        {transform:`rotateY(${-sign * 96}deg)`,opacity:0,offset:.25},
        {transform:`rotateY(${-sign * 78}deg)`,opacity:1,offset:.45},
        {transform:'rotateY(0deg)',opacity:1,offset:1}
      ],options),
      outgoing.querySelector('.card-album-fold-shade').animate([{opacity:0},{opacity:.55,offset:.68},{opacity:0}],options),
      incoming.querySelector('.card-album-fold-shade').animate([{opacity:.55},{opacity:0}],options)
    ];
    await Promise.all(pageAnimations.map(animation => animation.finished.catch(() => {})));
    clearTimeout(pageOrderTimer); pageOrderTimer = 0;
    if (token !== pageMotionToken) return;
    // Reveal the identical stationary leaf in the same frame as removing its
    // moving copy, so there is neither a duplicated page nor a blank hand-off.
    viewport.classList.remove('is-turning'); leaf.inert = false; leaf.removeAttribute('aria-hidden');
    // Release the reserved page height once. Animating height here repeatedly
    // relaid out the entire route after every turn on phones.
    layer.remove(); pageGhost = null;
    pageAnimations.forEach(animation => animation.cancel()); pageAnimations = [];
    stopTurn(); if (pendingRender) {pendingRender = false; render();}
    } finally {
      // A canceled, interrupted, or unsupported animation must never leave
      // the real page hidden. An older turn cannot clean up a newer turn.
      if (token === pageMotionToken && turning) {stopTurn(); if (pendingRender) {pendingRender=false; render();}}
      if (!turning && compassQueued !== null && isOpen()) {const next=compassQueued; compassQueued=null; queueMicrotask(() => {void selectCompass(next);});}
    }
  }
  motionMedia.addEventListener('change',event => {if (event.matches) {stopTurn(); if (pendingRender) {pendingRender = false; render();}}});
  function fallbackNavigate(sectionId) {
    document.querySelectorAll('.page-section').forEach(section => {
      section.classList.toggle('active',section.id === sectionId); section.inert = section.id !== sectionId;
    });
    didNavigate(sectionId);
    history.replaceState(null,'',`#${sectionId}`);
  }
  function closeOffline() {
    if(!isolatedOffline)return;
    stopTurn();isolatedOffline=false;dialog.hidden=true;dialog.classList.remove('active');dialog.inert=true;
    main.append(dialog);document.body.classList.remove('offline-album-mode','album-page-open');
    const login=document.getElementById('loginScreen');if(login){login.inert=false;login.classList.remove('login-hidden');}
    inventory=null;savedAt=0;renderedSlots='';
    opener?.focus({preventScroll:true});
  }
  function openOffline(snapshot, trigger) {
    if(!snapshot || !Array.isArray(snapshot.cards) || document.body.classList.contains('authenticated'))return;
    isolatedOffline=true;inventory=snapshot.cards;savedAt=snapshot.savedAt;loading=false;failure='';opener=trigger;
    const login=document.getElementById('loginScreen');if(login){login.inert=true;login.classList.add('login-hidden');}
    document.documentElement.classList.remove('auth-session-hint');
    document.body.append(dialog);document.body.classList.add('offline-album-mode','album-page-open');
    dialog.hidden=false;dialog.inert=false;dialog.classList.add('active');buildSlots();render(true);
    document.getElementById('cardAlbumTitle').focus({preventScroll:true});
  }
  function open(trigger) {
    if (isOpen()) return;
    opener = trigger || document.activeElement;
    returnSection = document.querySelector('.page-section.active')?.id || 'sobres';
    (navigate || fallbackNavigate)('album');
  }
  function close() {
    if(isolatedOffline){closeOffline();return;}
    if (!isOpen()) return;
    (navigate || fallbackNavigate)(returnSection === 'album' ? 'sobres' : returnSection);
    if (opener?.isConnected) opener.focus({preventScroll:true});
  }
  function didNavigate(sectionId, previousSection) {
    if(isolatedOffline)return;
    const opening = sectionId === 'album';
    document.body.classList.toggle('album-page-open',opening);
    if (!opening) {clearTimeout(compassTimer); compassQueued=null; compassDragging=false; compassMouse=null; compass.classList.remove('is-dragging'); stopTurn(); pendingRender = false; touchStart = null; dialog.hidden = true; return;}
    if (previousSection && previousSection !== 'album') returnSection = previousSection;
    stopTurn(); buildSlots(); render(true); dialog.hidden = false;
    requestAnimationFrame(() => {if (isOpen()) centerCompass(page);});
    document.getElementById('cardAlbumTitle').focus({preventScroll:true});
    void refresh?.();
    void globalThis.CollectionSocial?.refresh();
  }
  document.addEventListener('collection-social-change',() => render());
  renderCover();
  document.addEventListener('click',event => {const trigger = event.target.closest('[data-card-album]'); if (trigger) open(trigger);});
  let viewerPosition = null;
  function rememberViewerPosition() {
    const nodes = new Set([dialog, document.getElementById('cardAlbumLeaf'), dialog.querySelector('.card-album-tabs')]);
    for (let parent = dialog.parentElement; parent; parent = parent.parentElement) nodes.add(parent);
    viewerPosition = {page, windowX:window.scrollX, windowY:window.scrollY, nodes:[...nodes].filter(Boolean).map(node => ({node,top:node.scrollTop,left:node.scrollLeft}))};
  }
  // Native dialog focus restoration may scroll an ancestor after the viewer's
  // close handler. Restore every album scroller after those handlers settle.
  document.addEventListener('close',event => {
    if (event.target.id !== 'collectionCardDialog' || !viewerPosition) return;
    const saved = viewerPosition; viewerPosition = null;
    const restore = () => {
      if (!isOpen() || page !== saved.page) return;
      saved.nodes.forEach(({node,top,left}) => {if (node.isConnected) node.scrollTo({top,left,behavior:'instant'});});
      window.scrollTo({top:saved.windowY,left:saved.windowX,behavior:'instant'});
    };
    queueMicrotask(restore); requestAnimationFrame(restore);
  },true);
  let suppressCardClickUntil = 0;
  dialog.addEventListener('click',event => {
    if (Date.now() < suppressCardClickUntil && event.target.closest('[data-album-card]')) {event.preventDefault(); return;}
    if (event.target.closest('[data-album-close]')) close();
    if (event.target.closest('[data-album-retry]')) void refresh?.();
    const tab = event.target.closest('[data-album-rarity]');
    if (tab && !tab.disabled) turn(pages.findIndex(leaf => leaf[0]?.rarity.key === tab.dataset.albumRarity));
    if (event.target.closest('[data-album-clear]')) {query = kindFilter = rarityFilter = ownershipFilter = ''; dialog.querySelector('[data-album-search]').value = ''; dialog.querySelectorAll('[data-album-filter]').forEach(input => input.value = ''); changeFilters();}
    const card = event.target.closest('[data-album-card]');
    if (card) {
      rememberViewerPosition();
      globalThis.CardCollection?.open(card.dataset.albumCard, card);
    }
  });

  // Filter after a short pause, not on every keystroke.
  let searchTimer = 0;
  dialog.addEventListener('input',event => {if (event.target.matches('[data-album-search]')) {query = event.target.value.trim(); clearTimeout(searchTimer); searchTimer = setTimeout(changeFilters,140);}});
  dialog.addEventListener('change',event => {const field = event.target; if (field.matches('[data-album-collection]')) {selectedCollection = field.value; buildSlots(); changeFilters();} if (field.matches('[data-album-filter]')) {if (field.dataset.albumFilter === 'rarity') rarityFilter = field.value; if (field.dataset.albumFilter === 'kind') kindFilter = field.value; if (field.dataset.albumFilter === 'ownership') ownershipFilter = field.value; changeFilters();}});
  dialog.addEventListener('keydown',event => {if (event.target.matches('[data-album-search]') && event.key === 'Enter') {event.preventDefault(); clearTimeout(searchTimer); changeFilters(); event.target.blur(); return;} if (event.target.matches('input,select,summary')) return; if (event.key === 'Escape') {event.preventDefault(); close(); return;} if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {event.preventDefault(); turn((compassQueued ?? page) + (event.key === 'ArrowRight' ? 1 : -1));}});
  let touchStart = null;
  const gestureViewport = dialog.querySelector('.card-album-page-viewport');
  gestureViewport.addEventListener('pointerdown',event => {
    if (!isOpen() || !event.isPrimary || event.button !== 0) return;
    touchStart = {id:event.pointerId,x:event.clientX,y:event.clientY,horizontal:false};
  });
  gestureViewport.addEventListener('pointermove',event => {
    if (!touchStart || touchStart.id !== event.pointerId) return;
    const dx = event.clientX-touchStart.x,dy = event.clientY-touchStart.y;
    if (Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.5) {
      touchStart.horizontal = true;
      if (!gestureViewport.hasPointerCapture(event.pointerId)) gestureViewport.setPointerCapture(event.pointerId);
      if (event.cancelable) event.preventDefault();
    }
  });
  gestureViewport.addEventListener('pointerup',event => {
    if (!touchStart || touchStart.id !== event.pointerId) return;
    const gesture = touchStart; touchStart = null;
    if (gestureViewport.hasPointerCapture(event.pointerId)) gestureViewport.releasePointerCapture(event.pointerId);
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    if (gesture.horizontal) suppressCardClickUntil=Date.now()+500;
    if (Math.abs(dx)>Math.min(70,gestureViewport.clientWidth*.2) && Math.abs(dx)>Math.abs(dy)*1.5) {
      suppressCardClickUntil=Date.now()+500; void turn((compassQueued ?? page)+(dx<0?1:-1));
    }
  });
  gestureViewport.addEventListener('pointercancel',() => {touchStart=null;});
  gestureViewport.addEventListener('lostpointercapture',event => {
    // The touched card can lose its implicit capture when horizontal tracking
    // transfers to the viewport. That bubbling child event is not cancellation.
    if (event.target === gestureViewport) touchStart=null;
  });
  gestureViewport.addEventListener('dragstart',event => event.preventDefault());
  window.addEventListener('hashchange',() => {
    const target = location.hash.slice(1);
    if (isOpen() && target !== 'album' && document.getElementById(target)?.classList.contains('page-section')) (navigate || fallbackNavigate)(target);
  });
  function catalogUpdated(detail) {if (detail?.collections?.length) collections=detail.collections; buildSlots(); renderedSlots=''; pageNodes.clear(); render(); renderCover();}
  document.addEventListener('bb:card-catalog-updated', event => catalogUpdated(event.detail));
  globalThis.CardAlbum = Object.freeze({icon,catalogUpdated,open,openCollection(id){if(collections.some(c=>c.id===id)){selectedCollection=id;page=0;buildSlots();renderedSlots='';}open();},openOffline,closeOffline,close,didNavigate,update(data) {if(isolatedOffline)return;if(Array.isArray(data.catalog)){const next=new Set(data.catalog.map(c=>c.card_id));if(!collectibleIds||next.size!==collectibleIds.size||[...next].some(id=>!collectibleIds.has(id))){collectibleIds=next;buildSlots();renderedSlots='';}}inventory=data.cards; savedAt=data.savedAt || 0; loading=!!data.loading; failure=data.failure || ''; applyFilters(); render(); renderCover();},configure(config) {refresh=config.refresh; navigate=config.navigate; if (config.collections?.some(c => c?.id && c?.name)) {collections = config.collections.filter(c => c?.id && c?.name); if (!collections.some(c => c.id === selectedCollection)) selectedCollection = collections[0]?.id || 'los-nuestros-01'; buildSlots(); render();} renderCover();},reset() {closeOffline();clearTimeout(warmTimer);clearTimeout(searchTimer);pageNodes.clear();coverKey='';clearTimeout(compassTimer); compassQueued=null; compassDragging=false; compassMouse=null; compass.classList.remove('is-dragging'); document.body.classList.remove('album-page-open'); stopTurn(); pendingRender=false; inventory=null; collectibleIds=null; savedAt=0; query=kindFilter=rarityFilter=ownershipFilter='';resultsMode=false;albumPage=0; dialog.querySelector('[data-album-search]').value=''; dialog.querySelectorAll('[data-album-filter]').forEach(input => input.value=''); page=0; renderedSlots=''; opener=null; viewerPosition=null; touchStart=null; dialog.hidden=true; dialog.classList.remove('active'); dialog.inert=true;}});
})();

/* Collection missions live with the room's other missions. Rewards remain server-owned. */
(() => {
 'use strict';let cfg,request=null,cache=null,owner=null,epoch=0;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const nodes=()=>[...document.querySelectorAll('[data-collection-seasons]')];
 async function refresh(force=false){
  const id=cfg?.session?.();if(!id||!nodes().length)return;
  if(id!==owner){epoch++;owner=id;cache=null;request=null;}
  const version=epoch;
  if(cache&&!force){nodes().forEach(node=>render(node,cache));return;}
  if(request)return request;
  const pending=Promise.resolve().then(async()=>{try{const {data,error}=await cfg.db.rpc('get_collection_seasons');if(error)throw error;if(version!==epoch||id!==cfg.session())return;cache=Array.isArray(data)?data:[];nodes().forEach(node=>render(node,cache));}catch{if(version!==epoch||id!==cfg.session())return;nodes().forEach(node=>{node.hidden=false;node.innerHTML='<p class="collection-season-unavailable" role="status">Las misiones de colección no están disponibles ahora.</p>';});}finally{if(request===pending)request=null;}});
  request=pending;return pending;
 }
 function render(node,rows){node.hidden=!rows.length;node.innerHTML=rows.map(s=>{const count=Math.min(Number(s.owned_cards)||0,Number(s.target_cards)||0),target=Number(s.target_cards)||1;return `<article class="collection-season"><div class="collection-season-top"><span>${s.active?'MISIÓN DE COLECCIÓN':'COLECCIÓN'}</span><small>${new Date(s.ends_at).toLocaleDateString('es-ES',{day:'numeric',month:'short',year:'numeric'})}</small></div><h3>${esc(s.title)}</h3><p>${esc(s.description)}</p><div class="collection-season-meter"><progress value="${count}" max="${target}" aria-label="Progreso de la misión de colección"></progress><strong>${count}/${target} cartas</strong></div><div class="collection-season-bottom"><span>${Number(s.reward_packs)||0} sobres de recompensa</span>${s.reward_claimed?'<strong>Completada</strong>':s.active&&count>=target?`<button type="button" data-season-claim="${esc(s.id)}">Recoger recompensa</button>`:'<span>Consigue cartas distintas para avanzar</span>'}</div></article>`;}).join('');
  node.querySelectorAll('[data-season-claim]').forEach(b=>b.addEventListener('click',async()=>{const id=cfg.session(),version=epoch;b.disabled=true;try{const {error}=await cfg.db.rpc('claim_collection_season_reward',{season_id:b.dataset.seasonClaim});if(error)throw error;if(version!==epoch||id!==cfg.session())return;await cfg.refreshPacks?.();cache=null;await refresh(true);}catch{if(version===epoch&&id===cfg.session()&&b.isConnected){b.disabled=false;b.textContent='Reintentar recompensa';}}}));
 }
 document.addEventListener('bb:card-catalog-updated',()=>{cache=null;});
 globalThis.ClubSeasons={initialize(options){cfg=options;},refresh,reset(){epoch++;cache=null;owner=null;request=null;nodes().forEach(node=>{node.innerHTML='';node.hidden=true;});}};
})();
