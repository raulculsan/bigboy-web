/* El tráfico de Madrid sobre el mapa del club: coches y algún autobús que circulan por las avenidas
   que se ven, cada uno por su carril. Solo de cerca, y descansa si nadie toca el mapa un rato.
   Usa los modelos de cajas de site-mapa-viaje.js; no descarga nada. */
(() => {
  'use strict';
  // What moves on its own (traffic, trees, water, the way) is drawn some 30 times a second, not at the screen's
  // 120: it looks the same and costs a quarter. Only while the window is in front; all layers share one timer.
  const soon = map => { if (map.__soon || document.hidden || !document.hasFocus()) return; map.__soon = setTimeout(() => { map.__soon = 0; map.triggerRepaint(); }, window.bbrRitmo?.paso || 33); };
  const V = window.bbrViaje;
  if (!V?.MODELS) return;
  const CIRCLE = 40075016.686, rad = Math.PI / 180;
  const world = ([lng, lat]) => [(lng + 180) / 360, (1 - Math.log(Math.tan(lat * rad) + 1 / Math.cos(lat * rad)) / Math.PI) / 2];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);
  // Cars per 100 m of street, and how far from the middle of it their lane is (metres).
  const ROADS = {motorway: [4, 5], trunk: [3.5, 4.5], primary: [2.6, 3.4], secondary: [1.8, 2.4], tertiary: [1, 1.8], minor: [0.4, 1.4]};
  // Mostly white, black and grey, as in any street; some colour; the white of the taxis.
  const PAINT = [[0.92, 0.93, 0.94], [0.92, 0.93, 0.94], [0.13, 0.14, 0.17], [0.13, 0.14, 0.17], [0.62, 0.65, 0.7], [0.62, 0.65, 0.7], [0.36, 0.38, 0.43],
    [0.72, 0.14, 0.16], [0.17, 0.3, 0.6], [0.2, 0.42, 0.36], [0.8, 0.62, 0.3]];
  const BUS = [0.13, 0.36, 0.72];
  const GLASS = {dia: [0.16, 0.2, 0.3], tarde: [0.3, 0.28, 0.42], noche: [0.08, 0.08, 0.15]};
  const SHADE = {dia: [0.78, 1.06], tarde: [0.72, 1.02], noche: [0.62, 0.9]};
  const FROM = 15.2, MOST = 120, REST = 30000;

  function layer({moment, light, calm}) {
    let map, program = null, shapes = {}, origin = null, roads = [], cars = [], last = 0, touched = performance.now(), quiet = false;
    const perMetre = () => 1 / (CIRCLE * Math.cos(origin[1] * rad));
    const local = p => { const [x, y] = world(p), [a, b] = world(origin), k = perMetre(); return [(x - a) / k, (b - y) / k]; };
    const night = moment === 'noche' ? 0.6 : moment === 'tarde' ? 0.85 : 1;
    function compile(gl) {
      const p = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, V.BODY], [gl.FRAGMENT_SHADER, V.BODY_INK]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return {program: p, at: Object.fromEntries(['matrix', 'place', 'turn', 'shade', 'light', 'paint', 'alpha'].map(n => [n, gl.getUniformLocation(p, `u_${n}`)]))};
    }
    function shape(gl, points) {
      const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING), array = gl.createVertexArray(), buffer = gl.createBuffer();
      gl.bindVertexArray(array); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      [3, 3, 1].reduce((offset, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, offset); return offset + n * 4; }, 0);
      gl.bindVertexArray(before);
      return {array, buffer, count: points.length / 7};
    }
    // Where a distance along a street falls, and which way the street goes there.
    function spot({at, along}, d) {
      let a = 0, b = along.length - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (along[m] > d) b = m; else a = m; }
      const long = along[b] - along[a] || 1, t = clamp((d - along[a]) / long, 0, 1), dx = (at[b][0] - at[a][0]) / long, dy = (at[b][1] - at[a][1]) / long;
      return [at[a][0] + (at[b][0] - at[a][0]) * t, at[a][1] + (at[b][1] - at[a][1]) * t, dx, dy];
    }
    // The streets in sight, once the map stops: each one a path in metres from the middle of the screen.
    function look() {
      if (!program) return;
      if (map.getZoom() < FROM - 0.3) { roads = []; cars = []; return; }
      const ids = map.getStyle().layers.filter(l => l.type === 'line' && l.source === 'openmaptiles' && l['source-layer'] === 'transportation' && !/casing|farolas/.test(l.id)).map(l => l.id);
      let found = [];
      try { found = map.queryRenderedFeatures({layers: ids}); } catch { return; }
      const c = map.getCenter(); origin = [c.lng, c.lat];
      const reach = 700 * CIRCLE * Math.cos(c.lat * rad) / (512 * 2 ** map.getZoom());
      const seen = new Set(), next = [];
      for (const f of found) {
        const kind = ROADS[f.properties.class];
        if (!kind || f.properties.brunnel === 'tunnel') continue;
        const lines = f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates : [];
        for (const line of lines) {
          const key = `${line[0]}|${line.at(-1)}|${line.length}`;
          if (seen.has(key) || line.length < 2) continue;
          seen.add(key);
          // Only the stretches near the middle of the screen: with the map tilted, the rest is far off towards the horizon.
          for (const at of near(line.map(local), reach)) {
            const along = [0];
            for (let i = 1; i < at.length; i++) along.push(along[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]));
            if (along.at(-1) > 40) next.push({at, along, long: along.at(-1), kind, way: +f.properties.oneway || 0, big: /motorway|trunk|primary|secondary/.test(f.properties.class)});
          }
        }
      }
      roads = next;
      // As many as the streets ask for, never more than a phone draws at ease.
      const wanted = roads.map(r => r.long / 100 * r.kind[0]), all = wanted.reduce((a, b) => a + b, 0), share = Math.min(1, MOST / (all || 1));
      cars = [];
      roads.forEach((road, i) => {
        let n = wanted[i] * share; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
        for (let k = 0; k < n; k++) cars.push(fresh(road, Math.random() * road.long));
      });
      last = performance.now(); map.triggerRepaint();
    }
    // A street cut to the parts within `reach` metres of the middle, in steps of 10 m at most.
    function near(at, reach) {
      const runs = []; let run = [];
      for (let i = 0; i < at.length; i++) {
        const steps = i ? Math.ceil(Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]) / 10) : 1;
        for (let s = 1; s <= steps; s++) {
          const p = i ? [at[i - 1][0] + (at[i][0] - at[i - 1][0]) * s / steps, at[i - 1][1] + (at[i][1] - at[i - 1][1]) * s / steps] : at[0];
          if (Math.hypot(...p) < reach) run.push(p); else if (run.length) { runs.push(run); run = []; }
        }
      }
      if (run.length) runs.push(run);
      return runs.filter(r => r.length > 1);
    }
    function fresh(road, d) {
      const dir = road.way || (Math.random() < 0.5 ? 1 : -1), bus = road.big && Math.random() < 0.08;
      return {road, d, dir, bus, speed: (bus ? 7 : 9 + Math.random() * 6) * (road.kind[1] > 4 ? 1.6 : 1), lane: road.kind[1] * (road.way ? 0.35 : 1) * (0.85 + Math.random() * 0.3),
        color: bus ? BUS : PAINT[Math.floor(Math.random() * PAINT.length)], born: performance.now()};
    }
    const self = {
      id: 'trafico', type: 'custom', renderingMode: '3d',
      onAdd(target, gl) {
        map = target;
        try { program = compile(gl); shapes = {coche: shape(gl, V.MODELS.coche), bus: shape(gl, V.MODELS.bus)}; } catch { program = null; return; }
        const wake = () => { touched = performance.now(); map.triggerRepaint(); };
        for (const name of ['move', 'click', 'touchstart']) map.on(name, wake);
        map.on('moveend', look); map.once('idle', look);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); addEventListener('focus', wake);
      },
      // While a route is marked, the street is left for it.
      quiet(on) { quiet = on; map?.triggerRepaint(); },
      onRemove(_, gl) { for (const s of Object.values(shapes)) { gl.deleteVertexArray(s.array); gl.deleteBuffer(s.buffer); } if (program) gl.deleteProgram(program.program); },
      render(gl, {defaultProjectionData}) {
        const zoom = map.getZoom();
        if (!program || !cars.length || quiet || zoom < FROM - 0.3) return;
        const now = performance.now(), still = calm(), dt = still ? 0 : Math.min(0.1, (now - last) / 1000); last = now;
        const m = defaultProjectionData.mainMatrix, k = perMetre(), [ox, oy] = world(origin), matrix = new Float32Array(16);
        for (let i = 0; i < 4; i++) { matrix[i] = m[i] * k; matrix[4 + i] = -m[4 + i] * k; matrix[8 + i] = m[8 + i] * k; matrix[12 + i] = m[i] * ox + m[4 + i] * oy + m[12 + i]; }
        // At their real size against the map: a car of 4.5 m, a bus of 12 m. They come in as you get close.
        const size = ease(clamp((zoom - FROM + 0.3) / 0.6, 0, 1));
        const {program: p, at} = program;
        gl.useProgram(p); gl.uniformMatrix4fv(at.matrix, false, matrix); gl.uniform3fv(at.light, light); gl.uniform2fv(at.shade, SHADE[moment]); gl.uniform1f(at.alpha, 1); gl.uniform1f(gl.getUniformLocation(p, 'u_lit'), 1);
        gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
        for (let i = 0; i < cars.length; i++) {
          let c = cars[i];
          c.d += c.dir * c.speed * dt;
          // At the end of its street it leaves, and another comes in at the start.
          if (c.d < 0 || c.d > c.road.long) c = cars[i] = fresh(c.road, c.dir > 0 ? 0 : c.road.long);
          const ends = Math.min(c.d, c.road.long - c.d), grow = ease(clamp(ends / 12, 0, 1)) * ease(clamp((now - c.born) / 600, 0, 1));
          if (grow <= 0.02) continue;
          const [x, y, dx, dy] = spot(c.road, c.d), sx = dx * c.dir, sy = dy * c.dir, lane = c.lane;
          gl.uniform3fv(at.paint, [0.9, 0.91, 0.93, ...c.color.map(v => v * night), ...GLASS[moment], 0.55 * night, 0.57 * night, 0.62 * night, 1, 0.97, 0.86, 0.12, 0.12, 0.15, 0.95, 0.14, 0.14]);
          gl.uniform4f(at.place, x + sy * lane, y - sx * lane, 0.1, size * grow * (c.bus ? 1 : 4.5 / 9.6));
          gl.uniform2f(at.turn, sx, sy);
          const s = shapes[c.bus ? 'bus' : 'coche'];
          gl.bindVertexArray(s.array); gl.drawArrays(gl.TRIANGLES, 0, s.count);
        }
        gl.bindVertexArray(null);
        if (!still && now - touched < (window.bbrRitmo?.descanso || REST)) soon(map);
      },
    };
    return self;
  }
  window.bbrTrafico = {layer};
})();
