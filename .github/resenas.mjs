// One small page per review, at /r/<name>-<id>, so a shared link shows the place, its mark and its
// photo in WhatsApp and the like before anyone opens it. Whoever opens it goes straight to the map,
// flying to the place with the review open (mapa.html#sitio-<id>).
//   node .github/resenas.mjs               in the published site: reads app/config.js, writes r/
//   import {build} from '.../resenas.mjs'  from scripts/build-pre.mjs, with the test project
// Each page's picture (r/<name>-<id>-<mark>.jpg) is the review beside its place on the map, taken by
// .github/tarjetas.mjs from mapa.html?tarjeta; until it exists, the review's photo stands in.
// Pages and pictures of reviews that no longer exist are removed. Links made before their page
// exists are sent to the map by 404.html, without the preview.
//   FALTAN=<file> node .github/resenas.mjs   also lists the pictures still to take
import {createHash} from 'node:crypto';
import {existsSync} from 'node:fs';
import {mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

// The same in site.js (shareReview): the address must come out identical on both sides.
export const slug = r => `${String(r.nombre || 'sitio').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'sitio'}-${String(r.id || r.clave).replace(/-/g, '').slice(0, 8)}`;

const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const mark = n => (Math.round(Number(n) * 10) / 10).toLocaleString('es-ES', {minimumFractionDigits: 1, maximumFractionDigits: 1});
const starsText = n => '★'.repeat(Math.round(Number(n) || 0)) + '☆'.repeat(5 - Math.round(Number(n) || 0));
const short = (text, most) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > most ? `${t.slice(0, most - 1).trimEnd()}…` : t; };

// The picture's name changes with what it shows, so chats that keep an old one get the new one.
export const picture = r => `${slug(r)}-${createHash('sha1').update(JSON.stringify([r.nombre, r.estrellas, r.dice, r.autor, (r.fotos || [])[0], r.lat, r.lng, r.tipo, r.zona])).digest('hex').slice(0, 6)}.jpg`;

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

// The reviews written into site.js (SITIOS), each with its fixed clave.
async function written(out) {
  const text = await readFile(join(out, 'site.js'), 'utf8').catch(() => '');
  const list = text.match(/const SITIOS = (\[[\s\S]*?\n  \]);/)?.[1];
  if (!list) return [];
  return Function(`return ${list}`)().filter(r => r.clave && r.nombre).map(r => ({...r, autor: r.quien,
    estrellas: r.estrellas ?? Math.round((r.calidad + r.precioEstrellas + r.servicio) / 3 * 100) / 100}));
}

export async function build({url, key, origin, out}) {
  const response = await fetch(`${url}/rest/v1/site_spots?select=id,nombre,estrellas,dice,autor,fotos,tipo,zona,lat,lng&order=created_at.desc&limit=1000`, {headers: {apikey: key}});
  if (!response.ok) throw new Error(`Reseñas: ${response.status}`);
  const rows = [...(await response.json()).filter(r => r.id && r.nombre), ...await written(out)];
  const dir = join(out, 'r');
  await mkdir(dir, {recursive: true});
  const keep = new Set(), missing = [];
  for (const r of rows) {
    // Only a review with a place on the map gets a picture of it.
    const card = r.lat != null && r.lng != null ? picture(r) : null, has = card && existsSync(join(dir, card));
    if (card) { keep.add(card); if (!has) missing.push({file: card, key: String(r.id || r.clave)}); }
    const name = `${slug(r)}.html`, file = join(dir, name), text = page(r, origin, has ? card : null);
    keep.add(name);
    const before = await readFile(file, 'utf8').catch(() => '');
    if (before !== text) await writeFile(file, text);
  }
  for (const name of await readdir(dir)) if (/\.(html|jpg)$/.test(name) && !keep.has(name)) await rm(join(dir, name));
  return {count: rows.length, missing};
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const config = await readFile('app/config.js', 'utf8');
  const url = config.match(/supabaseUrl:\s*"([^"]+)"/)?.[1], key = config.match(/supabasePublishableKey:\s*"([^"]+)"/)?.[1];
  if (!url || !key) throw new Error('Falta la configuración en app/config.js');
  const origin = `https://${(await readFile('CNAME', 'utf8')).trim()}`;
  const {count, missing} = await build({url, key, origin, out: '.'});
  if (process.env.FALTAN) await writeFile(process.env.FALTAN, JSON.stringify(missing));
  console.log(`Reseñas: ${count}, imágenes por hacer: ${missing.length}`);
}
