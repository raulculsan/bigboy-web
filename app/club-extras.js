/* Club extras: chat search, saved messages, all pinned messages of a chat,
   member statistics on profiles, the club ranking and pack events.
   Every query goes through server RPCs that check access; this file only
   draws what they return. */
(() => {
  'use strict';
  let config = null, sheet = null, sheetToken = 0, savedKeys = new Set(), event = null, eventTimer = 0, rankingState = {period: 'week', metric: 'activity'};
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
  const ICONS = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    bookmark: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z"/>',
    pin: '<path d="M12 17v5"/><path d="M9 10.8a2 2 0 0 1-1.1 1.8l-1.8.9A2 2 0 0 0 5 15.2v.8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.8a2 2 0 0 0-1.1-1.8l-1.8-.9a2 2 0 0 1-1.1-1.8V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'
  };
  const member = id => config?.getMember?.(id);
  const memberName = id => member(id)?.name || 'Miembro';
  const avatar = id => { const m = member(id); return m && config.avatar ? config.avatar(m) : `<span class="cx-initial">${escape(memberName(id).charAt(0))}</span>`; };
  const when = value => { const d = new Date(value); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('es-ES', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}); };
  const preview = row => row.body?.trim() || (row.attachment_type?.startsWith('image/gif') ? 'GIF' : row.attachment_type?.startsWith('image/') ? 'Foto' : row.attachment_type?.startsWith('audio/') ? 'Nota de voz' : row.attachment_type?.startsWith('video/') ? 'Vídeo' : 'Archivo');
  // Match on the plain text and escape each piece, so a search never cuts an HTML entity in two.
  const highlight = (text, query) => {
    const raw = String(text ?? ''), q = query?.trim();
    if (!q || q.length < 2) return escape(raw);
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let html = '', last = 0;
    for (const match of raw.matchAll(pattern)) {
      if (!match[0]) break;
      html += escape(raw.slice(last, match.index)) + `<mark>${escape(match[0])}</mark>`;
      last = match.index + match[0].length;
    }
    return html + escape(raw.slice(last));
  };
  const rpc = async (name, args) => {
    const {data, error} = await config.rpc(name, args);
    if (error) throw new Error(error.message || 'No se pudo completar.');
    return data;
  };

  let toastTimer = 0;
  function toast(text) {
    let node = document.getElementById('cxToast');
    if (!node) { node = document.createElement('div'); node.id = 'cxToast'; node.className = 'cx-toast'; node.setAttribute('role', 'status'); document.body.append(node); }
    node.textContent = text; node.classList.add('is-shown');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('is-shown'), 2200);
  }

  // ---- shared bottom sheet
  function openSheet(title, body, {onClose} = {}) {
    closeSheet();
    const token = ++sheetToken;
    sheet = document.createElement('dialog');
    sheet.className = 'cx-sheet';
    sheet.setAttribute('aria-label', title);
    sheet.innerHTML = `<div class="cx-sheet-panel" tabindex="-1" autofocus><span class="cx-grabber" aria-hidden="true"></span><header class="cx-sheet-head"><h2>${escape(title)}</h2><button type="button" class="cx-close" data-cx-close aria-label="Cerrar">${icon(ICONS.close)}</button></header><div class="cx-sheet-body">${body}</div></div>`;
    document.body.append(sheet);
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-cx-close]')) closeSheet(); });
    sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
    sheet.addEventListener('close', () => { onClose?.(); if (sheet && !sheet.open) { sheet.remove(); sheet = null; } }, {once: true});
    sheet.showModal();
    return {node: sheet, token, alive: () => token === sheetToken && sheet?.open};
  }
  function closeSheet() { if (sheet?.open) sheet.close(); sheet?.remove(); sheet = null; sheetToken++; }
  const status = (node, text) => { const box = node.querySelector('[data-cx-status]'); if (box) box.textContent = text; };

  // ---- jump to a message in the open conversation
  function jumpTo(kind, id) {
    const bubble = document.querySelector(`[data-message-bubble][data-message-kind="${kind}"][data-message-id="${CSS.escape(String(id))}"]`);
    if (!bubble) return false;
    closeSheet();
    bubble.scrollIntoView({block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    bubble.classList.remove('cx-flash'); void bubble.offsetWidth; bubble.classList.add('cx-flash');
    setTimeout(() => bubble.classList.remove('cx-flash'), 1600);
    return true;
  }
  // Paint a sheet with the bubble colours of the chat it belongs to.
  const THEME_VARS = ['--chat-incoming', '--chat-outgoing', '--chat-text', '--chat-muted', '--chat-accent'];
  function wearChatTheme(node, kind) {
    const source = document.getElementById(kind === 'private' ? 'privateMessages' : 'messages');
    if (!source) return;
    const style = getComputedStyle(source), panel = node.querySelector('.cx-sheet-panel') || node;
    let any = false;
    THEME_VARS.forEach(name => { const value = style.getPropertyValue(name).trim(); if (value) { panel.style.setProperty(name, value); any = true; } });
    if (any) panel.classList.add('cx-chat-themed');
  }
  function resultRow(kind, row, query = '', extra = '') {
    const mine = row.author && row.author === config.session?.();
    return `<button type="button" class="cx-result${mine ? ' is-mine' : ''}" data-cx-jump="${escape(row.message_id ?? row.id)}" data-cx-kind="${escape(kind)}"><span class="cx-avatar">${avatar(row.author)}</span><span class="cx-result-text"><span class="cx-result-meta"><strong>${escape(memberName(row.author))}</strong><small>${escape(when(row.created_at))}</small></span><span class="cx-result-body">${highlight(preview(row), query)}</span></span>${extra}</button>`;
  }
  function wireJumps(node) {
    node.addEventListener('click', e => {
      const row = e.target.closest('[data-cx-jump]');
      if (!row || e.target.closest('[data-cx-unpin]')) return;
      if (!jumpTo(row.dataset.cxKind, row.dataset.cxJump)) { row.classList.add('is-expanded'); status(node, 'Es un mensaje antiguo: lo tienes arriba completo. Sube en el chat para verlo en su sitio.'); }
    });
  }

  // ---- chat search
  const HINT = 'Escribe al menos dos letras, o elige una persona o un día.';
  const madridToday = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid'}).format(new Date());
  function openSearch(kind) {
    const key = config.keyFor(kind);
    if (!key) return;
    const people = config.participants?.(kind) || [];
    const {node, alive} = openSheet('Buscar en el chat', `<label class="cx-search">${icon(ICONS.search)}<input type="search" data-cx-query aria-label="Buscar mensajes" placeholder="Buscar mensajes…" enterkeyhint="search" autocomplete="off"></label><div class="cx-search-filters"><div class="cx-chips cx-date-row"><label class="cx-date-chip">${icon(ICONS.calendar)}<span data-cx-day-label>Cualquier fecha</span><input type="date" data-cx-day max="${madridToday()}" aria-label="Buscar en un día"></label><button type="button" class="cx-date-clear" data-cx-day-clear hidden aria-label="Quitar fecha">${icon(ICONS.close)}</button></div>${people.length > 1 ? `<div class="cx-chips" role="group" aria-label="Filtrar por persona"><button type="button" data-cx-author="" aria-pressed="true">Todos</button>${people.map(id => `<button type="button" data-cx-author="${escape(id)}" aria-pressed="false"><span class="cx-avatar" aria-hidden="true">${avatar(id)}</span>${escape(memberName(id).split(' ')[0])}</button>`).join('')}</div>` : ''}</div><p class="cx-status" data-cx-status role="status" aria-live="polite">${HINT}</p><div class="cx-list" data-cx-results></div>`);
    wearChatTheme(node, kind);
    let author = '', day = '', timer = 0, generation = 0;
    const input = node.querySelector('[data-cx-query]');
    const dayInput = node.querySelector('[data-cx-day]'), dayLabel = node.querySelector('[data-cx-day-label]'), dayClear = node.querySelector('[data-cx-day-clear]');
    const setDay = value => {
      day = value || '';
      dayInput.value = day;
      dayLabel.textContent = day ? new Date(`${day}T12:00:00`).toLocaleDateString('es-ES', {weekday: 'short', day: 'numeric', month: 'short', year: day.slice(0, 4) === madridToday().slice(0, 4) ? undefined : 'numeric'}) : 'Cualquier fecha';
      dayInput.closest('.cx-date-chip').toggleAttribute('data-active', Boolean(day));
      dayClear.hidden = !day;
      run();
    };
    dayInput.addEventListener('change', () => setDay(dayInput.value));
    dayClear.addEventListener('click', () => setDay(''));
    const run = async () => {
      const query = input.value.trim(), token = ++generation;
      const box = node.querySelector('[data-cx-results]');
      if (query.length < 2 && !author && !day) { box.innerHTML = ''; status(node, HINT); return; }
      status(node, 'Buscando…');
      try {
        const rows = await rpc('search_chat_messages', {p_key: key, p_query: query, p_author: author || null, p_limit: 60, p_day: day || null});
        if (token !== generation || !alive()) return;
        box.innerHTML = (rows || []).map(row => resultRow(kind, row, query)).join('');
        status(node, rows?.length ? `${rows.length === 60 ? 'Más de 60' : rows.length} ${rows.length === 1 ? 'mensaje' : 'mensajes'}` : day && query.length < 2 && !author ? 'Ese día no hubo mensajes.' : 'No hay mensajes que coincidan.');
      } catch (error) { if (token === generation) status(node, error.message); }
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 280); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); run(); input.blur(); } });
    node.addEventListener('click', e => {
      const chip = e.target.closest('[data-cx-author]');
      if (!chip) return;
      author = chip.dataset.cxAuthor;
      node.querySelectorAll('[data-cx-author]').forEach(b => b.setAttribute('aria-pressed', String(b === chip)));
      run();
    });
    wireJumps(node);
    requestAnimationFrame(() => input.focus({preventScroll: true}));
  }

  // ---- saved messages
  async function refreshSaved() {
    try { savedKeys = new Set((await rpc('list_saved_messages')).map(row => `${row.chat_key}|${row.message_id}`)); } catch { /* keep previous */ }
  }
  const isSaved = (kind, id) => savedKeys.has(`${config.keyFor(kind)}|${id}`);
  async function toggleSaved(kind, id) {
    const key = config.keyFor(kind);
    if (!key) return;
    try {
      const saved = await rpc('toggle_saved_message', {p_key: key, p_message: Number(id)});
      if (saved) savedKeys.add(`${key}|${id}`); else savedKeys.delete(`${key}|${id}`);
      toast(saved ? 'Mensaje guardado' : 'Quitado de guardados');
    } catch (error) { toast(error.message); }
  }
  async function openSaved() {
    const {node, alive} = openSheet('Mensajes guardados', `<p class="cx-sheet-intro">Lo que merece quedarse.</p><p class="cx-status" data-cx-status role="status" aria-live="polite">Cargando…</p><div class="cx-list" data-cx-results></div>`);
    try {
      const rows = await rpc('list_saved_messages');
      if (!alive()) return;
      savedKeys = new Set(rows.map(row => `${row.chat_key}|${row.message_id}`));
      node.querySelector('[data-cx-results]').innerHTML = rows.map(row => {
        const kind = row.chat_key.startsWith('group:') ? 'group' : 'private';
        const where = kind === 'group' ? `#${config.channelName?.(row.chat_key.slice(6)) || 'grupo'}` : `Chat con ${memberName(config.peerOf?.(row.chat_key))}`;
        return `<div class="cx-saved"><small class="cx-where">${escape(where)}</small>${resultRow(kind, row, '', `<span class="cx-unsave" data-cx-unsave="${escape(row.chat_key)}|${escape(row.message_id)}" role="button" tabindex="0" aria-label="Quitar de guardados">${icon(ICONS.bookmark)}</span>`)}</div>`;
      }).join('');
      status(node, rows.length ? '' : 'Aún no has guardado mensajes. Mantén pulsado uno y toca «Guardar».');
    } catch (error) { status(node, error.message); }
    node.addEventListener('click', async e => {
      const button = e.target.closest('[data-cx-unsave]');
      if (!button) return;
      e.stopPropagation();
      const [key, id] = [button.dataset.cxUnsave.slice(0, button.dataset.cxUnsave.lastIndexOf('|')), button.dataset.cxUnsave.split('|').pop()];
      try { await rpc('toggle_saved_message', {p_key: key, p_message: Number(id)}); savedKeys.delete(`${key}|${id}`); button.closest('.cx-saved')?.remove(); } catch (error) { status(node, error.message); }
    });
    wireJumps(node);
  }

  // ---- all pins of a chat
  async function openPins(kind) {
    const key = config.keyFor(kind);
    if (!key) return;
    const pinsSheet = openSheet('Mensajes fijados', `<p class="cx-sheet-intro">A mano para todo el chat.</p><p class="cx-status" data-cx-status role="status" aria-live="polite">Cargando…</p><div class="cx-list" data-cx-results></div>`);
    const {node, alive} = pinsSheet;
    wearChatTheme(node, kind);
    const load = async () => {
      try {
        const rows = await rpc('list_chat_pins', {p_key: key});
        if (!alive()) return;
        node.querySelector('[data-cx-results]').innerHTML = rows.map(row => resultRow(kind, row, '', config.canPin?.(kind) ? `<span class="cx-unsave" data-cx-unpin="${escape(row.message_id)}" role="button" tabindex="0" aria-label="Quitar fijado">${icon(ICONS.pin)}</span>` : '')).join('');
        status(node, rows.length ? `${rows.length} ${rows.length === 1 ? 'mensaje fijado' : 'mensajes fijados'}` : 'No hay mensajes fijados.');
      } catch (error) { status(node, error.message); }
    };
    node.addEventListener('click', async e => {
      const button = e.target.closest('[data-cx-unpin]');
      if (!button) return;
      e.stopPropagation();
      try { await rpc('unpin_chat_message', {p_key: key, p_message: Number(button.dataset.cxUnpin)}); config.pinsChanged?.(); await load(); } catch (error) { status(node, error.message); }
    });
    wireJumps(node);
    await load();
  }

  // ---- conversation header buttons
  function syncHeader(kind) {
    const header = document.querySelector(kind === 'private' ? '#privateChatHeader' : '.group-conversation .chat-header');
    if (!header) return;
    let button = header.querySelector('[data-cx-search]');
    if (!config.keyFor(kind)) { button?.remove(); return; }
    if (!button) {
      button = document.createElement('button');
      button.type = 'button'; button.className = 'chat-theme-button cx-header-search'; button.dataset.cxSearch = kind;
      button.setAttribute('aria-label', 'Buscar en el chat'); button.innerHTML = icon(ICONS.search);
      const theme = header.querySelector('[data-chat-themes]');
      (theme?.parentElement || header).insertBefore(button, theme || null);
    }
  }

  // ---- profile statistics
  function recentActivity(days) {
    if (!Array.isArray(days) || !days.length) return '';
    const totals = days.map(d => Number(d.messages || 0) + Number(d.packs || 0));
    const max = Math.max(1, ...totals);
    const messages = days.reduce((n, d) => n + Number(d.messages || 0), 0), packs = days.reduce((n, d) => n + Number(d.packs || 0), 0);
    const label = d => new Date(`${d.day}T12:00:00`).toLocaleDateString('es-ES', {weekday: 'short', day: 'numeric'});
    const bars = days.map((d, i) => `<span class="cx-bar${totals[i] ? '' : ' is-empty'}" style="--h:${Math.max(totals[i] ? 12 : 4, Math.round(totals[i] / max * 100))}%" title="${escape(label(d))}: ${escape(d.messages)} mensajes, ${escape(d.packs)} sobres"></span>`).join('');
    return `<details class="cx-recent"><summary>Actividad reciente<span>Últimos 14 días</span></summary><div class="cx-recent-detail"><p class="cx-progress-label">${messages.toLocaleString('es-ES')} ${messages === 1 ? 'mensaje' : 'mensajes'} · ${packs} ${packs === 1 ? 'sobre' : 'sobres'}</p><span class="cx-bars" role="img" aria-label="Actividad de los últimos 14 días">${bars}</span><span class="cx-bars-axis" aria-hidden="true"><span>${escape(label(days[0]))}</span><span>Hoy</span></span></div></details>`;
  }
  async function mountProfileStats(container, userId) {
    if (!container || !userId) return;
    let box = container.querySelector('.cx-stats');
    if (!box) { box = document.createElement('section'); box.className = 'cx-stats'; box.setAttribute('aria-label', 'Estadísticas'); const anchor = container.querySelector('.club-profile'); if (anchor) anchor.after(box); else container.prepend(box); }
    box.innerHTML = '<div class="cx-stats-grid">' + Array.from({length: 4}, () => '<span class="cx-stat is-loading"></span>').join('') + '</div>';
    try {
      const s = await rpc('member_profile_stats', {p_user: userId});
      if (!box.isConnected || !s) { box.remove(); return; }
      const since = s.member_since ? new Date(s.member_since).toLocaleDateString('es-ES', {month: 'long', year: 'numeric'}) : '';
      const progress = s.catalog_size ? Math.round(s.cards_unique / s.catalog_size * 100) : 0;
      const stat = (value, label, wide = '') => `<div class="cx-stat ${wide}"><strong>${escape(value)}</strong><span>${escape(label)}</span></div>`;
      box.innerHTML = `<h3 class="cx-stats-title">En el club${since ? ` <small>Desde ${escape(since)}</small>` : ''}</h3><div class="cx-stats-grid">
        ${stat(Number(s.messages).toLocaleString('es-ES'), 'Mensajes')}${stat(s.packs_opened, 'Sobres')}
        ${stat(s.achievements, 'Logros')}${stat(s.streak, 'Días de racha')}</div>
        <div class="cx-album"><span class="cx-progress-label"><span class="cx-album-label"><span class="cx-album-cards" aria-hidden="true"><i></i><i></i><i></i></span>Álbum <small>${escape(s.cards_unique)} de ${escape(s.catalog_size)} cartas</small></span><strong>${progress} %</strong></span><span class="cx-progress" style="--p:${progress}%"><i></i></span></div>${recentActivity(s.recent)}`;
    } catch { box.remove(); }
  }

  // ---- club ranking
  const METRICS = {activity: 'Actividad', cards: 'Cartas nuevas', coins: 'Monedas'};
  const UNITS = {activity: ['mensaje', 'mensajes'], cards: ['carta', 'cartas'], coins: ['moneda', 'monedas']};
  async function rankingRows(period, metric) { return rpc('club_ranking', {p_period: period, p_metric: metric}); }
  async function mountHomeRanking() {
    const anchor = document.querySelector('#inicio .club-search');
    if (!anchor || !config.session?.()) return;
    let card = document.getElementById('cxHomeRanking');
    if (!card) { card = document.createElement('button'); card.type = 'button'; card.id = 'cxHomeRanking'; card.className = 'cx-home-ranking'; card.dataset.cxRanking = ''; anchor.after(card); }
    try {
      const rows = (await rankingRows('week', 'activity')).slice(0, 3);
      card.innerHTML = `<span class="cx-home-ranking-text"><strong>Ranking de la semana</strong><small>${rows.length ? 'Los que más dan que hablar' : 'La semana está por estrenar'}</small></span><span class="cx-home-ranking-podium"><span class="cx-home-avatars" aria-hidden="true">${rows.length ? rows.map(r => `<span class="cx-avatar cx-medal-ring">${avatar(r.user_id)}</span>`).join('') : `<span class="cx-home-ranking-icon">${icon(ICONS.trophy)}</span>`}</span><span>Ver el podio</span></span><svg class="cx-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>`;
    } catch { card.remove(); }
  }
  async function openRanking() {
    const {node, alive} = openSheet('Ranking del club', `<div class="cx-chips cx-periods" role="group" aria-label="Periodo"><button type="button" data-cx-period="week">Esta semana</button><button type="button" data-cx-period="month">Este mes</button></div><div class="cx-chips" role="group" aria-label="Categoría">${Object.entries(METRICS).map(([k, v]) => `<button type="button" data-cx-metric="${k}">${v}</button>`).join('')}</div><p class="cx-prize-note" data-cx-prizes></p><p class="cx-status" data-cx-status role="status" aria-live="polite"></p><ol class="cx-ranking" data-cx-results></ol>`);
    const draw = async () => {
      const {period, metric} = rankingState;
      node.querySelectorAll('[data-cx-period]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cxPeriod === period)));
      node.querySelectorAll('[data-cx-metric]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cxMetric === metric)));
      node.querySelector('[data-cx-prizes]').innerHTML = metric === 'coins' ? 'Las monedas no tienen premio: es solo para presumir.' : `Premio al cerrar ${period === 'week' ? `la semana: ${globalThis.ClubCoins.render(150,{label:''})}, ${globalThis.ClubCoins.render(100,{label:''})} y ${globalThis.ClubCoins.render(50,{label:''})}` : `el mes: ${globalThis.ClubCoins.render(500,{label:''})}, ${globalThis.ClubCoins.render(300,{label:''})} y ${globalThis.ClubCoins.render(150,{label:''})}`} monedas para el podio.`;
      status(node, 'Cargando…');
      try {
        const rows = await rankingRows(period, metric);
        if (!alive()) return;
        const me = config.session?.();
        const [one, many] = UNITS[metric];
        node.querySelector('[data-cx-results]').innerHTML = rows.map(r => `<li class="cx-rank-row${r.user_id === me ? ' is-me' : ''}" style="--i:${Math.min(r.rank, 12)}"><span class="cx-rank-place">${r.rank}</span><span class="cx-avatar">${avatar(r.user_id)}</span><span class="cx-rank-name">${escape(memberName(r.user_id))}${r.user_id === me ? ' <small>(tú)</small>' : ''}</span><span class="cx-rank-score">${metric==='coins'?globalThis.ClubCoins.render(r.score,{label:Number(r.score)===1?one:many}):`${Number(r.score).toLocaleString('es-ES')} <small>${Number(r.score) === 1 ? one : many}</small>`}</span></li>`).join('');
        status(node, rows.length ? '' : 'Todavía no hay nadie en este ranking.');
      } catch (error) { status(node, error.message); }
    };
    node.addEventListener('click', e => {
      const period = e.target.closest('[data-cx-period]'), metric = e.target.closest('[data-cx-metric]');
      if (period) rankingState.period = period.dataset.cxPeriod;
      if (metric) rankingState.metric = metric.dataset.cxMetric;
      if (period || metric) draw();
    });
    await draw();
  }

  // ---- pack event banner
  const countdown = ms => { const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), min = m % 60; return d ? `${d} d ${h} h` : h ? `${h} h ${min} min` : `${min} min`; };
  function drawEvent() {
    clearTimeout(eventTimer);
    const page = document.getElementById('sobres');
    let banner = document.getElementById('cxPackEvent');
    const now = Date.now(), starts = Date.parse(event?.starts_at), ends = Date.parse(event?.ends_at);
    if (!page || !event || !(ends > now)) { banner?.remove(); return; }
    if (!banner) { banner = document.createElement('div'); banner.id = 'cxPackEvent'; banner.className = 'cx-pack-event'; banner.setAttribute('role', 'status'); page.prepend(banner); }
    const live = starts <= now;
    banner.classList.toggle('is-live', live);
    banner.innerHTML = `<span class="cx-pack-event-icon" aria-hidden="true">×2</span><span class="cx-event-copy"><img class="cx-event-chota" src="icons/mascot/chota-v2/chota-idle-core-v2.svg" alt="" aria-hidden="true"><strong>${escape(event.title)}</strong><span class="cx-event-rarities" aria-hidden="true"><i></i><i></i><i></i></span><small>${live ? `Épicas, legendarias y Full Art salen el doble · termina en ${countdown(ends - now)}` : `Empieza en ${countdown(starts - now)}`}</small></span>`;
    eventTimer = setTimeout(drawEvent, 30000);
  }
  async function refreshEvent() {
    try { event = await rpc('current_pack_event'); } catch { event = null; }
    drawEvent();
  }

  // ---- wiring
  document.addEventListener('click', e => {
    const search = e.target.closest('[data-cx-search]');
    if (search) { openSearch(search.dataset.cxSearch); return; }
    if (e.target.closest('[data-cx-ranking]')) { void openRanking(); return; }
    if (e.target.closest('[data-cx-saved]')) { void openSaved(); return; }
    const pins = e.target.closest('[data-chat-pins-list]');
    if (pins) { e.preventDefault(); e.stopPropagation(); void openPins(pins.dataset.chatPinsList); }
  }, true);

  globalThis.ClubExtras = Object.freeze({
    initialize(options) { config = options; },
    start() { void refreshSaved(); void refreshEvent(); void mountHomeRanking(); },
    reset() { closeSheet(); savedKeys = new Set(); event = null; drawEvent(); document.getElementById('cxHomeRanking')?.remove(); document.querySelectorAll('[data-cx-search]').forEach(b => b.remove()); },
    syncHeader, isSaved, toggleSaved, mountProfileStats, refreshEvent, refreshRanking: mountHomeRanking, openRanking, openSaved
  });
})();
