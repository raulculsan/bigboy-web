// Share pages (r/*.html) and 404.html: whoever opens one goes on to the map. Link previews
// (WhatsApp and the like) do not run this, so they keep reading the page's own title and photo.
(() => {
  const to = document.currentScript?.dataset.to;
  if (to) { location.replace(to); return; }
  // An address that is not here. /r/<name>-<id> is a review shared before its page was made:
  // the map finds it by the start of its id.
  const id = location.pathname.match(/^\/r\/[^/]*?-([0-9a-f]{8})(?:\.html)?\/?$/)?.[1];
  if (id) location.replace(`/mapa.html#sitio-${id}`);
})();
