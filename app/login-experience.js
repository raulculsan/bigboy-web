/* Presentation only: authentication and account flows retain their own owners. */
(() => {
  'use strict';
  const screen = document.getElementById('loginScreen');
  if (!screen) return;
  const root = document.documentElement;
  const shell = screen.querySelector('.bb-login-shell');
  const viewport = window.visualViewport;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let baseline = window.innerHeight;
  let nativeKeyboardHeight = 0;
  let frame = 0;
  const focused = () => screen.contains(document.activeElement) && document.activeElement.matches('input, textarea');
  const visible = () => !document.hidden && !screen.classList.contains('login-hidden') && !root.classList.contains('auth-session-hint');
  function update() {
    frame = 0;
    const active = visible();
    root.classList.toggle('login-viewport', active);
    screen.classList.toggle('motion-paused', !active || motion.matches);
    if (!active) return;
    const editing = focused();
    const height = Math.min(window.innerHeight, viewport?.height || window.innerHeight);
    if (!editing && !nativeKeyboardHeight) baseline = window.innerHeight;
    // Native resize may already have removed keyboard height: never subtract twice.
    const nativeHeight = nativeKeyboardHeight ? baseline - nativeKeyboardHeight : height;
    const available = Math.max(1, Math.round(Math.min(height, nativeHeight)));
    screen.style.setProperty('--login-viewport-height', `${available}px`);
    screen.style.setProperty('--login-viewport-top', `${Math.max(0, Math.round(viewport?.offsetTop || 0))}px`);
    screen.classList.toggle('is-editing', editing && (baseline - height > 120 || nativeKeyboardHeight > 0));
    // Budget the complete horizontal band and its atmosphere above the real form.
    // Contain fitting in CSS keeps both eyes visible even when that space compresses.
    if (shell?.offsetHeight) {
      const bottom = parseFloat(getComputedStyle(screen).paddingBottom) || 0;
      screen.style.setProperty('--login-art-height', `${Math.max(0, available - shell.offsetHeight - bottom - 12)}px`);
    }
    if (editing && window.scrollY) window.scrollTo(0, 0);
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(update); }
  screen.addEventListener('focusin', update);
  screen.addEventListener('focusout', schedule);
  document.addEventListener('keydown', event => { if (event.key === 'Tab') screen.classList.add('has-keyboard-focus'); });
  screen.addEventListener('pointerdown', () => screen.classList.remove('has-keyboard-focus'), {passive: true});
  window.addEventListener('resize', schedule, {passive: true});
  viewport?.addEventListener('resize', schedule, {passive: true});
  viewport?.addEventListener('scroll', schedule, {passive: true});
  window.addEventListener('keyboardWillShow', event => {
    nativeKeyboardHeight = Math.max(0, event.keyboardHeight ?? event.detail?.keyboardHeight ?? 0);
    update();
  });
  window.addEventListener('keyboardWillHide', () => { nativeKeyboardHeight = 0; schedule(); });
  window.addEventListener('keyboardDidHide', () => { nativeKeyboardHeight = 0; schedule(); });
  document.addEventListener('visibilitychange', update);
  motion.addEventListener('change', update);
  const observer = new MutationObserver(update);
  observer.observe(screen, {attributes: true, attributeFilter: ['class']});
  observer.observe(root, {attributes: true, attributeFilter: ['class']});
  if (window.ResizeObserver && shell) new ResizeObserver(schedule).observe(shell);
  update();
})();
