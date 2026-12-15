/* Cómo llegar en transporte público: metro, metro ligero, Cercanías y autobuses de la EMT. Los
   recorridos, paradas y frecuencias son los del Consorcio Regional de Transportes de Madrid
   (mapa-transporte.json, lo hace scripts/build-map-transporte.py). El viaje se busca aquí mismo,
   en el móvil: nadie más sabe desde dónde se pide. Los tiempos salen de cada cuánto pasa cada
   línea a esa hora, así que son una estimación, no un horario al minuto. */
(() => {
  'use strict';
  const K = Math.cos(40.42 * Math.PI / 180), WALK = 1.3, RAIL = 'mlt', FIRST = 4;
  const metres = (a, b) => Math.hypot((a[0] - b[0]) * 111320 * K, (a[1] - b[1]) * 111320);
  // Getting in and out, besides the way between the door and the platform.
  const INSIDE = {m: 75, t: 100, l: 25, b: 0}, KINDS = {metro: 'ml', bus: 'b', todo: 'mltb'};
  const MOST_RIDES = 4, CHANGE = 240; // one more change has to save at least this
  let data = null;

  function decoded(text) {
    const out = []; let i = 0, lat = 0, lng = 0;
    const next = () => { let v = 0, s = 0, b; do { b = text.charCodeAt(i++) - 63; v |= (b & 31) << s; s += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
    while (i < text.length) { lat += next(); lng += next(); out.push([lng / 1e5, lat / 1e5]); }
    return out;
  }

  function open(raw) {
    const at = decoded(raw.donde), doorsAt = decoded(raw.bocasDonde), n = at.length;
    const doors = at.map(() => []), serves = at.map(() => []), links = at.map(() => []);
    raw.bocas.forEach(([stops, name], i) => { for (const s of stops) if (metres(at[s], doorsAt[i]) < 600) doors[s].push({at: doorsAt[i], name, inside: INSIDE.m + metres(at[s], doorsAt[i]) / 1.2}); });
    for (let s = 0; s < n; s++) if (!doors[s].length) doors[s].push({at: at[s], name: '', inside: INSIDE[raw.modo[s]]});
    raw.rutas.forEach((r, i) => {
      r.f = r.f.map(f => (typeof f === 'number' ? r.f[f] : f));
      r.s.forEach((s, j) => { if (j < r.s.length - 1 && !(r.r && j >= r.r)) serves[s].push([i, j]); });
    });
    // Changes: along the corridors of a station, or down the street between two doors.
    const CELL = 0.003, cells = new Map(), cell = ([x, y], i = 0, j = 0) => (Math.floor(x / CELL / 1.3) + i) * 1e5 + Math.floor(y / CELL) + j;
    for (let s = 0; s < n; s++) for (const door of doors[s]) { const key = cell(door.at); if (!cells.has(key)) cells.set(key, []); cells.get(key).push([s, door]); }
    const named = new Map();
    for (let s = 0; s < n; s++) if (raw.modo[s] === 'm') { if (!named.has(raw.paradas[s])) named.set(raw.paradas[s], []); named.get(raw.paradas[s]).push(s); }
    for (let s = 0; s < n; s++) {
      const best = new Map();
      for (const door of doors[s]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [b, other] of cells.get(cell(door.at, i, j)) || []) {
        if (b === s) continue;
        const far = metres(door.at, other.at);
        if (far > 280) continue;
        const time = door.inside + far * 1.25 / WALK + other.inside;
        if (time < (best.get(b)?.time ?? Infinity)) best.set(b, {to: b, time, from: door, door: other, far: far * 1.25});
      }
      if (raw.modo[s] === 'm') for (const b of named.get(raw.paradas[s])) if (b !== s) best.set(b, {to: b, time: 80 + metres(at[s], at[b]) / 1.1, inside: true, far: metres(at[s], at[b])});
      links[s] = [...best.values()];
    }
    const ways = [];
    return {raw, at, doors, serves, links, lineOf: r => raw.lineas[r.l], way: i => (ways[i] ||= measured(decoded(raw.trazos[i])))};
  }
  function measured(points) {
    const along = [0];
    for (let i = 1; i < points.length; i++) along.push(along[i - 1] + metres(points[i - 1], points[i]));
    return {points, along};
  }
  // The stretch of a way between two of its places, in metres from its start.
  function stretch({points, along}, from, to, round) {
    const whole = along.at(-1), out = [];
    const spot = d => { let i = along.findIndex(a => a >= d); if (i < 1) i = 1; const t = Math.max(0, Math.min(1, (d - along[i - 1]) / (along[i] - along[i - 1] || 1))); return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t]; };
    // Only a circle goes on past its end; on any other line the last stop may fall a metre beyond the drawing.
    if (!round) { from = Math.min(from, whole); to = Math.min(to, whole); }
    if (to > whole + 1) return from >= whole - 1 ? stretch({points, along}, from - whole, to - whole) : [...stretch({points, along}, from, whole), ...stretch({points, along}, 0, to - whole)];
    out.push(spot(from));
    for (let i = 0; i < points.length; i++) if (along[i] > from + 0.5 && along[i] < to - 0.5) out.push(points[i]);
    out.push(spot(to));
    return out;
  }
  const load = () => (data ||= fetch('mapa-transporte.json?v=2').then(r => { if (!r.ok) throw new Error('transporte'); return r.json(); }).then(open).catch(error => { data = null; throw error; }));

  // The moment of the trip as the timetables see it: what runs until four belongs to the night before.
  function moment(when, holidays) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'}).formatToParts(when).map(x => [x.type, x.value]));
    let seconds = +p.hour * 3600 + +p.minute * 60 + +p.second, day = new Date(Date.UTC(+p.year, +p.month - 1, +p.day));
    if (seconds < FIRST * 3600) { seconds += 86400; day = new Date(day - 864e5); }
    const date = day.toISOString().slice(0, 10), week = day.getUTCDay();
    return {seconds, date, kind: holidays.includes(date) || week === 0 ? 3 : week === 6 ? 2 : week === 5 ? 1 : 0};
  }
  // How many an hour pass at a stop of a way at a given time, or 0 when it does not run.
  function rate(r, j, time, kind) {
    const start = time - r.t[j] % (r.r ? r.t[r.r] : Infinity), hour = Math.floor(start / 3600) - FIRST, span = r.h[kind];
    if (!r.f[kind] || !span || hour < 0 || hour > 27 || r.r && (time < span[0] * 60 || time > span[1] * 60 + 900)) return 0;
    if (!r.r && (start < span[0] * 60 - 900 || start > span[1] * 60)) return 0;
    return (r.f[kind].charCodeAt(hour) - 40) / 2;
  }
  // Half of what there is between two; whoever takes one that seldom comes looks at the timetable first.
  const waiting = perHour => { const gap = 60 / perHour; return 60 * (gap <= 20 ? gap / 2 : 10 + (gap - 20) * 0.25); };

  // The works of a day: stretches without trains and stations where none stops.
  const during = (list, now) => list.filter(c => now.date >= c.desde && now.date <= c.hasta);
  function search(net, kinds, starts, ends, now, works = true) {
    const {raw, at, serves, links} = net, n = at.length, best = new Float64Array(n).fill(Infinity), rounds = [];
    const shut = new Map(works ? during(raw.cortes, now).map(c => [c.l, new Set(c.s)]) : []), dark = new Set(works ? during(raw.cerradas, now).flatMap(c => c.s) : []);
    const ok = s => kinds.includes(raw.modo[s]) && !dark.has(s);
    let front = new Map();
    for (const [s, o] of starts) if (ok(s)) { best[s] = now.seconds + o.time; front.set(s, {time: best[s], start: o}); }
    let goal = {score: Infinity};
    for (let k = 1; k <= MOST_RIDES && front.size; k++) {
      const rides = new Map();
      for (const [a, label] of front) {
        // Every line that stops here and where it goes; the ones that go to the same place are taken together.
        const options = new Map();
        for (const [i, j] of serves[a]) {
          const r = raw.rutas[i], often = rate(r, j, label.time, now.kind), closed = shut.get(r.l);
          if (!often) continue;
          const last = r.r ? Math.min(r.s.length, j + r.r) : r.s.length;
          for (let to = j + 1; to < last; to++) {
            if (closed && closed.has(r.s[to - 1]) && closed.has(r.s[to])) break;
            const b = r.s[to], ride = r.t[to] - r.t[j];
            if (b === a) break;
            if (dark.has(b)) continue;
            if (label.time + ride >= Math.min(best[b], goal.score)) continue;
            if (!options.has(b)) options.set(b, []);
            options.get(b).push({i, j, to, ride, often});
          }
        }
        for (const [b, list] of options) {
          list.sort((x, y) => x.ride - y.ride);
          const taken = []; let often = 0, sum = 0, total = Infinity;
          for (const o of list) {
            if (taken.length && o.ride >= total) break;
            taken.push(o); often += o.often; sum += o.often * o.ride; total = waiting(often) + sum / often;
          }
          const time = label.time + total;
          if (time < best[b] && time < (rides.get(b)?.time ?? Infinity)) rides.set(b, {time, from: a, before: label, taken, often, wait: waiting(often)});
        }
      }
      const next = new Map();
      for (const [b, label] of rides) {
        if (label.time >= best[b]) continue;
        best[b] = label.time; next.set(b, label);
        const end = ends.get(b), score = end ? label.time + end.time + (k - 1) * CHANGE : Infinity;
        if (score < goal.score) goal = {score, time: label.time + end.time, label, end, at: b};
      }
      for (const [b, label] of [...next]) for (const link of links[b]) {
        const time = label.time + link.time;
        if (ok(link.to) && time < best[link.to]) { best[link.to] = time; next.set(link.to, {time, link, from: b, before: label}); }
      }
      front = next; rounds.push(next.size);
    }
    return goal.label ? goal : null;
  }

  // The trip found, told leg by leg from the start.
  async function told(net, goal, from, to, now) {
    const {raw, at, way} = net, legs = [];
    const walk = async (a, b, more) => {
      const far = metres(a, b), found = far > 25 ? await bbrRuta.traza(a, b).catch(() => null) : null;
      const puntos = found && found.metros < far * 4 + 250 ? found.puntos : [a, b], metros = found && puntos === found.puntos ? found.metros : far * 1.25;
      return {tipo: 'pie', puntos, metros, segundos: metros / WALK, ...more};
    };
    let label = goal.label, stop = goal.at;
    legs.push(await walk(goal.end.door.at, to, {salida: goal.end.door.name, desde: raw.paradas[stop], modo: raw.modo[stop], dentro: goal.end.door.inside}));
    while (label) {
      if (label.taken) {
        // The one that will most likely come: the most frequent. The rest are said beside it.
        const main = label.taken.reduce((a, b) => (b.often > a.often ? b : a)), r = raw.rutas[main.i], line = raw.lineas[r.l];
        const others = [...new Set(label.taken.map(o => raw.rutas[o.i].l))].filter(l => l !== r.l).map(l => raw.lineas[l]);
        legs.push({tipo: 'viaje', linea: line, otras: others, hacia: r.r ? raw.paradas[r.s[main.j + 1]] : r.d, circular: Boolean(r.r), sube: raw.paradas[label.from], baja: raw.paradas[stop], paradas: r.s.slice(main.j, main.to + 1).map(s => ({nombre: raw.paradas[s], at: at[s]})),
          puntos: stretch(way(r.g), r.p[main.j], r.p[main.to], r.r), metros: r.p[main.to] - r.p[main.j], cada: 60 / label.often, espera: label.wait, segundos: label.time - label.before.time - label.wait, aprox: Boolean(line.a), l: r.l});
        stop = label.from;
      } else if (label.link) {
        const {link} = label;
        legs.push(link.inside ? {tipo: 'pie', dentro: link.time, transbordo: true, puntos: [at[label.from], at[link.to]], metros: link.far, segundos: 0, desde: raw.paradas[label.from]}
          : await walk(link.from.at, link.door.at, {salida: link.from.name, entrada: link.door.name, modo: raw.modo[label.from], a: raw.paradas[link.to], modoA: raw.modo[link.to], desde: raw.paradas[label.from], dentro: link.from.inside + link.door.inside}));
        stop = label.from;
      } else {
        legs.push(await walk(from, label.start.door.at, {entrada: label.start.door.name, a: raw.paradas[stop], modoA: raw.modo[stop], dentro: label.start.door.inside}));
      }
      label = label.before;
    }
    return {tramos: legs.reverse(), segundos: goal.time - now.seconds, transbordos: legs.filter(l => l.tipo === 'viaje').length - 1};
  }

  async function around(net, point) {
    for (const limit of [1200, 2600]) {
      const far = await bbrRuta.alcance(point, limit), found = new Map();
      net.doors.forEach((doors, s) => {
        for (const door of doors) {
          if (metres(door.at, point) > limit) continue;
          const d = far(...door.at), time = d / WALK + door.inside;
          if (d <= limit && time < (found.get(s)?.time ?? Infinity)) found.set(s, {time, door});
        }
      });
      if (found.size > 2 || limit > 2000) return found;
    }
    return new Map();
  }
  const same = (a, b) => a.tramos.filter(t => t.tipo === 'viaje').map(t => t.linea.n + t.sube).join() === b.tramos.filter(t => t.tipo === 'viaje').map(t => t.linea.n + t.sube).join();

  window.bbrTransporte = {
    /* The best trips between two points: the fastest, and the best only by metro and only by bus when they are others.
       `when`: the moment of leaving. */
    async busca(from, to, when = new Date()) {
      const net = await load(), now = moment(when, net.raw.festivos), [starts, ends] = await Promise.all([around(net, from), around(net, to)]), trips = [];
      for (const [name, kinds] of [['rapido', KINDS.todo], ['metro', KINDS.metro], ['bus', KINDS.bus]]) {
        const goal = search(net, kinds, starts, ends, now);
        if (!goal) continue;
        const trip = {...await told(net, goal, from, to, now), como: name};
        if (!trips.some(t => same(t, trip))) trips.push(trip);
      }
      // The works are only told to whoever would go through them.
      const cuts = during(net.raw.cortes, now), usual = new Set();
      if (cuts.length) for (let label = search(net, KINDS.todo, starts, ends, now, false)?.label; label; label = label.before) for (const o of label.taken || []) {
        const r = net.raw.rutas[o.i];
        for (const c of cuts) if (c.l === r.l && r.s.slice(o.j, o.to).some((s, k) => c.s.includes(s) && c.s.includes(r.s[o.j + k + 1]))) usual.add(c);
      }
      const shut = [...usual].map(c => ({linea: net.raw.lineas[c.l].n, de: net.raw.paradas[c.s[0]], a: net.raw.paradas[c.s.at(-1)], fin: c.fin}));
      return {viajes: trips, cortes: shut};
    },
    // Every metro line as it goes under the city, once each: for the drawing.
    async red() {
      const net = await load(), seen = new Set(), out = [];
      for (const r of net.raw.rutas) {
        const line = net.lineOf(r), key = `${line.n} ${[r.s[0], r.s[r.r || r.s.length - 1]].sort()}`;
        if (line.m !== 'metro' || seen.has(key)) continue;
        seen.add(key); out.push({linea: line, puntos: net.way(r.g).points, estaciones: r.s.slice(0, r.r || r.s.length).map(s => net.at[s])});
      }
      return out;
    },
  };
})();
