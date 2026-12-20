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

import {page, pictureSeed, slug} from './resena-pagina.mjs';
export {page, slug};

export const picture = r => `${slug(r)}-${createHash('sha1').update(pictureSeed(r)).digest('hex').slice(0, 6)}.jpg`;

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
