/* Shows #clubOutage while the backend answers with an error (402 quota, 5xx) and
   reloads the app as soon as it is healthy again. Offline is not an outage: the
   app has its own offline mode. */
(() => {
  'use strict';
  const node = document.getElementById('clubOutage');
  if (!node) return;
  const status = node.querySelector('[data-outage-status]'), retry = node.querySelector('[data-outage-retry]');
  let shown = false, timer = 0, checking = false;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) || /^(192\.168|10)\./.test(location.hostname);
  function show() {
    if (shown) return;
    shown = true; node.classList.add('is-shown'); node.setAttribute('aria-hidden', 'false');
    document.documentElement.style.overflow = 'hidden';
  }
  async function check(manual = false) {
    if (checking) return;
    checking = true; if (manual) { retry.disabled = true; status.textContent = 'Comprobando…'; }
    // Read the config at check time: config.js may load after this script.
    const config = window.BIG_BOY_CONFIG || {}, base = config.supabaseUrl || 'https://nfvggpgeypkkqceivkaq.supabase.co';
    let down = false, reachable = true;
    try {
      const controller = new AbortController(); const abort = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(`${base}/auth/v1/health`, {headers: config.supabasePublishableKey ? {apikey: config.supabasePublishableKey} : {}, cache: 'no-store', signal: controller.signal});
      clearTimeout(abort);
      down = response.status === 402 || response.status === 429 || response.status >= 500;
    } catch { reachable = false; }
    checking = false; retry.disabled = false;
    if (!reachable && navigator.onLine === false) { status.textContent = shown ? 'Sin conexión. Lo intentamos de nuevo enseguida.' : ''; }
    else if (down || (!reachable && shown)) { show(); status.textContent = manual ? 'Todavía no. Lo seguimos intentando.' : ''; }
    else if (shown) { status.textContent = '¡Ya estamos de vuelta!'; setTimeout(() => location.reload(), 600); return; }
    clearTimeout(timer);
    if (shown) timer = setTimeout(check, 30000);
  }
  retry.addEventListener('click', () => check(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && shown) check(); });
  window.addEventListener('online', () => { if (shown) check(); });
  globalThis.ClubOutage = Object.freeze({check: () => check(), preview: show});
  if (local && new URLSearchParams(location.search).has('outage-preview')) { show(); return; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => check(), {once: true}); else check();
})();
