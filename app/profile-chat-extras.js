/* Small, lazy profile stats and Chota stickers. No alternate outfit compositor. */
(() => {
  'use strict';
  let api = {};
  const attendanceRequests = new Map();
  const poses = Object.freeze([
    {key:'saludo', name:'Saludo', cell:2},
    {key:'vamos', name:'Vamos', cell:8},
    {key:'fiesta', name:'Fiesta', cell:15},
    {key:'salto', name:'Salto', cell:14},
    {key:'agachado', name:'Agachado', cell:13},
    {key:'sentado', name:'Sentado', cell:20},
    {key:'relajado', name:'Relajado', cell:21},
    {key:'dormido', name:'Dormido', cell:22}
  ]);
  const sticker = body => {
    const key = typeof body === 'string' && /^\[\[pegatina:([a-z0-9-]+)\]\]$/.exec(body)?.[1];
    return key ? poses.find(pose => pose.key === key) || null : null;
  };
  function markup(body) {
    const pose = sticker(body);
    return pose ? `<span class="chota-chat-sticker chota-sticker-${pose.key}" role="img" aria-label="Pegatina: ${pose.name}"></span>` : '';
  }
  async function mountAttendance(host, userId) {
    if (!host || !userId || !api.session?.()) return;
    let node = host.querySelector('[data-plan-attendance]');
    if (!node) { node = document.createElement('div'); node.dataset.planAttendance = ''; node.className = 'profile-plan-attendance'; node.hidden = true; host.querySelector('.club-profile-bottom')?.before(node); }
    node.dataset.user = userId;
    const owner = api.session(), key = `${owner}:${userId}:${new Date().getFullYear()}`;
    try {
      let entry = attendanceRequests.get(key);
      if (!entry || Date.now() - entry.time > 60000) {
        entry = {time:Date.now(), promise:Promise.resolve().then(() => api.rpc('member_plan_attendance', {p_user:userId})).then(result => { if (result.error) throw result.error; return result.data; })};
        attendanceRequests.set(key, entry);
      }
      const value = await entry.promise;
      if (!node.isConnected || node.dataset.user !== userId || owner !== api.session()) return;
      node.replaceChildren(); node.hidden = true;
      if (!value || !Number.isInteger(value.plans) || value.plans < 0 || !Number.isInteger(value.year)) return;
      const text = document.createElement('span');
      text.textContent = value.plans === 0 ? 'Aún sin planes este año' : `${value.plans} ${value.plans === 1 ? 'plan' : 'planes'} en ${value.year}${Number.isInteger(value.rank) && value.rank > 0 ? ` · ${value.rank}.º del club` : ''}`;
      node.append(text);
      if (value.plans > 0 && [1,2,3].includes(value.medal)) {
        const medal = document.createElement('span'); medal.className = `profile-plan-medal medal-${value.medal}`;
        medal.setAttribute('role', 'img'); medal.setAttribute('aria-label', `Más planes del club · ${['oro','plata','bronce'][value.medal - 1]}`);
        medal.title = medal.getAttribute('aria-label');
        medal.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 2 5 7 5-7M5 2h4m6 0h4"/><circle cx="12" cy="15" r="7"/><path d="m12 11 1.2 2.4 2.6.4-1.9 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-1.9-1.9 2.6-.4Z"/></svg>';
        node.append(medal);
      }
      node.hidden = false;
    } catch { attendanceRequests.delete(key); /* Optional stats never block the profile. */ }
  }
  let panel = null;
  function close(restore = false) {
    if (!panel) return;
    const {element, trigger} = panel; panel = null; element.remove(); trigger?.setAttribute('aria-expanded','false');
    if (restore && trigger?.isConnected) trigger.focus({preventScroll:true});
  }
  function open(kind, trigger) {
    close();
    if (!api.canSend?.(kind)) return;
    const element = document.createElement('section'); element.className = 'chat-sticker-panel'; element.id = 'chatStickerPanel';
    element.setAttribute('role','dialog'); element.setAttribute('aria-label','Pegatinas del Chota');
    element.innerHTML = '<header><strong>Pegatinas del Chota</strong><button type="button" data-close-stickers aria-label="Cerrar pegatinas">×</button></header><div class="chat-sticker-grid">' + poses.map(pose => `<button type="button" data-send-sticker="${pose.key}" aria-label="Enviar pegatina: ${pose.name}">${markup(`[[pegatina:${pose.key}]]`)}<span>${pose.name}</span></button>`).join('') + '</div>';
    document.body.append(element); panel = {element, trigger, kind, context:api.context?.(kind)};
    trigger?.setAttribute('aria-expanded','true'); trigger?.setAttribute('aria-controls',element.id);
    const rect = trigger?.getBoundingClientRect(), viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0, width = viewport?.width || window.innerWidth, height = viewport?.height || window.innerHeight;
    element.style.left = `${Math.round(Math.max(left + 8, Math.min(rect?.left || left + 8, left + width - element.offsetWidth - 8)))}px`;
    element.style.top = `${Math.round(Math.max(top + 8, Math.min((rect?.top || top + height) - element.offsetHeight - 8, top + height - element.offsetHeight - 8)))}px`;
    element.addEventListener('click', event => {
      if (event.target.closest('[data-close-stickers]')) { close(true); return; }
      const button = event.target.closest('[data-send-sticker]');
      if (!button || !panel) return;
      if (!api.canSend?.(kind) || panel.context !== api.context?.(kind)) { close(); return; }
      const token = `[[pegatina:${button.dataset.sendSticker}]]`;
      close(); void api.send?.(kind, token);
    });
    element.querySelector('[data-send-sticker]')?.focus({preventScroll:true});
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && panel) { event.preventDefault(); close(true); } });
  document.addEventListener('pointerdown', event => { if (panel && !panel.element.contains(event.target) && !panel.trigger?.contains(event.target)) close(); });
  window.addEventListener('resize', () => close());
  window.visualViewport?.addEventListener('resize', () => close());
  globalThis.ProfileChatExtras = Object.freeze({init:options => {api = options;}, mountAttendance, sticker, markup, open, close, poses});
})();
