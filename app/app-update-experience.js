/* Shared, dependency-free release journey. All release copy is text, never HTML. */
(() => {
  'use strict';
  const art = ['room', 'packs', 'vice', 'fullart', 'room-close', 'retro', 'objects', 'chota'];
  // Each note gets art that matches what it talks about, and no image is
  // used twice in one journey (the cover keeps the Chota, the end the room).
  const TOPICS = [
    [/chat|mensaje|busca|guard|secci|conversa|encuesta|gif|audio|voz/i, ['chat', 'west-coast']],
    [/ranking|podio|premio|logro|trofeo|clasifica/i, ['throne', 'trophies']],
    [/rareza|sobre|carta|chapa|colecci|álbum|album|x2|evento/i, ['fullart', 'vice', 'packs', 'retro', 'objects']],
    [/sede|club|chota/i, ['room-close', 'trophies']]
  ];
  const SPARE = ['pirate', 'west-coast', 'retro', 'objects', 'chat', 'throne', 'packs', 'vice', 'fullart', 'room-close', 'trophies'];
  function pickArt(notes, reserved = ['chota', 'room']) {
    const used = new Set(reserved), chosen = [];
    notes.forEach(text => {
      const options = TOPICS.find(([pattern]) => pattern.test(text))?.[1] || [];
      const pick = [...options, ...SPARE].find(option => !used.has(option)) || SPARE[chosen.length % SPARE.length];
      used.add(pick); chosen.push(pick);
    });
    return chosen;
  }
  // `copy` lets other club moments (podium, weekly recap) reuse this journey with their own words.
  function create({mandatory = false, onClose = () => {}, copy = {}, id = ''} = {}) {
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const node = document.createElement('dialog');
    node.className = 'app-update-gate'; node.id = id || (mandatory ? 'appUpdateGate' : 'appReleaseNews');
    const titleId = `${node.id}Title`;
    node.setAttribute('aria-labelledby', titleId);
    node.innerHTML = `<div class="app-update-atmosphere" aria-hidden="true"><div class="app-update-rays"></div><div class="app-update-mist"></div><div class="app-update-transition-mist"></div><canvas></canvas></div><header class="app-update-top"><span>The Big Boy Rules</span><button type="button" data-update-skip>${mandatory ? 'Saltar' : esc(copy.skip || 'Entrar al club')}</button></header><div class="app-update-scroll" tabindex="0" aria-label="${esc(copy.label || 'Recorrido de la actualización')}"><section class="app-update-scene app-update-cover is-visible"><div class="app-update-art app-update-art-${esc(copy.coverArt || 'chota')}" aria-hidden="true"></div><div class="app-update-copy"><h1 id="${titleId}" class="app-update-echo"></h1><p data-update-version></p><p class="app-update-message"></p><button type="button" class="app-update-discover">${esc(copy.discover || 'Descubrir las novedades')} <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15m-6-6 6 6 6-6"/></svg></button></div></section><ul class="app-update-notes"></ul><section class="app-update-scene app-update-finish"><div class="app-update-art app-update-art-${esc(copy.finishArt || 'room')}" aria-hidden="true"></div><div class="app-update-copy"><h2 class="app-update-echo">${mandatory ? 'EL CLUB TE ESPERA' : esc(copy.finishTitle || 'YA ESTÁS EN CASA')}</h2><p>${mandatory ? 'Instala la nueva versión. Tus datos se conservan.' : esc(copy.finishBody || 'Todo listo. Nos vemos dentro.')}</p><div class="app-update-actions">${mandatory ? '<button type="button" data-update-download>Descargar actualización</button><button type="button" data-update-recheck>Ya la he instalado</button>' : `<button type="button" data-update-close>${esc(copy.finishButton || 'Entrar al club')}</button>`}</div><p class="app-update-feedback" role="status" aria-live="polite"></p>${mandatory ? '<ol class="app-update-steps"><li>Descarga el APK</li><li>Instálalo</li><li>Abre Big Boy</li></ol><p class="app-update-minimum"></p>' : ''}</div></section></div><footer class="app-update-bottom"><span data-update-progress role="status" aria-live="off"></span><button type="button" data-update-next aria-label="Siguiente escena"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15m-6-6 6 6 6-6"/></svg></button><div class="app-update-track" aria-hidden="true"><i></i></div></footer>`;
    const scroller = node.querySelector('.app-update-scroll'), list = node.querySelector('.app-update-notes');
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let scenes = [], active = 0, observer, visibilityObserver, frame = 0, scrollFrame = 0, signature = '', context = null, lastTime = 0, visible = true;
    const canvas = node.querySelector('canvas');
    // Some WebViews do not expose 2D canvas. The CSS atmosphere remains complete.
    if (typeof window.CanvasRenderingContext2D !== 'undefined') { try { context = canvas.getContext('2d'); } catch {} }
    // Three depth planes: nearby motes are larger, softer and move faster.
    const dust = Array.from({length:54}, (_, i) => ({x:(i * .371) % 1, y:(i * .217) % 1, depth:i % 3, phase:i * 2.4}));
    function stop() { cancelAnimationFrame(frame); cancelAnimationFrame(scrollFrame); frame = 0; scrollFrame = 0; lastTime = 0; }
    function motionAllowed() { return node.open && visible && !document.hidden && !reduced?.matches; }
    function renderScroll() {
      scrollFrame = 0;
      const top = scroller.scrollTop, height = Math.max(1, scroller.clientHeight);
      let index = 0;
      while (index < scenes.length - 1 && top >= scenes[index + 1].offsetTop) index++;
      const start = scenes[index]?.offsetTop || 0, end = scenes[index + 1]?.offsetTop;
      const progress = end == null ? 0 : Math.max(0, Math.min(1, (top - start) / Math.max(1, end - start)));
      // Actual distances between scenes also account for long notes and short screens.
      const fog = reduced?.matches ? 0 : Math.pow(Math.sin(progress * Math.PI), 1.4);
      node.style.setProperty('--transition-fog', (fog * .93).toFixed(3));
      node.style.setProperty('--fog-sweep', `${(-18 + progress * 36).toFixed(2)}%`);
      node.style.setProperty('--cover-mist', reduced?.matches ? 0 : Math.max(0, 1 - top / (height * .6)).toFixed(3));
      node.style.setProperty('--cover-parting', `${Math.min(1, top / height) * 65}%`);
      node.style.setProperty('--dust-parallax', `${-(top % height) * .07}px`);
      for (const scene of scenes) {
        const offset = Math.max(-1, Math.min(1, (scene.offsetTop - top) / height));
        scene.style.setProperty('--drift', `${(offset * -95).toFixed(2)}px`);
        scene.style.setProperty('--art-scale', (1 + Math.abs(offset) * .12).toFixed(3));
        scene.style.setProperty('--pack-turn', `${(offset * 8).toFixed(2)}deg`);
      }
      setActive(progress >= .5 ? Math.min(index + 1, scenes.length - 1) : index);
    }
    function scheduleScroll() {
      if (node.open && visible && !document.hidden && !scrollFrame) scrollFrame = requestAnimationFrame(renderScroll);
    }
    function tick(time) {
      frame = 0;
      if (!motionAllowed() || !context) return;
      if (!lastTime || time - lastTime >= 1000 / 30) {
        const elapsed = lastTime ? Math.min(80, time - lastTime) : 0;
        lastTime = time;
        const width = Math.max(1, node.clientWidth), height = Math.max(1, node.clientHeight);
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; }
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        for (const p of dust) {
          p.y = (p.y - elapsed * [.000012, .000025, .00005][p.depth] + 1) % 1;
          const x = p.x * width + Math.sin(time * .0002 + p.phase) * (8 + p.depth * 9);
          const y = p.y * height, radius = [.8, 1.8, 5][p.depth];
          if (p.depth === 2) {
            const glow = context.createRadialGradient(x, y, 0, x, y, radius);
            glow.addColorStop(0, 'rgba(255,222,161,.48)'); glow.addColorStop(.35, 'rgba(245,201,132,.27)'); glow.addColorStop(1, 'rgba(245,201,132,0)');
            context.fillStyle = glow;
          } else context.fillStyle = p.depth ? 'rgba(255,221,164,.64)' : 'rgba(247,222,196,.42)';
          context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill();
        }
      }
      frame = requestAnimationFrame(tick);
    }
    function syncMotion() {
      stop(); node.classList.toggle('is-paused', document.hidden || !node.open || !visible);
      if (node.open && visible && !document.hidden) {
        renderScroll();
        if (!reduced?.matches && context) frame = requestAnimationFrame(tick);
      }
    }
    scroller.addEventListener('scroll', scheduleScroll, {passive:true});
    window.addEventListener('resize', scheduleScroll);
    // Programmatic dialog focus stays unadorned; keyboard navigation opts into a neutral ring.
    node.addEventListener('keydown', () => node.classList.add('has-keyboard-focus'), true);
    node.addEventListener('pointerdown', () => node.classList.remove('has-keyboard-focus'), true);
    if (typeof IntersectionObserver !== 'undefined') {
      visibilityObserver = new IntersectionObserver(entries => {
        visible = entries.some(entry => entry.isIntersecting); syncMotion();
      });
      visibilityObserver.observe(node);
    }
    function setActive(index) {
      if (!scenes.length) return;
      active = index;
      node.querySelector('[data-update-progress]').textContent = `${index + 1} / ${scenes.length}`;
      node.querySelector('.app-update-track i').style.transform = `scaleX(${(index + 1) / scenes.length})`;
      const next = node.querySelector('[data-update-next]'); next.disabled = index === scenes.length - 1;
    }
    function go(index) {
      const scene = scenes[Math.max(0, Math.min(index, scenes.length - 1))];
      if (scene) scroller.scrollTo({top:scene.offsetTop, behavior:reduced?.matches ? 'instant' : 'smooth'});
    }
    function close() { if (node.open) node.close(); onClose(); }
    node.addEventListener('cancel', event => { event.preventDefault(); if (!mandatory) close(); });
    node.addEventListener('close', syncMotion);
    node.querySelector('[data-update-skip]').addEventListener('click', () => mandatory ? go(scenes.length - 1) : close());
    node.querySelector('[data-update-close]')?.addEventListener('click', close);
    node.querySelector('[data-update-next]').addEventListener('click', () => go(active + 1));
    node.querySelector('.app-update-discover').addEventListener('click', () => go(1));
    scroller.addEventListener('keydown', event => {
      if (event.target !== scroller || !['ArrowDown','ArrowUp','PageDown','PageUp','Home','End'].includes(event.key)) return;
      event.preventDefault(); go(event.key === 'Home' ? 0 : event.key === 'End' ? scenes.length - 1 : active + (['ArrowUp','PageUp'].includes(event.key) ? -1 : 1));
    });
    document.addEventListener('visibilitychange', syncMotion); reduced?.addEventListener?.('change', syncMotion);
    function update(policy, info) {
      const nextSignature = JSON.stringify([policy.latest_version, policy.notes]);
      node.querySelector('h1').textContent = mandatory ? 'EL CLUB EVOLUCIONA' : (copy.title || 'NOVEDADES');
      node.querySelector('h1').dataset.echo = node.querySelector('h1').textContent;
      node.querySelector('[data-update-version]').textContent = copy.subtitle || `VERSIÓN ${policy.latest_version}`;
      const message = node.querySelector('.app-update-message');
      message.textContent = policy.message || 'Actualiza para seguir en el club.'; message.hidden = Boolean(policy.notes?.length);
      if (mandatory) node.querySelector('.app-update-minimum').textContent = `Tienes la ${info.version} (${info.build}) · nueva ${policy.latest_version} (${policy.latest_build}). Tus datos se conservan.`;
      if (signature === nextSignature) return;
      signature = nextSignature; observer?.disconnect();
      const sceneArt = pickArt(policy.notes || [], [copy.coverArt || 'chota', copy.finishArt || 'room']);
      list.replaceChildren(...(policy.notes || []).map((text, index) => {
        const item = document.createElement('li'); item.className = 'app-update-scene';
        const image = document.createElement('div'); image.className = `app-update-art app-update-art-${sceneArt[index]}`; image.setAttribute('aria-hidden','true');
        const copy = document.createElement('div'); copy.className = 'app-update-copy';
        const title = document.createElement('h2'); title.className = 'app-update-echo app-update-note-title'; title.innerHTML = globalThis.ClubCoins.text(text); title.dataset.echo = text;
        copy.append(title); item.append(image, copy); return item;
      }));
      list.hidden = !list.children.length;
      node.querySelectorAll('.app-update-echo').forEach(title => { title.dataset.echo = title.textContent; });
      scenes = [...node.querySelectorAll('.app-update-scene')];
      if (typeof IntersectionObserver !== 'undefined') {
        observer = new IntersectionObserver(entries => { for (const entry of entries) { entry.target.classList.toggle('is-visible', entry.isIntersecting && (entry.intersectionRatio >= .35 || entry.intersectionRect.height >= scroller.clientHeight * .7));  } }, {root:scroller, threshold:[0,.35]});
        scenes.forEach(scene => observer.observe(scene));
      } else scenes.forEach(scene => scene.classList.add('is-visible'));
      scroller.scrollTop = 0; setActive(0); renderScroll();
    }
    return {node, update, show() { if (!node.isConnected) document.body.append(node); if (!node.open) { node.classList.remove('has-keyboard-focus'); node.showModal(); scroller.focus({preventScroll:true}); } syncMotion(); }, close, destroy() { observer?.disconnect(); visibilityObserver?.disconnect(); stop(); window.removeEventListener('resize',scheduleScroll); scroller.removeEventListener('scroll',scheduleScroll); document.removeEventListener('visibilitychange',syncMotion); reduced?.removeEventListener?.('change',syncMotion); node.close(); node.remove(); }};
  }
  globalThis.ClubReleaseExperience = Object.freeze({create});
})();
