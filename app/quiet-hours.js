/* Quiet hours are account settings; all times use the server's Madrid clock. */
(() => {
  let config, owner = null, hours = null, loading = false, saving = false, error = '', generation = 0, focusTarget = null;
  const format = minutes => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const minutes = value => /^\d{2}:\d{2}$/.test(value) ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3)) : NaN;
  const online = () => navigator.onLine !== false;
  function render() {
    const anchor = document.getElementById('notificationPreferenceOptions');
    if (!anchor) return;
    let host = document.getElementById('quietHoursSettings');
    if (!host) {
      host = document.createElement('section'); host.id = 'quietHoursSettings'; host.className = 'quiet-hours-settings'; anchor.after(host);
      host.addEventListener('change', event => {
        if (event.target.matches('[data-quiet-enabled]')) { focusTarget = '[data-quiet-enabled]'; void save(event.target.checked ? 0 : null, event.target.checked ? 480 : null); }
        if (event.target.matches('[data-quiet-time]')) {
          focusTarget = `[data-quiet-time="${event.target.dataset.quietTime}"]`;
          const from = minutes(host.querySelector('[data-quiet-time="from"]').value), to = minutes(host.querySelector('[data-quiet-time="to"]').value);
          if (Number.isInteger(from) && Number.isInteger(to)) void save(from, to);
        }
      });
      host.addEventListener('click', event => { if (event.target.closest('[data-quiet-retry]')) void load(); });
    }
    const ready = owner === config?.session() && !!hours, enabled = ready && hours.quiet_from != null && hours.quiet_to != null;
    const disabled = !ready || !online() || loading || saving;
    const from = enabled ? format(hours.quiet_from) : '00:00', to = enabled ? format(hours.quiet_to) : '08:00';
    const message = !online() ? 'Sin conexión. Conéctate para ajustar el horario de silencio.' : error || (loading ? 'Cargando horario…' : saving ? 'Guardando horario…' : enabled ? `No recibirás notificaciones entre las ${from} y las ${to}.` : 'Actívalo para pausar las notificaciones durante la noche.');
    host.innerHTML = `<label class="notification-preference-row"><span class="notification-preference-symbol" aria-hidden="true">◷</span><span class="notification-preference-copy"><strong>Horario de silencio</strong><small>Hora de Madrid</small></span><span class="notification-preference-switch"><input type="checkbox" role="switch" data-quiet-enabled aria-label="Horario de silencio" ${enabled ? 'checked' : ''} ${disabled ? 'disabled' : ''}><span aria-hidden="true"></span></span></label><div class="quiet-hours-times" ${!enabled ? 'hidden' : ''}><label>Desde<input type="time" data-quiet-time="from" value="${from}" ${disabled ? 'disabled' : ''}></label><label>Hasta<input type="time" data-quiet-time="to" value="${to}" ${disabled ? 'disabled' : ''}></label></div><p class="quiet-hours-status" role="status">${message}</p>${error && online() ? '<button type="button" data-quiet-retry>Reintentar</button>' : ''}`;
    if (focusTarget && !disabled) { host.querySelector(focusTarget)?.focus({preventScroll:true}); focusTarget = null; }
  }
  async function load() {
    if (!config || !config.session() || loading || saving) { render(); return; }
    if (!online()) { render(); return; }
    const user = config.session(), token = generation;
    loading = true; error = ''; render();
    try {
      const result = await config.rpc('get_quiet_hours'); if (result.error) throw result.error;
      if (token !== generation || user !== config.session()) return;
      hours = result.data; owner = user;
    } catch { if (token === generation) error = 'No se pudo cargar el horario. Vuelve a intentarlo.'; }
    finally { if (token === generation) { loading = false; render(); } }
  }
  async function save(from, to) {
    if (!online() || !hours || owner !== config?.session() || saving) return;
    const user = owner, token = generation; saving = true; error = ''; render();
    try {
      const result = await config.rpc('set_quiet_hours', {p_from:from, p_to:to}); if (result.error) throw result.error;
      if (token !== generation || user !== config.session()) return;
      hours = {quiet_from:from, quiet_to:to};
    } catch { if (token === generation) error = 'No se guardó el horario. Tu elección anterior se mantiene.'; }
    finally { if (token === generation) { saving = false; render(); } }
  }
  function reset() { generation++; owner = null; hours = null; loading = false; saving = false; error = ''; focusTarget = null; render(); }
  window.addEventListener('offline', render);
  window.addEventListener('online', () => { render(); if (config?.session()) void load(); });
  globalThis.QuietHours = Object.freeze({initialize(options) { config = options; if (owner && owner !== config.session()) reset(); return load(); }, reset});
})();
