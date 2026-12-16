/* Encuentra en el mapa el sitio de una reseña por su nombre, su dirección, un enlace de
   Google o Apple Maps o lo que haya alrededor. site/bares.json tiene los bares, cafés y
   restaurantes de la Comunidad de Madrid (OpenStreetMap), y lo hace scripts/build-map-tiles.py:
   y site/portales.json las calles con sus números, y lo hace scripts/build-site-portales.py.
   Todo se busca ahí, sin salir de la web; solo lo que no esté en esas listas se pregunta a
   Photon (komoot), y los enlaces cortos, a nuestra función place-link. */
(() => {
  'use strict';
  const site = window.BBSite;
  if (!site) return;
  const plain = text => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' y ').replace(/['’´`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  // Words that say what it is, not which one it is.
  const COMMON = new Set('el la los las de del y en al the restaurante restaurant bar cafe cafeteria taberna cerveceria bodega meson pub sl madrid calle plaza avenida avda barrio un una'.split(' '));
  const core = text => { const words = plain(text).split(' '), own = words.filter(w => !COMMON.has(w)); return own.length ? own : words; };
  // How a word sounds in Spanish: «Vurguer», «Burger»; «Kebap», «Quebab».
  const heard = new Map();
  const sound = word => {
    let s = heard.get(word);
    if (s === undefined) heard.set(word, s = word.replace(/ph/g, 'f').replace(/qu(?=[ei])|q/g, 'k').replace(/gu(?=[ei])/g, 'g').replace(/c(?=[ei])|z/g, 's').replace(/ch/g, 'x').replace(/c/g, 'k').replace(/h/g, '').replace(/v|w/g, 'b').replace(/ll/g, 'y').replace(/(.)\1+/g, '$1'));
    return s;
  };
  // The same sound, or one slip in words of five letters or more.
  function near(a, b) {
    if (a === b || (a.length > 3 && b.length > 3 && sound(a) === sound(b))) return true;
    if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (a[i] === b[i] && i < a.length) i++;
    const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  }
  let loading = null;
  const load = () => loading ||= fetch('bares.json?v=1').then(r => { if (!r.ok) throw new Error('bares'); return r.json(); }).then(({t, c, z, l}) =>
    l.map(([nombre, lat, lng, tipo, calle, zona]) => ({nombre, lat, lng, tipo: t[tipo], calle: c[calle], zona: z[zona], key: plain(nombre), words: core(nombre)})))
    .catch(error => { loading = null; throw error; });

  // Best places for a name, with the neighbourhood and the address to tell branches apart.
  async function find(nombre, hint = {}) {
    const found = await match(nombre, hint), said = new Set([...core(hint.zona), ...core(hint.direccion)]), words = core(nombre), own = words.filter(w => !said.has(w));
    // «Goiko Fuencarral», «Vips Gran Vía»: the end of the name says which one of the chain.
    if (!found.some(p => p.exact)) for (let i = words.length - 1; i > 0; i--) {
      const where = words.slice(i).join(' '), chain = (await match(words.slice(0, i).join(' '), {zona: where, direccion: where})).filter(p => p.full && p.junto < 0.006);
      if (chain.length) return chain.map(p => ({...p, exact: true}));
    }
    // «Steakburger Fuencarral», at Calle de Fuencarral: the street in the name only says which branch it is.
    if (!own.length || own.length === words.length || found.some(p => p.exact)) return found;
    const bare = await match(own.join(' '), hint), at = p => `${p.lat},${p.lng}`, seen = new Set(bare.map(at));
    return [...bare, ...found.filter(p => !seen.has(at(p)))].sort((a, b) => b.score - a.score).slice(0, 8);
  }
  async function match(nombre, {zona = '', direccion = ''}) {
    const key = plain(nombre), words = core(nombre), tight = words.join(''), out = [];
    if (key.length < 3) return out;
    const all = await load(), has = (place, w) => place.words.some(p => near(w, p)), last = words.at(-1);
    for (const place of all) {
      const shared = words.filter(w => has(place, w)).length;
      let score = 0;
      if (place.key === key) score = 1;
      else if (tight.length > 6 && near(place.words.join(''), tight)) score = place.words.join('') === tight ? 1 : 0.94; // «Steak Burger», «Steakburguer»
      else if (shared === words.length) score = place.words.length === words.length ? 0.94 : 0.6 + 0.25 * Math.min(1, words.length / place.words.length);
      // Still typing the last word, or a longer name than the one on the map («Sobrino de Botín», «Botín»).
      else if (last.length > 2 && words.slice(0, -1).every(w => has(place, w)) && place.words.some(p => p.startsWith(last))) score = 0.5 + 0.2 * Math.min(1, words.length / place.words.length);
      else if (place.words.some(w => w.length > 4) && place.words.length * 2 >= words.length && place.words.every(w => words.some(q => near(q, w)))) score = 0.45 + 0.25 * place.words.length / words.length;
      // full: the same name, if anything with a slip; exact: letter by letter.
      if (score) out.push({...place, score, full: score >= 0.94, exact: place.words.join('') === tight});
    }
    // The neighbourhood and the street written in the review tell the branches of a chain apart.
    const anchors = (text, field) => { const want = core(text).filter(w => w.length > 2 && !/^\d/.test(w)); return want.length ? all.filter(p => { const own = p[field]; return own && want.every(w => core(own).includes(w)); }) : []; };
    for (const spots of out.length ? [anchors(zona, 'zona'), anchors(direccion, 'calle')] : []) for (const place of spots.length ? out : []) {
      const d = Math.min(...spots.map(p => Math.hypot(p.lat - place.lat, (p.lng - place.lng) * 0.76)));
      place.junto = Math.min(place.junto ?? 9, d);
      place.score += spots.some(p => p.lat === place.lat && p.lng === place.lng) ? 0.3 : d < 0.0005 ? 0.28 : d < 0.006 ? 0.15 : d < 0.012 ? 0.06 : 0;
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 8);
  }
  const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 84700);
  // What there is around a point, the closest first.
  async function around(point, {within = 150, most = 8} = {}) {
    return (await load()).map(place => ({...place, lejos: metres(place, point)})).filter(p => p.lejos <= within).sort((a, b) => a.lejos - b.lejos).slice(0, most);
  }

  const quarter = async point => (await around(point, {within: 300, most: 1}).catch(() => []))[0]?.zona || '';

  // ---- Addresses
  const LONG = [[/^\s*(c\/|c\.|cl\.?|calle)\s*/i, 'Calle '], [/^\s*(av\.|avda\.?|avd\.?|av|avenida)\s+/i, 'Avenida '], [/^\s*(pl\.|pza\.?|plza\.?|plaza)\s*/i, 'Plaza '], [/^\s*(p\.?º|p\.|pº|pso\.?|paseo)\s*/i, 'Paseo '], [/^\s*(ctra\.?|carretera)\s*/i, 'Carretera ']];
  const VIA = /^\s*(c\/|c\.|cl\.|calle|av\.|avda|avd|avenida|pl\.|pza|plza|plaza|p\.?º|pso|paseo|ctra|carretera|ronda|travesía|travesia|camino|gran vía|gran via|costanilla|cuesta|glorieta|corredera|cava|carrera|bulevar|pasaje|callejón|callejon|vía|via|autovía)(\s|$|(?<=[/.º]))/i;
  const spelled = text => { for (const [short, full] of LONG) if (short.test(text)) return text.replace(short, full).trim(); return text.trim(); };
  // «Calle de Fuencarral, 73, bajo, 28004 Madrid» → the street and the number.
  function street(text) {
    const clear = spelled(String(text || '').replace(/\b(n[.º°]|nº|núm\.?|num\.?|número)\s*(?=\d)/gi, '')).replace(/\b\d{5}\b.*$/, '');
    const m = clear.match(/^(.*?\D)[,\s]+(\d{1,3})(?!\d|\s*de\b)/);
    const via = (m ? m[1] : clear.split(',')[0]).replace(/[,\s]+$/, '');
    return {via, numero: m ? m[2] : '', words: core(via).filter(w => w.length > 2)};
  }
  const BBOX = '-4.7,39.8,-2.9,41.2';
  async function photon(text) {
    const response = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(text)}&lat=40.4168&lon=-3.7038&limit=10&bbox=${BBOX}`, {signal: AbortSignal.timeout(6000)});
    if (!response.ok) throw new Error('photon');
    return ((await response.json()).features || []).map(f => ({...f.properties, lng: +f.geometry.coordinates[0].toFixed(6), lat: +f.geometry.coordinates[1].toFixed(6)}));
  }
  let mapping = null;
  const streets = () => mapping ||= fetch('portales.json?v=1').then(r => { if (!r.ok) throw new Error('portales'); return r.json(); })
    .then(({m, l}) => l.map(([name, town, lat, lng, doors = []]) => ({name, town: m[town], lat: lat / 1e5, lng: lng / 1e5, doors, words: core(name)}))).catch(error => { mapping = null; throw error; });
  // A door of a street: its own point, or between its neighbours on the same side.
  function door(one, number) {
    let below = null, above = null;
    for (let i = 0; i < one.doors.length; i += 3) {
      const n = one.doors[i]; if ((n - number) % 2) continue;
      if (n <= number && (!below || n > below[0])) below = one.doors.slice(i, i + 3);
      if (n >= number && (!above || n < above[0])) above = one.doors.slice(i, i + 3);
    }
    if (!below || !above) return null;
    const k = above[0] > below[0] ? (number - below[0]) / (above[0] - below[0]) : 0;
    return {lat: +(one.lat + (below[1] + (above[1] - below[1]) * k) / 1e5).toFixed(6), lng: +(one.lng + (below[2] + (above[2] - below[2]) * k) / 1e5).toFixed(6)};
  }
  async function known(direccion, zona) {
    const want = street(direccion), said = plain(`${direccion.slice(want.via.length)} ${zona}`);
    if (!want.words.length) return null;
    const alike = (await streets()).filter(s => want.words.every(w => s.words.some(o => near(w, o))) && s.words.length <= want.words.length + 1), options = [];
    for (const s of alike) {
      const at = want.numero ? door(s, +want.numero) : null, same = want.words.every(w => s.words.includes(w)) && s.words.length === want.words.length;
      const here = said.includes(plain(s.town)) ? 8 : s.town === 'Madrid' ? 4 : 0, kind = plain(s.name).split(' ')[0] === plain(want.via).split(' ')[0];
      options.push({...(at || {lat: s.lat, lng: s.lng}), exacta: Boolean(at), zona: s.town === 'Madrid' ? '' : s.town, peso: here + (same ? 3 : 0) + (at ? 2 : 0) + (kind ? 1 : 0), suya: here > 0});
    }
    const [best] = options.sort((a, b) => b.peso - a.peso);
    // A street of a town nobody mentioned is not the one, unless there is no other.
    return best && (best.suya || options.length === 1) ? best : null;
  }
  // The point of an address. exacta: with its number; otherwise it is only somewhere on the street.
  async function address(direccion, zona = '') {
    const own = await known(String(direccion), String(zona)).catch(() => null);
    if (own) return own;
    const want = street(direccion);
    if (!want.words.length || !want.numero) return null;
    const alike = name => { const own = core(name); return want.words.every(w => own.some(o => near(w, o))) && own.length <= want.words.length + 1; };
    const town = String(direccion).match(/\b28\d{3}\s+([^,]+)/)?.[1], isDoor = f => String(f.housenumber || '').split(/[,;\s-]/).includes(want.numero);
    let door = null, one = null;
    for (const city of new Set([town, zona, 'Madrid'].filter(Boolean))) {
      const found = (await photon(`${want.via}${want.numero ? ` ${want.numero}` : ''}, ${city}`).catch(() => [])).filter(f => alike(f.street || (f.osm_key === 'highway' ? f.name : '')));
      door = want.numero ? found.find(isDoor) : null; one ||= found[0];
      if (door || town === city) break;
    }
    one = door || one;
    return one ? {lat: one.lat, lng: one.lng, exacta: Boolean(door), zona: one.district || one.city || ''} : null;
  }

  // ---- Links of Google Maps and Apple Maps
  const linkIn = text => String(text || '').match(/https:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.(?:com|es)\/maps|maps\.google\.(?:com|es)|maps\.apple\.com)(?=[/?])[^\s<>"]*/)?.[0] || null;
  const isShort = url => /^https:\/\/(maps\.app\.goo\.gl|goo\.gl)\//.test(url);
  const pair = text => { const m = String(text || '').match(/^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/); return m ? {lat: +(+m[1]).toFixed(6), lng: +(+m[2]).toFixed(6)} : null; };
  // «Nombre | lema, Calle X, 3, Centro, 28010 Madrid» → its parts.
  function parts(text) {
    const bits = String(text || '').split(',').map(b => b.trim()).filter(Boolean);
    let at = bits.findIndex((b, i) => i > 0 && VIA.test(b));
    if (at < 0) at = bits.findIndex((b, i) => i > 0 && /^\d{1,3}$/.test(bits[i + 1] || ''));
    if (at < 0 && VIA.test(bits[0] || '') && /^\d{1,3}\b/.test(bits[1] || '')) at = 0;
    const nombre = bits.slice(0, at < 0 ? 1 : at).join(', ').split(/\s+[|·–—]\s+|\s+-\s+/)[0].trim().slice(0, 80);
    if (at < 0) return {nombre, direccion: '', zona: ''};
    const rest = bits.slice(at), number = /^\d{1,3}\b/.test(rest[1] || '') ? rest[1].match(/^\d{1,3}/)[0] : '';
    const after = rest.slice(number ? 2 : 1).filter(b => !/\d|^(España|Spain|Madrid|bajo|local|s\/n|sn|sin número|sin numero)$/i.test(b));
    const town = rest.join(', ').match(/\b28\d{3}\s+([^,]+)/)?.[1]?.trim();
    return {nombre, direccion: [rest[0], number].filter(Boolean).join(', ').slice(0, 120), zona: (after[0] || (town && town !== 'Madrid' ? town : '')).slice(0, 40), municipio: town || ''};
  }
  function readLink(raw) {
    let url; try { url = new URL(raw); } catch { return null; }
    const q = name => url.searchParams.get(name);
    const asPair = [q('ll'), q('coordinate'), q('q'), q('query'), q('daddr')].map(pair).find(Boolean);
    // !3d…!4d… is the pin itself; @… is only where the camera was.
    const pin = raw.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/), view = raw.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
    const point = pin ? pair(`${pin[1]},${pin[2]}`) : asPair || null;
    let text = url.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/)?.[1];
    try { text = text ? decodeURIComponent(text.replace(/\+/g, ' ')) : [q('name'), q('q'), q('query')].find(t => t && !pair(t)) || ''; } catch { text = ''; }
    const said = parts(q('address') ? `${text || 'Sitio'}, ${q('address')}` : text);
    if (!text) said.nombre = '';
    return {...said, punto: point, vista: view ? pair(`${view[1]},${view[2]}`) : null};
  }

  // Everything that is known about a place → what it can be, and the one it is when that is clear.
  async function detect({nombre = '', zona = '', direccion = '', punto = null, vista = null} = {}) {
    const name = nombre.trim(), [found, at] = await Promise.all([
      name ? find(name, {zona, direccion}).catch(() => []) : [],
      punto ? {...punto, exacta: true} : direccion.trim().length > 4 ? address(direccion, zona).catch(() => null) : null]);
    if (at?.exacta) {
      const here = found.filter(p => p.score >= 0.45 && metres(p, at) < 90).sort((a, b) => b.score - a.score || metres(a, at) - metres(b, at))[0];
      // Its own point is better than the door's, but not than the pin of a link.
      const spot = here?.full && !punto ? here : at;
      const own = {nombre: name || 'Este sitio', lat: spot.lat, lng: spot.lng, calle: direccion.trim(), zona: here?.zona || at.zona || await quarter(at), tipo: here?.tipo, puerta: true};
      return {best: own, options: [own]};
    }
    let options = found, best = sure(found) || (vista && found.filter(p => p.full && metres(p, vista) < 400).sort((a, b) => metres(a, vista) - metres(b, vista))[0]) || null;
    // The street is on the map but not that number, or it has none («s/n», as a shopping centre):
    // the middle of the street, said as such.
    if (!best && at) best = {nombre: name || 'Este sitio', lat: at.lat, lng: at.lng, calle: direccion.trim(), zona: at.zona || await quarter(at), aprox: true};
    if (!found.length && name.length > 3) options = (await photon(name).catch(() => [])).filter(f => ['amenity', 'shop', 'leisure', 'tourism'].includes(f.osm_key) && f.name && core(name).some(w => core(f.name).some(o => near(w, o))) && core(name).every(w => core([f.name, f.street, f.district].join(' ')).some(o => near(w, o))))
      .map(f => ({nombre: f.name, lat: f.lat, lng: f.lng, calle: [f.street, f.housenumber].filter(Boolean).join(', '), zona: f.district || f.city || '', tipo: {bar: 'Bar', pub: 'Bar', cafe: 'Café'}[f.osm_value] || (f.osm_key === 'amenity' ? 'Restaurante' : f.osm_key === 'shop' ? 'Tienda' : 'Otro'), exact: plain(f.name) === plain(name), full: true, score: 1})).slice(0, 5);
    if (!best && options.length === 1 && options[0].exact) best = options[0];
    return {best, options};
  }

  // The one it has to be, or nothing when there is doubt.
  function sure(options) {
    const exact = options.filter(o => o.exact), [first, second] = exact.length ? exact : options.filter(o => o.full);
    if (!first) return null;
    const same = second && Math.hypot(first.lat - second.lat, (first.lng - second.lng) * 0.76) < 0.0004;
    return !second || same || first.score - second.score > 0.12 ? first : null;
  }
  // Reviews published without a point get one when there is no doubt about the place.
  async function locate(list) {
    const missing = list.filter(s => s.lat == null || s.lng == null);
    if (!missing.length) return list;
    try {
      const found = new Map();
      for (const s of missing) { const place = s.tipo === 'Tienda' ? null : sure(await find(s.nombre, s)); if (place) found.set(s, place); }
      return list.map(s => { const place = found.get(s); return place ? {...s, lat: place.lat, lng: place.lng, zona: s.zona || place.zona} : s; });
    } catch { return list; }
  }
  site.lugares = {find, sure, locate, detect, around, address, linkIn, isShort, readLink};
})();
