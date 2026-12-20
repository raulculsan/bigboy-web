// The page of a shared review, with no Node and no files: the same code makes the pages GitHub
// keeps (resenas.mjs) and the ones the Cloudflare worker makes at once (web/worker).
// The same in site.js (shareReview): the address must come out identical on both sides.
export const slug = r => `${String(r.nombre || 'sitio').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'sitio'}-${String(r.id || r.clave).replace(/-/g, '').slice(0, 8)}`;

export const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
export const mark = n => (Math.round(Number(n) * 10) / 10).toLocaleString('es-ES', {minimumFractionDigits: 1, maximumFractionDigits: 1});
const starsText = n => '★'.repeat(Math.round(Number(n) || 0)) + '☆'.repeat(5 - Math.round(Number(n) || 0));
const short = (text, most) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t; };

// The picture's name changes with what it shows, so chats that keep an old one get the new one.
// What the name hashes (SHA-1, first 6 hex): resenas.mjs with node:crypto, the Cloudflare worker with crypto.subtle.
export const pictureSeed = r => JSON.stringify([r.nombre, r.estrellas, r.dice, r.autor, (r.fotos || [])[0], r.lat, r.lng, r.tipo, r.zona]);

export function page(r, origin, card = null) {
  const address = `${origin}/r/${slug(r)}`, map = `/mapa.html#sitio-${encodeURIComponent(r.id || r.clave)}`;
  const title = `${r.nombre} · ${mark(r.estrellas)}/5`, place = [r.tipo, r.zona].filter(Boolean).join(' · ');
  const says = short(r.dice, 180), photos = (r.fotos || []).map(u => (/^https:\/\//.test(u) ? u : /^[\w/.-]+$/.test(u) ? `${origin}/${u.replace(/^\/+/, '')}` : '')).filter(Boolean),
    photo = photos[0] || `${origin}/img/bbr-logo-negro.png`, image = card ? `${origin}/r/${card}` : photo;
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src https:; base-uri 'none'">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(title)} · Big Boy Rules</title>
  <meta name="description" content="${escape(says)}">
  <link rel="canonical" href="${escape(address)}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="Big Boy Rules">
  <meta property="og:locale" content="es_ES">
  <meta property="og:url" content="${escape(address)}">
  <meta property="og:title" content="${escape(`${title} ${starsText(r.estrellas)}`)}">
  <meta property="og:description" content="${escape(`${place ? `${place}. ` : ''}«${says}» — ${r.autor || 'el club'}`)}">
  <meta property="og:image" content="${escape(image)}">
${card ? '  <meta property="og:image:width" content="1200">\n  <meta property="og:image:height" content="630">\n' : ''}  <meta property="og:image:alt" content="${escape(card ? `${r.nombre} en el mapa de Big Boy Rules` : `Foto de ${r.nombre}`)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#151225">
  <style>
    body{margin:0;min-height:100svh;display:grid;place-items:center;background:#151225;color:#f1ede4;font:16px/1.5 system-ui,-apple-system,sans-serif}
    main{max-width:420px;padding:24px}
    img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:12px;display:block}
    h1{font-size:28px;line-height:1.1;margin:16px 0 4px}
    p{margin:6px 0;color:#cfc8bb}
    a{color:#f1ede4}
  </style>
  <script src="/ir.js" data-to="${escape(map)}"></script>
</head>
<body>
  <main>
    ${photos.length ? `<img src="${escape(photo)}" alt="${escape(`Foto de ${r.nombre}`)}">` : ''}
    <h1>${escape(r.nombre)}</h1>
    <p>${escape(mark(r.estrellas))}/5 ${starsText(r.estrellas)}${place ? ` · ${escape(place)}` : ''}</p>
    <p>«${escape(r.dice)}» — ${escape(r.autor || 'el club')}</p>
    <p><a href="${escape(map)}">Verlo en el mapa</a></p>
  </main>
</body>
</html>
`;
}

