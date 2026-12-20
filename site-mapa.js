/* Mapa del club: los sitios reseñados y los planes, sobre un Madrid en 3D al estilo del
   mapa de GTA VI: edificios lisos con su altura real, y colores según la hora de la ciudad.
   El plano viene de OpenFreeMap (datos de OpenStreetMap) y se pinta aquí con la paleta
   de la web; los puntos salen de las reseñas y planes que tienen ubicación. */
(() => {
  'use strict';
  const site = window.BBSite, box = document.querySelector('[data-mapa]'), maplibregl = window.maplibregl;
  if (!site || !box || !maplibregl) return;
  const {el} = site;
  // Lighter on the computer, the same 3D. Screens at 120 Hz (MacBooks, iPhones) asked for a frame
  // every 8 ms while the map moved: never more than 60 a second, which the eye does not tell apart.
  // After a touch the water, trees and cars move at 24 a second for 20 s and then rest; on a laptop
  // running on its battery, at 15 for 8 s.
  window.bbrRitmo = {paso: 42, descanso: 20000};
  navigator.getBattery?.().then(battery => {
    const fit = () => { window.bbrRitmo = battery.charging ? {paso: 42, descanso: 20000} : {paso: 66, descanso: 8000}; };
    fit(); battery.addEventListener('chargingchange', fit);
  }).catch(() => {});
  {
    const frame = window.requestAnimationFrame.bind(window), drop = window.cancelAnimationFrame.bind(window), waiting = new Map();
    let last = 0, asked = false, next = 1e9; // far from the browser's own numbers
    const run = now => {
      if (now - last < 14) { frame(run); return; }
      last = now; asked = false;
      const due = [...waiting.values()]; waiting.clear();
      for (const callback of due) { try { callback(now); } catch (error) { setTimeout(() => { throw error; }); } }
    };
    window.requestAnimationFrame = callback => { const id = next++; waiting.set(id, callback); if (!asked) { asked = true; frame(run); } return id; };
    window.cancelAnimationFrame = id => { if (!waiting.delete(id)) drop(id); };
  }
  const STYLE = 'https://tiles.openfreemap.org/styles/dark';
  const MADRID = [-3.7038, 40.4168], CENTRO = [-3.7051, 40.4195]; // Callao
  const VISTA = {pitch: 58, bearing: -24};
  // Our own map pieces of Madrid (scripts/build-map-tiles.py): small, served by this site.
  const TILES = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'tiles/{z}/{x}/{y}.pbf?v=3d14';
  const TOWNS = TILES.replace('/tiles/', '/tiles/pueblos/');
  const AREA = [[-4.6, 39.88], [-3.05, 41.17]]; // Comunidad de Madrid

  // The map takes the light of the real hour in Madrid, as the game's does: pale streets and
  // turquoise water by day, violet at dusk, navy at night. `ours` are the buildings we go to.
  const COLORS = {
    dia: {ground: '#d3d6dd', block: '#cacfd8', park: '#a5cba0', water: '#45b1c4', river: '#45b1c4',
      building: '#a9bbdf', tall: '#c3d1ee', far: '#9fb0d4', roof: '#b1c1e0', ours: '#4f69b8', shadow: '#7b88a8', minor: '#efedeb', avenue: '#f6f3ee', major: '#fbf5e6', motorway: '#f2dfb0', rail: '#b4b9c8',
      casing: '#b9bfcd', walls: ['#a9bbdf', '#b6c0dc', '#a3b3d3', '#bfc1d6', '#aebfdd'], label: '#333a5c', halo: '#f3f2f0', place: '#262c4d', light: '#fffdf8', strength: 0.2},
    tarde: {ground: '#5c4d86', block: '#54467d', park: '#5d8a86', water: '#7f86c9', river: '#7f86c9',
      building: '#a894d8', tall: '#d3b6dc', far: '#8f7cc0', roof: '#a78cc3', ours: '#ffc2a3', shadow: '#2c2150', minor: '#9984bd', avenue: '#c3a5c9', major: '#eac3bb', motorway: '#ffd3a6', rail: '#7f6ca6',
      casing: '#43376b', walls: ['#a894d8', '#b39bd6', '#9f8bcb', '#bd9fcf', '#ab98da'], label: '#fff2ec', halo: '#3a2f61', place: '#ffffff', light: '#fff1ea', strength: 0.26},
    noche: {ground: '#15163f', block: '#1a1c4a', park: '#1f4d52', water: '#2b3f80', river: '#2b3f80',
      building: '#465289', tall: '#7180b8', far: '#46528c', roof: '#455089', ours: '#b4c2f5', shadow: '#07081f', minor: '#7a7ca6', avenue: '#8c8db5', major: '#a3a3c6', motorway: '#b9b5d6', rail: '#3c3e6c',
      casing: '#0f1033', walls: ['#465289', '#4d5890', '#414c80', '#525a8c', '#49568f'], label: '#e6e7ff', halo: '#15163f', place: '#ffffff', light: '#eef0ff', strength: 0.26},
  };
  // Height of the sun over Madrid in degrees, whether it is going down, and where it is (degrees from north, clockwise).
  function sun(date) {
    const day = date / 864e5 - 10957.5, rad = Math.PI / 180;
    const g = (357.529 + 0.98560028 * day) * rad, l = (280.459 + 0.98564736 * day + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
    const tilt = 23.439 * rad, dec = Math.asin(Math.sin(tilt) * Math.sin(l)), ra = Math.atan2(Math.cos(tilt) * Math.sin(l), Math.cos(l));
    const turn = (280.46062 + 360.98564737 * day + MADRID[0]) * rad - ra, lat = MADRID[1] * rad;
    const towards = (Math.atan2(Math.sin(turn), Math.cos(turn) * Math.sin(lat) - Math.tan(dec) * Math.cos(lat)) / rad + 540) % 360;
    return {height: Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(turn)) / rad, west: Math.sin(turn) > 0, towards};
  }
  const now = sun(Date.now());
  // mapa.html?luz=dia|tarde|noche shows another hour.
  const asked = new URLSearchParams(location.search).get('luz');
  const moment = Object.hasOwn(COLORS, asked || '') ? asked : now.height > 7 ? 'dia' : now.height > -7 ? 'tarde' : 'noche';
  const TONE = COLORS[moment];
  // Our colour over the districts and buildings, that of the plans, and the line of a route.
  const MINE = '#ff3d8b', PLAN = '#16d9e3', WAY = '#7a3dff';
  const MIST = {dia: [226, 231, 239], tarde: [176, 146, 186], noche: [44, 47, 98]}[moment];
  function dress(style) {
    // OpenFreeMap combines several road classes in its "major" layers.
    // Keep secondary/tertiary streets quiet instead of lighting that whole layer.
    const roadColor = ['match', ['get', 'class'],
      ['motorway', 'trunk'], TONE.motorway, 'primary', TONE.major,
      'secondary', TONE.avenue, TONE.minor];
    // What a map piece adds to the one before it carries `n` (its zoom): it goes from nothing to its
    // full strength over that zoom, and back on the way out. `at(zoom)` is that full strength.
    const arriving = at => ['interpolate', ['linear'], ['zoom'], ...[9, 10, 11, 12, 13, 14, 15, 16, 17].flatMap(z => [z, ['case', ['==', ['get', 'n'], z], 0, at(z)]])];
    const ramp = (from, to, a, b) => z => a + (b - a) * Math.min(1, Math.max(0, (z - from) / (to - from)));
    // From afar the street web stays soft; it sharpens as you come in.
    const roadOpacity = arriving(z => ['match', ['get', 'class'], ['motorway', 'trunk'], ramp(10, 14, 0.75, 1)(z), 'primary', ramp(10, 14, 0.55, 0.95)(z),
      'secondary', ramp(10, 14, 0.35, 0.9)(z), ramp(10, 14, 0.35, 0.8)(z)]);
    const bigStreet = ['match', ['get', 'class'], ['primary', 'secondary', 'trunk', 'tertiary'], true, false];
    // The original style draws avenues with one layer up to zoom 11 and another from there, and they blink at
    // the crossing. The second one looks the same from afar, so it does the whole way.
    style.layers = style.layers.filter(l => l.id !== 'highway_major_subtle');
    for (const layer of style.layers) if (layer.id === 'highway_major_inner') layer.minzoom = 9;
    for (const layer of [...style.layers]) {
      const id = layer.id, paint = layer.paint ||= {}, set = (key, value) => { paint[key] = value; };
      if (layer.type === 'background') set('background-color', TONE.ground);
      else if (layer.type === 'fill') {
        set('fill-color', /water/.test(id) ? TONE.water : /park|wood|grass|landcover/.test(id) ? TONE.park : TONE.block);
        if (/park|wood/.test(id)) delete paint['fill-pattern'];
        if (id === 'water' && window.bbrVida) set('fill-translate', bbrVida.MARK.city);  // it shimmers (site-mapa-vida.js)
        if (/park|wood|^water/.test(id)) set('fill-opacity', arriving(() => 1));
      } else if (layer.type === 'line') {
        if (/waterway/.test(id)) { set('line-color', TONE.river); set('line-opacity', arriving(() => 1)); }
        else if (/rail/.test(id)) { set('line-color', TONE.rail); set('line-opacity', arriving(ramp(layer.minzoom || 13, (layer.minzoom || 13) + 1, 0, 0.7))); }
        else if (/motorway|major|trunk|primary|secondary|tertiary/.test(id)) {
          set('line-color', roadColor);
          if (/casing/.test(id)) { set('line-color', TONE.casing); set('line-opacity', arriving(/major/.test(id) ? ramp(11, 12, 0, 0.55) : () => 0.55)); set('line-blur', 0); }
          else { set('line-opacity', roadOpacity); set('line-blur', 0); }
        } else { set('line-color', TONE.minor); set('line-opacity', arriving(z => (z < 13 ? 0 : z === 13 ? 0.3 : 0.8))); }
      } else if (layer.type === 'symbol') {
        const place = /place|settlement/.test(id), layout = layer.layout ||= {};
        set('text-color', place ? TONE.place : TONE.label);
        set('text-halo-color', TONE.halo); set('text-halo-width', 1.5);
        if (/poi/.test(id) || layer['source-layer'] === 'poi') layout.visibility = 'none';
        // Names come in and leave softly: `from` is the zoom where they start, the layer's own limit where they end.
        const soft = from => {
          const stops = [...(from ? [from, 0, from + 0.2, 1] : []), ...(layer.maxzoom > 9 ? [layer.maxzoom - 0.6, 1, layer.maxzoom, 0] : [])];
          return stops.length ? {'text-opacity': ['interpolate', ['linear'], ['zoom'], ...stops]} : {};
        };
        // And they take turns instead of arriving all at once. Below the first ones, which keep the best places.
        const turns = (own, list) => {
          style.layers.splice(style.layers.indexOf(layer), 0, ...list.map(([from, filter], i) => ({...layer, id: `${id}-turn-${i + 1}`, minzoom: from,
            paint: {...paint, ...soft(from)}, layout: {...layout}, filter: ['all', layer.filter, filter]})).reverse());
          layer.filter = ['all', layer.filter, own];
        };
        Object.assign(paint, soft());
        // Few names, as in the game: small streets only get theirs up close.
        if (layer['source-layer'] === 'transportation_name' && !/motorway|shield/.test(id)) {
          const name = ['coalesce', ['get', 'name'], ''], begins = (...words) => ['any', ...words.map(word => ['==', ['index-of', word, name], 0])];
          const short = (long, brief) => [['==', ['index-of', `${long} `, name], 0], ['concat', brief, ['slice', name, long.length]]];
          Object.assign(layout, {'text-field': ['case', ...short('Calle', 'C.'), ...short('Avenida', 'Av.'), ...short('Paseo', 'P.º'), ...short('Carretera', 'Ctra.'), name],
            'text-transform': 'none', 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10.5, 17, 12.5], 'text-padding': 14, 'symbol-spacing': 900});
          // No tunnels or lanes: what is under the ground is not a street one sees.
          layer.filter = ['all', ...(layer.filter ? [layer.filter] : []), ['!', begins('Túnel', 'Tunel', 'Carril', 'BUS', 'Bus ')]];
          style.layers.push({...layer, id: `${id}-minor`, minzoom: 16.2, paint: {...paint, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 16.2, 0, 16.8, 1]}, layout: {...layout}, filter: ['all', layer.filter, ['!', bigStreet], ['==', ['geometry-type'], 'LineString']]});
          layer.filter = ['all', layer.filter, bigStreet];
          const sort = name => ['==', ['get', 'class'], name];
          turns(['!', ['any', sort('secondary'), sort('tertiary')]], [[14.2, sort('secondary')], [14.5, sort('tertiary')]]);
        }
        // District names big and white over the map, roads small.
        if (place) {
          layout['text-transform'] = 'none';
          layout['text-letter-spacing'] = 0;
          layout['text-font'] = ['Noto Sans Bold'];
          layout['text-size'] = ['interpolate', ['linear'], ['zoom'], 9, 13, 13, 17, 16, 22];
          set('text-halo-width', 2); set('text-halo-blur', 1);
          // Districts and hamlets all start at zoom 11: by importance (`s`, from scripts/build-map-tiles.py).
          const start = {place_suburb: 11, place_other: 11.3}[id], rank = ['coalesce', ['get', 's'], 3];
          if (start) {
            turns(['==', rank, 0], [1, 2, 3].map(s => [start + s * 0.22, ['==', rank, s]]));
            layer.minzoom = start; Object.assign(paint, soft(start));
          }
        }
      }
    }
    // Parks such as the Retiro or Casa de Campo live in other layers of the tiles: paint them green too.
    const at = style.layers.findIndex(l => l.id === 'landuse_park') + 1;
    style.layers.splice(at, 0,
      {id: 'green-landcover', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover',
        filter: ['match', ['get', 'class'], ['grass', 'wood'], true, false], paint: {'fill-color': TONE.park, 'fill-opacity': arriving(() => 1)}},
      {id: 'green-parks', type: 'fill', source: 'openmaptiles', 'source-layer': 'park', paint: {'fill-color': TONE.park, 'fill-opacity': arriving(() => 1)}});
    // Whole greens, so the ground never shows through and darkens them; the lakes go on top.
    const lakes = style.layers.findIndex(l => l.id === 'water');
    if (lakes >= 0) { const [water] = style.layers.splice(lakes, 1); style.layers.splice(style.layers.findIndex(l => l.id === 'green-parks') + 1, 0, water); }
    // Buildings: plain volumes, above the streets and under the names. They only exist in the
    // closest map pieces and rise with the zoom, so nothing pops in.
    // The style mixes names and roads: every road goes under the buildings, or it would show
    // through them, and the one-way arrows go away for the same reason.
    const drawn = style.layers.filter(l => l['source-layer'] !== 'building' && !/oneway/.test(l.id));
    const ground = drawn.filter(l => l.type !== 'symbol');
    style.layers = [...ground, ...drawn.filter(l => l.type === 'symbol')];
    style.sources.ours = {type: 'geojson', maxzoom: 14, tolerance: 0, data: {type: 'FeatureCollection', features: []}};
    const appear = ['interpolate', ['linear'], ['zoom'], 13, 0, 13.35, 1];
    // From afar the buildings stay as flat, simplified blocks under the roads. They only leave
    // once the volumes stand on top of them.
    const flat = {type: 'fill', 'source-layer': 'building'}, tint = {'fill-color': ['interpolate', ['linear'], ['zoom'], 11.5, TONE.far, 13, TONE.roof], 'fill-antialias': false};
    const road = style.layers.findIndex(l => l.type === 'line' && l['source-layer'] === 'transportation');
    style.layers.splice(road, 0,
      // One layer for every zoom. Were it two that hand over, all buildings would vanish for a moment at
      // the crossing: the pieces on screen carry nothing for a layer that ends or starts at their zoom.
      {...flat, id: 'building-far', source: 'overview', maxzoom: 15.2, paint: {...tint, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 1, 15.2, 0]}});
    // The city has its own street-level pieces; every other town takes everything from `towns`.
    const rad = Math.PI / 180;
    // The shadows fall away from the sun, longer when it is low; at night a short, soft one from the moon's side.
    const away = moment === 'noche' ? [0.84, 0.55] : [-Math.sin(now.towards * rad), Math.cos(now.towards * rad)];
    const long = moment === 'noche' ? 0.8 : Math.min(2.3, Math.max(0.55, 0.62 / Math.tan(Math.max(4, now.height) * rad)));
    const cast = k => ['literal', away.map(v => +(v * k * long).toFixed(2))];
    const shadow = {type: 'fill', 'source-layer': 'building', minzoom: 14,
      paint: {'fill-color': TONE.shadow, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, moment === 'noche' ? 0.22 : 0.3], 'fill-antialias': false,
        'fill-translate': ['interpolate', ['exponential', 2], ['zoom'], 14, cast(1.8), 17.5, cast(20)], 'fill-translate-anchor': 'map'}};
    const volume = (color, extra) => ({type: 'fill-extrusion', minzoom: 13,
      paint: {'fill-extrusion-color': color, 'fill-extrusion-opacity': appear, 'fill-extrusion-height': rise(true, extra), 'fill-extrusion-base': base(true),
        'fill-extrusion-height-transition': {duration: 500}, 'fill-extrusion-base-transition': {duration: 500}}});
    // Neighbours of different height get slightly different walls. Only up close: from afar, whole blocks share one.
    const high = ['coalesce', ['get', 'h'], 0], wall = own => ['interpolate', ['linear'], high, 18, own, 90, TONE.tall];
    const walls = ['interpolate', ['linear'], ['zoom'], 14, wall(TONE.building), 14.9, wall(['match', ['%', ['round', ['/', high, 2]], 5], ...TONE.walls.flatMap((color, i) => [i, color]), TONE.building])];
    const marked = mark => ({paint: {...plain.paint, 'fill-extrusion-translate': window.bbrVida?.MARK[mark] || [0, 0]}});
    const plain = {...volume(walls, 0), 'source-layer': 'building'};
    style.sources.towns = {type: 'vector', tiles: [`pieza://${TOWNS}`], minzoom: 13, maxzoom: 13, bounds: AREA.flat()};
    const inTowns = l => ({...l, id: `${l.id}-towns`, source: 'towns', minzoom: Math.max(13, l.minzoom || 0)});
    const copied = l => l.source === 'openmaptiles' && !(l.maxzoom <= 13);
    style.sources.campo = {type: 'geojson', data: {type: 'FeatureCollection', features: []}};
    style.sources.distritos = {type: 'geojson', data: {type: 'FeatureCollection', features: []}};
    style.sources.iconos = {type: 'geojson', data: {type: 'FeatureCollection', features: []}};
    style.sources.ruta = {type: 'geojson', tolerance: 0, data: {type: 'FeatureCollection', features: []}};
    style.sources.viaje = {type: 'geojson', data: {type: 'FeatureCollection', features: []}};
    style.sources.otras = {type: 'geojson', tolerance: 0, data: {type: 'FeatureCollection', features: []}};
    const round = {'line-cap': 'round', 'line-join': 'round'}, // As in the game, the way fills the whole street: it widens with it as you come in. `edge`: the white rim.
      // The walks of a trip by metro or bus (`f`) are thinner: there the ride is what matters.
      way = edge => ['interpolate', ['exponential', 1.5], ['zoom'], ...[[10, 6, 4], [14, 11, 6], [16, 19, 10], [17.8, 34, 18]].flatMap(([z, wide, thin]) => [z, ['case', ['has', 'f'], thin + edge * 0.8, wide + edge]])];
    // Street lamps: at dusk and at night the streets glow warm, the avenues more. Under the buildings, so they light the ground only.
    const lit = {noche: 1, tarde: 0.55}[moment] || 0, lamp = (from, color, wide, blur, strong) => ({type: 'line', source: from, 'source-layer': 'transportation', minzoom: 12.5,
      filter: ['all', ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor'], true, false], ['!=', ['get', 'brunnel'], 'tunnel']],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': color, 'line-blur': ['interpolate', ['exponential', 1.6], ['zoom'], 13, blur, 17, blur * 7],
        'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, ['match', ['get', 'class'], 'minor', wide * 0.5, wide], 17, ['match', ['get', 'class'], 'minor', wide * 4, wide * 8]],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.5, ['match', ['get', 'class'], 'minor', strong * 0.55 * lit, strong * lit]]}});
    const lamps = lit ? [{...lamp('openmaptiles', '#ffc15a', 6, 3, 0.42), id: 'farolas-halo'}, {...lamp('openmaptiles', '#fff0c4', 1.4, 0.5, 0.62), id: 'farolas-luz'},
      {...lamp('towns', '#ffc15a', 6, 3, 0.42), id: 'farolas-halo-towns'}] : [];
    const volumes = [...lamps,
      // The districts where we have reviewed a place wear our colour; from close it fades, to leave the streets in peace.
      {id: 'distritos-suelo', type: 'fill', source: 'distritos', filter: ['get', 'mio'], paint: {'fill-color': MINE, 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, moment === 'dia' ? 0.34 : 0.4, 15.5, 0.1]}},
      {id: 'distritos-linea', type: 'line', source: 'distritos', layout: round, paint: {'line-color': ['case', ['get', 'mio'], MINE, TONE.label], 'line-width': ['case', ['get', 'mio'], 2.2, 1], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 10, ['case', ['get', 'mio'], 0.95, 0.5], 14, ['case', ['get', 'mio'], 0.6, 0.12], 15.5, 0]}},
      // The other ways by metro, train or bus, thinner and broken, in the colours of their lines: to compare them.
      {id: 'otras-linea', type: 'line', source: 'otras', layout: round, paint: {'line-color': ['get', 'c'], 'line-opacity': 0.8, 'line-dasharray': [1.4, 1.2], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 3, 16, 7]}},
      {id: 'ruta-borde', type: 'line', source: 'ruta', layout: round, paint: {'line-color': '#fff', 'line-width': way(4)}},
      {id: 'ruta-linea', type: 'line', source: 'ruta', layout: round, paint: {'line-color': WAY, 'line-width': way(0)}},
      {id: 'campo-suelo', type: 'fill', source: 'campo', filter: ['==', ['geometry-type'], 'Polygon'], paint: {'fill-color': TONE.ours, 'fill-opacity': 0.2}},
      {id: 'campo-borde', type: 'line', source: 'campo', filter: ['==', ['geometry-type'], 'LineString'], layout: {'line-cap': 'round'}, paint: {'line-color': '#fff', 'line-opacity': 0.6, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 3, 17, 8.5]}},
      {id: 'campo-anillo', type: 'line', source: 'campo', filter: ['==', ['geometry-type'], 'LineString'], layout: {'line-cap': 'round'}, paint: {'line-color': TONE.ours, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1.5, 17, 5]}},
      {...shadow, id: 'building-shadow', source: 'openmaptiles'}, {...shadow, id: 'building-shadow-towns', source: 'towns'},
      {...plain, id: 'building-3d', source: 'openmaptiles', filter: ['!', ['has', 'i']], ...marked('city')}, {...plain, id: 'building-towns', source: 'towns', ...marked('towns')},
      // The landmarks (`i`) stand as plain blocks only until their models are in.
      {...plain, id: 'building-iconos', source: 'openmaptiles', filter: ['has', 'i']},
      {...volume(TONE.ours, OVER), id: 'building-ours', source: 'ours'},
      // And again over the buildings, lighter: in a narrow street the houses would hide the way.
      {id: 'ruta-encima', type: 'line', source: 'ruta', layout: round, paint: {'line-color': WAY, 'line-opacity': 0.4, 'line-width': way(0)}}];
    // Towns first, each in its place: ground and streets under the volumes, names over them.
    const isName = l => l.type === 'symbol', under = style.layers.filter(l => !isName(l)), names = style.layers.filter(isName);
    const towns = under.filter(copied).map(inTowns), streets = towns.findIndex(l => l.type === 'line' && l['source-layer'] === 'transportation');
    const far = under.findIndex(l => l.id === 'building-far');
    style.layers = [...under.slice(0, 1), ...towns.slice(0, streets), ...under.slice(1, far + 1), ...towns.slice(streets), ...under.slice(far + 1),
      ...volumes, ...names.filter(copied).map(inTowns), ...names,
      {id: 'iconos-nombre', type: 'symbol', source: 'iconos', minzoom: 14.4, layout: {'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14.4, 11, 17, 14], 'text-max-width': 8, 'text-anchor': 'top', 'text-padding': 6,
        // The name goes under the building, as far as the building reaches on screen at each zoom.
        'text-offset': ['interpolate', ['exponential', 2], ['zoom'], 14, ['array', 'number', 2, ['get', 'a']], 18, ['array', 'number', 2, ['get', 'b']]]},
        paint: {'text-color': TONE.place, 'text-halo-color': TONE.halo, 'text-halo-width': 1.8, 'text-opacity': ['interpolate', ['linear'], ['zoom'], 14.4, 0, 14.8, 1]}},
      {id: 'viaje-paradas', type: 'symbol', source: 'viaje', minzoom: 12.6, layout: {'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12.6, 10.5, 16, 14], 'text-anchor': 'left', 'text-offset': [1, 0], 'text-max-width': 9, 'text-padding': 4},
        paint: {'text-color': TONE.place, 'text-halo-color': TONE.halo, 'text-halo-width': 2}}];
    // The light comes from where the sun is.
    style.light = {anchor: 'map', position: [1.4, moment === 'noche' ? 210 : Math.round(now.towards), moment === 'noche' ? 55 : Math.round(Math.min(72, Math.max(30, 90 - now.height)))], color: TONE.light, intensity: TONE.strength};
    return style;
  }
  // Our buildings are drawn over the plain ones, a little bigger on every side: with both walls
  // in the same place they flicker as the map moves.
  const OVER = 1.5;
  const grown = (key, extra) => ['interpolate', ['linear'], ['zoom'], ...STEPS.flatMap(([z, part]) => [z, ['+', ['*', ['coalesce', ['get', key], 0], part], extra]])];
  // How much of a building stands at each whole zoom. Always growing: `liveHeights` needs two different values per step.
  const STEPS = [[13, 0], [14, 0.6], [15, 0.92], [16, 0.95], [17, 0.98], [18, 1.01]];
  const rise = (on, extra = 0) => (on ? grown('h', extra) : extra);
  const base = on => (on ? grown('m', 0) : 0);

  // Buildings come out of the ground as you get closer and sink back as you leave, and those of a piece
  // that arrives late grow instead of popping in. MapLibre keeps two heights per building (this whole
  // zoom and the next) and mixes them with one number per piece and frame: we choose that number, so
  // nothing is worked out again. If the library changes inside, the plain steps above stay.
  const standing = zoom => smooth(13, 14.9, zoom) * 0.92 + Math.max(0, Math.min(18, zoom) - 15) * 0.03;
  const partAt = z => STEPS.find(step => step[0] === z)?.[1];
  function liveHeights() {
    const SOURCES = {openmaptiles: 'building-3d', towns: 'building-towns', ours: 'building-ours'}, GROW = 700, dressed = new WeakSet();
    const held = id => { const all = (map.style.tileManagers || map.style.sourceCaches)[id]; return Object.values(all._inViewTiles?._tiles || all._tiles || {}); };
    const over = (a, b) => { const [far, near] = a.z < b.z ? [a, b] : [b, a], d = near.z - far.z; return near.x >> d === far.x && near.y >> d === far.y; };
    const bindersOf = (tile, layer) => tile.buckets?.[layer]?.programConfigurations?.get(layer)?.binders;
    // On the way out the new ground at the edges was already there: it shows whole, without growing.
    let last = map.getZoom(), leaving = -1e9;
    map.on('zoom', () => { const zoom = map.getZoom(); if (zoom < last) leaving = performance.now(); last = zoom; });
    const onTheWayOut = () => performance.now() - leaving < 1500;
    function raise({sourceId, tile}) {
      const layer = SOURCES[sourceId], binders = layer && tile && bindersOf(tile, layer);
      if (!binders) return;
      const covered = calm() || onTheWayOut() || layer === 'building-ours' || held(sourceId).some(t => t !== tile && bindersOf(t, layer) && over(t.tileID.canonical, tile.tileID.canonical));
      let born = 0;
      for (const name of ['fill-extrusion-height', 'fill-extrusion-base']) {
        const binder = binders[name], low = partAt(binder?.zoom), step = partAt(binder?.zoom + 1) - low;
        if (!(step > 0) || typeof binder.setUniform !== 'function' || dressed.has(binder)) continue;
        dressed.add(binder);
        binder.setUniform = (uniform, {zoom}) => {
          born ||= performance.now();
          const grown = covered ? 1 : Math.min(1, (performance.now() - born) / GROW);
          if (grown < 1) map.triggerRepaint();
          uniform.set((standing(zoom) * (1 - (1 - grown) ** 3) - low) / step);
        };
      }
    }
    // The same for what a piece adds on the ground (see `arriving`): if it comes late, when its zoom is
    // already well in, it still fades in. Not on the way out, when closer pieces were showing it.
    // Parks and water arrive in the first quarter of their zoom: left halfway, the ground darkens them.
    const FADE = 600, ARRIVE = {'line-opacity': 1, 'fill-opacity': 0.25};
    function fadeIn({sourceId, tile}) {
      if (!(sourceId === 'openmaptiles' || sourceId === 'towns') || !tile?.buckets) return;
      const {canonical} = tile.tileID;
      const there = calm() || onTheWayOut() || held(sourceId).some(t => t !== tile && t.hasData() && t.tileID.canonical.z >= canonical.z && over(t.tileID.canonical, canonical));
      let born = 0;
      for (const bucket of new Set(Object.values(tile.buckets))) for (const {id} of bucket.layers) for (const name of ['line-opacity', 'fill-opacity']) {
        const binder = bucket.programConfigurations?.get(id)?.binders[name];
        if (typeof binder?.setUniform !== 'function' || typeof binder.expression?.interpolationFactor !== 'function' || !(binder.zoom >= 9) || dressed.has(binder)) continue;
        dressed.add(binder);
        binder.setUniform = (uniform, {zoom}) => {
          born ||= performance.now();
          const part = there ? 1 : Math.min(1, (performance.now() - born) / FADE);
          if (part < 1) map.triggerRepaint();
          uniform.set(Math.min(1, Math.max(0, zoom - binder.zoom) / ARRIVE[name]) * part);
        };
      }
    }
    map.on('sourcedata', event => { try { raise(event); fadeIn(event); } catch { /* plain steps */ } });
  }

  // Mist around the rim of the Comunidad, so the map never ends in a straight cut: a drawing
  // laid on the ground, soft and uneven, in the colour of the hour.
  const mercator = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)), unmercator = y => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const speck = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  function cloud(x, y) {
    let sum = 0, weight = 0.5;
    for (let i = 0; i < 4; i++) {
      const a = Math.floor(x), b = Math.floor(y), u = smooth(0, 1, x - a), v = smooth(0, 1, y - b);
      const top = speck(a, b) + (speck(a + 1, b) - speck(a, b)) * u, low = speck(a, b + 1) + (speck(a + 1, b + 1) - speck(a, b + 1)) * u;
      sum += (top + (low - top) * v) * weight; weight /= 2; x = x * 2 + 17.3; y = y * 2 + 9.1;
    }
    return sum / 0.9375;
  }
  function mistSheet([west, south, east, north], size, grain) {
    const canvas = document.createElement('canvas'), top = mercator(north), low = mercator(south);
    canvas.width = size; canvas.height = Math.round(size * (top - low) / ((east - west) * Math.PI / 180));
    const puffs = new Float32Array(size * canvas.height).fill(-1);
    const draw = alpha => {
      const ctx = canvas.getContext('2d'), image = ctx.createImageData(size, canvas.height);
      for (let y = 0, i = 0; y < canvas.height; y++) {
        const lat = unmercator(top - (y + 0.5) / canvas.height * (top - low));
        for (let x = 0; x < size; x++, i += 4) {
          const lng = west + (x + 0.5) / size * (east - west), n = i / 4, puff = puffs[n] < 0 ? puffs[n] = cloud(lng * grain, lat * grain * 1.3) : puffs[n], shade = (puff - 0.5) * 22;
          for (let c = 0; c < 3; c++) image.data[i + c] = MIST[c] + shade;
          image.data[i + 3] = 255 * alpha(lng, lat, puff, x, y);
        }
      }
      ctx.putImageData(image, 0, 0);
    };
    return {canvas, draw, source: {type: 'canvas', canvas, animate: false, coordinates: [[west, north], [east, north], [east, south], [west, south]]}};
  }
  const rimMist = mistSheet([-7.5, 37.8, -0.1, 43.2], 480, 9);
  rimMist.draw((lng, lat, puff) => smooth(0.7, 0.97, (Math.abs((lng + 3.825) / 0.775) ** 2.6 + Math.abs((lat - 40.525) / 0.645) ** 2.6) ** (1 / 2.6) + (puff - 0.5) * 0.34));

  // Points: our reviews and plans with a location, and the shops and airsoft fields we
  // go to (site/mapa-lugares.json). Nothing else from the city is drawn.
  const coords = x => !x.ejemplo && x.lat != null && x.lng != null && Number.isFinite(+x.lat) && Number.isFinite(+x.lng);
  let lugares = [];
  fetch('mapa-lugares.json?v=3').then(r => (r.ok ? r.json() : {lugares: []})).then(d => { lugares = d.lugares || []; paint(); }).catch(() => {});
  // Several reviews of the same place are one point, with the average of their marks.
  const plain = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function places() {
    const out = [];
    for (const s of site.sitios().filter(coords)) {
      const same = out.find(p => Math.hypot(p.lat - s.lat, (p.lng - s.lng) * 0.76) < (plain(p.nombre) === plain(s.nombre) ? 0.0006 : 0.00002));
      if (same) same.resenas.push(s); else out.push({...s, resenas: [s]});
    }
    for (const p of out) {
      const mean = key => { const list = p.resenas.map(r => +r[key]).filter(Boolean); return list.length ? site.average(list) : 0; };
      Object.assign(p, {estrellas: mean('estrellas'), calidad: mean('calidad'), precioEstrellas: mean('precioEstrellas'), servicio: mean('servicio'), fotos: p.resenas.flatMap(r => r.fotos || []),
        direccion: p.resenas.find(r => r.direccion)?.direccion, mapa: p.resenas.find(r => r.mapa)?.mapa, precio: p.resenas.find(r => r.precio)?.precio});
    }
    return out;
  }
  const points = () => [
    ...places().map(s => ({kind: 'sitio', data: s})),
    ...site.planes().filter(coords).map(p => ({kind: 'plan', data: p})),
    ...lugares.filter(coords).map(l => ({kind: l.tipo === 'airsoft' ? 'airsoft' : 'tienda', data: l})),
  ];
  const GLYPH = {
    tienda: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 7h11l-.8 9.5h-9.4ZM7.5 7V6a2.5 2.5 0 0 1 5 0v1"/></svg>',
    airsoft: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="5.5"/><path d="M10 2v4m0 8v4M2 10h4m8 0h4"/></svg>',
  };
  const directions = ({data}) => data.mapa || `https://www.google.com/maps/search/?api=1&query=${data.lat},${data.lng}`;
  const when = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', {day: 'numeric', month: 'short'});
  const spot = data => `${+data.lat},${+data.lng}`;
  const today = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Madrid'});
  const nextPlan = () => site.planes().filter(p => coords(p) && p.fecha >= today()).sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  const blip = ({kind, data}) => {
    const node = el('button', {type: 'button', className: `blip is-${kind}`});
    const label = {sitio: `Sitio: ${data.nombre}`, plan: `Plan: ${data.plan}`, tienda: `Tienda ${data.marca}: ${data.nombre}`, airsoft: `Airsoft: ${data.nombre}`}[kind];
    node.setAttribute('aria-label', label);
    const logo = kind === 'tienda' && bbrMarcas[data.marca];
    if (logo) { node.classList.add('has-logo', logo.clase); node.innerHTML = `<svg viewBox="${logo.box}" aria-hidden="true"><path fill-rule="evenodd" d="${logo.d}"/></svg>`; }
    else if (GLYPH[kind]) node.innerHTML = GLYPH[kind];
    // A review shows its mark on the map, so the best places stand out before tapping.
    if (kind === 'sitio' && data.estrellas) { node.classList.add('has-score'); node.textContent = site.mark(+data.estrellas); }
    if (data.marca) node.dataset.marca = data.marca;
    // Over the next plan stands a beam of light, with the days left.
    if (kind === 'plan' && data === nextPlan()) {
      const left = site.countdown(data.fecha);
      node.classList.add('is-next'); node.setAttribute('aria-label', `Próximo plan, ${left.toLowerCase()}: ${data.plan}`);
      node.append(el('span', {className: 'beam'}), el('span', {className: 'beam-days', textContent: left}));
    }
    return node;
  };

  // Filter: everything, only places or only plans.
  const FILTERS = [['todo', 'Todo'], ['sitio', 'Sitios'], ['plan', 'Planes'], ['tienda', 'Tiendas'], ['airsoft', 'Airsoft']];
  let filter = 'todo', ready = false, map = null, views = null, markers = [], trip = null;
  const filters = document.querySelector('[data-map-filtros]');
  function paintFilters(list) {
    if (!filters) return;
    filters.replaceChildren(...FILTERS.map(([key, label]) => {
      const n = key === 'todo' ? list.length : list.filter(p => p.kind === key).length;
      const b = el('button', {type: 'button', className: key === 'todo' ? 'chip' : `chip map-key is-${key}`, textContent: `${label} ${n}`, onclick: () => { filter = key; closeVenue(); paint(); reach(); }});
      b.setAttribute('aria-pressed', String(filter === key));
      return b;
    }));
    filters.append(...[hungry(), conquest].filter(Boolean));
  }
  function paint() {
    const list = points();
    paintFilters(list);
    if (!map) return;
    for (const m of markers) m.remove();
    markers = list.filter(p => filter === 'todo' || p.kind === filter).map(venueMarker);
    hideOpen(); conquer(); announce(); if (trip) quietDown(true);
    focusLinked(list);
  }
  // The next plan is also said at the top: from the first view its light may be out of sight.
  const soon = document.querySelector('[data-mapa-plan]');
  function announce() {
    const plan = nextPlan();
    if (!soon) return;
    soon.hidden = !plan;
    if (plan) { soon.replaceChildren(el('strong', {textContent: site.countdown(plan.fecha)}), el('span', {textContent: plan.plan})); soon.onclick = () => openVenue(plan, soon, 'plan'); }
  }
  // Up close only part of the points are in sight: a filter with none of them moves the map to its points.
  function reach() {
    if (!map || !markers.length) return;
    const seen = map.getBounds();
    if (markers.some(m => seen.contains(m.getLngLat()))) return;
    const all = new maplibregl.LngLatBounds();
    for (const m of markers) all.extend(m.getLngLat());
    map.fitBounds(all, {padding: {top: 130, bottom: 70, left: 50, right: 60}, maxZoom: 15.5, pitch: map.getPitch(), bearing: map.getBearing()});
  }

  // The buildings we go to are painted apart, like the ones you can enter in the game. Each
  // point looks for its building once, when the piece of map around it is on screen.
  const looked = new Set(), found = [];
  const inside = ([x, y], ring) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[i], [bx, by] = ring[j];
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd;
    }
    return odd;
  };
  // Squared distance in metres from a point to a ring.
  const away = ([x, y], ring) => {
    const mx = 111320 * Math.cos(y * Math.PI / 180), my = 110540; let best = Infinity;
    for (let i = 1; i < ring.length; i++) {
      const ax = (ring[i - 1][0] - x) * mx, ay = (ring[i - 1][1] - y) * my, dx = (ring[i][0] - x) * mx - ax, dy = (ring[i][1] - y) * my - ay;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, (ax + t * dx) ** 2 + (ay + t * dy) ** 2);
    }
    return best;
  };
  // A ring moved `by` metres outwards (inwards for a courtyard), corner by corner.
  const widened = (ring, by) => {
    const mx = 111320 * Math.cos(ring[0][1] * Math.PI / 180), my = 110540;
    const pts = ring.slice(0, -1).map(([x, y]) => [(x - ring[0][0]) * mx, (y - ring[0][1]) * my])
      .filter((p, i, all) => { const q = all[(i + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; });
    if (pts.length < 3) return ring;
    const n = pts.length, turn = Math.sign(pts.reduce((sum, [x, y], i) => { const [a, b] = pts[(i + 1) % n]; return sum + x * b - a * y; }, 0)) || 1;
    const normal = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / d * turn, (p[0] - q[0]) / d * turn]; };
    const out = pts.map((p, i) => {
      const a = normal(pts[(i + n - 1) % n], p), b = normal(p, pts[(i + 1) % n]), k = by / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]);
      return [ring[0][0] + (p[0] + (a[0] + b[0]) * k) / mx, ring[0][1] + (p[1] + (a[1] + b[1]) * k) / my];
    });
    return [...out, out[0]];
  };
  function findOurs() {
    if (!map || map.getZoom() < 14.5) return;
    const seen = map.getBounds(), key = p => `${+p.data.lat},${+p.data.lng}`;
    const missing = points().filter(p => !looked.has(key(p)) && seen.contains([+p.data.lng, +p.data.lat]));
    if (!missing.length) return;
    // Pieces far away bring whole blocks (`far`): those points wait until they are closer.
    const shapes = map.querySourceFeatures('openmaptiles', {sourceLayer: 'building'}).flatMap(({geometry, properties}) =>
      (geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]).map(rings => ({rings, properties})));
    let fresh = false;
    for (const point of missing) {
      const at = [+point.data.lng, +point.data.lat];
      let hit = shapes.filter(s => inside(at, s.rings[0]) && !s.rings.slice(1).some(hole => inside(at, hole)));
      if (!hit.length) {
        const near = shapes.map(s => [away(at, s.rings[0]), s]).sort((a, b) => a[0] - b[0])[0];
        if (near && near[0] < 20 * 20) hit = [near[1]];
      }
      if (hit.some(s => s.properties.far)) hit = hit.filter(s => !s.properties.far);
      if (!hit.length) continue;
      looked.add(key(point)); fresh = true;
      for (const {rings, properties} of hit) found.push({type: 'Feature', properties: {k: key(point), h: properties.h, m: properties.m || 0},
        geometry: {type: 'Polygon', coordinates: rings.map((ring, i) => widened(ring, i ? -0.8 : 0.8))}});
    }
    if (!fresh) return;
    map.getSource('ours').setData({type: 'FeatureCollection', features: found});
  }

  // The landmarks of the city with their real shape, among the plain buildings (site-mapa-iconos.js).
  let landmarks = null, woods = null;
  function raiseLandmarks() {
    if (!window.bbrIconos) return;  // the plain buildings stay
    if (window.bbrVida) {
      map.addLayer(woods = bbrVida.trees({moment, sun: bbrIconos.towards(map.getStyle().light.position), standing, calm}), 'building-ours');
      if (views?.flat) woods.turn(true);
      bbrVida.stir(map, {layers: ['water', 'water-towns'], calm});
    }
    landmarks = bbrIconos.layer({moment, light: map.getStyle().light.position, standing, calm, ready: list => {
      map.setLayoutProperty('building-iconos', 'visibility', 'none');
      map.getSource('iconos').setData({type: 'FeatureCollection', features: list.map(({n, lng, lat, d, e = [0, 0]}) => ({type: 'Feature', properties: {n, a: [0, d * 0.017], b: [0, d * 0.2]},
        geometry: {type: 'Point', coordinates: [lng + e[0] / (111320 * Math.cos(lat * Math.PI / 180)), lat + e[1] / 111320]}}))});
    }});
    map.addLayer(landmarks, 'building-ours');
    if (views?.flat) landmarks.turn(true);
    map.on('move', () => { if (rideMarks.length) apart(); });
  }
  let ride = null, traffic = null;
  function layRide() {
    if (!window.bbrViaje || !window.bbrIconos) return;
    if (window.bbrTrafico) map.addLayer(traffic = bbrTrafico.layer({moment, light: bbrIconos.towards(map.getStyle().light.position), calm}), 'building-ours');
    const all = map.getStyle().layers, above = all[all.findIndex(l => l.id === 'ruta-encima') + 1];
    map.addLayer(ride = bbrViaje.layer({moment, light: bbrIconos.towards(map.getStyle().light.position), calm}), above?.id);
  }
  // 2D / 3D and back to the centre, next to the zoom buttons.
  class Views {
    onAdd(target) {
      this.flat = false;
      this.mode = el('button', {type: 'button', className: 'map-view', textContent: '2D', onclick: () => this.turn(!this.flat)});
      this.home = el('button', {type: 'button', className: 'map-view is-home', onclick: () => { closeVenue({still: true}); target.flyTo({padding: {top: 0, right: 0, bottom: 0, left: 0}, center: CENTRO, zoom: startZoom(), ...(this.flat ? {pitch: 0, bearing: 0} : VISTA), duration: calm() ? 0 : 1200}); }});
      this.home.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 9.5 10 3.5l7 6M5 8.5V16.5h10V8.5"/></svg>';
      this.home.setAttribute('aria-label', 'Volver al centro de Madrid');
      this.label();
      this.near = el('button', {type: 'button', className: 'map-view', onclick: event => showNear(event.currentTarget)});
      this.near.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M17 3 3 8.6l6 2.4 2.4 6Z"/></svg>';
      this.near.setAttribute('aria-label', 'Qué tengo cerca');
      this.box = el('div', {className: 'maplibregl-ctrl maplibregl-ctrl-group'}, [this.near, this.mode, this.home]);
      return this.box;
    }
    onRemove() { this.box.remove(); }
    label() { this.mode.textContent = this.flat ? '3D' : '2D'; this.mode.setAttribute('aria-label', this.flat ? 'Ver los edificios en 3D' : 'Ver el mapa plano'); }
    turn(flat, {move = true} = {}) {
      this.flat = flat; this.label();
      for (const [layer, extra] of [['building-3d', 0], ['building-towns', 0], ['building-iconos', 0], ['building-ours', OVER]]) {
        map.setPaintProperty(layer, 'fill-extrusion-height', rise(!flat, extra)); map.setPaintProperty(layer, 'fill-extrusion-base', base(!flat));
      }
      landmarks?.turn(flat); woods?.turn(flat);
      for (const layer of ['building-shadow', 'building-shadow-towns']) map.setLayoutProperty(layer, 'visibility', flat ? 'none' : 'visible');
      if (move) map.easeTo({...(flat ? {pitch: 0, bearing: 0} : VISTA), duration: calm() ? 0 : 700});
    }
  }
  // ---- A place: its card, and a turn of the camera around the building, as in a film.
  const stage = box.parentElement;
  let openCard = null, take = 0;
  function venueMarker(p) {
    const element = blip(p);
    element.addEventListener('click', event => { event.stopPropagation(); openVenue(p.data, element, p.kind); });
    const marker = new maplibregl.Marker({element, anchor: 'center'}).setLngLat([+p.data.lng, +p.data.lat]).addTo(map);
    marker.spot = `${p.kind} ${spot(p.data)}`;
    return marker;
  }
  // While a place is open its icon goes away: only the building is left, in its colour.
  function hideOpen() { for (const m of markers) m.getElement().classList.toggle('is-open', Boolean(openCard?.key) && m.spot === openCard.key); }
  // The way to a place: marked on the map itself when it is in the city, and Google Maps for the rest.
  function links(data, kind, href, label, url = directions({data})) {
    const can = bbrRuta.cabe(+data.lng, +data.lat);
    return el('p', {className: 'venue-links'}, [
      can ? el('button', {type: 'button', className: 'venue-go', textContent: 'Marcar ruta', onclick: event => markWay(data, kind, event.currentTarget)}) : null,
      el('a', {className: can ? '' : 'venue-go', href: url, target: '_blank', rel: 'noopener', textContent: can ? 'Google Maps' : 'Cómo llegar'}),
      el('a', {href, textContent: label}),
    ]);
  }
  // The card takes its colour from the first photo of the place.
  function tone(card, src) {
    const photo = new Image(); photo.crossOrigin = 'anonymous';
    photo.onload = () => {
      try {
        const c = Object.assign(document.createElement('canvas'), {width: 24, height: 24}), g = c.getContext('2d', {willReadFrequently: true});
        g.drawImage(photo, 0, 0, 24, 24);
        const d = g.getImageData(0, 0, 24, 24).data; let x = 0, y = 0, sum = 0;
        for (let i = 0; i < d.length; i += 4) {
          const [r, v, b] = [d[i], d[i + 1], d[i + 2]], max = Math.max(r, v, b), span = max - Math.min(r, v, b);
          if (span < 12) continue;
          const h = (max === r ? (v - b) / span : max === v ? 2 + (b - r) / span : 4 + (r - v) / span) * Math.PI / 3;
          x += Math.cos(h) * span; y += Math.sin(h) * span; sum += span;
        }
        if (sum > 4000) card.style.setProperty('--tono', String(Math.round((Math.atan2(y, x) * 180 / Math.PI + 360) % 360)));
      } catch { /* a photo that cannot be read keeps the usual colour */ }
    };
    photo.src = src;
  }
  function closeButton() {
    const button = site.el('button', {type: 'button', className: 'venue-close', innerHTML: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 4.5l11 11m0-11l-11 11"/></svg>', onclick: () => closeVenue()});
    button.setAttribute('aria-label', 'Cerrar');
    return button;
  }
  function venueCard(place) {
    const {el, stars, mark} = site, many = place.resenas.length > 1;
    const bars = [['Calidad', place.calidad], ['Precio', place.precioEstrellas], ['Servicio', place.servicio]].filter(([, v]) => v);
    const card = el('section', {className: 'venue', tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [
        place.fotos.length ? el('div', {className: 'venue-photos', tabIndex: place.fotos.length > 1 ? 0 : -1}, place.fotos.map((src, i) => el('img', {src, alt: `${place.nombre}, foto ${i + 1} de ${place.fotos.length}`, decoding: 'async'}))) : null,
        el('div', {className: 'venue-body'}, [
          el('p', {className: 'venue-kind micro', textContent: [place.tipo, place.zona, place.precio ? site.euros(place.precio) : null].filter(Boolean).join(' · ')}),
          el('h2', {className: 'venue-name wide', textContent: place.nombre}),
          el('div', {className: 'venue-score'}, [
            el('p', {className: 'venue-mark wide', textContent: mark(place.estrellas)}),
            el('div', {}, [stars(place.estrellas), el('p', {className: 'venue-count', textContent: many ? `Media de ${place.resenas.length} reseñas` : 'Nota del club'})]),
          ]),
          bars.length ? el('dl', {className: 'venue-bars'}, bars.map(([label, v]) => {
            const line = el('span', {className: 'venue-bar'}); line.style.setProperty('--nota', v / 5);
            return el('div', {}, [el('dt', {textContent: label}), el('dd', {}, [line, el('span', {textContent: mark(v)})])]);
          })) : null,
          ...place.resenas.map(r => el('figure', {className: 'venue-review'}, [
            el('blockquote', {textContent: r.dice}),
            el('figcaption', {textContent: [r.quien, r.fecha && site.date(r.fecha), many ? `${mark(r.estrellas)} de 5` : null].filter(Boolean).join(' · ')}),
            site.shareButton?.(r),
          ])),
          place.direccion ? el('p', {className: 'venue-address', textContent: place.direccion}) : null,
          links(place, 'sitio', 'sitios.html', 'Todas las reseñas'),
        ]),
      ]),
    ]);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', place.nombre);
    if (place.fotos.length) tone(card, place.fotos[0]);
    return card;
  }
  // Shops: a card in the manner of each brand (its colours and its way of setting a name) with
  // a drawing of ours: ridges, stitched canvas, ink. The logo itself is only on the map icon (site-marcas.js).
  const BRANDS = {
    'The North Face': {style: 'is-cumbre', building: '#d8261c', art: () => {
      const peak = (x, c, w, h) => h * Math.max(0, 1 - Math.abs(x - c) / w) ** 1.35;
      let lines = '';
      for (let i = 0; i < 15; i++) {
        const y = 78 + i * 8, k = 1 - i / 19; let d = `M-4 ${y + 60}L-4 ${y}`;
        for (let x = 0; x <= 388; x += 4) d += `L${x} ${(y - k * (peak(x, 250 - i * 3, 92, 74) + peak(x, 128 + i * 4, 84, 46) + peak(x, 344, 60, 30)) + Math.sin(x * 0.21 + i * 1.7) * 1.6 + Math.sin(x * 0.083 + i) * 2.2).toFixed(1)}`;
        lines += `<path d="${d}L388 ${y + 60}Z" fill="#0b0b0c" stroke="${i < 4 ? '#f4f4f2' : '#d8261c'}" stroke-width="${i < 4 ? 1.8 : 1.3}"/>`;
      }
      return `<rect width="384" height="170" fill="#0b0b0c"/>${lines}`;
    }},
    'Carhartt WIP': {style: 'is-lona', building: '#b9793a', art: () => {
      const seam = d => `<path d="${d}" fill="none" stroke="#5b3411" stroke-width="3.4" stroke-dasharray="8 4.5" stroke-linecap="round" transform="translate(.8 1.4)"/><path d="${d}" fill="none" stroke="#f3d9ae" stroke-width="2.1" stroke-dasharray="8 4.5" stroke-linecap="round"/>`;
      const rivet = (x, y) => `<circle cx="${x}" cy="${y + 1.5}" r="7" fill="#5b3411"/><circle cx="${x}" cy="${y}" r="6.4" fill="#c9ccd0"/><circle cx="${x}" cy="${y}" r="3" fill="#8d9298"/>`;
      return `<defs><pattern id="lona" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="5" height="5" fill="#a96a2c"/><rect width="5" height="2" fill="#b67735"/><rect width="1.4" height="5" fill="#95591f" opacity=".45"/></pattern></defs>
        <rect width="384" height="170" fill="url(#lona)"/><path d="M214 -4V92Q214 108 226 116L286 152Q298 159 310 152L388 106V-4Z" fill="#7c4615" opacity=".35" transform="translate(0 5)"/><path d="M214 -4V92Q214 108 226 116L286 152Q298 159 310 152L388 106V-4Z" fill="url(#lona)"/>
        ${seam('M221 -4V90Q221 103 231 109L289 144Q298 149 307 144L388 96')}${seam('M231 -4V88Q231 97 238 101L292 133Q298 136 304 133L388 84')}${seam('M-4 34H205')}${seam('M-4 44H205')}${seam('M-4 54H205')}${rivet(246, 16)}`;
    }},
    'Stüssy': {style: 'is-tinta', building: '#16140f', art: () => `<defs><filter id="tinta" x="-5%" y="-20%" width="110%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".035 .12" numOctaves="3" seed="8"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter></defs>
      <rect width="384" height="170" fill="#ece5d6"/><g filter="url(#tinta)" fill="none" stroke="#16140f" stroke-linecap="round" stroke-linejoin="round"><path d="M-20 118C44 24 84 26 70 84S104 150 150 78s74-70 62-6 36 78 86 2 92-54 116-40" stroke-width="19"/><path d="M24 150C120 138 238 142 352 128" stroke-width="7"/><path d="M286 152C318 148 344 148 372 144" stroke-width="3.5"/></g><g fill="#16140f"><circle cx="318" cy="38" r="4.5"/><circle cx="331" cy="28" r="2.4"/><circle cx="40" cy="36" r="3"/><circle cx="52" cy="25" r="1.8"/></g>`},
  };
  const DEFAULT_BRAND = {style: '', building: null, art: null};
  function shopCard(shop) {
    const {el} = site, brand = BRANDS[shop.marca] || DEFAULT_BRAND, outlet = /outlet/i.test(shop.nombre + shop.direccion);
    const short = s => s.nombre.replace(/\s*\(outlet\)/i, '').replace(s.marca, '').trim() || s.nombre;
    const others = lugares.filter(l => l.tipo === 'tienda' && l.marca === shop.marca && l !== shop);
    const art = brand.art ? el('div', {className: 'venue-art'}) : null;
    if (art) { art.innerHTML = `<svg viewBox="0 0 384 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${brand.art()}</svg>`; }
    const card = el('section', {className: `venue is-shop ${brand.style}`, tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [
        art,
        el('div', {className: 'venue-body'}, [
          el('p', {className: 'venue-kind micro', textContent: outlet ? 'Tienda · Outlet' : 'Tienda'}),
          el('h2', {className: 'venue-name wide'}, [shop.marca, el('span', {textContent: short(shop)})]),
          shop.direccion ? el('p', {className: 'venue-address', textContent: shop.direccion}) : null,
          links(shop, 'tienda', 'moda.html', 'Nuestros looks', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.marca} ${shop.direccion || `${shop.lat},${shop.lng}`}`)}`),
          others.length ? el('div', {className: 'venue-others'}, [
            el('p', {className: 'micro', textContent: others.length > 1 ? 'Sus otras tiendas' : 'Su otra tienda'}),
            ...others.map(o => el('button', {type: 'button', onclick: () => openVenue(o, null, 'tienda')}, [el('span', {textContent: short(o)}), el('small', {textContent: o.direccion.split(',')[0]})])),
          ]) : null,
        ]),
      ]),
    ]);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', shop.nombre);
    return card;
  }
  // Airsoft fields: each one with its own patch and cloth (site-campos.js).
  const km = (a, b) => Math.hypot((a.lng - b.lng) * 111.32 * Math.cos(a.lat * Math.PI / 180), (a.lat - b.lat) * 110.57);
  function fieldCard(field) {
    const {el} = site, look = bbrCampos.de(field.nombre), art = el('div', {className: 'venue-art'});
    art.innerHTML = bbrCampos.tela(look) + bbrCampos.parche(look);
    const others = lugares.filter(l => l.tipo === 'airsoft' && l !== field).map(l => [km(field, l), l]).sort((a, b) => a[0] - b[0]).slice(0, 3);
    const card = el('section', {className: 'venue is-shop is-campo', tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [
        art,
        el('div', {className: 'venue-body'}, [
          el('p', {className: 'venue-kind micro', textContent: 'Campo de airsoft'}),
          el('h2', {className: 'venue-name wide', textContent: field.nombre}),
          field.direccion ? el('p', {className: 'venue-address', textContent: field.direccion}) : null,
          links(field, 'airsoft', 'ocio.html', 'Nuestros planes'),
          el('div', {className: 'venue-others'}, [
            el('p', {className: 'micro', textContent: 'Los campos más cercanos'}),
            ...others.map(([far, o]) => el('button', {type: 'button', onclick: () => openVenue(o, null, 'airsoft')}, [el('span', {textContent: o.nombre}), el('small', {textContent: `a ${far.toLocaleString('es-ES', {maximumFractionDigits: far < 10 ? 1 : 0})} km`})])),
          ]),
        ]),
      ]),
    ]);
    ['--fondo', '--suave', '--tinta', '--boton', '--boton-tinta'].forEach((name, i) => card.style.setProperty(name, look.card[i]));
    ['--ancho', '--peso', '--aire'].forEach((name, i) => card.style.setProperty(name, name === '--ancho' ? `${look.letra[i]}%` : look.letra[i]));
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', field.nombre);
    return card;
  }
  function planCard(plan) {
    const card = el('section', {className: 'venue is-shop is-plan', tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [el('div', {className: 'venue-body'}, [
        el('p', {className: 'venue-kind micro', textContent: [plan.tipo, plan.fecha && when(plan.fecha)].filter(Boolean).join(' · ')}),
        plan.fecha >= today() ? el('p', {className: 'plan-left wide', textContent: site.countdown(plan.fecha)}) : null,
        el('h2', {className: 'venue-name wide', textContent: plan.plan}),
        plan.nota ? el('p', {className: 'venue-address', textContent: plan.nota}) : null,
        links(plan, 'plan', 'ocio.html', 'Todos los planes'),
      ])]),
    ]);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', plan.plan);
    return card;
  }
  // A field is open ground, not one building: while it is open a ring of its colour marks it, like a sight on the floor.
  function ringOf({lat, lng}) {
    const at = (a, r) => [+lng + r * Math.sin(a) / (111320 * Math.cos(lat * Math.PI / 180)), +lat + r * Math.cos(a) / 110570];
    const turn = r => Array.from({length: 97}, (_, i) => at(i / 96 * 2 * Math.PI, r)), shape = (type, coordinates) => ({type: 'Feature', properties: {}, geometry: {type, coordinates}});
    return [shape('Polygon', [turn(85)]), shape('LineString', turn(85)), ...[0, 1, 2, 3].map(i => shape('LineString', [at(i * Math.PI / 2, 68), at(i * Math.PI / 2, 108)]))];
  }
  // While a place is open its building wears a colour: that of the brand, of the field, or ours. Where there is no building (`bare`), a ring on the ground.
  function paintOpen(place, kind, bare = false) {
    if (openCard && place) openCard.paint = () => paintOpen(place, kind, bare);
    if (!ready) return;
    const field = kind === 'airsoft' || bare, color = kind === 'airsoft' ? bbrCampos.de(place.nombre).mapa : kind === 'tienda' ? BRANDS[place.marca]?.building || MINE : kind ? {sitio: MINE, plan: PLAN}[kind] : null;
    map.setPaintProperty('building-ours', 'fill-extrusion-color', color ? ['case', ['==', ['get', 'k'], `${+place.lat},${+place.lng}`], color, TONE.ours] : TONE.ours);
    if (field) { map.setPaintProperty('campo-suelo', 'fill-color', color); map.setPaintProperty('campo-anillo', 'line-color', color); }
    map.getSource('campo')?.setData({type: 'FeatureCollection', features: field ? ringOf(place) : []});
  }
  function closeVenue({still = false} = {}) {
    if (!openCard) return;
    take++; stage.classList.remove('has-venue', 'is-rolling');
    const {card, key} = openCard; let {from} = openCard; openCard = null; hideOpen(); if (!still) paintOpen(null);
    const inside = card.contains(document.activeElement);
    card.classList.remove('is-open'); setTimeout(() => card.remove(), calm() ? 0 : 260);
    if (!still) map.easeTo({padding: {top: 0, right: 0, bottom: 0, left: 0}, duration: calm() ? 0 : 400});
    if (!from?.isConnected) from = markers.find(m => m.spot === key)?.getElement();
    if (inside && !still) from?.focus({preventScroll: true});
  }
  // A card over the map: a place, what is near or the districts. `key` names the icon it stands for.
  function showCard(card, from, key = '') {
    closeVenue({still: true}); paintOpen(null);
    const mine = ++take;
    openCard = {card, from, key}; hideOpen(); stage.append(card); stage.classList.add('has-venue');
    card.getBoundingClientRect(); card.classList.add('is-open'); card.focus({preventScroll: true});
    stage.scrollIntoView({block: 'start', behavior: calm() ? 'auto' : 'smooth'});
    return mine;
  }
  // What is being shown stays in the part of the map the card leaves free.
  const room = (more = 0) => (box.clientWidth >= 760 ? {top: more, right: 400 + more, bottom: more, left: more} : {top: 40 + more, right: more, bottom: Math.round(box.clientHeight * 0.54) + more, left: more});
  // Fits a stretch of map in the free part. The map remembers the margin of the last card and would add it to this one.
  function frame(bounds, padding, {maxZoom = 16, tilt = 40, bearing = map.getBearing(), duration = 1600} = {}) {
    const none = {top: 0, right: 0, bottom: 0, left: 0}, before = map.getPadding();
    map.stop(); map.setPadding(none);
    const {center, zoom} = map.cameraForBounds(bounds, {padding, maxZoom, bearing});
    map.setPadding(before);
    map.flyTo({center, zoom, bearing, pitch: views.flat ? 0 : tilt, padding: none, duration: calm() ? 0 : duration, essential: true});
  }
  function openVenue(place, from = null, kind = 'sitio') {
    const mine = showCard({tienda: shopCard, airsoft: fieldCard, plan: planCard, sitio: venueCard}[kind](place), from, `${kind} ${spot(place)}`);
    paintOpen(place, kind);
    const wide = box.clientWidth >= 760, center = [+place.lng, +place.lat], padding = room();
    const ground = () => { findOurs(); if (kind !== 'airsoft' && !found.some(f => f.properties.k === spot(place))) paintOpen(place, kind, true); };
    // Open ground needs a little more air around than a building.
    const back = kind === 'airsoft' ? 0.8 : 0;
    if (calm()) { map.jumpTo({center, zoom: 16.8 - back, padding}); map.once('idle', () => { if (mine === take) ground(); }); return; }
    if (views.flat) views.turn(false, {move: false});
    stage.classList.add('is-rolling');
    map.flyTo({center, zoom: (wide ? 17.4 : 16.9) - back, pitch: 50, bearing: map.getBearing() + 150, padding, duration: 3600, curve: 1.25, essential: true, easing: t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)});
    map.once('moveend', () => { if (mine !== take) return; stage.classList.remove('is-rolling'); ground(); if (Math.abs(map.getCenter().lat - center[1]) < 0.01) orbit(mine); });
  }
  // One slow lap around the building; any touch of the map stops it.
  function orbit(mine) {
    const start = map.getBearing(), LAP = 38000; let elapsed = 0, last = performance.now(), looked = 0;
    const step = t => {
      if (mine !== take) return;
      elapsed += Math.min(50, t - last); last = t;
      const p = Math.min(1, elapsed / LAP), lap = p < 0.06 ? p * p / 0.12 : p > 0.94 ? 0.94 - (1 - p) ** 2 / 0.12 : p - 0.03;
      map.setBearing(start + 360 * lap / 0.94);
      if (elapsed > looked) { looked = elapsed + 700; findOurs(); }
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  for (const type of ['pointerdown', 'wheel', 'keydown']) box.addEventListener(type, event => { if (!openCard || event.target.closest('.blip')) return; take++; stage.classList.remove('is-rolling'); if (map.isMoving()) map.stop(); }, {capture: true, passive: true});
  addEventListener('keydown', event => { if (event.key === 'Escape' && openCard && !document.querySelector('dialog[open]')) closeVenue(); });

  // ---- A short message over the map.
  const note = el('p', {className: 'map-say'}); note.setAttribute('role', 'status'); stage.append(note);
  let quiet = 0;
  function say(text, stay = 5200) { clearTimeout(quiet); note.textContent = text; note.classList.toggle('is-on', Boolean(text)); if (text && stay) quiet = setTimeout(() => say(''), stay); }

  // ---- Where the visitor is: asked only on a tap, kept only while the page is open, never sent.
  let me = null, meMark = null;
  function locate() {
    return new Promise((found, lost) => {
      if (!navigator.geolocation) return lost(new Error('no'));
      navigator.geolocation.getCurrentPosition(({coords: c}) => {
        me = {lng: c.longitude, lat: c.latitude};
        if (!meMark) { const dot = el('span', {className: 'map-me'}); dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', 'Estás aquí'); meMark = new maplibregl.Marker({element: dot, anchor: 'center'}); }
        meMark.setLngLat([me.lng, me.lat]).addTo(map); found(me);
      }, lost, {enableHighAccuracy: true, timeout: 12000, maximumAge: 30000});
    });
  }
  const onMap = ({lng, lat}) => lng > AREA[0][0] && lng < AREA[1][0] && lat > AREA[0][1] && lat < AREA[1][1];
  const distance = far => (far < 0.95 ? `${Math.max(10, Math.round(far * 100) * 10)}\u00a0m` : `${far.toLocaleString('es-ES', {maximumFractionDigits: far < 10 ? 1 : 0})}\u00a0km`);
  const title = ({kind, data}) => (kind === 'plan' ? data.plan : data.nombre), KINDS = {sitio: 'Sitio', plan: 'Plan', tienda: 'Tienda', airsoft: 'Airsoft'};
  let asking = false;
  async function showNear(from) {
    if (asking) return;
    asking = true; say('Buscando dónde estás…', 0);
    try { await locate(); } catch (error) { say(error.code === 1 ? 'Sin permiso de ubicación no puedo decirte qué tienes cerca.' : 'No he podido encontrar tu ubicación.'); return; } finally { asking = false; }
    say('');
    if (!onMap(me)) { say('Estás fuera del mapa: solo llega hasta la Comunidad de Madrid.'); return; }
    const close = points().filter(p => p.kind !== 'plan' || p.data.fecha >= today()).map(p => [km(me, {lng: +p.data.lng, lat: +p.data.lat}), p]).sort((a, b) => a[0] - b[0]).slice(0, 6);
    if (!close.length) { say('Todavía no hay nada en el mapa.'); return; }
    const card = el('section', {className: 'venue is-shop is-near', tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [el('div', {className: 'venue-body'}, [
        el('p', {className: 'venue-kind micro', textContent: 'Cerca de ti'}),
        el('h2', {className: 'venue-name wide', textContent: title(close[0][1])}),
        el('p', {className: 'near-far', textContent: `Es lo más cercano: a ${distance(close[0][0])}`}),
        el('div', {className: 'venue-others'}, close.map(([far, p]) => el('button', {type: 'button', onclick: () => openVenue(p.data, null, p.kind)}, [el('span', {textContent: title(p)}), el('small', {textContent: `${KINDS[p.kind]} · ${distance(far)}`})]))),
        el('p', {className: 'venue-small', textContent: 'Tu ubicación no se guarda ni sale de tu móvil.'}),
      ])]),
    ]);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Cerca de ti');
    showCard(card, from);
    const all = new maplibregl.LngLatBounds([me.lng, me.lat], [me.lng, me.lat]);
    for (const [, p] of close.slice(0, 3)) all.extend([+p.data.lng, +p.data.lat]);
    frame(all, room(50));
  }

  // ---- The way to a place: on foot and by car along the streets (site-mapa-ruta.js), or by metro, train and
  // bus (site-mapa-transporte.js), drawn over the city (site-mapa-viaje.js). All of it is worked out here.
  const SOL = {lng: -3.70379, lat: 40.41678};
  let wayBar = null, drawing = 0, rideMarks = [], film = null;
  const line = (points, more = {}) => ({type: 'FeatureCollection', features: points.length > 1 ? [{type: 'Feature', properties: more, geometry: {type: 'LineString', coordinates: points}}] : []});
  const lasting = seconds => { const m = Math.max(1, Math.round(seconds / 60)), h = Math.floor(m / 60); return m < 60 ? `${m}\u00a0min` : `${h}\u00a0h${m % 60 ? ` ${m % 60}\u00a0min` : ''}`; };
  const far = metres => distance(metres / 1000);
  function wipe() {
    stopFilm({still: true}); drawing++; ride?.hide(); for (const m of rideMarks) m.remove(); rideMarks = [];
    if (ready) { map.getSource('ruta').setData(line([])); map.getSource('viaje').setData(line([])); map.getSource('otras')?.setData(line([])); }
  }
  // While there is a way, only its own things are on the map: the place one goes to and no districts.
  function quietDown(on) {
    const goal = on && trip ? `${trip.kind} ${spot(trip.data)}` : '';
    for (const m of markers) m.getElement().classList.toggle('is-goal', m.spot === goal);
    for (const id of ['distritos-suelo', 'distritos-linea']) if (map?.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible');
    traffic?.quiet(on);
  }
  function clearWay() { wipe(); trip = null; quietDown(false); wayBar?.remove(); wayBar = null; stage.classList.remove('has-way'); }
  // The free part of the map beside the panel (below it on a phone).
  function besideWay() {
    const panel = wayBar.getBoundingClientRect(), all = box.getBoundingClientRect();
    return box.clientWidth >= 760 ? {top: 90, bottom: 70, left: panel.right - all.left + 50, right: 80} : {top: 130, bottom: Math.min(all.height * 0.55, all.bottom - panel.top + 30), left: 40, right: 50};
  }
  const around_ = points => { const all = new maplibregl.LngLatBounds(); for (const p of points) all.extend(p); return all; };
  // The line grows from the start to the door.
  function grow(points) {
    const turn = drawing, began = performance.now(), LONG = 1900, source = map.getSource('ruta');
    if (calm()) { source.setData(line(points)); return; }
    const steps = [0]; for (let i = 1; i < points.length; i++) steps.push(steps[i - 1] + Math.hypot((points[i][0] - points[i - 1][0]) * 0.76, points[i][1] - points[i - 1][1]));
    const total = steps.at(-1);
    const next = t => {
      if (turn !== drawing) return;
      const p = Math.min(1, Math.max(0, (t - began - 500) / LONG)), far = total * (p < 0.5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);
      let i = steps.findIndex(s => s >= far); if (i < 1) i = 1;
      const part = Math.min(1, (far - steps[i - 1]) / (steps[i] - steps[i - 1] || 1));
      source.setData(line(p >= 1 ? points : [...points.slice(0, i), [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * part, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * part]]));
      if (p < 1) requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }
  const badge = ({n, c, t, m}) => { const b = el('b', {className: `line-badge is-${m}`, textContent: n}); b.style.setProperty('--line', c); b.style.setProperty('--ink', t); return b; };
  const MEANS = {metro: 'metro', ligero: 'metro ligero', tren: 'tren', bus: 'autobús'};
  // What to do at each leg, in order: [icon, title, detail].
  function legText(leg, i, all) {
    if (leg.tipo === 'viaje') {
      const n = leg.paradas.length - 1, word = leg.linea.m === 'bus' ? 'parada' : n === 1 ? 'estación' : 'estaciones';
      const others = leg.otras.length ? `También te ${leg.otras.length > 1 ? 'valen' : 'vale'} ${leg.linea.m === 'bus' ? (leg.otras.length > 1 ? 'los ' : 'el ') : ''}${leg.otras.map(o => o.n).join(', ')}. ` : '';
      return [`${leg.sube} → ${leg.baja}`, `${leg.circular ? 'Andén hacia' : 'Dirección'} ${leg.hacia}. ${n} ${word}${word === 'parada' && n > 1 ? 's' : ''}, ${lasting(leg.segundos)}. ${others}Pasa cada ${Math.max(2, Math.round(leg.cada))} min aprox.${leg.linea.x ? ` Es gratis: sustituye a la línea ${leg.linea.x} de metro.` : ''}`];
    }
    const next = all[i + 1];
    if (leg.transbordo) return ['Cambia de línea', next ? `En ${leg.desde}, sigue las señales de la ${next.linea.n === 'R' ? 'línea Ramal' : `línea ${next.linea.n}`}.` : ''];
    const out = leg.salida ? `Sal por «${leg.salida}». ` : '';
    if (!next) return [leg.metros < 25 ? 'Ya estás en la puerta' : `Anda ${far(leg.metros)} hasta la puerta`, out];
    const where = leg.modoA === 'b' ? `Hasta la parada ${leg.a}.` : leg.entrada && leg.entrada !== leg.a ? `Hasta ${leg.a}, boca «${leg.entrada}».` : `Hasta la estación de ${leg.a}.`;
    return [leg.metros < 40 ? 'Baja y espera aquí' : `Anda ${far(leg.metros)}`, out + where];
  }
  const WALKER = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="11" cy="3.6" r="1.7"/><path d="M8 18l2-5.5 2.6 2L13.5 18M6.5 10l1.6-3.4 3-.8 1.4 3 2.6 1.2M11 6.5l-1 6"/></svg>';
  const CYCLE = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="5" cy="13.5" r="3.2"/><circle cx="15" cy="13.5" r="3.2"/><path d="M5 13.5l3.5-6.5h4.5L15 13.5M8.5 7l2.5 6.5L13 7M7.5 5h2.5"/></svg>';
  const CHANGE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7h11l-3-3M16 13H5l3 3"/></svg>';
  function stepsOf(found) {
    return el('ol', {className: 'way-steps'}, found.tramos.map((leg, i, all) => {
      const [title_, detail] = legText(leg, i, all), icon = leg.tipo === 'viaje' ? badge(leg.linea) : el('span', {className: 'way-foot', innerHTML: leg.transbordo ? CHANGE : WALKER});
      return el('li', {}, [el('button', {type: 'button', onclick: () => frame(around_(leg.puntos), besideWay(), {maxZoom: 17, duration: 1400})}, [icon, el('span', {}, [el('strong', {textContent: title_}), detail ? el('small', {textContent: detail}) : null])])]);
    }));
  }
  // Two signs never cover each other: the second goes below its stop, and if it does not fit there either it waits for a closer look.
  function apart() {
    const taken = [];
    for (const mark of rideMarks) {
      const sign = mark.getElement().firstChild, {x, y} = map.project(mark.getLngLat()), w = sign.offsetWidth / 2 + 3, h = sign.offsetHeight;
      const free = top => !taken.some(t => x - w < t[1] && x + w > t[0] && top < t[3] && top + h > t[2]);
      const up = y - 14 - h, down = y + 34, below = !free(up) && free(down), hidden = !free(up) && !free(down);
      sign.classList.toggle('is-below', below); sign.classList.toggle('is-waiting', hidden);
      if (!hidden) taken.push([x - w, x + w, below ? down : up, (below ? down : up) + h]);
    }
  }
  const ridesOf = found => found.tramos.filter(l => l.tipo === 'viaje');
  // The whole trip in order for the 3D layer: each ride, and between them the stretches walked (someone walks them).
  const STROLL = '#dcd8cf';
  const legsOf = found => found.tramos.filter(l => l.tipo === 'viaje' || (l.tipo === 'pie' && !l.transbordo && l.puntos.length > 1 && l.metros >= 40));
  // ---- The film: the camera comes down to the train (or the bus, or the car) and goes with it, stretch after
  // stretch, at its real size. Any touch on the map, «Salir» or Escape end it; at the end it shows the whole way again.
  const turnTo = (from, to) => ((to - from + 540) % 360) - 180;
  // A point some metres ahead (or behind) of another, along a heading.
  const onward = ([lng, lat], heading, metres) => [lng + metres * Math.sin(heading * Math.PI / 180) / (111320 * Math.cos(lat * Math.PI / 180)), lat + metres * Math.cos(heading * Math.PI / 180) / 111320];
  const at = ([lng, lat], more) => ({lng, lat, ...more});
  // The shots: the first opens each stretch from high up; the rest go round. `pace` slows the vehicle in the close
  // ones and hurries it in the wide one, so that the trip lasts what a film does.
  const SHOTS = [
    {time: 2.6, pace: 1.6, wide: true, want: (f, p, s) => at(f.at, {zoom: 18.4 + p * 0.5, pitch: 55 + p * 8, bearing: f.heading + 40 - s * 10})},
    {time: 3.5, pace: 0.45, want: (f, p) => at(onward(f.head, f.heading, -f.length * (0.1 + 0.5 * p)), {zoom: f.under ? 20.2 : 20.5, pitch: 73, bearing: f.heading + 96 - p * 12})},
    {time: 3.0, pace: 0.8, want: f => at(onward(f.head, f.heading, -Math.min(20, f.length * 0.2)), {zoom: f.under ? 19.8 : 20, pitch: 77, bearing: f.heading + 14})},
    {time: 3.0, pace: 0.45, want: (f, p) => at(onward(f.head, f.heading, 4 + 30 * (1 - p)), {zoom: f.under ? 20.1 : 20.4, pitch: 74, bearing: f.heading + 205})},
    {time: 3.2, pace: 0.7, want: (f, p) => at(onward(f.head, f.heading, -f.length * 0.5), {zoom: f.under ? 19.6 : 19.7, pitch: 66, bearing: f.heading - 75 + 45 * p})},
    // From high up again, sweeping round while it covers ground fast: what a film leaves out between two close shots.
    {time: 2.2, pace: 2.4, wide: true, want: (f, p, s) => at(f.at, {zoom: 18.3 - p * 0.3, pitch: 58, bearing: f.heading - 35 + s * 30})},
  ];
  const ORDER = [1, 2, 5, 3, 4, 5];
  // Each means of transport has its own shots, at street level: the camera stands `up` metres above the ground and
  // frames `see` metres of height around that point (pitch 90 looks level). The metro keeps the shots above, from
  // over its open trench. Each list opens with its wide shot, which `order` comes back to between close ones.
  // `real`: in the close shots it goes at its real speed, in metres per second, however long the stretch; the wide
  // ones cover the distance.
  const OPENING = SHOTS[0], SWEEP = SHOTS[5];
  const PLANS = {
    // Someone walking: the camera comes down to him from above the street; his face, coming towards the camera;
    // behind him; at his side; three quarters; from below, pushing in; and between them, a turn round him from
    // a little higher, where the street goes by.
    pie: {order: [1, 2, 6, 7, 3, 4, 6, 5], shots: [
      {time: 3.4, pace: 0.6, real: 1.4, want: (f, p) => { const e = p * p * (3 - 2 * p); return at(f.at, {see: 22 - 16 * e, up: 1.1 * e, pitch: 52 + 34 * e, bearing: f.heading + 160 - 40 * p}); }},
      {time: 2.8, pace: 0.55, real: 1.4, want: (f, p) => at(f.at, {see: 0.95, up: 1.56, pitch: 89, bearing: f.heading + 180 + 10 - p * 20})},
      {time: 2.6, pace: 0.8, real: 1.4, want: (f, p) => at(onward(f.at, f.heading, 2.1), {see: 2.7, up: 1.3, pitch: 85, bearing: f.heading + 8 - p * 6})},
      {time: 2.4, pace: 0.7, real: 1.4, want: (f, p) => at(f.at, {see: 2.4, up: 1.0, pitch: 88, bearing: f.heading - 70 + p * 18})},
      {time: 2.4, pace: 0.5, real: 1.4, want: (f, p) => at(f.at, {see: 1.6, up: 1.25, pitch: 87, bearing: f.heading + 215 - p * 20})},
      {time: 2.4, pace: 0.6, real: 1.4, want: (f, p) => at(onward(f.at, f.heading, 0.3), {see: 2.3, up: 1.0, pitch: 88, bearing: f.heading + 160 + p * 25})},
      {time: 3.0, pace: 1.5, want: (f, p, s) => at(f.at, {see: 13, up: 0.6, pitch: 64, bearing: f.heading - 70 + s * 22})},
      {time: 2.6, pace: 0.6, real: 1.4, want: (f, p) => at(onward(f.at, f.heading, 0.9), {see: 2.6 - 0.9 * p, up: 0.45, pitch: 89, bearing: f.heading + 180 - 25 + p * 10})}]},
    // The car: the camera comes down behind it; chasing it, its front coming at the camera, going past on the
    // pavement side, by its wheels, and a drone above it; between them, a turn round it from a little higher.
    coche: {order: [1, 2, 5, 3, 6, 4, 5], shots: [
      {time: 3.4, pace: 0.6, real: 9, want: (f, p) => { const e = p * p * (3 - 2 * p); return at(onward(f.head, f.heading, 1.5 * e), {see: 24 - 17 * e, up: 1.6 * e, pitch: 56 + 22 * e, bearing: f.heading + 30 - 26 * e}); }},
      {time: 3.2, pace: 0.7, real: 10, want: (f, p) => at(onward(f.head, f.heading, 1.5), {see: 7, up: 1.6, pitch: 78, bearing: f.heading + 4 - p * 8})},
      {time: 2.8, pace: 0.5, real: 7, want: f => at(onward(f.head, f.heading, 0.6), {see: 3.6, up: 0.7, pitch: 88, bearing: f.heading + 180 - 18})},
      {time: 3.0, pace: 0.6, real: 9, want: (f, p) => at(onward(f.head, f.heading, 2 - 4 * p), {see: 9, up: 1.4, pitch: 87, bearing: f.heading + 105 - p * 20})},
      {time: 3.2, pace: 0.8, real: 12, want: (f, p) => at(onward(f.head, f.heading, 2), {see: 14, pitch: 55 + p * 10, bearing: f.heading + 20 - p * 30})},
      {time: 3.0, pace: 1.2, real: 14, want: (f, p, s) => at(onward(f.head, f.heading, -2), {see: 16, up: 0.8, pitch: 63, bearing: f.heading + 60 - s * 20})},
      {time: 2.6, pace: 0.6, real: 8, want: (f, p) => at(onward(f.head, f.heading, -1 - 2.5 * p), {see: 3.8, up: 0.5, pitch: 88, bearing: f.heading + 80})}]},
    // The bike: the camera comes down behind the rider; behind him, his front coming, beside him, low by the wheel,
    // and between them a turn round him.
    bici: {order: [1, 2, 5, 3, 4, 5], shots: [
      {time: 3.4, pace: 0.6, real: 4.2, want: (f, p) => { const e = p * p * (3 - 2 * p); return at(onward(f.at, f.heading, 1.2 * e), {see: 24 - 20 * e, up: 1.3 * e, pitch: 52 + 32 * e, bearing: f.heading + 30 - 24 * e}); }},
      {time: 3.0, pace: 0.7, real: 4.2, want: (f, p) => at(onward(f.at, f.heading, 1.2), {see: 4, up: 1.3, pitch: 84, bearing: f.heading + 6 - p * 8})},
      {time: 2.8, pace: 0.5, real: 4, want: (f, p) => at(onward(f.at, f.heading, 0.6), {see: 3, up: 1.1, pitch: 88, bearing: f.heading + 180 - 15 + p * 10})},
      {time: 2.8, pace: 0.6, real: 4.2, want: (f, p) => at(f.at, {see: 3.4, up: 0.9, pitch: 88, bearing: f.heading + 90 - p * 10})},
      {time: 2.4, pace: 0.5, real: 4, want: (f, p) => at(onward(f.at, f.heading, 0.3), {see: 2.6, up: 0.75, pitch: 88, bearing: f.heading - 70 + p * 20})},
      {time: 3.0, pace: 1.2, real: 10, want: (f, p, s) => at(f.at, {see: 11, up: 0.6, pitch: 66, bearing: f.heading - 60 + s * 20})}]},
    // The bus: the camera comes down behind it; from the stop as it goes by, behind it, its front, beside it from
    // the road, and between them a turn round it from a little higher.
    bus: {order: [1, 2, 4, 3, 5, 4], shots: [
      {time: 3.6, pace: 0.5, want: (f, p) => { const e = p * p * (3 - 2 * p); return at(onward(f.head, f.heading, 4 * e), {see: 40 - 26 * e, up: 2.6 * e, pitch: 55 + 26 * e, bearing: f.heading + 30 - 24 * e}); }},
      {time: 3.4, pace: 0.55, want: (f, p) => at(onward(f.head, f.heading, 8 - 20 * p), {see: 12, up: 1.6, pitch: 87, bearing: f.heading + 140})},
      {time: 3.0, pace: 0.8, want: (f, p) => at(onward(f.head, f.heading, 5), {see: 15, up: 2.6, pitch: 81, bearing: f.heading + 6 - p * 8})},
      {time: 2.8, pace: 0.5, want: f => at(onward(f.head, f.heading, 1), {see: 7.5, up: 1.7, pitch: 88, bearing: f.heading + 180 + 22})},
      {time: 3.2, pace: 1.1, want: (f, p, s) => at(onward(f.head, f.heading, -6), {see: 26, up: 1, pitch: 62, bearing: f.heading + 60 - s * 20})},
      {time: 3.0, pace: 0.5, want: (f, p) => at(onward(f.head, f.heading, -2 - 8 * p), {see: 7, up: 1.3, pitch: 88, bearing: f.heading + 88})}]},
    // Trains and trams above ground: from beside the track, from a drone alongside, and its cab coming.
    tren: {order: [1, 2, 5, 3, 4, 5], shots: [OPENING,
      {time: 3.4, pace: 0.5, want: (f, p) => at(onward(f.head, f.heading, 22 - 55 * p), {see: 16, up: 1.3, pitch: 87, bearing: f.heading + 155})},
      {time: 3.2, pace: 0.8, want: (f, p) => at(onward(f.head, f.heading, -f.length * (0.2 + 0.3 * p)), {see: 26, up: 7, pitch: 74, bearing: f.heading + 90})},
      {time: 2.8, pace: 0.5, want: f => at(onward(f.head, f.heading, 2), {see: 8, up: 2.6, pitch: 87, bearing: f.heading + 180 - 15})},
      SHOTS[2], SWEEP]},
  };
  PLANS.ligero = PLANS.tren;
  // A walk to or from the stop, in a trip by bus, metro or train: short, from above, so the ride comes soon.
  PLANS.paseo = {order: [1], shots: [PLANS.pie.shots[0],
    {time: 99, pace: 1.6, want: (f, p, s) => at(f.at, {see: 13, up: 0.6, pitch: 64, bearing: f.heading - 50 + s * 15})}]};
  const PLAIN = {order: ORDER, shots: SHOTS};
  // The zoom that shows `metres` of height at a place, in the strip of map the film shows between its two bars.
  let named = null;
  function streetNames(on) {
    named ??= map.getStyle().layers.filter(l => l.type === 'symbol' && (l.layout?.['symbol-placement'] ?? 'point') !== 'point').map(l => [l.id, l.layout?.visibility ?? 'visible']);
    for (const [id, was] of named) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', on ? was : 'none');
  }
  // The film goes slower than it was first made: each shot lasts longer and the way goes by at three quarters.
  const SLOW = 1.4;
  const framing = (metres, lat, high) => Math.log2(78271.517 * Math.cos(lat * Math.PI / 180) * high / metres);
  function filmButton(rides, points) {
    if (!ride || calm()) return null;
    const play = el('button', {type: 'button', className: 'way-cine', onclick: () => startFilm(rides, points)}, [el('span', {className: 'way-cine-play'}), el('span', {textContent: 'Ver el viaje en modo cine'})]);
    return play;
  }
  // In the close shots the camera stands among the buildings: they turn see-through, as glass, so they hide nothing.
  let solid = null;
  function glass(on) {
    const layers = map.getStyle().layers.filter(l => l.type === 'fill-extrusion');
    if (on && !solid) { solid = new Map(layers.map(l => [l.id, map.getPaintProperty(l.id, 'fill-extrusion-opacity')])); for (const l of layers) map.setPaintProperty(l.id, 'fill-extrusion-opacity', 0.22); }
    else if (!on && solid) { for (const [id, value] of solid) if (map.getLayer(id)) map.setPaintProperty(id, 'fill-extrusion-opacity', value ?? 1); solid = null; }
  }
  function startFilm(rides, points) {
    if (!ride || film) return;
    let caption = el('p', {className: 'cine-what'}); const out = el('button', {type: 'button', className: 'cine-out', textContent: 'Salir', onclick: () => stopFilm()});
    caption.setAttribute('aria-live', 'polite');
    const shell = el('div', {className: 'map-cine'}, [el('div', {className: 'cine-bar is-top'}, [out]), el('div', {className: 'cine-bar is-bottom'}, [caption])]);
    stage.append(shell); stage.classList.add('is-cine'); requestAnimationFrame(() => shell.classList.add('is-on'));
    // Street names along the streets go while the film is on: so close, the map would lay them thousands of times
    // over each street, and the page would run out of memory (an iPhone closes it).
    streetNames(false);
    map.stop(); map.setMaxZoom(26.5); map.setMaxPitch(90); map.setCenterClampedToGround(false); ride.cine(true);
    const begun = performance.now();
    let shown = -1, cam = null, before = begun, shot = null, arrived = null;
    const goal = trip ? [+trip.data.lng, +trip.data.lat] : null, goalName = trip ? title(trip) : '';
    const say_ = content => { const words = el('p', {className: 'cine-what'}, content); words.setAttribute('aria-live', 'polite'); caption.replaceWith(words); caption = words; };
    const step = t => {
      if (!film) return;
      const f = ride.focus, dt = Math.min(0.1, Math.max(0, (t - before) / 1000)); before = t;
      // At the end, a slow turn round the place one has come to, with its name, before the whole way shows again.
      if ((f?.done || arrived) && goal && cam) {
        // The way would start again under it: it stays still.
        ride.pace = 0;
        if (!arrived) { arrived = {t, bearing: cam.bearing}; say_([el('span', {textContent: `Has llegado a ${goalName}`})]); glass(false); }
        const s = (t - arrived.t) / 1000;
        if (s > 7) { stopFilm(); return; }
        const box = map.getCanvas().getBoundingClientRect(), top = Math.max(0, shell.querySelector('.is-top').getBoundingClientRect().bottom - box.top), bottom = Math.max(0, box.bottom - shell.querySelector('.is-bottom').getBoundingClientRect().top);
        const want = at(goal, {zoom: framing(70, goal[1], Math.max(100, box.height - top - bottom)), pitch: 62, bearing: arrived.bearing + s * 9, up: 0});
        const k = 1 - Math.exp(-dt * 1.4);
        for (const key of ['lng', 'lat', 'zoom', 'pitch', 'up']) cam[key] += (want[key] - cam[key]) * k;
        cam.bearing += turnTo(cam.bearing, want.bearing) * k;
        map.jumpTo({center: [cam.lng, cam.lat], zoom: cam.zoom, bearing: cam.bearing, pitch: cam.pitch, elevation: cam.up, padding: {top, bottom, left: 0, right: 0}});
        film.frame = requestAnimationFrame(step); return;
      }
      if (f?.done) { stopFilm(); return; }
      if (f?.at) {
        // Each stretch opens with a wide shot; then close shots one after another, cut straight, as in a film.
        let cut = false;
        if (f.part !== shown) {
          const r = rides?.[f.part], last = shown >= 0 ? rides?.[shown] : null; shown = f.part;
          // A change: getting off to walk, or from one line to the next. The camera does not cut: it flies over to the
          // new stretch, and the words say where one gets off or changes.
          const off = last?.tipo === 'viaje' ? `Bajas en ${last.baja}` : last?.tipo === 'bici' ? `Dejas la bici en ${last.hasta}` : null;
          say_(r?.tipo === 'viaje' ? [badge(r.linea), el('span', {textContent: off ? `Cambias en ${r.sube} → ${r.baja}` : `${r.sube} → ${r.baja}`})]
            : r?.tipo === 'bici' ? [el('span', {textContent: `En bici: ${r.desde} → ${r.hasta}`})]
            : [el('span', {textContent: f.mode === 'pie' ? [off, r ? `Andando ${far(r.metros)}` : 'Andando hasta la puerta'].filter(Boolean).join(' · ') : 'En coche hasta la puerta'})]);
          shot = {n: 0, since: t, glide: cam !== null ? t : null};
        }
        const plan = (f.mode === 'pie' && f.among ? PLANS.paseo : PLANS[f.mode]) || PLAIN;
        if (!cut && (t - shot.since) / 1000 > plan.shots[shot.n].time * SLOW) { const k = ((shot.k ?? -1) + 1) % plan.order.length; shot = {n: plan.order[k], k, since: t}; cut = true; }
        // On foot, by car and by bus the camera is always down among the buildings, so they stay see-through the whole film.
        if (cut || shot.n === 0) glass(f.mode === 'pie' || f.mode === 'bici' || f.mode === 'coche' || f.mode === 'bus' || (shot.n !== 0 && !plan.shots[shot.n].wide && t - begun > 1500));
        const s = plan.shots[shot.n], p = Math.min(1, (t - shot.since) / 1000 / (s.time * SLOW)), want = s.want(f, p, (t - shot.since) / 1000);
        // The film shows only the strip between its bars: the camera aims at its middle, and frames for its height.
        const box = map.getCanvas().getBoundingClientRect(), top = Math.max(0, shell.querySelector('.is-top').getBoundingClientRect().bottom - box.top), bottom = Math.max(0, box.bottom - shell.querySelector('.is-bottom').getBoundingClientRect().top);
        const strip = {top, bottom, left: 0, right: 0};
        if (want.see) want.zoom = framing(want.see, want.lat, Math.max(100, box.height - top - bottom));
        want.up ??= 0;
        // Someone walking, or a car, is small: the wide shots come nearer.
        if (f.small && s.wide) want.zoom += f.small;
        ride.pace = cam && (t - begun) > 1300 ? (s.real && f.speed ? Math.min(s.pace / SLOW, s.real / f.speed) : s.pace / SLOW) : 1;
        if (!cam) { const c = map.getCenter(); cam = {lng: c.lng, lat: c.lat, bearing: map.getBearing(), zoom: map.getZoom(), pitch: map.getPitch(), up: 0}; }
        if (cut && t - begun > 1500) cam = {...want};
        else {
          const gliding = shot.glide != null && t - shot.glide < 2200, coming = Math.min(1, (t - begun) / 1500);
          const k = gliding ? 1 - Math.exp(-dt * 2.2) : coming < 1 ? 1 - Math.exp(-dt * (0.9 + coming * 3)) : 1, turn = gliding ? k : 1 - Math.exp(-dt * (coming < 1 ? 0.8 : 3));
          cam.lng += (want.lng - cam.lng) * k; cam.lat += (want.lat - cam.lat) * k;
          cam.zoom += (want.zoom - cam.zoom) * k; cam.pitch += (want.pitch - cam.pitch) * k; cam.bearing += turnTo(cam.bearing, want.bearing) * turn; cam.up += (want.up - cam.up) * k;
        }
        map.jumpTo({center: [cam.lng, cam.lat], zoom: cam.zoom, bearing: cam.bearing, pitch: cam.pitch, elevation: cam.up, padding: strip});
      }
      film.frame = requestAnimationFrame(step);
    };
    const quit = event => { if (event.originalEvent) stopFilm({still: true}); };
    for (const name of ['mousedown', 'touchstart', 'wheel']) map.on(name, quit);
    film = {shell, points, quit, frame: requestAnimationFrame(step)};
    out.focus({preventScroll: true});
  }
  function stopFilm({still = false} = {}) {
    if (!film) return;
    const {shell, points, quit, frame: next} = film; film = null;
    for (const name of ['mousedown', 'touchstart', 'wheel']) map.off(name, quit);
    cancelAnimationFrame(next); shell.remove(); stage.classList.remove('is-cine');
    if (ride) { ride.cine(false); ride.pace = 1; }
    glass(false); map.jumpTo({elevation: 0, padding: {top: 0, right: 0, bottom: 0, left: 0}}); map.setCenterClampedToGround(true); map.setMaxPitch(66); map.setMaxZoom(17.8); streetNames(true);
    if (!still && wayBar && points?.length) frame(around_(points), besideWay(), {maxZoom: 16.4, duration: 2200, tilt: 46, bearing: views.flat ? 0 : VISTA.bearing});
  }
  document.addEventListener('keydown', event => { if (film && event.key === 'Escape') stopFilm(); });
  async function drawTrip(found) {
    const turn = drawing, rides = ridesOf(found), walks = found.tramos.filter(l => l.tipo === 'pie' && !l.transbordo && l.puntos.length > 1);
    map.getSource('ruta').setData({type: 'FeatureCollection', features: walks.flatMap(w => line(w.puntos, {f: 1}).features)});
    const net = rides.some(r => r.linea.m === 'metro') ? await bbrTransporte.red().catch(() => []) : [];
    if (turn !== drawing) return;
    ride?.show({rides: legsOf(found).map(r => r.tipo === 'pie' ? {puntos: r.puntos, linea: {m: 'pie', c: STROLL}} : {puntos: r.puntos, paradas: r.paradas.map(s => s.at), linea: r.linea}), lines: net});
    if (!ride) map.getSource('ruta').setData({type: 'FeatureCollection', features: found.tramos.filter(l => l.puntos.length > 1).flatMap(l => line(l.puntos).features)});
    map.getSource('viaje').setData({type: 'FeatureCollection', features: rides.flatMap(r => r.paradas.slice(1, -1).map(s => ({type: 'Feature', properties: {n: s.nombre}, geometry: {type: 'Point', coordinates: s.at}})))});
    const sign = (at, content, label) => { const element = el('div', {className: 'ride-mark'}, [el('div', {className: 'ride-sign'}, content)]); element.setAttribute('role', 'img'); element.setAttribute('aria-label', label); rideMarks.push(new maplibregl.Marker({element, anchor: 'bottom', offset: [0, -14]}).setLngLat(at).addTo(map)); };
    queueMicrotask(apart);
    rides.forEach((r, i) => {
      sign(r.paradas[0].at, [badge(r.linea), el('span', {textContent: r.sube})], `Sube al ${MEANS[r.linea.m]} ${r.linea.n} en ${r.sube}`);
      // Where one gets off, unless the next ride starts right there.
      const next = rides[i + 1];
      if (!next || km({lng: r.paradas.at(-1).at[0], lat: r.paradas.at(-1).at[1]}, {lng: next.paradas[0].at[0], lat: next.paradas[0].at[1]}) > 0.35) sign(r.paradas.at(-1).at, [el('em', {textContent: 'Baja'}), el('span', {textContent: r.baja})], `Baja en ${r.baja}`);
    });
  }
  const MODES = [['pie', 'A pie'], ['bici', 'Bici'], ['coche', 'Coche'], ['transporte', 'Transporte']];
  // ---- By BiciMAD: walk to the nearest station, ride to the one nearest the place, walk to the door. Where the
  // stations are comes in mapa-bici.json (scripts/build-map-bici.py); how many bikes are free there, only BiciMAD says.
  const BIKE = '#59c3a4', PEDAL = 4.2, DOCK = 60;
  let docks = null;
  const loadDocks = () => (docks ||= fetch('mapa-bici.json?v=1').then(r => r.json()).then(d => d.estaciones).catch(error => { docks = null; throw error; }));
  const nearestDock = (list, [lng, lat]) => list.map(d => [km({lng, lat}, {lng: d[0], lat: d[1]}), d]).sort((a, b) => a[0] - b[0])[0];
  async function byBike(from, to) {
    const list = await loadDocks(), [farA, a] = nearestDock(list, from), [farB, b] = nearestDock(list, to);
    if (farA > 0.9 || farB > 0.9 || a === b) return null;
    const [walkA, ridden, walkB] = await Promise.all([bbrRuta.traza(from, [a[0], a[1]]), bbrRuta.traza([a[0], a[1]], [b[0], b[1]]), bbrRuta.traza([b[0], b[1]], to)]);
    if (!ridden || ridden.metros < 500) return null;
    const foot = (w, a_, b_) => w || {puntos: [a_, b_], metros: km({lng: a_[0], lat: a_[1]}, {lng: b_[0], lat: b_[1]}) * 1250};
    const one = foot(walkA, from, [a[0], a[1]]), two = foot(walkB, [b[0], b[1]], to);
    const tramos = [{tipo: 'pie', puntos: one.puntos, metros: one.metros, segundos: one.metros / 1.3, a: a[3], anclajes: a[2]},
      {tipo: 'bici', puntos: ridden.puntos, metros: ridden.metros, segundos: ridden.metros / PEDAL + DOCK, desde: a[3], hasta: b[3]},
      {tipo: 'pie', puntos: two.puntos, metros: two.metros, segundos: two.metros / 1.3}];
    return {tramos, metros: tramos.reduce((m, l) => m + l.metros, 0), segundos: tramos.reduce((m, l) => m + l.segundos, 0)};
  }
  function bikeSteps(found) {
    const [walkA, ridden, walkB] = found.tramos, item = (icon, strong, small) => el('li', {}, [el('div', {className: 'way-step'}, [icon, el('span', {}, [el('strong', {textContent: strong}), small ? el('small', {textContent: small}) : null])])]);
    const foot = () => el('span', {className: 'way-foot', innerHTML: WALKER}), bike = () => el('span', {className: 'way-foot is-bike', innerHTML: CYCLE});
    return el('ol', {className: 'way-steps'}, [
      item(foot(), walkA.metros < 40 ? `Coge una bici en ${walkA.a}` : `Anda ${far(walkA.metros)}`, `Hasta la estación de BiciMAD ${walkA.a} (${walkA.anclajes} anclajes).`),
      item(bike(), `${ridden.desde} → ${ridden.hasta}`, `En bici, ${far(ridden.metros)}, unos ${lasting(ridden.segundos)}. Deja la bici en un anclaje libre.`),
      item(foot(), walkB.metros < 25 ? 'Ya estás en la puerta' : `Anda ${far(walkB.metros)} hasta la puerta`, ''),
    ]);
  }
  function drawBike(found) {
    const legs = found.tramos.filter(l => l.puntos.length > 1);
    if (ride) ride.show({rides: legs.map(l => ({puntos: l.puntos, linea: {m: l.tipo === 'bici' ? 'bici' : 'pie', c: l.tipo === 'bici' ? BIKE : STROLL}}))});
    else grow(found.tramos.flatMap(l => l.puntos));
    const [, ridden] = found.tramos, sign = (at, words, label) => { const element = el('div', {className: 'ride-mark'}, [el('div', {className: 'ride-sign'}, words)]); element.setAttribute('role', 'img'); element.setAttribute('aria-label', label); rideMarks.push(new maplibregl.Marker({element, anchor: 'bottom', offset: [0, -14]}).setLngLat(at).addTo(map)); };
    sign(ridden.puntos[0], [el('em', {textContent: 'Bici'}), el('span', {textContent: ridden.desde})], `Coge la bici en ${ridden.desde}`);
    sign(ridden.puntos.at(-1), [el('em', {textContent: 'Deja'}), el('span', {textContent: ridden.hasta})], `Deja la bici en ${ridden.hasta}`);
    queueMicrotask(apart);
  }
  // Where the way starts and when: now, leaving at a time, or arriving by a time.
  const FROM = [['aqui', 'Donde estás'], ['sol', 'Puerta del Sol'], ['mapa', 'Un punto del mapa']], WHEN = [['ahora', 'Salir ahora'], ['salir', 'Salir a las'], ['llegar', 'Llegar a las']];
  const hhmm = date => date.toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'});
  // The time asked for, today, or tomorrow when it has already gone by.
  function wanted() {
    const [h, m] = (trip.hora || '00:00').split(':').map(Number), at = new Date(); at.setHours(h, m, 0, 0);
    if (at < Date.now() - 5 * 60e3) at.setDate(at.getDate() + 1);
    return at;
  }
  // When one leaves for a way that takes `seconds`.
  const setOff = seconds => (trip.cuando === 'ahora' ? new Date() : trip.cuando === 'salir' ? wanted() : new Date(wanted() - seconds * 1000));
  const choice = (key, options, value, label, change) => {
    const box = el('select', {className: 'way-choice', onchange: event => change(event.target.value)}, options.map(([v, text]) => el('option', {value: v, textContent: text})));
    box.value = value; box.dataset.mode = key; box.setAttribute('aria-label', label); return box;
  };
  function whenRow() {
    const parts = [choice('desde', FROM, trip.origen, 'Desde dónde sales', fromChanged), choice('cuando', WHEN, trip.cuando, 'Cuándo', v => { trip.cuando = v; seek(); })];
    if (trip.cuando !== 'ahora') {
      const time = el('input', {type: 'time', className: 'way-time', value: trip.hora, onchange: event => { if (event.target.value) { trip.hora = event.target.value; seek(); } }});
      time.dataset.mode = 'hora'; time.setAttribute('aria-label', trip.cuando === 'llegar' ? 'Hora a la que quieres llegar' : 'Hora a la que sales'); parts.push(time);
    }
    return el('div', {className: 'way-when'}, parts);
  }
  async function fromChanged(value) {
    const t = trip;
    if (value === 'sol') { Object.assign(t, {origen: 'sol', from: [SOL.lng, SOL.lat]}); say(''); seek(); return; }
    if (value === 'aqui') {
      let at = null;
      try { at = await locate(); } catch { /* said below */ }
      if (trip !== t) return;
      if (!at || !bbrRuta.cabe(at.lng, at.lat)) { say(at ? 'Estás fuera de Madrid: elige otro punto de salida.' : 'No he podido encontrar tu ubicación.'); paintWay({move: false}); return; }
      Object.assign(t, {origen: 'aqui', from: [at.lng, at.lat]}); say(''); seek(); return;
    }
    // A point of the map: the next touch on it.
    say('Toca en el mapa el punto de salida.', 0); stage.classList.add('is-choosing');
    map.once('click', event => {
      stage.classList.remove('is-choosing');
      if (trip !== t) return;
      const {lng, lat} = event.lngLat;
      if (!bbrRuta.cabe(lng, lat)) { say('Ese punto queda fuera de Madrid.'); paintWay({move: false}); return; }
      say(''); Object.assign(t, {origen: 'mapa', from: [lng, lat]}); seek();
    });
  }
  // Every way again, from where and when the trip now says.
  function seek(first = null) {
    const t = trip;
    if (!t) return;
    const ask = t.ask = (t.ask || 0) + 1, to = [+t.data.lng, +t.data.lat], from = t.from;
    Object.assign(t, {pie: undefined, coche: undefined, bici: undefined, transporte: undefined, done: {}, pick: 0});
    const arrived = (key, value) => { if (trip !== t || t.ask !== ask) return; t[key] = value; t.done[key] = true; paintWay({move: t.mode === key}); };
    paintWay({move: false});
    (first ? Promise.resolve(first) : bbrRuta.traza(from, to).catch(() => null)).then(v => arrived('pie', v && {...v, segundos: v.metros / 1.3}));
    bbrRuta.coche(from, to).catch(() => null).then(v => arrived('coche', v));
    byBike(from, to).catch(() => null).then(v => arrived('bici', v));
    if (window.bbrTransporte) transit(from, to).catch(() => null).then(v => arrived('transporte', v?.viajes.length ? v : null));
    else arrived('transporte', null);
  }
  // By metro, train or bus. To arrive by a time it looks again, leaving later or earlier, until the time fits.
  async function transit(from, to) {
    if (trip.cuando !== 'llegar') return bbrTransporte.busca(from, to, setOff(0));
    const goal = wanted();
    let when = new Date(goal - 40 * 60e3), found = null;
    for (let i = 0; i < 3; i++) {
      found = await bbrTransporte.busca(from, to, when);
      const best = found.viajes[0];
      if (!best) break;
      const next = new Date(goal - best.segundos * 1000 - 60e3);
      if (Math.abs(next - when) < 90e3) break;
      when = next;
    }
    return found;
  }
  let otherClick = false;
  function paintWay({move = true} = {}) {
    if (!trip || !wayBar) return;
    const {mode, data, kind, pie, coche, bici, transporte, pick} = trip, found = transporte?.viajes[pick], now = {pie, coche, bici, transporte: found}[mode];
    const time = key => { const v = key === 'transporte' ? transporte && transporte.viajes[0] : trip[key]; return v === undefined || v === null && !trip.done[key] ? '…' : v ? lasting(v.segundos) : 'No hay'; };
    const body = [];
    if (mode === 'transporte') {
      if (!transporte && !trip.done.transporte) body.push(el('p', {className: 'way-note', textContent: 'Buscando metro, trenes y autobuses…'}));
      else if (!found) body.push(el('p', {className: 'way-note', textContent: 'A esta hora no encuentro transporte hasta aquí.'}));
      else {
        if (transporte.viajes.length > 1) body.push(el('div', {className: 'way-picks', role: 'group'}, transporte.viajes.map((v, i) => {
          const b = el('button', {type: 'button', onclick: () => { if (trip.pick !== i) { trip.pick = i; paintWay(); } }}, [el('span', {}, ridesOf(v).map(r => badge(r.linea))), el('small', {textContent: lasting(v.segundos)})]);
          b.setAttribute('aria-pressed', String(i === pick)); b.setAttribute('aria-label', `${ridesOf(v).map(r => `${MEANS[r.linea.m]} ${r.linea.n}`).join(', ')}: ${lasting(v.segundos)}`); return b;
        })));
        if (pie && pie.segundos <= found.segundos) body.push(el('p', {className: 'way-note', textContent: 'Andando llegas antes o casi igual.'}));
        body.push(filmButton(legsOf(found), found.tramos.flatMap(l => l.puntos)), stepsOf(found));
        for (const c of transporte.cortes) body.push(el('p', {className: 'way-note', textContent: `Línea ${c.linea} cortada entre ${c.de} y ${c.a} hasta ${c.fin}, por obras. Esta ruta ya lo evita.`}));
        const rough = ridesOf(found).find(r => r.aprox);
        body.push(el('p', {className: 'way-note'}, [`Tiempos aproximados, según cada cuánto pasa cada línea a esta hora.${rough ? ` La frecuencia de la línea ${rough.linea.n} es una estimación.` : ''} `, el('a', {href: 'https://www.crtm.es/', target: '_blank', rel: 'noopener', textContent: 'Powered by CRTM'})]));
      }
    } else if (mode === 'pie' && pie) body.push(filmButton(null, pie.puntos));
    else if (mode === 'bici') body.push(...(bici ? [filmButton(bici.tramos.filter(l => l.puntos.length > 1), bici.tramos.flatMap(l => l.puntos)), bikeSteps(bici)] : []),
      el('p', {className: 'way-note'}, bici ? ['A unos 15 km/h, por calles. Las bicis libres no salen aquí: míralo en la app de BiciMAD. Estaciones: BiciMAD, Ayuntamiento de Madrid.'] : [trip.done.bici ? 'No hay estaciones de BiciMAD cerca de la salida o de la llegada.' : 'Buscando estaciones de BiciMAD…']));
    else if (mode === 'coche') body.push(coche ? filmButton(null, coche.puntos) : null, el('p', {className: 'way-note', textContent: coche ? 'Por calles con su sentido. Sin contar atascos, obras ni aparcar.' : trip.done.coche ? 'No he podido marcar la ruta en coche hasta aquí.' : 'Buscando el camino en coche…'}));
    const start = now && setOff(now.segundos), arrive = now && hhmm(new Date(+start + now.segundos * 1000)), from = {aqui: 'Desde donde estás', sol: 'Desde Sol', mapa: 'Desde el punto marcado'}[trip.origen];
    const off = el('button', {type: 'button', className: 'map-way-off', textContent: 'Quitar', onclick: clearWay}); off.setAttribute('aria-label', 'Quitar la ruta');
    const focus = wayBar.contains(document.activeElement) ? document.activeElement.dataset.mode : null, scrolled = move ? 0 : wayBar.querySelector('.way-body')?.scrollTop || 0;
    wayBar.replaceChildren(
      el('div', {className: 'way-head'}, [
        el('button', {type: 'button', className: 'map-way-name', onclick: event => openVenue(data, event.currentTarget, kind)}, [el('strong', {textContent: title({kind, data})}),
          el('span', {textContent: [from, now && now.metros ? far(now.metros) : null, arrive ? (trip.cuando === 'ahora' ? `llegas a las ${arrive}` : `sal a las ${hhmm(start)}, llegas a las ${arrive}`) : null].filter(Boolean).join(' · ')})]), off]),
      whenRow(),
      el('div', {className: 'way-modes', role: 'group'}, MODES.map(([key, label]) => { const b = el('button', {type: 'button', onclick: () => { if (trip.mode !== key) { trip.mode = key; paintWay(); } }}, [el('span', {textContent: label}), el('small', {textContent: time(key)})]); b.dataset.mode = key; b.setAttribute('aria-pressed', String(mode === key)); return b; })),
      ...(body.length ? [el('div', {className: 'way-body'}, body)] : []));
    if (focus) wayBar.querySelector(`[data-mode="${focus}"]`)?.focus({preventScroll: true});
    if (scrolled) wayBar.querySelector('.way-body').scrollTop = scrolled;
    stage.style.setProperty('--way', `${wayBar.offsetHeight}px`);
    if (!move || !now) { if (!now) wipe(); return; }
    wipe();
    const points = mode === 'transporte' || mode === 'bici' ? now.tramos.flatMap(l => l.puntos) : now.puntos;
    frame(around_(points), besideWay(), {maxZoom: 16.4, duration: 1800, tilt: mode === 'pie' ? 40 : 46, bearing: views.flat ? 0 : VISTA.bearing});
    if (mode === 'pie') { grow(now.puntos); ride?.show({rides: [{puntos: now.puntos, linea: {m: 'pie', c: STROLL}}]}); }
    else if (mode === 'coche') { if (ride) ride.show({rides: [{puntos: now.puntos, linea: {m: 'coche', c: WAY}}]}); else grow(now.puntos); }
    else if (mode === 'bici') drawBike(now);
    else {
      drawTrip(now);
      // The other ways found, beside the one chosen: a touch on one chooses it.
      const others = transporte.viajes.flatMap((v, i) => (i === pick ? [] : ridesOf(v).map(r => ({type: 'Feature', properties: {c: r.linea.c, i}, geometry: {type: 'LineString', coordinates: r.puntos}}))));
      map.getSource('otras')?.setData({type: 'FeatureCollection', features: others});
      if (!otherClick) {
        otherClick = true;
        map.on('click', 'otras-linea', event => { const i = event.features?.[0]?.properties.i; if (trip?.transporte && i != null && film === null) { trip.pick = +i; paintWay(); } });
        map.on('mouseenter', 'otras-linea', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'otras-linea', () => { map.getCanvas().style.cursor = ''; });
      }
    }
  }
  async function markWay(data, kind, button) {
    if (asking) return;
    asking = true; button.disabled = true; button.textContent = 'Buscando…';
    while (!ready) await new Promise(done => setTimeout(done, 150)); // tapped before the map was whole
    let start = null;
    try { start = await locate(); } catch { /* from Sol, then */ }
    // Without a location, or outside the city, the way starts at the Puerta del Sol.
    const mine = Boolean(start && bbrRuta.cabe(start.lng, start.lat)), origin = mine ? start : SOL, from = [origin.lng, origin.lat], to = [+data.lng, +data.lat];
    let pie = null;
    try { pie = await bbrRuta.traza(from, to); } catch { /* said below */ }
    asking = false; button.disabled = false; button.textContent = 'Marcar ruta';
    if (!pie) { say('No he podido marcar la ruta hasta aquí. Prueba con Google Maps.'); return; }
    closeVenue({still: true}); paintOpen(null); clearWay();
    const mode = pie.metros / 1.3 > 25 * 60 && window.bbrTransporte ? 'transporte' : 'pie', soon = new Date(Date.now() + 3600e3);
    trip = {data, kind, mode, pick: 0, origen: mine ? 'aqui' : 'sol', from, cuando: 'ahora', hora: hhmm(soon), done: {}};
    wayBar = el('section', {className: 'map-way'}); wayBar.setAttribute('aria-label', 'Cómo llegar'); stage.append(wayBar); stage.classList.add('has-way'); quietDown(true);
    say(mine ? '' : start ? 'Estás lejos: la ruta sale de la Puerta del Sol.' : 'Sin tu ubicación, la ruta sale de la Puerta del Sol.');
    seek(pie);
  }

  // ---- Zonas conquistadas: a district of Madrid or a town around it is ours once we have reviewed a place in it.
  let districts = null, conquest = null;
  fetch('mapa-distritos.json?v=2').then(r => (r.ok ? r.json() : null)).then(d => { if (d) { districts = d.features; paint(); } }).catch(() => {});
  const within = ({lng, lat}, {geometry}) => inside([+lng, +lat], geometry.coordinates[0]) && !geometry.coordinates.slice(1).some(hole => inside([+lng, +lat], hole));
  function conquer() {
    if (!districts) return;
    const spots = places();
    for (const d of districts) { d.properties.sitios = spots.filter(s => within(s, d)).length; d.properties.mio = d.properties.sitios > 0; }
    const ours = districts.filter(d => d.properties.mio).length;
    if (!conquest) { conquest = el('button', {type: 'button', className: 'chip map-key is-barrios', onclick: event => showDistricts(event.currentTarget)}); filters?.append(conquest); }
    conquest.textContent = `Zonas ${ours}/${districts.length}`;
    conquest.setAttribute('aria-label', `Zonas conquistadas: ${ours} de ${districts.length}`);
    if (ready) map.getSource('distritos').setData({type: 'FeatureCollection', features: districts.map(({type, properties, geometry}) => ({type, geometry, properties: {mio: properties.mio}}))});
    if (ready && wantedZone) { const d = districts.find(x => slugOf(x.properties.nombre) === wantedZone); wantedZone = ''; if (d) showZone(d); }
  }
  const around = d => { const all = new maplibregl.LngLatBounds(); for (const p of d.geometry.coordinates[0]) all.extend(p); return all; };
  function showDistricts(from) {
    const ours = districts.filter(d => d.properties.mio).sort((a, b) => b.properties.sitios - a.properties.sitios), rest = districts.filter(d => !d.properties.mio);
    const move = (bounds, more) => frame(bounds, room(more), {tilt: 30, bearing: 0});
    const tally = el('p', {className: 'barrios-tally'}, districts.map((d, i) => el('i', {className: i < ours.length ? 'is-ours' : ''}))); tally.setAttribute('aria-hidden', 'true');
    const card = el('section', {className: 'venue is-shop is-barrios', tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [el('div', {className: 'venue-body'}, [
        el('p', {className: 'venue-kind micro', textContent: 'Zonas conquistadas'}),
        el('h2', {className: 'venue-name wide', textContent: `${ours.length} de ${districts.length}`}),
        tally,
        ours.length ? el('div', {className: 'venue-others'}, ours.map(d => el('button', {type: 'button', onclick: () => showZone(d)}, [el('span', {textContent: d.properties.nombre}), el('small', {textContent: d.properties.sitios === 1 ? '1 sitio' : `${d.properties.sitios} sitios`})]))) : null,
        // What is left: the districts of the city, then the towns around it.
        ...[['distrito', 'Por conquistar en Madrid'], ['municipio', 'Por conquistar alrededor']].map(([kind, title]) => {
          const left = rest.filter(d => (d.properties.tipo || 'distrito') === kind);
          return left.length ? el('div', {className: 'barrios-rest'}, [el('p', {className: 'micro', textContent: title}), el('p', {textContent: left.map(d => d.properties.nombre).join(', ')})]) : null;
        }),
        el('p', {className: 'venue-small', textContent: 'Una zona es nuestra en cuanto reseñamos un sitio en ella: los 21 distritos de Madrid y los pueblos de alrededor.'}),
      ])]),
    ]);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Zonas conquistadas');
    showCard(card, from);
    move(new maplibregl.LngLatBounds([-3.92, 40.23], [-3.36, 40.61]), 10);
  }

  // ---- One zone: the places we reviewed in it, best first, and its average.
  const slugOf = text => plain(text).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  let wantedZone = location.hash.match(/^#zona-([a-z0-9-]+)$/)?.[1] || '';
  function shareLink(button, url, text) {
    const said = button.textContent;
    const done = word => { button.textContent = word; setTimeout(() => { button.textContent = said; }, 2200); };
    (navigator.share ? navigator.share({title: 'Big Boy Rules', text, url}) : navigator.clipboard.writeText(url).then(() => done('Enlace copiado')))
      .catch(error => { if (error?.name !== 'AbortError') done('No se pudo compartir'); });
  }
  function showZone(d, from = null) {
    const spots = places().filter(s => within(s, d)).sort((a, b) => b.estrellas - a.estrellas);
    const town = d.properties.tipo === 'municipio', name = d.properties.nombre, mean = spots.length ? site.average(spots.map(s => +s.estrellas)) : 0;
    const share = el('button', {type: 'button', className: 'venue-go', textContent: 'Compartir zona'});
    share.addEventListener('click', () => shareLink(share, `${location.origin}${location.pathname}#zona-${slugOf(name)}`, spots.length ? `${name}: lo mejor según Big Boy Rules` : `${name}, por conquistar`));
    const card = el('section', {className: 'venue is-shop is-barrios is-zona', tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [el('div', {className: 'venue-body'}, [
        el('p', {className: 'venue-kind micro', textContent: town ? 'Pueblo' : 'Distrito de Madrid'}),
        el('h2', {className: 'venue-name wide', textContent: name}),
        spots.length
          ? el('div', {className: 'zone-score'}, [el('p', {className: 'zone-mark wide', textContent: site.mark(mean)}), el('div', {}, [site.stars(mean), el('p', {className: 'venue-small', textContent: spots.length === 1 ? 'Conquistada con 1 sitio' : `Conquistada con ${spots.length} sitios`})])])
          : el('p', {className: 'venue-small', textContent: 'Aún por conquistar: el primer sitio que reseñemos aquí la hace nuestra.'}),
        spots.length ? el('div', {className: 'venue-others'}, spots.map((s, i) => el('button', {type: 'button', onclick: () => openVenue(s)}, [el('span', {textContent: `${i + 1}. ${s.nombre}`}), el('small', {textContent: [site.mark(+s.estrellas), s.tipo].filter(Boolean).join(' · ')})]))) : null,
        el('div', {className: 'venue-links'}, [share, el('button', {type: 'button', className: 'venue-plain', textContent: 'Todas las zonas', onclick: () => showDistricts(null)})]),
      ])]),
    ]);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', name);
    showCard(card, from);
    frame(around(d), room(40), {tilt: 30, bearing: 0});
  }

  // ---- ¿Dónde comemos hoy?: one of our places at random among the ones that pass, the better its mark the likelier.
  const hunger = {tipo: 'Todos', nota: 0};
  let hungerButton = null, lastPick = '';
  function hungry() {
    if (!places().length) return null;
    hungerButton ||= el('button', {type: 'button', className: 'chip map-key is-hambre', textContent: '¿Dónde comemos?', onclick: event => showHungry(event.currentTarget)});
    return hungerButton;
  }
  function showHungry(from) {
    const all = places(), pool = () => all.filter(p => (hunger.tipo === 'Todos' || p.tipo === hunger.tipo) && (+p.estrellas || 0) >= hunger.nota);
    const count = el('p', {className: 'venue-small'}), go = el('button', {type: 'button', className: 'venue-go', textContent: 'Elegir sitio'});
    const tell = () => { const n = pool().length; count.textContent = n ? (n === 1 ? 'Solo hay 1 sitio así' : `Entre ${n} sitios`) : 'Ningún sitio cumple eso'; go.disabled = !n; };
    const row = (label, options, key) => {
      const wrap = el('div', {className: 'pick-row'});
      const draw = () => wrap.replaceChildren(...options.map(([value, text]) => { const b = el('button', {type: 'button', className: 'chip', textContent: text, onclick: () => { hunger[key] = value; draw(); tell(); }}); b.setAttribute('aria-pressed', String(hunger[key] === value)); return b; }));
      draw(); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', label);
      return el('div', {className: 'pick'}, [el('p', {className: 'micro', textContent: label}), wrap]);
    };
    go.addEventListener('click', () => {
      let list = pool(); if (list.length > 1) list = list.filter(p => spot(p) !== lastPick);
      if (!list.length) return;
      const weight = p => Math.max(0.2, +p.estrellas || 0) ** 3, total = list.reduce((sum, p) => sum + weight(p), 0);
      let roll = Math.random() * total, place = list[list.length - 1];
      for (const p of list) { roll -= weight(p); if (roll <= 0) { place = p; break; } }
      lastPick = spot(place); openVenue(place);
    });
    const kinds = [...new Set(all.map(p => p.tipo).filter(Boolean))];
    if (hunger.tipo !== 'Todos' && !kinds.includes(hunger.tipo)) hunger.tipo = 'Todos';
    const card = el('section', {className: 'venue is-shop is-near is-hambre', tabIndex: -1}, [
      closeButton(),
      el('div', {className: 'venue-scroll'}, [el('div', {className: 'venue-body'}, [
        el('p', {className: 'venue-kind micro', textContent: 'Que decida el mapa'}),
        el('h2', {className: 'venue-name wide', textContent: '¿Dónde comemos hoy?'}),
        row('Qué apetece', [['Todos', 'Lo que sea'], ...kinds.map(t => [t, t])], 'tipo'),
        row('Nota mínima', [[0, 'Cualquiera'], [3, '3 o más'], [4, '4 o más'], [4.5, '4,5 o más']], 'nota'),
        el('div', {className: 'venue-links'}, [go]), count,
      ])]),
    ]);
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', '¿Dónde comemos hoy?');
    tell(); showCard(card, from);
  }

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const POSTCARD = new URLSearchParams(location.search).has('tarjeta');
  if (POSTCARD) document.documentElement.classList.add('is-tarjeta');
  const startZoom = () => (box.clientWidth < 700 ? 14.9 : 15.3);

  // The hour in Madrid, as in the game's map.
  const clock = document.querySelector('[data-mapa-hora]');
  const tick = () => { if (clock) clock.textContent = new Date().toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid'}); };
  tick(); setInterval(tick, 15000);

  // «Ver en el mapa» from a review: mapa.html#sitio-<id> flies to it and opens its card,
  // once the reviews have arrived (they load after the map).
  let linked = decodeURIComponent(location.hash.match(/^#sitio-(.+)$/)?.[1] || '');
  function focusLinked(list) {
    if (!linked || !map) return;
    // A shared review whose page was not made yet comes with only the start of its id (ir.js).
    const same = r => String(r.id ?? r.nombre) === linked || (/^[0-9a-f]{8}$/.test(linked) && String(r.id || r.clave).replace(/-/g, '').startsWith(linked));
    const point = list.find(p => p.kind === 'sitio' && p.data.resenas.some(same));
    if (!point) return;
    linked = '';
    if (POSTCARD) { postcard(point.data, point.data.resenas.find(same) || point.data.resenas[0]); return; }
    openVenue(point.data);
  }
  // mapa.html?tarjeta#sitio-<id>: the picture a shared review shows in a chat (1200 × 630). The review on the left,
  // the place on the map on the right with its building in our colour. .github/tarjetas.mjs takes it once
  // <html data-tarjeta="lista">.
  function postcard(place, r) {
    if (!ready) { setTimeout(() => postcard(place, r), 200); return; }
    const {el, stars, mark} = site, photo = (r.fotos || [])[0] || place.fotos[0];
    stage.append(el('aside', {className: 'postcard'}, [
      photo ? el('img', {className: 'postcard-photo', src: photo, alt: ''}) : null,
      el('div', {className: 'postcard-body'}, [
        el('p', {className: 'postcard-kind micro', textContent: [place.tipo, place.zona].filter(Boolean).join(' · ')}),
        el('p', {className: 'postcard-name wide', textContent: place.nombre}),
        el('div', {className: 'postcard-score'}, [el('p', {className: 'postcard-mark wide', textContent: mark(r.estrellas)}), stars(r.estrellas)]),
        el('blockquote', {className: 'postcard-says', textContent: r.dice}),
        el('p', {className: 'postcard-who', textContent: r.quien || 'El club'}),
        el('img', {className: 'postcard-logo', src: 'img/bbr-logo-blanco.png', alt: 'Big Boy Rules'}),
      ]),
    ]));
    for (const m of markers) if (m.spot !== spot(place)) m.remove();
    map.resize();
    paintOpen(place, 'sitio');
    map.jumpTo({center: [+place.lng, +place.lat], zoom: 17.5, pitch: 60, bearing: -28, padding: {top: 70, right: 0, bottom: 0, left: 460}});
    // Words are never cut: the name gets smaller until its longest word fits.
    const fit = () => { const name = stage.querySelector('.postcard-name'); for (let size = 46; size > 20 && name.scrollWidth > name.clientWidth + 1; size -= 2) name.style.fontSize = `${size - 2}px`; };
    const pictures = () => document.fonts.ready.then(fit).then(() => Promise.all([...stage.querySelectorAll('.postcard img')].map(img => img.decode().catch(() => {}))));
    map.once('idle', () => {
      findOurs(); if (!found.some(f => f.properties.k === spot(place))) paintOpen(place, 'sitio', true);
      map.once('idle', () => pictures().then(() => setTimeout(() => { document.documentElement.dataset.tarjeta = 'lista'; }, 800)));
      map.triggerRepaint();
    });
  }
  site.renderMapa = paint;

  // Every map piece goes through this store, so one that was fetched ahead, or that two sources share, is
  // there at once when the map asks. A piece that does not exist is kept as an empty one.
  const pieces = new Map(), here = new Set(), KEEP = 420;
  function piece(url, priority = 'auto') {
    let data = pieces.get(url);
    pieces.delete(url);
    data ||= fetch(url, {priority}).then(r => {
      if (r.ok) return r.arrayBuffer().then(bytes => { here.add(url); return bytes; });
      if (r.status === 404) return new ArrayBuffer(0);
      throw new Error(`piece ${r.status}`);
    }).catch(error => { pieces.delete(url); throw error; });
    pieces.set(url, data); // the latest used at the end; the oldest goes first
    if (pieces.size > KEEP) { const oldest = pieces.keys().next().value; pieces.delete(oldest); here.delete(oldest); }
    return data;
  }
  const address = (z, x, y, from = TILES) => from.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  // No empty ground: while a piece is on its way, the closest farther-out one already here takes its place.
  // MapLibre only does that with pieces it has on screen, so on the way out the new edges came up bare.
  function fillGaps() {
    const managers = map.style.tileManagers || map.style.sourceCaches;
    for (const id of ['openmaptiles', 'overview']) {
      const m = managers[id];
      if (!m?._updateRetainedTiles || !m._retainLoadedChildren || !m._addTile) continue;
      const own = m._updateRetainedTiles;
      m._updateRetainedTiles = function (ideal, zoom) {
        const keep = own.call(this, ideal, zoom);
        const missing = ideal.filter(t => !this._inViewTiles.getTileById(t.key)?.hasData());
        if (!missing.length) return keep;
        for (const t of this._retainLoadedChildren({}, new Set(missing))) {
          for (let z = t.canonical.z - 1; z >= 9; z--) {
            const up = t.scaledTo(z);
            if (keep[up.key]) { if (this._inViewTiles.getTileById(up.key)?.hasData()) break; continue; }
            if (!here.has(address(z, up.canonical.x, up.canonical.y))) continue;
            keep[up.key] = up;
            if (this._addTile(up).hasData()) break;
          }
        }
        return keep;
      };
    }
  }
  const tileAt = (lng, lat, z) => {
    const n = 2 ** z, r = lat * Math.PI / 180;
    return [Math.floor((lng + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)];
  };
  // Fetch ahead, from the moment the map opens: first what one and two steps out will show (a bigger area,
  // so it is the one that would come up empty), then the next step in and the ring around the screen.
  let ahead = [], fetching = 0;
  function fetchAhead() {
    if (!map || navigator.connection?.saveData) return;
    const z = Math.max(9, Math.min(14, Math.floor(map.getZoom()))), b = map.getBounds(), c = map.getCenter(), wanted = [], towns = [];
    const area = (tz, times, ring = 0) => {
      if (tz < 9 || tz > 14) return;
      const side = (edge, middle) => middle + (edge - middle) * times;
      const [x0, y0] = tileAt(Math.max(AREA[0][0], side(b.getWest(), c.lng)), Math.min(AREA[1][1], side(b.getNorth(), c.lat)), tz);
      const [x1, y1] = tileAt(Math.min(AREA[1][0], side(b.getEast(), c.lng)), Math.max(AREA[0][1], side(b.getSouth(), c.lat)), tz);
      const [cx, cy] = tileAt(c.lng, c.lat, tz), list = [];
      for (let x = x0 - ring; x <= x1 + ring; x++) for (let y = y0 - ring; y <= y1 + ring; y++) list.push([Math.hypot(x - cx, y - cy), x, y]);
      for (const [, x, y] of list.sort((p, q) => p[0] - q[0])) {
        wanted.push(address(tz, x, y));
        if (tz === 13) towns.push(address(tz, x, y, TOWNS)); // most do not exist in the city, so they wait for the rest
      }
    };
    // Street level lies over the overview (zoom 12), which covers a lot with few pieces.
    if (z > 12) area(12, 2);
    // The whole region in its 12 farthest pieces: what fills any gap (see `fillGaps`).
    const [west, north] = tileAt(AREA[0][0], AREA[1][1], 9), [east, south] = tileAt(AREA[1][0], AREA[0][1], 9);
    for (let x = west; x <= east; x++) for (let y = north; y <= south; y++) wanted.push(address(9, x, y));
    area(z - 1, 2); wanted.push(...towns.splice(0)); area(z - 2, 3); area(z - 3, 4);
    if (z < 14) { const [x, y] = tileAt(c.lng, c.lat, z + 1); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) wanted.push(address(z + 1, x + i, y + j)); }
    area(z, 1, 1);
    ahead = [...new Set([...wanted, ...towns])].filter(url => !pieces.has(url)).slice(0, 48);
    for (let i = fetching; i < 8; i++) next();
  }
  function next() {
    const url = ahead.shift();
    if (!url) return;
    fetching++;
    piece(url, 'low').catch(() => {}).finally(() => { fetching--; next(); });
  }

  async function start() {
    box.parentElement.style.background = `rgb(${MIST})`;
    const response = await fetch(STYLE);
    if (!response.ok) throw new Error('style');
    const style = dress(await response.json());
    // Street-level pieces only exist for the city and around our places; elsewhere an
    // overview copy of the ground, water and main roads (from the far-view pieces) stays
    // underneath, so zooming in out there never shows an empty map.
    style.sources.overview = {type: 'vector', tiles: [`pieza://${TILES}`], minzoom: 9, maxzoom: 12, bounds: AREA.flat()};
    const under = style.layers.filter(l => l.source === 'openmaptiles' && (l.type === 'fill' && !/building/.test(l.id) || /motorway|major|waterway/.test(l.id) && l.type === 'line'))
      .map(l => ({...l, id: `overview-${l.id}`, source: 'overview', minzoom: 12, maxzoom: 24}));
    style.layers.splice(1, 0, ...under);
    style.sources.openmaptiles = {type: 'vector', tiles: [`pieza://${TILES}`], minzoom: 9, maxzoom: 14, bounds: AREA.flat(),
      // The licences ask for these two, in sight at first; naming OpenFreeMap is optional.
      attribution: '<a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>'};
    style.sources['rim-mist'] = rimMist.source;
    style.layers.push(
      {id: 'rim-mist', type: 'raster', source: 'rim-mist', paint: {'raster-fade-duration': 0}});
    maplibregl.addProtocol('pieza', async ({url}) => ({data: (await piece(url.slice('pieza://'.length))).slice(0)}));
    // Arriving: from above, flat, down to the usual view, and the city stands up on the way (its height follows the zoom).
    const landing = !linked && !calm() && document.documentElement.classList.contains('enters');
    map = new maplibregl.Map({
      container: box, style, center: CENTRO, zoom: startZoom() - (landing ? 1.5 : 0), ...(landing ? {pitch: 0, bearing: 0} : VISTA), minZoom: 9.5, maxZoom: 17.8, maxPitch: 66,
      maxBounds: AREA,
      // Labels appear at once: with a fade, the ones that flicker in 3D kept the whole map redrawing 120 times a second.
      fadeDuration: 0, renderWorldCopies: false,
      // Keep plenty of map pieces in memory so going back never reloads them.
      maxTileCacheSize: 800, cancelPendingTileRequestsWhileZooming: false,
      // iPhones draw at 3x; 1.5x is still crisp for a map and moves much more smoothly.
      // Thin edges (cornices, lattices, far roofs) would jump from pixel to pixel as the map moves.
      canvasContextAttributes: {antialias: true},
      pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), attributionControl: {compact: true},
    });
    liveHeights();
    window.bbrVida?.dress(map.painter.context.gl, {moment, stand: () => Math.max(0.05, standing(map.getZoom()))});
    map.once('style.load', fillGaps);
    // A haze towards the horizon, only while the map is tilted.
    const haze = el('div', {className: 'map-haze'});
    haze.style.setProperty('--mist', MIST.join(' '));
    map.getCanvas().after(haze);
    bbrTiempo.start({stage, before: haze, label: document.querySelector('[data-mapa-tiempo]'), mist: MIST.join(' '), light: moment === 'dia', night: moment === 'noche', calm});
    const tilt = () => { haze.style.opacity = Math.min(1, map.getPitch() / 58).toFixed(2); };
    map.on('pitch', tilt); tilt();
    // Further out the icons shrink, and from afar each one is a small square of its colour, as in GTA.
    const size = () => { const zoom = map.getZoom(); stage.classList.toggle('is-far', zoom < 12.8); stage.classList.toggle('is-dots', zoom < 11.9); };
    map.on('zoom', size); size();
    map.addControl(new maplibregl.NavigationControl({visualizePitch: true}), 'bottom-right');
    map.addControl(views = new Views(), 'bottom-right');
    // The moving water makes the map «idle» many times a second: look only when something changed.
    let stirred = true;
    map.on('move', () => { stirred = true; }); map.on('sourcedata', () => { stirred = true; });
    map.on('idle', () => { if (stirred) { stirred = false; findOurs(); } });
    map.on('moveend', fetchAhead); fetchAhead();
    map.on('load', () => {
      ready = true; raiseLandmarks(); layRide(); paint(); openCard?.paint?.();
      if (landing && !openCard && !map.isMoving() && map.getPitch() === 0 && !views.flat) map.easeTo({center: CENTRO, zoom: startZoom(), ...VISTA, duration: 2600, easing: t => 1 - (1 - t) ** 3});
      // The credit folds into its «i» after a few seconds (OpenStreetMap asks for five at least).
      setTimeout(() => { const credit = box.querySelector('.maplibregl-ctrl-attrib'); credit?.classList.remove('maplibregl-compact-show'); credit?.removeAttribute('open'); }, 7000);
    });
  }
  paint();
  start().catch(() => box.replaceChildren(el('p', {className: 'map-error', textContent: 'No se pudo cargar el mapa. Prueba a recargar.'})));
})();
