/* The Chota's complete phone rests inside the sede's bottom-left corner (user, 2026-11-24): its lock screen
   shows the date, where the date used to be, plus the time and any news. Tapping it flies the phone
   to the centre of the screen as the open phone; closing flies it back into the corner. Reduced
   motion, low quality or the phone's battery saver (Ajustes): no flight, it just opens. */
(() => {
  'use strict';
  const selector = '[data-chota-corner-phone]', rooms = '.clubhouse-room';
  const zone = 'Europe/Madrid';
  const dayFormat = new Intl.DateTimeFormat('es-ES', {weekday: 'long', day: 'numeric', month: 'long', timeZone: zone});
  const timeFormat = new Intl.DateTimeFormat('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: zone});
  const keyFormat = new Intl.DateTimeFormat('en-CA', {year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone});
  const FLIGHT = {duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)'};
  let state = {}, flight = null, lastNudge = 0, frame = 0;

  const capital = text => text.charAt(0).toLocaleUpperCase('es-ES') + text.slice(1);
  const low = () => !!state.reduced || !!state.battery
    || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    || document.documentElement.dataset.motionQuality === 'low' || globalThis.ClubMotion?.quality === 'low';
  const notices = () => [state.jobs && 'ChotaJobs', state.campus && 'ChotaCampus', state.bolsa && 'Corro BB', state.elecciones && 'Elecciones'].filter(Boolean);
  const careerDialog = () => document.querySelector('dialog.career-dialog');

  function mount(room) {
    let button = room.querySelector(selector);
    if (button) return button;
    // The old written date gives way to the phone's lock screen.
    room.querySelector(':scope > .clubhouse-date')?.remove();
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'chota-corner-phone';
    button.dataset.chotaCornerPhone = '';
    button.setAttribute('aria-haspopup', 'dialog');
    button.innerHTML = '<span class="ccp-phone" aria-hidden="true"><span class="ccp-screen">'
      + '<span class="ccp-island"></span><time class="ccp-time"></time><time class="ccp-date"></time>'
      + '<span class="ccp-pill" hidden></span></span></span>';
    room.append(button);
    return button;
  }

  function paint() {
    frame = 0;
    const now = new Date(), date = capital(dayFormat.format(now)), list = notices();
    for (const room of document.querySelectorAll(rooms)) {
      const button = mount(room);
      button.hidden = !!flight;
      button.dataset.news = String(list.length > 0);
      button.setAttribute('aria-label', `Móvil del Chota, ${date.toLocaleLowerCase('es-ES')}${list.length ? ', tiene avisos' : ''}`);
      const screen = button.querySelector('.ccp-screen');
      const wallpaper = /^[a-z-]{1,20}$/.test(state.wallpaper || '') ? state.wallpaper : 'club';
      screen.className = `ccp-screen phone-wallpaper-${wallpaper}`;
      const time = button.querySelector('.ccp-time'), day = button.querySelector('.ccp-date');
      time.textContent = timeFormat.format(now);
      const [weekday, rest] = date.split(', ');
      day.replaceChildren(...[weekday, rest].filter(Boolean).map(text => Object.assign(document.createElement('span'), {textContent: text})));
      day.dateTime = keyFormat.format(now);
      const pill = button.querySelector('.ccp-pill');
      pill.hidden = !list.length;
      pill.textContent = list.length ? list[0] + (list.length > 1 ? ` +${list.length - 1}` : '') : '';
    }
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };

  // The phone rises from the corner, straightens and grows into the open phone.
  function open(button) {
    const api = globalThis.BBRChotaCareer;
    if (!api || flight || state.open) return;
    const phone = button.querySelector('.ccp-phone');
    const from = phone && phoneGeometry(phone);
    api.open(button);
    const dialog = careerDialog();
    if (!dialog?.open || !from?.width || low()) return;
    const to = dialog.getBoundingClientRect();
    if (!to.width || !to.height) return;
    flight = {to, wallpaper: state.wallpaper};
    paint();
    // Closing goes straight into the flight back: skip the app's generic fade-out of dialogs.
    const closing = new MutationObserver(() => {
      if (!dialog.dataset.motionClosing) return;
      closing.disconnect();
      for (const animation of dialog.getAnimations?.() || []) animation.finish();
    });
    closing.observe(dialog, {attributes: true, attributeFilter: ['data-motion-closing']});
    flight.closing = closing;
    // The app's generic dialog entrance starts in the same moment: hide the dialog for one frame,
    // then replace that entrance with the flight from the corner.
    dialog.style.opacity = '0';
    requestAnimationFrame(() => {
      dialog.style.removeProperty('opacity');
      if (!dialog.open) return;
      for (const animation of dialog.getAnimations?.() || []) animation.cancel();
      fly(dialog, from, to);
    });
  }
  // The browser rect already includes the tilt. Recover the transformed top-left and use
  // the actual border-box dimensions so neither flight applies the rotation twice.
  function phoneGeometry(phone) {
    const rect = phone.getBoundingClientRect();
    const values = getComputedStyle(phone).transform.match(/^matrix\(([^)]+)\)$/)?.[1].split(',').map(Number);
    const [a, b, c, d] = values || [1, 0, 0, 1];
    const width = phone.offsetWidth || rect.width, height = phone.offsetHeight || rect.height;
    const xs = [0, a * width, c * height, a * width + c * height];
    const ys = [0, b * width, d * height, b * width + d * height];
    return {left: rect.left - Math.min(...xs), top: rect.top - Math.min(...ys), width, height, a, b, c, d};
  }
  function cornerTransform(small, full) {
    return `matrix(${small.a * small.width / full.width}, ${small.b * small.width / full.width}, ${small.c * small.height / full.height}, ${small.d * small.height / full.height}, ${small.left - full.left}, ${small.top - full.top})`;
  }
  function fly(dialog, from, to) {
    dialog.animate?.([
      {transformOrigin: 'top left', opacity: .9, borderRadius: '28px', transform: cornerTransform(from, to)},
      {transformOrigin: 'top left', opacity: 1, borderRadius: '0px', transform: 'none'},
    ], FLIGHT);
  }

  // Closing: a copy of the phone shrinks back into the corner, then the real one reappears there.
  function land() {
    const trip = flight;
    if (!trip) return;
    const button = document.querySelector(`${rooms} ${selector}`);
    let ghost = null, frame = null;
    trip.closing?.disconnect();
    const finish = () => { if (flight !== trip) return; flight = null; frame?.remove(); paint(); };
    if (!button || low() || document.hidden) { finish(); return; }
    button.hidden = false;
    const target = phoneGeometry(button.querySelector('.ccp-phone'));
    button.hidden = true;
    if (!target.width) { finish(); return; }
    frame = document.createElement('div');
    frame.className = 'ccp-ghost-frame';
    frame.setAttribute('aria-hidden', 'true');
    ghost = document.createElement('div');
    ghost.className = `ccp-ghost phone-wallpaper-${trip.wallpaper || 'club'}`;
    Object.assign(ghost.style, {left: `${trip.to.left}px`, top: `${trip.to.top}px`, width: `${trip.to.width}px`, height: `${trip.to.height}px`});
    frame.append(ghost);
    document.body.append(frame);
    const animation = ghost.animate?.([
      {transform: 'none', borderRadius: '0px', opacity: 1},
      {transform: cornerTransform(target, trip.to), borderRadius: '28px', opacity: .95},
    ], {...FLIGHT, duration: 360});
    // Whatever happens to the animation, the phone is back in its corner within a second.
    setTimeout(finish, 900);
    if (animation?.finished) animation.finished.then(finish, finish);
    else if (animation) animation.onfinish = animation.oncancel = finish;
    else finish();
  }

  function update(next) {
    const wasOpen = !!state.open;
    state = next || {};
    if (wasOpen && !state.open) land();
    schedule();
  }

  document.addEventListener('click', event => {
    const button = event.target.closest?.(selector);
    if (button && !button.hidden) { event.preventDefault(); open(button); }
  });
  globalThis.addEventListener('chota-phone-state', event => update(event.detail));
  // Rooms are rebuilt by the app; give each one its phone.
  const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => {
    if ([...document.querySelectorAll(rooms)].some(room => !room.querySelector(selector))) schedule();
  }) : null;
  observer?.observe(document.body, {childList: true, subtree: true});
  // The clock follows the minute; news nudges the phone up now and then, never in a loop.
  setInterval(() => {
    paint();
    if (document.hidden || low() || state.open || flight || !notices().length || Date.now() - lastNudge < 45000) return;
    const phone = document.querySelector(`${rooms} ${selector}:not([hidden]) .ccp-phone`);
    if (!phone?.getBoundingClientRect().width) return;
    lastNudge = Date.now();
    const tilt = getComputedStyle(phone).transform;
    phone.animate?.([{transform: `${tilt} translateY(0)`}, {transform: `${tilt} translateY(-7%)`}, {transform: `${tilt} translateY(0)`}],
      {duration: 600, easing: 'ease-in-out'});
  }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  globalThis.addEventListener('pagehide', () => observer?.disconnect());

  globalThis.BBRChotaRoomPhone = Object.freeze({open, sync: update, paint});
  update(globalThis.BBRChotaCareer?.roomState?.());
  paint();
})();
