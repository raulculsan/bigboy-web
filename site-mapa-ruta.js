/* Rutas a pie y en coche del mapa del club. Las calles de Madrid viajan en archivos propios
   (mapa-calles.bin, de scripts/build-map-extra.py; mapa-coches.bin, con los sentidos, de
   scripts/build-map-transporte.py) y el camino se busca aquí mismo, en el móvil: nadie más sabe
   desde dónde se pide. El metro y los autobuses están en site-mapa-transporte.js. */
(() => {
  'use strict';
  const CITY = [-3.89, 40.31, -3.52, 40.56], WORLD = 2 ** 14 * 4096;
  // What each kind of street costs to walk: quiet streets and paths, big avenues, service roads.
  const COST = [1, 1.12, 1.35];
  // Metres a second of a car, door to door and without jams: motorway, trunk, primary, secondary, tertiary, small street, service road, slip road.
  const SPEED = [75, 50, 28, 24, 20, 14, 9, 42].map(v => v / 3.6), FASTEST = Math.max(...SPEED);
  const files = {};
  const inCity = (lng, lat) => lng > CITY[0] && lat > CITY[1] && lng < CITY[2] && lat < CITY[3];

  function read(buffer) {
    const head = new DataView(buffer), bytes = new Uint8Array(buffer);
    const cars = bytes[3] === 50; // BBR1 on foot, BBR2 by car
    if (String.fromCharCode(...bytes.subarray(0, 3)) !== 'BBR') throw new Error('calles');
    const [nodes, edges, left, top, grid] = [4, 8, 12, 16, 20].map(i => head.getUint32(i, true));
    let at = 24;
    const whole = () => { let v = 0, k = 1, b; do { b = bytes[at++]; v += (b & 127) * k; k *= 128; } while (b > 127); return v; };
    const signed = () => { const v = whole(); return v & 1 ? -(v + 1) / 2 : v / 2; };
    const unit = 40075016.686 * Math.cos(40.42 * Math.PI / 180) / WORLD * grid;
    const x = new Int32Array(nodes), y = new Int32Array(nodes);
    for (let i = 0, a = 0, b = 0; i < nodes; i++) { x[i] = a += signed(); y[i] = b += signed(); }
    const from = new Uint32Array(edges), to = new Uint32Array(edges), kind = new Uint8Array(edges), way = new Uint8Array(edges), size = new Float32Array(edges), first = new Uint32Array(edges + 1), px = [], py = [], count = new Uint32Array(nodes + 1);
    for (let e = 0, a = 0; e < edges; e++) {
      a += whole(); const b = a + whole(), packed = whole(); let many = cars ? packed >> 5 : packed >> 2, cx = x[a], cy = y[a], long = 0;
      from[e] = a; to[e] = b; kind[e] = cars ? packed & 7 : packed & 3; way[e] = cars ? packed >> 3 & 3 : 0; first[e] = px.length; count[a]++; count[b]++;
      const step = (nx, ny) => { long += Math.hypot(nx - cx, ny - cy); cx = nx; cy = ny; };
      px.push(cx); py.push(cy);
      while (many--) { const nx = cx + signed(), ny = cy + signed(); step(nx, ny); px.push(nx); py.push(ny); }
      step(x[b], y[b]); px.push(cx); py.push(cy); size[e] = long * unit;
    }
    first[edges] = px.length;
    const start = new Uint32Array(nodes + 1), fill = new Uint32Array(nodes), near = new Uint32Array(edges * 2);
    for (let i = 0; i < nodes; i++) start[i + 1] = start[i] + count[i];
    for (let e = 0; e < edges; e++) for (const n of [from[e], to[e]]) near[start[n] + fill[n]++] = e;
    const place = (lng, lat) => { const r = lat * Math.PI / 180; return [((lng + 180) / 360 * WORLD - left) / grid, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * WORLD - top) / grid]; };
    const back = (a, b) => [(a * grid + left) / WORLD * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * (b * grid + top) / WORLD))) * 180 / Math.PI];
    return {x, y, from, to, kind, way, cars, size, first, px: Int32Array.from(px), py: Int32Array.from(py), start, near, unit, place, back};
  }
  const load = file => (files[file] ||= fetch(file).then(r => { if (!r.ok) throw new Error('calles'); return r.arrayBuffer(); }).then(read).catch(error => { files[file] = null; throw error; }));
  const onFoot = () => load('mapa-calles.bin?v=1'), byCar = () => load('mapa-coches.bin?v=1');
  // Is street `e` open in the direction that leaves from its end `node`? (way 1: only as drawn; 2: only backwards)
  const open = (g, e, node) => !g.way[e] || (g.way[e] === 1) === (g.from[e] === node);

  // The nearest spot of the nearest street.
  function snap(g, lng, lat) {
    const [x, y] = g.place(lng, lat); let best = {far: Infinity};
    for (let e = 0; e < g.size.length; e++) {
      if (g.cars && (g.kind[e] < 2 || g.kind[e] === 7)) continue; // nobody starts on a motorway
      if (Math.hypot(g.x[g.from[e]] - x, g.y[g.from[e]] - y) - g.size[e] / g.unit > best.far) continue; // too far, however it bends
      let along = 0;
      for (let i = g.first[e]; i < g.first[e + 1] - 1; i++) {
        const ax = g.px[i], ay = g.py[i], dx = g.px[i + 1] - ax, dy = g.py[i + 1] - ay, d = dx * dx + dy * dy, long = Math.sqrt(d);
        const t = d ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / d)) : 0, far = Math.hypot(ax + t * dx - x, ay + t * dy - y);
        if (far < best.far) best = {far, e, i, along: (along + t * long) * g.unit, at: [ax + t * dx, ay + t * dy]};
        along += long;
      }
    }
    best.far *= g.unit;
    return best;
  }
  // The piece of street `e` from one of its ends to a spot on it.
  function part(g, spot, end) {
    const out = [];
    if (end === g.from[spot.e]) for (let i = g.first[spot.e]; i <= spot.i; i++) out.push([g.px[i], g.py[i]]);
    else for (let i = g.first[spot.e + 1] - 1; i > spot.i; i--) out.push([g.px[i], g.py[i]]);
    return [...out, spot.at];
  }
  function walk(g, a, b) {
    const cost = g.cars ? e => 1 / SPEED[g.kind[e]] : e => COST[g.kind[e]] || 1.2, least = g.cars ? 1 / FASTEST : 1;
    const ends = spot => [[g.from[spot.e], spot.along], [g.to[spot.e], Math.max(0, g.size[spot.e] - spot.along)]];
    const leaving = ends(a).filter(([i]) => open(g, a.e, i === g.from[a.e] ? g.to[a.e] : g.from[a.e])), arriving = ends(b).filter(([i]) => open(g, b.e, i));
    if (a.e === b.e && open(g, a.e, a.along <= b.along ? g.from[a.e] : g.to[a.e])) {
      const [low, high] = a.along < b.along ? [a, b] : [b, a], line = [low.at];
      for (let i = low.i + 1; i <= high.i; i++) line.push([g.px[i], g.py[i]]);
      line.push(high.at);
      return {line: low === a ? line : line.reverse(), metres: high.along - low.along, seconds: (high.along - low.along) * cost(a.e)};
    }
    const n = g.x.length, best = new Float64Array(n).fill(Infinity), by = new Int32Array(n).fill(-1), done = new Uint8Array(n), [gx, gy] = b.at;
    const left = i => Math.hypot(g.x[i] - gx, g.y[i] - gy) * g.unit * least;
    const heap = [], key = [];
    const push = (i, k) => { let c = heap.length; heap.push(i); key.push(k); while (c) { const p = (c - 1) >> 1; if (key[p] <= k) break; heap[c] = heap[p]; key[c] = key[p]; c = p; } heap[c] = i; key[c] = k; };
    const pop = () => {
      const top = heap[0], i = heap.pop(), k = key.pop(), size = heap.length;
      if (size) { let c = 0; for (;;) { let s = 2 * c + 1; if (s >= size) break; if (s + 1 < size && key[s + 1] < key[s]) s++; if (key[s] >= k) break; heap[c] = heap[s]; key[c] = key[s]; c = s; } heap[c] = i; key[c] = k; }
      return top;
    };
    for (const [i, d] of leaving) if (d * cost(a.e) < best[i]) { best[i] = d * cost(a.e); push(i, best[i] + left(i)); }
    const goals = new Map(arriving.map(([i, d]) => [i, d * cost(b.e)])); let total = Infinity, last = -1;
    while (heap.length) {
      if (key[0] >= total) break;
      const i = pop();
      if (done[i]) continue;
      done[i] = 1;
      if (goals.has(i) && best[i] + goals.get(i) < total) { total = best[i] + goals.get(i); last = i; }
      for (let k = g.start[i]; k < g.start[i + 1]; k++) {
        const e = g.near[k];
        if (!open(g, e, i)) continue;
        const j = g.from[e] === i ? g.to[e] : g.from[e], d = best[i] + g.size[e] * cost(e);
        if (d < best[j]) { best[j] = d; by[j] = e; push(j, d + left(j)); }
      }
    }
    if (last < 0) return null;
    const pieces = []; let here = last, metres = ends(b).find(([i]) => i === last)[1];
    while (by[here] >= 0) {
      const e = by[here], ahead = g.to[e] === here, line = [];
      for (let i = g.first[e]; i < g.first[e + 1]; i++) line.push([g.px[i], g.py[i]]);
      pieces.push(ahead ? line : line.reverse()); metres += g.size[e]; here = ahead ? g.from[e] : g.to[e];
    }
    metres += ends(a).find(([i]) => i === here)[1];
    return {line: [...part(g, a, here).reverse(), ...pieces.reverse().flat(), ...part(g, b, last)], metres, seconds: total};
  }

  // How far on foot everything around a point is, up to `limit` metres: gives back a function that measures to any place.
  async function reach(point, limit) {
    const g = await onFoot(), a = snap(g, ...point), CELL = 40 / g.unit, cells = new Map();
    const cell = (x, y) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL);
    if (a.far > 600) return () => Infinity;
    const best = new Map([[g.from[a.e], a.along], [g.to[a.e], Math.max(0, g.size[a.e] - a.along)]]), rings = new Map(), done = new Set(), STEP = 20;
    const put = (i, d) => { const ring = Math.floor(d / STEP); if (!rings.has(ring)) rings.set(ring, []); rings.get(ring).push(i); };
    for (const [i, d] of best) put(i, d);
    for (let ring = 0; ring * STEP <= limit; ring++) {
      const list = rings.get(ring) || [];
      for (let n = 0; n < list.length; n++) {
        const i = list[n], d = best.get(i);
        if (done.has(i) && done.has(`${i} ${d}`)) continue;
        done.add(i); done.add(`${i} ${d}`);
        for (let k = g.start[i]; k < g.start[i + 1]; k++) {
          const e = g.near[k], j = g.from[e] === i ? g.to[e] : g.from[e], far = d + g.size[e];
          if (far < (best.get(j) ?? Infinity) && far <= limit) { best.set(j, far); put(j, far); }
        }
      }
    }
    // Along each street reached, a mark every so often, so a stop in the middle of a long one counts too.
    const mark = (x, y, d) => { const key = cell(x, y); if (!cells.has(key)) cells.set(key, []); cells.get(key).push([x, y, d]); };
    for (const e of new Set([...best.keys()].flatMap(i => Array.from(g.near.subarray(g.start[i], g.start[i + 1]))))) {
      const low = best.get(g.from[e]) ?? Infinity, high = best.get(g.to[e]) ?? Infinity; let along = 0;
      for (let i = g.first[e]; i < g.first[e + 1]; i++) {
        if (i > g.first[e]) {
          const dx = g.px[i] - g.px[i - 1], dy = g.py[i] - g.py[i - 1], long = Math.hypot(dx, dy) * g.unit, parts = Math.ceil(long / 25);
          for (let p = 1; p < parts; p++) mark(g.px[i - 1] + dx * p / parts, g.py[i - 1] + dy * p / parts, Math.min(low + along + long * p / parts, high + g.size[e] - along - long * p / parts));
          along += long;
        }
        mark(g.px[i], g.py[i], Math.min(low + along, high + g.size[e] - along));
      }
    }
    const [x0, y0] = a.at;
    return (lng, lat) => {
      const [x, y] = g.place(lng, lat); let least = Math.hypot(x - x0, y - y0) * g.unit < 30 ? Math.hypot(x - x0, y - y0) * g.unit + a.far : Infinity;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const [px, py, d] of cells.get(cell(x + i * CELL, y + j * CELL)) || []) {
        const gap = Math.hypot(px - x, py - y) * g.unit;
        if (gap < 80) least = Math.min(least, d + gap + a.far);
      }
      return least;
    };
  }
  async function trace(from, to, streets) {
    if (!inCity(...from) || !inCity(...to)) return null;
    const g = await streets(), a = snap(g, ...from), b = snap(g, ...to);
    if (a.far > 600 || b.far > 600) return null;
    const found = walk(g, a, b);
    if (!found) return null;
    const line = [from, ...found.line.map(([x, y]) => g.back(x, y)), to].filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
    return {puntos: line, metros: found.metres + a.far + b.far, segundos: g.cars ? found.seconds + 90 : (found.metres + a.far + b.far) / 1.3};
  }

  window.bbrRuta = {
    cabe: inCity,
    // The way between two points of the city: its line, its metres and its seconds, or null when there is none.
    traza: (from, to) => trace(from, to, onFoot),
    coche: (from, to) => trace(from, to, byCar),
    alcance: reach,
  };
})();
