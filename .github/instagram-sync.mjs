// Copies the latest posts of @thebigboyrules into the website: the photos go to
// fotos/instagram/<id>.jpg and the list to instagram.json, so the carrete is served
// by GitHub Pages (Instagram's own image links expire after a few days).
// Instagram's API never says which music a photo carries, so the post names it in a line of its text,
// «🎵 Artista - Canción» (or an Apple Music link), or musica.json does: {"<post code>": "Artista - Canción"}.
// Apple's public search gives its 30-second preview and link; the line is not repeated in the text.
// Runs from .github/workflows/instagram.yml in the website repo. Node 20+, no packages.
//   IG_TOKEN    access token. With IG_USER_ID: a never-expiring system-user token from the
//               business portfolio (Graph API, permission instagram_basic). Without it: an
//               Instagram-login token (graph.instagram.com, refreshed weekly below)
//   IG_USER_ID  Instagram account ID in the business portfolio (17841455562961211)
//   OUT         website folder (default: current folder)
//   IG_KEEP     how many posts to keep (default 36)
//   IG_API      API base, only for tests (default https://graph.instagram.com)
//   TOKEN_FILE  if set, a refreshed token is written there so the workflow can store it
import {mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const token = process.env.IG_TOKEN;
if (!token) { console.error('Falta IG_TOKEN.'); process.exit(1); }
const out = process.env.OUT || '.';
const keep = Number(process.env.IG_KEEP || 36);
const userId = process.env.IG_USER_ID || '';
const api = (process.env.IG_API || (userId ? 'https://graph.facebook.com/v21.0' : 'https://graph.instagram.com')).replace(/\/$/, '');
const dir = join(out, 'fotos', 'instagram');

const get = async url => {
  const response = await fetch(url, {signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error(`${response.status} en ${url.split('?')[0]}: ${(await response.text()).slice(0, 300)}`);
  return response;
};

// Width and height from a JPEG's start-of-frame marker.
export function jpegSize(buffer) {
  let i = 2;
  while (i + 9 < buffer.length) {
    if (buffer[i] !== 0xff) { i += 1; continue; }
    const marker = buffer[i + 1];
    const length = buffer.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return {alto: buffer.readUInt16BE(i + 5), ancho: buffer.readUInt16BE(i + 7)};
    i += 2 + length;
  }
  return null;
}

const SONG = /^[ \t]*(?:🎵|🎶|🎧|♪|♫)\uFE0F?[ \t]*(\S.*)$/mu;
const plain = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// The song named in a text: exact about title and artist, so that a wrong song never plays.
export async function findSong(query, fetcher = get) {
  const asTrack = r => ({pista: query, titulo: r.trackName, artista: r.artistName, escucha: r.previewUrl || '', enlace: r.trackViewUrl});
  const id = query.match(/music\.apple\.com\/\S*[?&]i=(\d+)/)?.[1] || query.match(/music\.apple\.com\/\S*\/song\/(?:\S*\/)?(\d+)/)?.[1];
  const ask = async url => ((await (await fetcher(url)).json()).results || []).filter(r => r.kind === 'song' && r.trackName);
  if (id) { const [r] = await ask(`https://itunes.apple.com/lookup?id=${id}&country=ES`); return r ? asTrack(r) : null; }
  const parts = query.split(/\s+[-–—·]\s+/).map(p => p.trim()).filter(Boolean);
  const [artist, title] = parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : ['', query];
  const who = a => plain(a).split(' ').filter(w => w && !['y', 'and', 'feat', 'ft', 'con', 'x'].includes(w));
  const fits = (a, t) => r => ` ${plain(r.trackName)} `.startsWith(` ${plain(t)} `) && who(a).length > 0 && who(a).every(w => ` ${plain(r.artistName)} `.includes(` ${w} `));
  // Either way round («Artista - Canción» or «Canción - Artista»); the exact title wins over remixes and covers.
  const pick = list => { const both = [[artist, title], [title, artist]]; for (const exact of [true, false]) for (const [a, t] of both) { const r = list.find(x => fits(a, t)(x) && (!exact || plain(x.trackName) === plain(t))); if (r) return r; } return null; };
  let r = null;
  // Apple's search misses well-known songs when asked for both at once: then the title alone, and the US shop.
  if (parts.length > 1) for (const ask1 of [`term=${encodeURIComponent(`${artist} ${title}`)}&country=ES`, `term=${encodeURIComponent(title)}&attribute=songTerm&country=ES`, `term=${encodeURIComponent(`${artist} ${title}`)}&country=US`]) {
    r = pick(await ask(`https://itunes.apple.com/search?media=music&entity=song&limit=200&${ask1}`)); if (r) break;
  }
  return r ? asTrack(r) : {pista: query, titulo: title, artista: artist, escucha: '', enlace: ''};
}

async function main() {
  const fields = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}';
  const posts = [];
  let next = `${api}/${userId || 'me'}/media?fields=${encodeURIComponent(fields)}&limit=25&access_token=${encodeURIComponent(token)}`;
  while (next && posts.length < keep) {
    const page = await (await get(next)).json();
    posts.push(...(page.data || []));
    next = page.paging?.next || null;
  }

  await mkdir(dir, {recursive: true});
  const have = new Set(await readdir(dir));
  const previous = JSON.parse(await readFile(join(out, 'instagram.json'), 'utf8').catch(() => '{"posts":[]}'));
  const known = new Map(previous.posts.map(p => [p.id, p]));
  const named = JSON.parse(await readFile(join(out, 'musica.json'), 'utf8').catch(() => '{}'));
  const list = [];
  for (const post of posts.slice(0, keep)) {
    const file = `${post.id}.jpg`;
    // Carousels show their first picture; videos and reels show their cover.
    const first = post.media_type === 'CAROUSEL_ALBUM' ? (post.children?.data?.[0] || post) : post;
    const image = first.media_type === 'VIDEO' ? first.thumbnail_url : first.media_url;
    if (!image) continue;
    let size = known.get(post.id);
    if (!have.has(file) || !size?.ancho) {
      const buffer = Buffer.from(await (await get(image)).arrayBuffer());
      await writeFile(join(dir, file), buffer);
      size = jpegSize(buffer) || {ancho: 1080, alto: 1350};
    }
    const caption = String(post.caption || ''), inText = caption.match(SONG);
    const query = (inText?.[1] || named[post.permalink?.match(/\/(?:p|reel)\/([^/]+)/)?.[1]] || '').trim();
    let musica = known.get(post.id)?.musica;
    // A song not found is tried again every time; a failing search never stops the photos.
    if (!query) musica = null; else if (musica?.pista !== query || !musica.escucha) musica = await findSong(query).catch(error => { console.warn(`Canción «${query}»: ${error.message}`); return musica?.pista === query ? musica : null; });
    if (query && !musica?.escucha) console.warn(`Sin fragmento para «${query}».`);
    list.push({
      id: post.id,
      src: `fotos/instagram/${file}`,
      ancho: size.ancho, alto: size.alto,
      texto: (inText ? caption.replace(SONG, '').replace(/\n{3,}/g, '\n\n').trim() : caption).slice(0, 600),
      ...(musica ? {musica} : {}),
      enlace: post.permalink,
      fecha: post.timestamp,
      video: first.media_type === 'VIDEO',
    });
  }
  const wanted = new Set(list.map(p => `${p.id}.jpg`));
  for (const name of have) if (name.endsWith('.jpg') && !wanted.has(name)) await rm(join(dir, name));

  const changed = JSON.stringify(list) !== JSON.stringify(previous.posts);
  if (changed) await writeFile(join(out, 'instagram.json'), `${JSON.stringify({cuenta: 'thebigboyrules', actualizado: new Date().toISOString(), posts: list}, null, 1)}\n`);
  console.log(changed ? `Carrete actualizado: ${list.length} publicaciones.` : 'Sin publicaciones nuevas.');

  // Long-lived tokens last 60 days; refreshing extends them. Once a week is plenty.
  if (!userId && process.env.TOKEN_FILE && new Date().getUTCDay() === 1 && new Date().getUTCHours() < 6) {
    const fresh = await (await get(`${api}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`)).json();
    if (fresh.access_token) { await writeFile(process.env.TOKEN_FILE, fresh.access_token, {mode: 0o600}); console.log('Token renovado.'); }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(error => { console.error(error.message); process.exit(1); });
