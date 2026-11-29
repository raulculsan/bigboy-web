/* Per-account notification mutes; messages and unread counts are deliberately untouched. */
(function (global) {
  'use strict';
  const icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 3.2A6 6 0 0 1 18 9v4l2 3H16M6 6.2A6 6 0 0 0 6 9v4l-2 3h8M10 20h4"/></svg>';
  let options = {}, owner = null, mutes = new Map(), timer = 0, request = 0, busy = false, error = '';
  const account = () => options.getUser?.() || null;
  const online = () => global.navigator.onLine !== false;
  const target = kind => options.getTarget?.(kind) || null;
  const header = kind => document.querySelector(kind === 'private' ? '#privateChatHeader' : '.group-conversation .chat-header');
  function ensureOwner() {
    if (account() === owner) return;
    owner = account(); mutes.clear(); busy = false; error = ''; request++; global.clearTimeout(timer);
  }
  function until(key) { const date = mutes.get(key); return date > Date.now() ? date : null; }
  const madridDay = date => new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Madrid', year:'numeric', month:'2-digit', day:'2-digit'}).format(date);
  function status(key) {
    const end = until(key);
    if (!end) return '';
    const time = new Intl.DateTimeFormat('es-ES', {timeZone:'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(end);
    // Adding 24 hours at noon is not required: this only asks for the next Madrid calendar day.
    const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(Date.now());
    const part = type => today.find(item => item.type === type).value;
    const tomorrow = Date.UTC(Number(part('year')), Number(part('month')) - 1, Number(part('day')) + 1, 12);
    return time === '08:00' && madridDay(end) === madridDay(tomorrow)
      ? 'Silenciado hasta mañana a las 08:00' : `Silenciado hasta las ${time}`;
  }
  function schedule() {
    global.clearTimeout(timer);
    for (const [key, end] of mutes) if (end <= Date.now()) mutes.delete(key);
    if (mutes.size) timer = global.setTimeout(() => { schedule(); sync(); }, Math.min(2147483647, Math.max(1, Math.min(...mutes.values()) - Date.now() + 20)));
  }
  function removeMenu(details) {
    if (!details) return;
    details.parentElement?.append(...details.querySelectorAll('[data-chat-themes], [data-chat-edit]'));
    details.remove();
  }
  function paintMenu(details, key) {
    const panel = details.querySelector('.chat-mute-panel');
    const focused = panel.contains(document.activeElement) ? document.activeElement.dataset.muteDuration : null;
    const activeExtra = document.activeElement?.matches('[data-chat-themes], [data-chat-edit]') && panel.contains(document.activeElement) ? document.activeElement : null;
    const extras = [...panel.querySelectorAll('[data-chat-themes], [data-chat-edit]')];
    panel.replaceChildren();
    const title = document.createElement('strong'); title.textContent = 'Silenciar'; panel.append(title);
    const note = document.createElement('p'); note.setAttribute('role', 'status');
    note.textContent = !online() ? 'Hace falta conexión para cambiar el silencio.' : error || status(key) || 'Solo se silencian las notificaciones.';
    if (until(key)) note.dataset.chatMuteStatus = '';
    panel.append(note);
    for (const [duration, label] of [['1h','1 hora'], ['8h','8 horas'], ['tomorrow','Hasta mañana'], ...(until(key) ? [['off','Quitar silencio']] : [])]) {
      const button = document.createElement('button'); button.type = 'button'; button.dataset.muteDuration = duration; button.textContent = label;
      button.disabled = !online() || busy;
      button.addEventListener('click', () => void save(key, duration, details)); panel.append(button);
    }
    panel.append(...extras);
    if (activeExtra) activeExtra.focus({preventScroll:true});
    if (focused) (panel.querySelector(`[data-mute-duration="${focused}"]:not(:disabled)`) || details.querySelector('summary')).focus({preventScroll:true});
  }
  function sync(kind) {
    ensureOwner();
    for (const item of kind ? [kind] : ['group','private']) {
      const node = header(item), key = target(item);
      if (!node) continue;
      let details = node.querySelector('[data-chat-mute]');

      if (!owner || !key) { removeMenu(details); continue; }
      if (details && details.dataset.chatMute !== key) { removeMenu(details); details = null; }
      if (!details) {
        details = document.createElement('details'); details.className = 'chat-mute'; details.dataset.chatMute = key;
        details.innerHTML = `<summary aria-label="Más opciones del chat" title="Más opciones"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg><span class="chat-more-label">Más</span></summary><div class="chat-mute-panel" aria-label="Opciones del chat"></div>`;
        details.addEventListener('keydown', event => {
          if (event.key === 'Escape' && details.open) {event.preventDefault(); event.stopPropagation(); details.open = false; details.querySelector('summary').focus(); return;}
          if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
          event.preventDefault(); details.open = true;
          const buttons = [...details.querySelectorAll('button:not(:disabled)')];
          const index = buttons.indexOf(document.activeElement);
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowUp' ? -1 : 1) + buttons.length) % buttons.length;
          buttons[next]?.focus();
        });
        details.addEventListener('focusin', event => { if (event.target.matches('button')) details.open = true; });
        node.append(details);
      }
      paintMenu(details, key);
      for (const button of node.querySelectorAll('[data-chat-themes], [data-chat-edit]')) {
        button.textContent = button.hasAttribute('data-chat-themes') ? 'Tema del chat' : 'Editar chat';
        button.setAttribute('aria-label', button.textContent);
        const panel = details.querySelector('.chat-mute-panel');
        if (!panel.querySelector('.chat-mute-divider')) { const divider = document.createElement('hr'); divider.className = 'chat-mute-divider'; divider.setAttribute('aria-hidden', 'true'); panel.append(divider); }
        if (button.parentElement !== panel) panel.append(button);
      }
    }
    document.querySelectorAll('[data-chat-channel], [data-private-member]').forEach(row => {
      row.querySelector('.chat-muted-icon')?.remove();
      const key = row.hasAttribute('data-chat-channel') ? `channel:${row.dataset.chatChannel}` : options.getPrivateTarget?.(row.dataset.privateMember);
      if (owner && until(key)) {
        const mark = document.createElement('span'); mark.className = 'chat-muted-icon'; mark.setAttribute('role','img'); mark.setAttribute('aria-label','Chat silenciado'); mark.title = status(key); mark.innerHTML = icon;
        row.append(mark);
      }
    });
  }
  async function refresh() {
    ensureOwner();
    if (!owner || !online()) { sync(); return false; }
    const user = owner, id = ++request;
    try {
      const result = await options.rpc('get_chat_mutes');
      if (user !== account() || id !== request) return false;
      if (result.error) throw result.error;
      mutes = new Map((result.data || []).map(item => [item.target, Date.parse(item.muted_until)]).filter(([,date]) => date > Date.now()));
      error = ''; schedule(); sync(); return true;
    } catch {
      if (user === account() && id === request) { error = 'No se pudo actualizar el silencio. Comprueba la conexión e inténtalo de nuevo.'; sync(); }
      return false;
    }
  }
  async function save(key, duration, details) {
    if (!online() || busy || !owner) return;
    const user = owner; busy = true; error = ''; request++; sync();
    try {
      const result = await options.rpc('set_chat_mute', {p_target:key, p_duration:duration});
      if (user !== account()) return;
      if (result.error) throw result.error;
      const end = Date.parse(result.data?.muted_until);
      if (end > Date.now()) mutes.set(key, end); else mutes.delete(key);
      schedule();
      await refresh();
      const restoreFocus = details.contains(document.activeElement);
      details.open = false;
      if (restoreFocus) details.querySelector('summary').focus({preventScroll:true});
    } catch {
      if (user === account()) error = 'No se pudo cambiar el silencio. Comprueba la conexión e inténtalo de nuevo.';
    } finally { if (user === account()) { busy = false; sync(); } }
  }
  function reset() { owner = null; mutes.clear(); request++; busy = false; error = ''; global.clearTimeout(timer); document.querySelectorAll('[data-chat-mute]').forEach(removeMenu); document.querySelectorAll('[data-chat-mute-status], .chat-muted-icon').forEach(node => node.remove()); }
  document.addEventListener('click', event => document.querySelectorAll('[data-chat-mute][open]').forEach(node => { if (!node.contains(event.target)) node.open = false; }));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') document.querySelectorAll('[data-chat-mute][open]').forEach(node => { node.open = false; node.querySelector('summary').focus(); }); });
  global.addEventListener('offline', () => sync());
  global.addEventListener('online', () => void refresh());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { schedule(); sync(); void refresh(); } });
  new MutationObserver(records => { if (owner && records.some(record => [...record.addedNodes].some(node => node.nodeType === 1 && node.matches('[data-chat-themes], [data-chat-edit]') && !node.closest('[data-chat-mute]')))) sync(); }).observe(document.body, {childList:true,subtree:true});
  global.ChatMutes = {init(config) { options = config; sync(); }, sync, refresh, reset};
})(window);
