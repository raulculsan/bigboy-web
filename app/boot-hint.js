/* Signed-in hint before first paint (was inline in index.html; the CSP allows no inline scripts). */
// The app never runs inside another page: GitHub Pages cannot send frame-ancestors, so a
// framed copy (clickjacking) is hidden and replaced by the real page.
if (window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.location.href); } catch {}
}
(() => {
  try {
    const cachedProfile = JSON.parse(localStorage.getItem("bb-auth-profile") || "null");
    const hasSupabaseSession = Object.keys(localStorage).some(key =>
      key.startsWith("sb-") && key.endsWith("-auth-token") && localStorage.getItem(key)
    );
    const hasLocalSession = Boolean(localStorage.getItem("bb-auth-session"));
    if ((cachedProfile?.profile && hasSupabaseSession) || hasLocalSession) {
      document.documentElement.classList.add("auth-session-hint");
    }
  } catch {}
})();
