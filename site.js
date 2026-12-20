/* Big Boy Rules · web. All content lives in the lists below: edit them, not the pages.
   Only real content: members publish the rest from the site (site-club.js). Empty lists show a short note. */
(() => {
  'use strict';

  const INSTAGRAM_USER = '@thebigboyrules';
  const INSTAGRAM_URL = 'https://www.instagram.com/thebigboyrules';

  const LOOKS = [
    {nombre: 'Canyon Purple', tono: 272, prendas: ['Air Jordan 4 · Jordan'], src: 'fotos/moda/jordan-4-canyon-purple.jpg', alt: 'Zapatilla Air Jordan 4 morada y verde dentro de su caja, entre papel de seda'},
    {nombre: 'Recién llegadas', tono: 356, prendas: ['Caja Flight · Jordan'], src: 'fotos/moda/caja-jordan-flight.jpg', alt: 'Caja negra de Jordan con el logo rojo, sobre una mochila abierta'},
  ];

  // Planes: tipo libre (Cena, Escapada, Airsoft, Concierto...).
  const PLANES = [];
  // Juegos: gente buscando con quién jugar. plataformas: PC, PS5, PS4, Xbox, Nintendo Switch, Móvil, Otro.
  const PLATAFORMAS = ['PC', 'PS5', 'PS4', 'Xbox', 'Nintendo Switch', 'Móvil', 'Otro'];
  const JUEGOS = [];

  // Fixed photos besides Instagram's; the Jekes one now comes from Instagram (25-11).
  const FOTOS = [];

  // calidad, precioEstrellas y servicio: de 1 a 5, con medias (4.5). La nota general es su media.
  // precio: 1 a 4 €, opcional
  const SITIOS = [
    {nombre: 'Cafetería el Rincón', clave: 'c4f3e1a0', tipo: 'Bar', zona: 'Ciudad Lineal', direccion: 'C. de José María Cavero, 15', lat: 40.44815, lng: -3.64795, calidad: 4, precioEstrellas: 5, servicio: 4, dice: 'Mejor calidad que los otros bares.', quien: 'Kike', fecha: '2026-07-28', mapa: 'https://maps.app.goo.gl/1tcR2HNsdzG3hmbW8', fotos: ['fotos/sitios/cafeteria-el-rincon-1.jpg', 'fotos/sitios/cafeteria-el-rincon-2.jpg']},
    {nombre: 'Tierra Burrito', clave: 'b7a1e2d9', tipo: 'Restaurante', zona: 'Ópera', direccion: 'Plaza de Isabel II, 5', lat: 40.418481, lng: -3.709416, calidad: 4, precioEstrellas: 3.5, servicio: 4, dice: 'Te llena bien, un poco caro para solo un burrito.', quien: 'Raúl', fecha: '2026-11-25', mapa: 'https://www.google.com/maps/search/?api=1&query=Tierra+Burrito+Plaza+de+Isabel+II+5+Madrid', fotos: ['fotos/sitios/tierra-burrito-opera-1.jpg', 'fotos/sitios/tierra-burrito-opera-2.jpg']},
    {nombre: 'Steakburger', clave: '5e4b0c27', tipo: 'Restaurante', zona: 'Fuencarral', direccion: 'Calle de Fuencarral, 73', lat: 40.42487, lng: -3.70085, calidad: 5, precioEstrellas: 4, servicio: 4.5, dice: 'Buena calidad y servicio.', quien: 'Raúl', fecha: '2026-11-12', mapa: 'https://www.google.com/maps/search/?api=1&query=Steakburger+Calle+de+Fuencarral+73+Madrid', fotos: ['fotos/sitios/steakburger-fuencarral-1.jpg', 'fotos/sitios/steakburger-fuencarral-2.jpg']},
    {nombre: 'Alright', clave: 'a11b0f36', tipo: 'Restaurante', zona: 'Gregorio Marañón', direccion: 'C. de López de Hoyos, 8', lat: 40.43689, lng: -3.6873, calidad: 4, precioEstrellas: 3, servicio: 4.5, dice: 'Alitas: poca cantidad para el precio. Hamburguesa pequeña para el precio, pero buen sabor.', quien: 'Kike', fecha: '2026-11-27', mapa: 'https://www.google.com/maps/search/?api=1&query=Alright+Calle+de+L%C3%B3pez+de+Hoyos+8+Madrid', fotos: ['fotos/sitios/alright-lopez-de-hoyos-1.jpg']},
  ];

  const average = marks => Math.round(marks.reduce((a, b) => a + b, 0) / marks.length * 100) / 100;
  const mark = v => v.toLocaleString('es-ES', {maximumFractionDigits: 1});
  for (const s of SITIOS) if (s.calidad && s.precioEstrellas && s.servicio) s.estrellas = average([s.calidad, s.precioEstrellas, s.servicio]);

  // ---------------------------------------------------------------- helpers
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const el = (tag, props = {}, kids = []) => { const n = Object.assign(document.createElement(tag), props); for (const k of [].concat(kids)) if (k != null) n.append(k); return n; };
  const slot = ({src, label, alt}, ratio) => {
    const f = el('figure', {className: src ? 'slot' : 'slot slot-empty'});
    if (ratio) f.style.aspectRatio = ratio;
    if (src) { const img = el('img', {src, alt: alt || label || '', loading: 'lazy', decoding: 'async'}); if (img.complete) img.classList.add('is-loaded'); f.append(img); }
    else { f.dataset.label = label || 'Foto'; f.setAttribute('role', 'img'); f.setAttribute('aria-label', `Hueco para foto: ${label || ''}`); }
    return f;
  };
  const euros = n => '€'.repeat(Math.max(1, Math.min(4, n || 1)));
  const date = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', {day: '2-digit', month: 'short', year: 'numeric'}).replace('.', '');
  const STAR = '<path d="M12 2.6l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8z"/>';
  // Each star fills on its own (a 4 is exactly four stars at any size, whatever the gaps).
  const stars = value => {
    const v = Math.max(0, Math.min(5, Number(value) || 0));
    const box = el('span', {className: 'stars'});
    box.innerHTML = Array.from({length: 5}, (_, i) => {
      const fill = Math.max(0, Math.min(1, v - i)) * 100;
      return `<span class="star"><svg viewBox="0 0 24 24" aria-hidden="true">${STAR}</svg><span class="star-on" style="width:${fill}%"><svg viewBox="0 0 24 24" aria-hidden="true">${STAR}</svg></span></span>`;
    }).join('');
    box.setAttribute('role', 'img');
    box.setAttribute('aria-label', `${v.toLocaleString('es-ES')} de 5 estrellas`);
    return box;
  };

  // ---------------------------------------------------------------- menu (mobile)
  const sheet = $('.sheet'), open = $('.menu-btn');
  if (sheet && open) {
    const close = $('[data-close]', sheet);
    const set = on => { sheet.classList.toggle('is-open', on); open.setAttribute('aria-expanded', String(on)); document.documentElement.style.overflow = on ? 'hidden' : ''; if (on) close.focus(); else open.focus(); };
    open.addEventListener('click', () => set(true));
    close.addEventListener('click', () => set(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet.classList.contains('is-open')) set(false); });
  }

  // ---------------------------------------------------------------- instagram
  for (const a of $$('[data-ig]')) { a.href = INSTAGRAM_URL; if (a.hasAttribute('data-ig-text')) a.textContent = INSTAGRAM_USER; }

  // ---------------------------------------------------------------- published content
  // site-club.js fills these with what members publish (newest first), on top of the lists above.
  let waiting = true; // Instagram's photos are still on their way
  const club = {looks: [], planes: [], juegos: [], fotos: [], sitios: [], instagram: []};
  const byDate = list => list.sort((a, b) => String(b.fecha || b.created_at || '').localeCompare(String(a.fecha || a.created_at || '')));
  const allLooks = () => [...club.looks, ...LOOKS];
  // The carrete follows Instagram (instagram.json, synced every few hours) plus photos uploaded here.
  const allFotos = () => [...byDate([...club.instagram, ...club.fotos]), ...FOTOS];
  const allPlanes = () => [...club.planes, ...PLANES].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const allJuegos = () => [...club.juegos, ...JUEGOS];
  const allSitios = () => [...club.sitios, ...SITIOS];
  // What an empty list says instead of placeholders.
  const nothing = (text, tag = 'p') => el(tag, {className: 'empty-note muted', textContent: text});
  // Delete control for an entry the signed-in person may remove (set by site-club.js).
  const tools = entry => (entry.id && window.BBSite.tools) ? window.BBSite.tools(entry) : null;

  // ---------------------------------------------------------------- home
  function renderHome() {
    const latest = $('[data-latest]');
    if (latest) { const recent = allFotos().slice(0, 5); latest.replaceChildren(...(recent.length ? recent.map(f => slot(f, f.alto ? `1 / ${f.alto}` : '')) : waiting ? [] : [nothing('Todavía no hay fotos.')])); }
    const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;
    const counts = {moda: n(allLooks().length, 'look', 'looks'), ocio: n(allPlanes().length, 'plan', 'planes'), fotos: n(allFotos().length, 'foto', 'fotos'), sitios: n(allSitios().length, 'sitio', 'sitios')};
    for (const c of $$('[data-count]')) c.textContent = counts[c.dataset.count] || '';
    // Each section's hover picture is its latest real photo; with none, no picture.
    const pictures = {Moda: allLooks()[0], Fotos: allFotos()[0], Sitios: allSitios().find(x => (x.fotos || []).length)};
    for (const thumb of $$('[data-thumb]')) {
      const pick = pictures[thumb.dataset.thumb];
      const src = pick?.src || pick?.fotos?.[0];
      thumb.replaceChildren(...(src ? [slot({src, alt: ''})] : []));
      thumb.hidden = !src;
    }
  }

  // ---------------------------------------------------------------- moda
  // A lookbook: one plate per look, as tall as the screen. Its paper takes the colour of the garment, the name
  // runs huge behind the photo as you scroll, and the garments are on a sewn label.
  // tono: hue (0-360) of the look; without it, the strongest colour of the photo; with none, plain paper.
  async function toneOf(src) {
    try {
      const img = new Image(); img.crossOrigin = 'anonymous'; img.src = src; await img.decode();
      const canvas = el('canvas', {width: 24, height: 30}), ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, 24, 30);
      const dots = ctx.getImageData(0, 0, 24, 30).data; let x = 0, y = 0, all = 0;
      for (let i = 0; i < dots.length; i += 4) {
        const [r, g, b] = [dots[i], dots[i + 1], dots[i + 2]], high = Math.max(r, g, b), c = high - Math.min(r, g, b);
        if (c < 18) continue;
        const hue = (high === r ? ((g - b) / c + 6) % 6 : high === g ? (b - r) / c + 2 : (r - g) / c + 4) * Math.PI / 3, weight = c * c;
        x += Math.cos(hue) * weight; y += Math.sin(hue) * weight; all += weight;
      }
      return all > 6e4 ? Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360) : null;
    } catch { return null; }
  }
  const dye = (plate, tone) => { if (tone != null) { plate.style.setProperty('--tone', tone); plate.style.setProperty('--dye', 1); } };
  function renderLooks() {
    const box = $('[data-looks]');
    if (!box) return;
    const list = allLooks(), two = n => String(n).padStart(2, '0');
    box.classList.toggle('is-empty', !list.length);
    if (!list.length) { box.replaceChildren(nothing('Todavía no hay looks.')); return; }
    box.replaceChildren(...list.map((look, i) => {
      const photo = el('button', {type: 'button', className: 'plate-photo'}, [slot({src: look.src, label: look.nombre, alt: look.alt})]);
      photo.setAttribute('aria-label', `Ver ${look.nombre} en grande`);
      photo.addEventListener('click', () => showPhoto(look, photo, [look.nombre]));
      const run = el('p', {className: 'plate-run wide', textContent: Array(6).fill(look.nombre).join(' ')});
      run.setAttribute('aria-hidden', 'true');
      const plate = el('article', {className: 'plate'}, [run, el('div', {className: 'plate-set rise'}, [photo,
        el('div', {className: 'plate-tag'}, [
          el('p', {className: 'plate-num micro', textContent: `${two(i + 1)} / ${two(list.length)}`}),
          el('h2', {className: 'wide', textContent: look.nombre}),
          el('ul', {}, (look.prendas || []).map(p => { const [what, ...brand] = p.split(' · '); return el('li', {}, [el('span', {textContent: what}), brand.length ? el('span', {textContent: brand.join(' · ')}) : null]); })),
          tools(look),
        ])])]);
      if (look.tono != null) dye(plate, look.tono); else if (look.src) toneOf(look.src).then(tone => dye(plate, tone));
      return plate;
    }));
    turnPlates();
  }
  // Each plate stays while the next one slides over it; one taller than the screen first shows its end.
  function turnPlates() {
    const plates = $$('.plate'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let top = plates[0] ? plates[0].parentElement.getBoundingClientRect().top : 0;
    for (const plate of plates) {
      const tall = plate.offsetHeight;
      plate.style.top = `${Math.min(0, innerHeight - tall)}px`;
      if (!calm) plate.firstChild.style.transform = `translate3d(${(-12 + Math.max(-1.1, Math.min(1.1, top / innerHeight)) * 26).toFixed(2)}vw, var(--lift), 0)`;
      top += tall;
    }
  }
  if ($('[data-looks]')) {
    let due = false;
    const turn = () => { if (due) return; due = true; requestAnimationFrame(() => { due = false; turnPlates(); }); };
    addEventListener('scroll', turn, {passive: true}); addEventListener('resize', turn);
  }

  // ---------------------------------------------------------------- ocio
  // Game covers: site/juegos/catalogo.json (scripts/build-game-covers.py) and a match by name,
  // forgiving accents, case, spaces and the usual nicknames (cod, gta 5, fifa...).
  const norm = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const COVERS = 3; // bump after rebuilding the covers
  let catalog = null;
  const loadCatalog = () => (catalog ||= fetch(`juegos/catalogo.json?v=${COVERS}`).then(r => (r.ok ? r.json() : [])).catch(() => []));
  // Every game the name fits, best first: «battlefield» lists all the Battlefields, BF6 first.
  const matchGames = async name => {
    const n = norm(name), squeezed = n.replace(/ /g, '');
    if (n.length < 2) return [];
    const scored = [];
    for (const game of await loadCatalog()) {
      let top = 0;
      for (const alias of [game.nombre, ...game.alias].map(norm)) {
        const a = alias.replace(/ /g, '');
        top = Math.max(top, n === alias || squeezed === a ? 1000
          : ` ${n} `.includes(` ${alias} `) ? 500 + alias.length
          : a.length >= 5 && squeezed.includes(a) ? 300 + a.length
          : n.length >= 3 && ` ${alias} `.includes(` ${n} `) ? 200 + n.length
          : n.length >= 4 && alias.startsWith(n) ? 100 + n.length : 0);
      }
      if (top) scored.push([top, game]);
    }
    return scored.sort((x, y) => y[0] - x[0]).map(([, game]) => game);
  };
  const matchGame = async name => (await matchGames(name))[0] || null;
  // portada: a catalogue id, 'sin' (the author said «No es este») or empty (look it up by name now).
  const coverImg = id => el('img', {src: `juegos/${id}.jpg?v=${COVERS}`, alt: '', decoding: 'async'});
  const cover = g => {
    if (g.portada && g.portada !== 'sin') return el('figure', {className: 'game-cover'}, [coverImg(g.portada)]);
    const f = el('figure', {className: 'game-cover is-blank'});
    f.innerHTML = PAD;
    if (!g.portada) matchGame(g.nombre).then(match => { if (match && match.img !== false) { f.className = 'game-cover'; f.replaceChildren(coverImg(match.id)); } });
    return f;
  };
  // A controller for games outside the catalogue.
  const PAD = '<svg viewBox="0 0 64 40" aria-hidden="true"><path d="M18 4h28c8 0 13 6 15 16l2 9c1 6-3 9-7 9-3 0-5-2-8-6l-2-3H18l-2 3c-3 4-5 6-8 6-4 0-8-3-7-9l2-9C5 10 10 4 18 4z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M17 14v10M12 19h10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="44" cy="15" r="2.4" fill="currentColor"/><circle cx="50" cy="21" r="2.4" fill="currentColor"/></svg>';
  // Group invite links (only members get them from the server): the button names the app.
  const inviteApp = url => (/whatsapp|wa\.me/.test(url) ? 'WhatsApp' : /t\.me|telegram/.test(url) ? 'Telegram' : /discord/.test(url) ? 'Discord' : 'el grupo');
  const invite = url => (url ? el('a', {className: 'invite', href: url, target: '_blank', rel: 'noopener noreferrer', textContent: `Unirse en ${inviteApp(url)}`}) : null);
  const filters = {planes: 'Todos', juegos: 'Todas', fotos: 'Todas', sitios: 'Todos'};
  const chips = (box, names, key, again) => {
    if (!names.includes(filters[key])) filters[key] = names[0];
    box.replaceChildren(...names.map(n => el('button', {type: 'button', className: 'chip', textContent: n, onclick: () => { filters[key] = n; again(); for (const node of $$('.rise:not(.is-in)')) node.classList.add('is-in', 'instant'); markLoaded(); }})));
    $$('button', box).forEach(b => b.setAttribute('aria-pressed', String(b.textContent === filters[key])));
  };
  // Planes: the next one is a big sheet torn off a calendar, then the ones after it, then what is already done.
  const isoDay = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const dayOf = iso => new Date(`${iso}T12:00:00`);
  const inWords = (iso, options) => dayOf(iso).toLocaleDateString('es-ES', options).replace('.', '');
  const countdown = iso => { const n = Math.round((dayOf(iso) - dayOf(isoDay(new Date()))) / 864e5); return n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`; };
  const planFoot = p => [p.nota ? el('p', {className: 'plan-note', textContent: p.nota}) : null, el('div', {className: 'plan-foot'}, [invite(p.invitacion), p.quien ? el('span', {className: 'micro', textContent: p.quien}) : null, tools(p)])];
  const sheetOf = (iso, corner, name, rest) => el('article', {className: 'sheet-day rise'}, [
    el('p', {className: 'sheet-top micro'}, [el('span', {textContent: inWords(iso, {weekday: 'long'})}), el('span', {textContent: corner})]),
    el('p', {className: 'sheet-num wide', textContent: String(dayOf(iso).getDate())}),
    el('div', {className: 'sheet-text'}, [el('p', {className: 'sheet-month wide', textContent: inWords(iso, {month: 'long'})}), el('h3', {className: 'wide', textContent: name}), ...rest]),
  ]);
  function renderPlanes() {
    const box = $('[data-planes]'), planTypes = $('[data-tipos-plan]');
    if (!box || !planTypes) return;
    const all = allPlanes(), kinds = [...new Set(all.map(p => p.tipo))], today = isoDay(new Date());
    chips(planTypes, ['Todos', ...kinds], 'planes', renderPlanes);
    planTypes.hidden = kinds.length < 2;
    const list = all.filter(p => filters.planes === 'Todos' || p.tipo === filters.planes);
    const next = list.filter(p => p.fecha >= today).reverse(), done = list.filter(p => p.fecha < today), parts = [];
    if (next.length) parts.push(sheetOf(next[0].fecha, `${next[0].tipo} · ${countdown(next[0].fecha)}`, next[0].plan, planFoot(next[0])));
    else if (filters.planes === 'Todos') {
      // Nothing coming: the sheet is next Saturday's, still free.
      const saturday = new Date(); saturday.setDate(saturday.getDate() + (6 - saturday.getDay()));
      parts.push(sheetOf(isoDay(saturday), countdown(isoDay(saturday)), 'Sábado libre', [el('p', {className: 'plan-note', textContent: `${all.length ? 'No hay nada apuntado.' : 'Todavía no hay planes.'} ${window.BBSite?.who ? 'Añade el primero.' : 'Entra y añade el primero.'}`})]));
      parts[0].classList.add('is-free');
    }
    if (next.length > 1) parts.push(el('ul', {className: 'days'}, next.slice(1).map(p => el('li', {className: 'rise'}, [
      el('p', {className: 'day-date'}, [el('span', {className: 'wide', textContent: String(dayOf(p.fecha).getDate())}), el('span', {className: 'micro', textContent: `${inWords(p.fecha, {month: 'short'})} · ${inWords(p.fecha, {weekday: 'long'})}`})]),
      el('div', {}, [el('h3', {className: 'wide', textContent: p.plan}), ...planFoot(p)]),
      el('p', {className: 'day-kind micro', textContent: `${p.tipo} · ${countdown(p.fecha)}`}),
    ]))));
    if (done.length) parts.push(el('h3', {className: 'done-title micro', textContent: 'Ya hechos'}), el('ul', {className: 'done'}, done.map(p => el('li', {}, [
      el('span', {className: 'done-date', textContent: date(p.fecha)}),
      el('span', {}, [el('b', {textContent: p.plan}), p.nota ? ` ${p.nota}` : '']),
      el('span', {className: 'done-who'}, [[p.tipo, p.quien].filter(Boolean).join(' · '), tools(p)]),
    ]))));
    box.replaceChildren(...parts);
  }
  function renderJuegos() {
    const box = $('[data-juegos]'), hint = $('[data-invite-hint]'), platforms = $('[data-plataformas]');
    if (!box) return;
    const list = allJuegos();
    if (platforms) chips(platforms, ['Todas', ...PLATAFORMAS.filter(x => list.some(g => (g.plataformas || []).includes(x)))], 'juegos', renderJuegos);
    if (hint) hint.hidden = Boolean(window.BBSite?.who);
    if (!list.length) { if (platforms) platforms.replaceChildren(); box.replaceChildren(nothing('Nadie busca gente para jugar todavía. Entra y publica el primero.')); return; }
    const shown = list.filter(g => filters.juegos === 'Todas' || (g.plataformas || []).includes(filters.juegos));
    box.replaceChildren(...shown.map(g => el('article', {className: 'game rise'}, [
      cover(g),
      el('ul', {className: 'game-platforms micro', ariaLabel: 'Plataformas'}, (g.plataformas || []).map(x => el('li', {textContent: x}))),
      el('h3', {className: 'wide', textContent: g.nombre}),
      g.nota ? el('p', {className: 'game-note', textContent: g.nota}) : null,
      el('div', {className: 'game-foot'}, [invite(g.invitacion), g.quien ? el('span', {className: 'by micro', textContent: g.quien}) : null, tools(g)]),
    ])));
    if (hint) hint.hidden = Boolean(window.BBSite?.who);
  }

  // ---------------------------------------------------------------- fotos
  const viewer = $('.viewer');
  // A photo grows out of its place in the wall and goes back to it: same picture, no jump.
  const EASE = 'cubic-bezier(.2, .8, .2, 1)', still = matchMedia('(prefers-reduced-motion: reduce)');
  let origin = null, closing = false, opening = 0;
  // The wall behind the photo: its own average colour, taken down to almost black and never loud.
  const shadeOf = img => {
    try {
      const canvas = el('canvas', {width: 12, height: 12}), ctx = canvas.getContext('2d'), sum = [0, 0, 0];
      ctx.drawImage(img, 0, 0, 12, 12);
      const dots = ctx.getImageData(0, 0, 12, 12).data;
      for (let i = 0; i < dots.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += dots[i + c] / 144;
      const mean = (sum[0] + sum[1] + sum[2]) / 3 || 1;
      return `rgb(${sum.map(v => Math.round(Math.max(10, Math.min(38, 22 + (v / mean - 1) * 26)))).join(' ')})`;
    } catch { return ''; } // a photo from another server does not let itself be read: plain ink
  };
  const bigPhoto = () => $('[data-viewer-slot] img', viewer);
  const around = () => [$('[data-viewer-close]', viewer), $('[data-viewer-cap]', viewer)];
  // What makes the photo, laid out at `box`, look like its place in the wall: same spot, size and crop.
  const inPlace = (box, place) => {
    const scale = Math.max(place.width / box.width, place.height / box.height);
    const x = place.left + place.width / 2 - box.left - box.width / 2, y = place.top + place.height / 2 - box.top - box.height / 2;
    return {transform: `translate(${x}px, ${y}px) scale(${scale})`, clipPath: `inset(${Math.max(0, (box.height - place.height / scale) / 2)}px ${Math.max(0, (box.width - place.width / scale) / 2)}px)`};
  };
  const REST = {transform: 'none', clipPath: 'inset(0px 0px)'};
  const inSight = r => r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
  const settle = () => { if (origin) origin.style.visibility = ''; origin = null; closing = false; viewer.classList.remove('is-moving', 'is-closing'); };
  const painted = img => Promise.race([img.decode().catch(() => {}), new Promise(done => setTimeout(done, 400))]);
  const frames = () => new Promise(done => { requestAnimationFrame(() => requestAnimationFrame(done)); setTimeout(done, 120); });
  async function openPhoto(place) {
    const img = bigPhoto(), turn = ++opening;
    if (img) {
      img.loading = 'eager';
      img.decoding = 'sync';
      // It is the picture of the wall, so it is there already; a slow one opens anyway.
      await painted(img);
      if (turn !== opening || viewer.open) return;
      viewer.style.setProperty('--shade', shadeOf(img) || '#141413');
    }
    viewer.showModal();
    if (still.matches || !img) return;
    const box = img.getBoundingClientRect(), spot = place?.getBoundingClientRect();
    for (const node of around()) node.animate([{opacity: 0}, {opacity: 1}], {duration: 260, delay: 160, fill: 'backwards', easing: 'ease'});
    if (!box.width || !spot || !inSight(spot)) { img.animate([{opacity: 0}, {opacity: 1}], {duration: 260, easing: 'ease'}); return; }
    origin = place; origin.style.visibility = 'hidden';
    viewer.classList.add('is-moving');
    const move = img.animate([inPlace(box, spot), REST], {duration: 460, easing: EASE});
    move.finished.then(() => { if (!closing) viewer.classList.remove('is-moving'); }, () => {});
  }
  function showPhoto(photo, from, caption) {
    if (!viewer) return;
    $('[data-viewer-slot]', viewer).replaceChildren(slot(photo));
    $('[data-viewer-cap]', viewer).replaceChildren(...caption);
    openPhoto($('.slot', from));
  }
  async function closePhoto() {
    if (!viewer.open || closing) return;
    const img = bigPhoto();
    $('audio', viewer)?.pause();
    if (still.matches || !img) { viewer.close(); return; }
    closing = true;
    // It may still be opening: it turns back from wherever it is.
    const {transform, clipPath} = getComputedStyle(img), now = {transform, clipPath: clipPath === 'none' ? REST.clipPath : clipPath};
    for (const move of img.getAnimations()) move.cancel();
    viewer.classList.add('is-moving', 'is-closing');
    const spot = origin?.isConnected && origin.getBoundingClientRect(), run = {duration: 320, easing: EASE, fill: 'both'};
    const moves = around().map(node => node.animate([{opacity: 0}], {duration: 120, fill: 'both'}));
    moves.push(spot && inSight(spot) ? img.animate([now, inPlace(img.getBoundingClientRect(), spot)], run) : img.animate([{opacity: 1}, {opacity: 0}], {...run, duration: 200}));
    await Promise.all(moves.map(move => move.finished)).catch(() => {});
    // The browser lets go of hidden pictures and shows a blank until it has them again: the one in the wall
    // comes back while the big one still covers it, and only then does the big one go.
    if (origin) { origin.style.visibility = ''; const small = $('img', origin); if (small) await painted(small); await frames(); }
    if (viewer.open) viewer.close();
    for (const move of moves) move.cancel();
  }
  if (viewer) {
    viewer.addEventListener('close', () => { $('audio', viewer)?.pause(); settle(); });
    viewer.addEventListener('cancel', e => { if (e.target === viewer) { e.preventDefault(); closePhoto(); } });
    $('[data-viewer-close]', viewer).addEventListener('click', closePhoto);
    viewer.addEventListener('click', e => { if (e.target === viewer || e.target.closest('.viewer-back')) closePhoto(); });
  }
  // Instagram does not give other sites the music of a photo. The post names its song («🎵 Artista - Canción»)
  // and the sync finds Apple Music's 30-second preview, which plays only when asked.
  const ICON = {play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zM13 5h4v14h-4z'};
  const song = m => {
    const name = el('span', {className: 'song-name'}, [el('b', {textContent: m.titulo}), m.artista || '']);
    if (!m.escucha) return el('span', {className: 'song'}, ['♪', name]);
    const audio = el('audio', {src: m.escucha, preload: 'none'}), button = el('button', {type: 'button', className: 'song-play'});
    const paint = () => { button.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="${audio.paused ? ICON.play : ICON.pause}"/></svg>`; button.setAttribute('aria-label', `${audio.paused ? 'Escuchar' : 'Parar'} ${m.titulo}`); };
    for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, paint);
    button.addEventListener('click', () => { if (audio.paused) audio.play().catch(paint); else audio.pause(); });
    paint();
    return el('span', {className: 'song'}, [button, name, el('a', {href: m.enlace, target: '_blank', rel: 'noopener', textContent: 'Apple Music'}), audio]);
  };
  // Fotos: the latest ones are a reel that runs sideways as you scroll (by finger on the phone), in a dark room
  // that takes the shade of the photo in the middle, with its date huge behind. Older ones go to the wall below.
  const REEL = 10;
  const photoButton = f => {
    const photo = slot(f, f.alto ? `1 / ${f.alto}` : ''), img = $('img', photo);
    // Once in, it is repainted whole at once: never a blank while the page moves around it.
    if (img) { const keep = () => { img.decoding = 'sync'; turnReel(); }; if (img.complete && img.naturalWidth) img.decoding = 'sync'; else img.addEventListener('load', keep, {once: true}); }
    const b = el('button', {type: 'button'}, [photo]);
    b.setAttribute('aria-label', `Ver ${f.label}, carrete ${f.carrete}`);
    b.addEventListener('click', () => showPhoto(f, b, f.enlace
      ? [f.musica ? song(f.musica) : '', f.texto ? el('span', {className: 'viewer-text', textContent: f.texto}) : '', el('a', {href: f.enlace, target: '_blank', rel: 'noopener', textContent: f.video ? 'Ver el vídeo en Instagram' : 'Ver en Instagram'})]
      : [`${f.label} · ${f.carrete}`, tools(f) || '']));
    return b;
  };
  const songTag = f => (f.musica ? `♪ ${f.musica.titulo}${f.musica.artista ? ` · ${f.musica.artista}` : ''}` : '');
  const photoDay = f => String(f.fecha || f.created_at || '').slice(0, 10);
  function renderFotos() {
    const reel = $('[data-reel]'), masonry = $('[data-fotos]'), rolls = $('[data-carretes]');
    if (!reel || !masonry || !rolls) return;
    const list = allFotos(), names = [...new Set(list.map(f => f.carrete))];
    chips(rolls, ['Todas', ...names], 'fotos', renderFotos);
    rolls.hidden = names.length < 2;
    const shown = list.filter(f => filters.fotos === 'Todas' || f.carrete === filters.fotos), old = shown.slice(REEL);
    $('[data-archive]').hidden = !old.length;
    masonry.replaceChildren(...old.map(f => { const b = photoButton(f); if (f.musica) b.append(el('span', {className: 'song-tag', textContent: songTag(f)})); return b; }));
    if (!list.length) { reel.replaceChildren(...(waiting ? [] : [el('div', {className: 'wrap'}, [nothing('Todavía no hay fotos.')])])); reel.style.height = ''; return; }
    const day = el('p', {className: 'reel-day wide'}); day.setAttribute('aria-hidden', 'true');
    const track = el('div', {className: 'reel-track'}, shown.slice(0, REEL).map((f, i) => {
      const day = photoDay(f), words = songTag(f) || (f.label === 'Instagram' || !/[\p{L}\d]/u.test(f.label) ? '' : f.label);
      const frame = el('figure', {className: 'frame'}, [photoButton(f), el('figcaption', {className: 'micro'}, [el('span', {textContent: [String(shown.length - i).padStart(2, '0'), day ? date(day) : ''].filter(Boolean).join(' · ')}), words ? el('span', {textContent: words}) : null])]);
      frame.dataset.day = day ? inWords(day, {day: 'numeric', month: 'short'}) : '';
      return frame;
    }));
    reel.replaceChildren(el('div', {className: 'reel-stage'}, [day, track]));
    track.addEventListener('scroll', () => turnReel(), {passive: true});
    // Tabbing to a photo that is still to come brings the page to it.
    track.addEventListener('focusin', event => {
      const travel = track.scrollWidth - innerWidth;
      if (!wideReel.matches || travel <= 0 || !event.target.matches(':focus-visible')) return;
      const frame = event.target.closest('.frame');
      track.scrollLeft = 0;
      scrollTo(0, reel.getBoundingClientRect().top + scrollY + Math.max(0, Math.min(travel, frame.offsetLeft + frame.offsetWidth / 2 - innerWidth / 2)));
    });
    turnReel();
  }
  const wideReel = matchMedia('(min-width: 900px) and (prefers-reduced-motion: no-preference)');
  function turnReel() {
    const reel = $('[data-reel]'), track = reel && $('.reel-track', reel);
    if (!track) return;
    const travel = Math.max(0, track.scrollWidth - innerWidth);
    reel.classList.toggle('is-driven', wideReel.matches);
    if (wideReel.matches) {
      reel.style.height = `${innerHeight + travel}px`;
      track.style.transform = `translate3d(${-Math.max(0, Math.min(travel, -reel.getBoundingClientRect().top)).toFixed(1)}px, 0, 0)`;
    } else { reel.style.height = ''; track.style.transform = ''; }
    // The photo that counts goes from the first one, at the left, to the last, at the right.
    const gone = wideReel.matches ? -reel.getBoundingClientRect().top : track.scrollLeft, end = wideReel.matches ? travel : track.scrollWidth - track.clientWidth;
    const eye = innerWidth * (end > 0 ? Math.max(0, Math.min(1, gone / end)) : 0);
    let best = null, near = Infinity;
    for (const frame of track.children) { const r = frame.getBoundingClientRect(), far = Math.abs(r.left + r.width / 2 - eye); if (far < near) { near = far; best = frame; } }
    if (!best) return;
    const day = $('.reel-day', reel), img = $('img', best);
    if (day.textContent !== best.dataset.day) day.textContent = best.dataset.day;
    if (img?.naturalWidth) document.body.style.setProperty('--room', best.dataset.shade ||= shadeOf(img) || '#171614');
  }
  if ($('[data-reel]')) {
    let due = false;
    const turn = () => { if (due) return; due = true; requestAnimationFrame(() => { due = false; turnReel(); }); };
    addEventListener('scroll', turn, {passive: true}); addEventListener('resize', turn);
  }

  // ---------------------------------------------------------------- sitios
  let rankingRead = false, rankingButton = null;
  function rankingShare(types) {
    if (!rankingButton) {
      rankingButton = el('button', {type: 'button', className: 'share-review share-ranking', textContent: 'Compartir ranking'});
      rankingButton.addEventListener('click', async () => {
        const kind = filters.sitios, url = `${location.origin}${location.pathname}${kind === 'Todos' ? '' : `?tipo=${encodeURIComponent(kind)}`}`;
        const text = kind === 'Todos' ? 'Los mejores sitios según Big Boy Rules' : `Top ${kind.toLowerCase()} según Big Boy Rules`;
        const say = word => { rankingButton.textContent = word; setTimeout(() => { rankingButton.textContent = 'Compartir ranking'; }, 2200); };
        try { if (navigator.share) { await navigator.share({title: 'Big Boy Rules', text, url}); return; } await navigator.clipboard.writeText(url); say('Enlace copiado'); }
        catch (error) { if (error?.name !== 'AbortError') say('No se pudo compartir'); }
      });
    }
    if (rankingButton.previousElementSibling !== types) types.after(rankingButton);
  }
  function renderSitios() {
    const spots = $('[data-sitios]'), types = $('[data-tipos]');
    if (!spots || !types) return;
    const all = allSitios();
    if (!all.length) { types.replaceChildren(); spots.replaceChildren(nothing('Todavía no hay reseñas. Entra y añade la primera.', 'li')); return; }
    // A ranking has its own address (sitios.html?tipo=Hamburguesería), to share it as it is.
    const kinds = ['Todos', ...new Set(all.map(s => s.tipo))], asked = new URLSearchParams(location.search).get('tipo');
    if (asked && !rankingRead && kinds.includes(asked)) filters.sitios = asked;
    rankingRead = true;
    chips(types, kinds, 'sitios', () => { const url = new URL(location.href); if (filters.sitios === 'Todos') url.searchParams.delete('tipo'); else url.searchParams.set('tipo', filters.sitios); history.replaceState(history.state, '', url); renderSitios(); });
    rankingShare(types);
    const list = all.filter(s => filters.sitios === 'Todos' || s.tipo === filters.sitios).sort((a, b) => b.estrellas - a.estrellas);
    spots.replaceChildren(...list.map((s, i) => el('li', {className: 'spot rise'}, [
      // Score card: the overall mark as a big number over its stars, then one line per rating.
      el('div', {className: 'spot-score'}, [
        el('div', {className: 'score-main'}, [
          el('p', {className: 'score-num wide'}, [mark(s.estrellas), el('span', {textContent: '/5'})]),
          stars(s.estrellas),
        ]),
        s.calidad ? el('dl', {className: 'score-parts'}, [['Calidad', s.calidad], ['Precio', s.precioEstrellas], ['Servicio', s.servicio]].filter(([, v]) => v).map(([label, v]) =>
          el('div', {}, [el('dt', {className: 'micro', textContent: label}), el('dd', {}, [stars(v), el('span', {className: 'score-part-num', textContent: mark(v)})])]))) : null,
      ]),
      el('h3', {className: 'spot-name wide'}, [s.lat != null && s.lng != null ? el('a', {href: `mapa.html#sitio-${encodeURIComponent(s.id ?? s.nombre)}`, textContent: s.nombre}) : s.nombre]),
      el('div', {className: 'spot-meta micro'}, [el('span', {className: 'spot-rank', textContent: `N.º ${i + 1}`}), el('span', {textContent: s.tipo}), s.zona ? el('span', {textContent: s.zona}) : null, s.precio ? el('span', {textContent: euros(s.precio)}) : null]),
      el('div', {className: 'spot-side'}, [
        (s.fotos || []).length ? el('div', {className: 'spot-photos'}, s.fotos.map(src => el('figure', {className: 'slot spot-photo'}, [el('img', {src, alt: `Foto de ${s.nombre}`, loading: 'lazy', decoding: 'async'})]))) : null,
        el('p', {className: 'spot-says', textContent: s.dice}),
        el('div', {className: 'spot-foot'}, [
          el('span', {textContent: `Lo recomienda ${s.quien}${s.fecha ? ` · ${date(s.fecha)}` : ''}`}),
          s.direccion ? el('span', {textContent: s.direccion}) : null,
          s.mapa ? el('a', {href: s.mapa, target: '_blank', rel: 'noopener', textContent: 'Cómo llegar'}) : null,
          s.lat != null && s.lng != null ? el('a', {href: `mapa.html#sitio-${encodeURIComponent(s.id ?? s.nombre)}`, textContent: 'Ver en el mapa'}) : null,
          shareButton(s),
          tools(s),
        ]),
      ]),
    ])));
  }

  const firstLine = text => { const line = String(text || '').split('\n')[0].trim(); return line.length > 40 ? `${line.slice(0, 39)}…` : line; };
  // One more try if the first fails (a bad moment of the phone's connection); only then is it said that there are none.
  const loadInstagram = tries => fetch('instagram.json', {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(data => {
    club.instagram = (data?.posts || []).map(p => ({...p, carrete: 'Instagram', label: firstLine(p.texto) || 'Instagram', alt: String(p.texto || '').slice(0, 200) || 'Publicación de Instagram de The Big Boy Rules', alto: p.alto / p.ancho}));
    waiting = false;
    renderAll();
  }).catch(() => { if (tries) setTimeout(() => loadInstagram(tries - 1), 1500); else { waiting = false; renderAll(); } });
  loadInstagram(1);

  // Photos fade in once loaded instead of popping in one by one (see html.js .slot img in site.css).
  const markLoaded = () => $$('.slot img').forEach(img => { if (img.complete) img.classList.add('is-loaded'); });
  document.addEventListener('load', e => { if (e.target.tagName === 'IMG') e.target.classList.add('is-loaded'); }, true);
  document.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.classList.add('is-loaded'); }, true);

  // Redraw only when what is shown changed (new content or who is signed in): rebuilding the
  // photos makes them fade in again, which reads as a blink.
  let shown = '';
  function renderAll() {
    const key = JSON.stringify([club, waiting, window.BBSite?.who || null]);
    if (key === shown) return;
    shown = key;
    renderHome(); renderLooks(); renderPlanes(); renderJuegos(); renderFotos(); renderSitios(); window.BBSite.renderMapa?.(); reveal(); markLoaded(); arrive();
  }
  // Sharing a review: its own page (r/<name>-<id>, made by .github/resenas.mjs) shows the photo and the mark
  // in WhatsApp and the like, and sends whoever opens it to the map with the review open.
  // The address is made the same way as in resenas.mjs.
  const shareSlug = r => `${String(r.nombre || 'sitio').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'sitio'}-${String(r.id || r.clave).replace(/-/g, '').slice(0, 8)}`;
  // Reviews from the database have an id; the ones written into this file, a fixed clave.
  const shareable = r => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(String(r?.id || '')) || /^[0-9a-f]{8}$/.test(String(r?.clave || ''));
  function shareButton(r) {
    if (!shareable(r)) return null;
    const button = el('button', {type: 'button', className: 'share-review', textContent: 'Compartir'});
    button.addEventListener('click', async () => {
      const url = `${location.origin}/r/${shareSlug(r)}`, text = `${r.nombre}: ${mark(r.estrellas)}/5 según ${r.quien || r.autor || 'el club'}`;
      try {
        if (navigator.share) { await navigator.share({title: r.nombre, text, url}); return; }
        await navigator.clipboard.writeText(url);
        button.textContent = 'Enlace copiado';
        setTimeout(() => { button.textContent = 'Compartir'; }, 2200);
      } catch (error) {
        if (error?.name === 'AbortError') return;
        button.textContent = 'No se pudo compartir';
        setTimeout(() => { button.textContent = 'Compartir'; }, 2200);
      }
    });
    return button;
  }

  window.BBSite = {club, renderAll, shareButton, el, $, $$, stars, average, mark, plataformas: PLATAFORMAS, sitios: allSitios, planes: allPlanes, euros, date, countdown, matchGame, matchGames, cover, carretes: () => [...new Set(allFotos().map(f => f.carrete))], tools: null, who: null};

  // ---------------------------------------------------------------- cookie notice
  // Only technical storage is used, so this informs rather than asks. Shown once.
  const NOTE_KEY = 'bbr-cookies';
  let seen = false;
  try { seen = localStorage.getItem(NOTE_KEY) === '1'; } catch {}
  if (!seen && !/cookies\.html$/.test(location.pathname)) {
    const note = el('aside', {className: 'cookie-note', role: 'region'}, [
      el('p', {}, ['Solo guardamos lo imprescindible para que la web funcione. Nada de publicidad ni rastreo. ', el('a', {href: 'cookies.html', textContent: 'Más información'})]),
      el('button', {type: 'button', className: 'btn btn-solid', textContent: 'Entendido', onclick: () => { try { localStorage.setItem(NOTE_KEY, '1'); } catch {} note.classList.add('is-gone'); setTimeout(() => note.remove(), 300); }}),
    ]);
    note.setAttribute('aria-label', 'Aviso de cookies');
    document.body.append(note);
  }

  // ---------------------------------------------------------------- app version on offer
  // release-all.sh writes /version.json each time it publishes a new APK.
  const versionLine = $('[data-app-version]');
  if (versionLine) fetch('/version.json', {cache: 'no-cache'}).then(r => (r.ok ? r.json() : null)).then(v => {
    if (!v?.version) return;
    versionLine.textContent = `Android · versión ${v.version}${v.fecha ? ` · ${date(v.fecha)}` : ''}`;
    versionLine.hidden = false;
  }).catch(() => {});

  // ---------------------------------------------------------------- the name fills its line exactly
  function fit() {
    for (const node of $$('.hero-mark, .moda-mark')) {
      const box = node.parentElement, style = getComputedStyle(box);
      const room = Math.min(box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight), 1520);
      node.style.fontSize = '100px';
      node.style.display = 'inline-block'; node.style.width = 'max-content';
      const width = node.getBoundingClientRect().width;
      node.style.display = node.style.width = '';
      if (width && room) node.style.fontSize = `${Math.floor((100 * room / width) * 100) / 100}px`;
    }
  }
  // The page shows itself in one go once the content is built, the font is in and the name is sized.
  const ready = () => { fit(); document.documentElement.classList.add('ready'); };
  fit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ready, ready); else ready();
  let fitFrame = 0;
  addEventListener('resize', () => { cancelAnimationFrame(fitFrame); fitFrame = requestAnimationFrame(fit); });

  // ---------------------------------------------------------------- one motion moment
  function reveal() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { $$('.rise').forEach(n => n.classList.add('is-in')); return; }
    const fresh = $$('.rise:not(.is-in)');
    // On arrival, what is already on screen appears with the page; only what you scroll to rises.
    if (!document.documentElement.classList.contains('ready')) for (const n of fresh) if (n.getBoundingClientRect().top < innerHeight) n.classList.add('is-in', 'instant');
    const io = new IntersectionObserver(entries => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), {rootMargin: '0px 0px -8% 0px'});
    fresh.filter(n => !n.classList.contains('is-in')).forEach(n => io.observe(n));
  }
  // ---------------------------------------------------------------- entrances
  // The part of each entrance made with content that may come from the server: once per visit, the first time it
  // is on the page and in sight. The rest is in site.css («entrances»).
  let arrived = false;
  function arrive() {
    if (arrived || still.matches || !document.documentElement.classList.contains('enters')) return;
    if (performance.now() > 8000) { arrived = true; return; }
    const seen = node => { const b = node.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight && b.left < innerWidth; };
    const sheet = $('.sheet-day'), spots = $$('.spot').filter(seen), frames = $$('.reel .frame').filter(seen).slice(0, 4);
    if (!sheet && !spots.length && !frames.length) return;
    arrived = true;
    if (sheet && seen(sheet)) {
      const torn = el('div', {className: 'sheet-torn'}, [el('p', {className: 'sheet-num wide', textContent: String(new Date().getDate())})]);
      torn.setAttribute('aria-hidden', 'true');
      sheet.append(torn);
      const fall = torn.animate([{transform: 'none'}, {transform: 'rotate(5deg) translateY(4%)', offset: 0.3}, {transform: 'rotate(24deg) translateY(130%)'}], {duration: 1000, delay: 450, fill: 'both', easing: 'cubic-bezier(.5, 0, .8, .6)'});
      fall.onfinish = () => torn.replaceWith();
    }
    spots.forEach((spot, s) => $$('.stars', spot).forEach((row, r) => row.animate([{clipPath: 'inset(0 100% 0 0)'}, {clipPath: 'inset(0)'}], {duration: 450, delay: 550 + s * 120 + r * 90, fill: 'backwards', easing: 'steps(5)'})));
    frames.forEach((frame, i) => $('.slot', frame)?.animate([{filter: 'brightness(2.6) contrast(.15)'}, {filter: 'brightness(1.3) contrast(.7)', offset: 0.6}, {filter: 'none'}], {duration: 1500, delay: i * 130, fill: 'backwards', easing: 'ease-out'}));
  }
  renderAll();
})();
