/* El viaje dibujado en 3D sobre el mapa: la red de metro como tubos con el color de cada línea, el
   camino de la ruta más grueso, sus paradas, y los vagones, autobuses o el coche que lo recorren.
   El metro va bajo tierra: la calle se abre sobre su camino y abajo se ven la vía, los andenes y el tren.
   Es una capa propia de WebGL; los modelos se hacen aquí con unas pocas cajas, sin descargar nada. */
(() => {
  'use strict';
  // What moves on its own (traffic, trees, water, the way) is drawn some 30 times a second, not at the screen's
  // 120: it looks the same and costs a quarter. Only while the window is in front; all layers share one timer.
  const soon = map => { if (map.__soon || document.hidden || !document.hasFocus()) return; map.__soon = setTimeout(() => { map.__soon = 0; map.triggerRepaint(); }, window.bbrRitmo?.paso || 33); };
  const CIRCLE = 40075016.686, rad = Math.PI / 180;
  const world = ([lng, lat]) => [(lng + 180) / 360, (1 - Math.log(Math.tan(lat * rad) + 1 / Math.cos(lat * rad)) / Math.PI) / 2];
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const ease = t => t * t * (3 - 2 * t), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const GLASS = {dia: [0.16, 0.2, 0.3], tarde: [1, 0.80, 0.52], noche: [1, 0.86, 0.6]};
  const VEIL = {dia: [0.86, 0.84, 0.88], tarde: [0.8, 0.66, 0.66], noche: [0.2, 0.2, 0.34]};
  // A white line would not be seen.
  const seenOn = hex => rgb(hex === '#ffffff' ? '#c9d3e6' : hex);
  const LIGHT = {dia: [0.78, 1.06], tarde: [0.72, 1.02], noche: [0.70, 0.98]}; // in the shade, in the sun

  // ---- Tubes: each point of a line drawn five times around its upper half. The width comes from the zoom.
  const ROUND = [180, 135, 90, 45, 0].map(a => [Math.cos(a * rad), Math.sin(a * rad)]);
  const TUBE = `#version 300 es
    precision highp float;
    layout(location=0) in vec2 a_at; layout(location=1) in vec2 a_side; layout(location=2) in vec2 a_round; layout(location=3) in float a_along; layout(location=4) in vec3 a_color;
    uniform mat4 u_matrix; uniform vec3 u_light, u_size, u_cut; uniform vec2 u_shade; uniform vec4 u_tint;
    out vec3 v_color; out float v_along;
    void main() {
      // The film cuts the tunnel open: the wall on the camera's side goes down to the floor, like a doll's house.
      float z = a_round.y;
      if (u_cut.z > 0.5 && abs(a_round.x) > 0.74 && dot(a_side * sign(a_round.x), u_cut.xy) < 0.0) z = -1.004;
      vec3 normal = normalize(vec3(a_side * a_round.x, a_round.y));
      v_color = mix(a_color, u_tint.rgb, u_tint.a) * mix(u_shade.x, u_shade.y, smoothstep(-0.2, 0.95, dot(normal, u_light)));
      v_along = a_along;
      gl_Position = u_matrix * vec4(a_at + a_side * a_round.x * u_size.x, u_size.z + z * u_size.y, 1.0);
    }`;
  const TUBE_INK = `#version 300 es
    precision mediump float; precision highp int;
    in vec3 v_color; in highp float v_along; uniform float u_alpha; uniform highp float u_reach; uniform vec2 u_rib; out vec4 color;
    void main() { if (v_along > u_reach || (u_rib.x > 0.0 && fract(v_along / u_rib.x) > u_rib.y)) discard; color = vec4(min(v_color, 1.0) * u_alpha, u_alpha); }`;
  const ROUNDED = ROUND.slice(1).map((p, i) => [ROUND[i], p]);
  // The trench of the metro: half a width and a depth of 1. Each piece goes from one place of its section to
  // another, with the colour it has at each: `c` is the line's.
  const toned = (dark, light = 0) => c => c.map(v => v * dark + light);
  const TRENCH = [
    [[-1, -1], [1, -1], () => [0.13, 0.14, 0.2], () => [0.13, 0.14, 0.2]],
    [[-0.46, -0.985], [0.46, -0.985], toned(0.6), toned(0.6)],
    ...[-0.27, 0.27].map(x => [[x - 0.035, -0.965], [x + 0.035, -0.965], () => [0.8, 0.83, 0.9], () => [0.8, 0.83, 0.9]]),
    ...[-1, 1].map(x => [[x, -1], [x, 0], toned(0.42), toned(0.92, 0.06)]),
  ];
  // The tunnel of the film, seen from inside: ballast, the slab, the two rails, concrete walls darker below,
  // a band of the line's colour and the cables. Sleepers, the joints of the rings and the lamps repeat along it.
  const plain = v => () => v;
  const TUNNEL = [
    [[-1, -1], [1, -1], plain([0.2, 0.19, 0.21]), plain([0.2, 0.19, 0.21])],
    [[-0.3, -0.985], [0.3, -0.985], plain([0.34, 0.33, 0.35]), plain([0.34, 0.33, 0.35])],
    ...[-0.133, 0.133].map(x => [[x - 0.012, -0.952], [x + 0.012, -0.952], plain([0.86, 0.88, 0.94]), plain([0.86, 0.88, 0.94])]),
    ...[-1, 1].map(x => [[x, -1], [x, 0], plain([0.27, 0.28, 0.33]), plain([0.64, 0.65, 0.7])]),
    ...[-0.997, 0.997].map(x => [[x, -0.6], [x, -0.48], toned(0.95), toned(0.95)]),
    ...[-0.997, 0.997].map(x => [[x, -0.38], [x, -0.33], plain([0.12, 0.12, 0.15]), plain([0.12, 0.12, 0.15])]),
    ...[-0.997, 0.997].map(x => [[x, -0.31], [x, -0.29], plain([0.2, 0.2, 0.24]), plain([0.2, 0.2, 0.24])]),
    // The walkway to get out on foot, raised along each wall, with its rail; the drain beside the track.
    ...[-1, 1].map(x => [[x * 0.985, -0.86], [x * 0.78, -0.86], plain([0.55, 0.55, 0.56]), plain([0.55, 0.55, 0.56])]),
    ...[-1, 1].map(x => [[x * 0.78, -0.86], [x * 0.78, -1], plain([0.4, 0.4, 0.42]), plain([0.4, 0.4, 0.42])]),
    ...[-1, 1].map(x => [[x * 0.99, -0.66], [x * 0.99, -0.64], plain([0.75, 0.76, 0.8]), plain([0.75, 0.76, 0.8])]),
    ...[-1, 1].map(x => [[x * 0.62, -0.995], [x * 0.55, -0.995], plain([0.1, 0.1, 0.12]), plain([0.1, 0.1, 0.12])]),
    // The rigid wire the pantograph touches, over the track.
    [[-0.03, -0.1], [0.03, -0.1], plain([0.2, 0.2, 0.22]), plain([0.2, 0.2, 0.22])],
    [[-0.01, -0.112], [0.01, -0.112], plain([0.72, 0.55, 0.38]), plain([0.72, 0.55, 0.38])],
  ];
  // Now and then, on the walls: the signals (red or green), and the boxes of the emergency phones.
  const SIGNALS = [-0.996, 0.996].map(x => [[x, -0.72], [x, -0.68], plain([0.95, 0.18, 0.16]), plain([0.95, 0.18, 0.16])]);
  const BOXES = [-0.996, 0.996].map(x => [[x, -0.56], [x, -0.44], plain([0.9, 0.9, 0.92]), plain([0.9, 0.9, 0.92])]);
  const SLEEPERS = [[[-0.25, -0.968], [0.25, -0.968], plain([0.6, 0.59, 0.57]), plain([0.6, 0.59, 0.57])]];
  const RINGS = [-0.995, 0.995].map(x => [[x, -1], [x, 0], plain([0.2, 0.21, 0.25]), plain([0.42, 0.43, 0.48])]);
  const LAMPS = [-0.994, 0.994].map(x => [[x, -0.22], [x, -0.12], plain([1, 0.94, 0.8]), plain([1, 0.94, 0.8])]);
  const MOUTH = [[[-1, 0], [1, 0], () => [1, 1, 1], () => [1, 1, 1]]];
  const RIM = [-1, 1].map(x => [[x, 0], [x * 1.2, 0], () => [1, 1, 1], () => [1, 1, 1]]);
  function tubes(lines, section = ROUNDED) {
    const points = [], faces = [];
    for (const {at, along, color} of lines) {
      const c = color.map(v => v / 255), n = at.length;
      for (let i = 0; i < n; i++) {
        const before = at[Math.max(0, i - 1)], after = at[Math.min(n - 1, i + 1)], here = at[i];
        const unit = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
        const a = i ? unit(before, here) : unit(here, after), b = i < n - 1 ? unit(here, after) : a;
        let side = [-(a[1] + b[1]), a[0] + b[0]]; const long = Math.hypot(...side) || 1;
        side = side.map(v => v / long); const wide = Math.min(1.6, 1 / Math.max(0.3, -side[0] * a[1] + side[1] * a[0]));
        for (const [from, to, inkFrom, inkTo] of section) for (const [[x, z], ink] of [[from, inkFrom], [to, inkTo]]) points.push(...here, side[0] * wide, side[1] * wide, x, z, along[i], ...(ink ? ink(c) : c));
        const row = section.length * 2;
        if (i) for (let k = 0; k < row; k += 2) { const p = points.length / 10 - 2 * row + k; faces.push(p, p + 1, p + row, p + row, p + 1, p + row + 1); }
      }
    }
    return {points: new Float32Array(points), faces: new Uint32Array(faces)};
  }

  // ---- Vehicles, from boxes, at their real size in metres. From afar they are drawn wider and taller (`u_stretch`),
  // like toys: from above the real ones would be a thread. Close up, in the film, they are as they are.
  // Colours: 0 body, 1 the line's, 2 glass, 3 roof, 4 headlight, 5 dark, 6 tail light.
  const BODY = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 a_at; layout(location=1) in vec3 a_normal; layout(location=2) in float a_part;
    uniform mat4 u_matrix; uniform vec4 u_place; uniform vec2 u_turn, u_shade; uniform vec3 u_light, u_paint[7], u_stretch; uniform float u_lit;
    out vec3 v_color; out float v_see; out vec2 v_spot; out float v_painted;
    void main() {
      vec3 s = u_stretch == vec3(0.0) ? vec3(1.0) : u_stretch, p = a_at * s;
      vec2 at = vec2(p.x * u_turn.x - p.y * u_turn.y, p.x * u_turn.y + p.y * u_turn.x);
      vec3 n = normalize(a_normal / s), normal = vec3(n.x * u_turn.x - n.y * u_turn.y, n.x * u_turn.y + n.y * u_turn.x, n.z);
      // 7 is glass one sees through, into the carriage: the colour of glass, but only part of it.
      // Below zero, the colour comes from the painted picture (site/persona.png), at -(1 + u·2048 + v).
      v_painted = a_part < -0.5 ? 1.0 : 0.0; int spot = int(-a_part - 0.5); v_spot = vec2(float(((spot - 1) >> 11) & 2047), float((spot - 1) & 2047)) / 2047.0;
      int part = max(int(a_part + 0.5), 0); bool glows = u_lit > 0.5 && (part == 4 || part == 6 || part == 2 || part == 7); v_see = part == 7 ? 0.38 : 1.0; if (part == 7) part = 2;
      // From 16 on, the colour itself is in the part, painted on the model (six bits of red, green and blue).
      vec3 paint = part >= 16 ? vec3(float(((part - 16) >> 12) & 63), float(((part - 16) >> 6) & 63), float((part - 16) & 63)) / 63.0 : u_paint[min(part, 6)];
      if (a_part < -0.5) paint = vec3(1.0);
      v_color = paint * (glows ? 1.0 : mix(u_shade.x, u_shade.y, smoothstep(-0.3, 0.95, dot(normal, u_light))));
      gl_Position = u_matrix * vec4(u_place.xy + at * u_place.w, u_place.z + p.z * u_place.w, 1.0);
    }`;
  const BODY_INK = '#version 300 es\nprecision mediump float; in vec3 v_color; in float v_see; in vec2 v_spot; in float v_painted; uniform float u_alpha; uniform sampler2D u_picture; out vec4 color; void main() { float a = u_alpha * v_see; vec3 c = v_painted > 0.5 ? texture(u_picture, v_spot).rgb * v_color : v_color; color = vec4(min(c, 1.0) * a, a); }';
  function model(build) {
    const points = [];
    const sub = (u, w) => u.map((v, i) => v - w[i]), cross = (u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const unit = n => { const long = Math.hypot(...n) || 1; return n.map(v => v / long); };
    const put = (p, n, part) => points.push(...p, ...n, part);
    // A flat piece with four corners, facing `n` (or the way its corners turn).
    const quad = (a, b, c, d, part, n = unit(cross(sub(b, a), sub(d, a)))) => { for (const p of [a, b, c, a, c, d]) put(p, n, part); };
    // A box from x0 to x1 (along), y0 to y1 (across) and z0 to z1, whose top can be smaller by `inX` and `inY`.
    const box = (x0, x1, y0, y1, z0, z1, part, inX = 0, inY = 0) => {
      const low = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], top = [[x0 + inX, y0 + inY, z1], [x1 - inX, y0 + inY, z1], [x1 - inX, y1 - inY, z1], [x0 + inX, y1 - inY, z1]];
      quad(...top, part); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(low[i], low[j], top[j], top[i], part); }
    };
    // A skin through rows of points, smooth between them: each corner's light is the mean of the pieces around it.
    // `away(p)` says from where it looks outwards.
    const skin = (rows, part, away) => {
      const normals = rows.map(row => row.map(() => [0, 0, 0]));
      for (let r = 1; r < rows.length; r++) for (let i = 1; i < rows[r].length; i++) {
        const n = cross(sub(rows[r][i - 1], rows[r - 1][i - 1]), sub(rows[r - 1][i], rows[r - 1][i - 1]));
        for (const [rr, ii] of [[r - 1, i - 1], [r - 1, i], [r, i - 1], [r, i]]) normals[rr][ii] = normals[rr][ii].map((v, k) => v + n[k]);
      }
      const n = (r, i) => { const m = unit(normals[r][i]), o = sub(rows[r][i], away(rows[r][i])); return m[0] * o[0] + m[1] * o[1] + m[2] * o[2] < 0 ? m.map(v => -v) : m; };
      for (let r = 1; r < rows.length; r++) for (let i = 1; i < rows[r].length; i++) {
        const corners = [[r - 1, i - 1], [r - 1, i], [r, i], [r, i - 1]];
        for (const k of [0, 1, 2, 0, 2, 3]) { const [rr, ii] = corners[k]; put(rows[rr][ii], n(rr, ii), part); }
      }
    };
    // A flat lid over a ring of points, facing `n`.
    const lid = (ring, part, n) => { const mid = ring.reduce((m, p) => m.map((v, k) => v + p[k] / ring.length), [0, 0, 0]); for (let i = 1; i < ring.length; i++) for (const p of [mid, ring[i - 1], ring[i]]) put(p, n, part); };
    // A wheel: a short round bar across, at x and z, from y0 to y1.
    const wheel = (x, z, y0, y1, r, part) => {
      const ring = y => Array.from({length: 13}, (_, i) => [x + r * Math.cos(i * Math.PI / 6), y, z + r * Math.sin(i * Math.PI / 6)]);
      skin([ring(y0), ring(y1)], part, p => [x, p[1], z]); lid(ring(y0), part, [0, -1, 0]); lid(ring(y1), part, [0, 1, 0]);
    };
    // A thin bar from one point to another.
    const bar = (a, b, w, part) => {
      const d = unit(sub(b, a)), side = unit(Math.abs(d[2]) > 0.9 ? cross(d, [1, 0, 0]) : cross(d, [0, 0, 1])), up = cross(side, d), h = w / 2;
      const at = (p, s, u) => p.map((v, k) => v + side[k] * s * h + up[k] * u * h), corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      skin([[...corners, corners[0]].map(([s, u]) => at(a, s, u)), [...corners, corners[0]].map(([s, u]) => at(b, s, u))], part, p => { const t = sub(p, a), k = t[0] * d[0] + t[1] * d[1] + t[2] * d[2]; return a.map((v, i) => v + d[i] * k); });
    };
    build(box, {quad, skin, lid, wheel, bar, sub, unit, cross});
    // The glass one sees through goes last, so that what is behind it is already there.
    const solid = [], clear = [];
    for (let i = 0; i < points.length; i += 21) (points[i + 6] === 7 ? clear : solid).push(...points.slice(i, i + 21));
    return new Float32Array([...solid, ...clear]);
  }
  const sides = (box, half, x0, x1, z0, z1, part, out = 0.03) => { box(x0, x1, -half - out, -half + 0.05, z0, z1, part); box(x0, x1, half - 0.05, half + out, z0, z1, part); };
  // ---- Trains, as they are, from one builder: a section rounded at the roof and drawn in a little below, glass flush
  // with the body in a dark band, the line's stripe, double doors, bogies with round wheels, the air-conditioning on
  // the roof. A head has its front (raked or rounded), windscreen, sign, lights and coupler; the others, the bellows.
  const around = half => [...half, ...half.slice(0, -1).reverse().map(([y, z]) => [-y, z])];
  // The metro: 17.5 m, 2.8 wide. The tram: modules of 9.2 m, 2.4 wide, its floor low, big windows, a rounded nose.
  // Cercanías: 19.2 m, 2.94 wide and taller, a long rounded front.
  const KINDS = {
    metro: {seats: 'long', L: 8.75, half: [[1.3, 1.0], [1.4, 1.32], [1.4, 3.2], [1.36, 3.42], [1.24, 3.6], [1.02, 3.72], [0.7, 3.79], [0.35, 3.82], [0, 3.83]], floor: 1.02, side: 1.4,
      stripes: [[1.9, 2.1], [1.06, 1.14]], band: [2.24, 3.2], glass: [2.3, 3.14], pane: 1.9, doors: [-5.4, 0, 5.4], door: [0.7, 3.24], doorGlass: [2.18, 3.05],
      nose: [[0.45, 0.985, 0.08, 3.74], [0.85, 0.95, 0.3, 3.6], [1.02, 0.9, 0.42, 3.48]], screen: [2.32, 3.22, 1.08], lamps: [1.38, 1.6, 0.92], skirt: 1.0,
      bogies: [-5.95, 5.95], gauge: 0.79, wheel: 0.42, ac: [[4.6], [-4.6, 4.6]], panto: [-2.6, null], roof: 3.78, bellows: [0.78, 0.45]},
    tranvia: {seats: 'cross', L: 4.6, half: [[1.15, 0.32], [1.2, 0.55], [1.2, 3.02], [1.16, 3.26], [1.02, 3.4], [0.62, 3.48], [0, 3.5]], floor: 0.36, side: 1.2,
      stripes: [[0.62, 0.86]], band: [0.98, 2.96], glass: [1.04, 2.9], pane: 1.5, doors: [1.6], door: [0.65, 2.95], doorGlass: [0.7, 2.75],
      nose: [[0.6, 0.97, 0.16, 3.42], [1.15, 0.88, 0.42, 3.3], [1.5, 0.7, 0.62, 3.1]], screen: [1.0, 2.9, 0.86], lamps: [0.7, 0.9, 0.62], skirt: 0.36,
      bogies: [-2.4], gauge: 0.72, wheel: 0.33, ac: [[-1.6], [-1.6]], panto: [null, 0.6], roof: 3.46, bellows: [0.92, 0.4]},
    renfe: {seats: 'cross', L: 9.6, half: [[1.35, 1.05], [1.47, 1.4], [1.47, 3.3], [1.43, 3.62], [1.3, 3.92], [0.98, 4.1], [0.5, 4.19], [0, 4.21]], floor: 1.08, side: 1.47,
      stripes: [[1.42, 1.78], [3.26, 3.34]], band: [2.2, 3.16], glass: [2.26, 3.1], pane: 2.1, doors: [-4.7, 4.7], door: [0.72, 3.2], doorGlass: [2.1, 3.0],
      nose: [[0.7, 0.985, 0.12, 4.15], [1.4, 0.91, 0.5, 3.92], [1.85, 0.76, 0.82, 3.6]], screen: [2.3, 3.4, 0.98], lamps: [1.55, 1.8, 0.85], skirt: 1.05,
      bogies: [-7.1, 7.1], gauge: 0.79, wheel: 0.46, ac: [[5.2], [-5.4, 5.4]], panto: [-3.2, null], roof: 4.17, bellows: [0.8, 0.6]},
  };
  function carriage(o, end) {
    return model((box, {quad, skin, lid, wheel, bar}) => {
      const {L, side: W} = o, axis = p => [p[0], 0, (o.floor + o.roof) / 2];
      // The section, with corners where the windows begin and end: there the body is left open for the glass.
      const half = [...o.half.filter(([, z]) => z < o.band[0]), [W, o.band[0]], [W, o.band[1]], ...o.half.filter(([, z]) => z > o.band[1])], profile = around(half);
      const low = half.findIndex(([, z]) => z === o.band[0]), high = low + 1, n = profile.length;
      const ring = (x, k = 1, rake = 0, top = 9, pick = profile) => pick.map(([y, z]) => [x - Math.max(0, z - o.band[0]) * rake, y * k, Math.min(z, top)]);
      for (const run of [profile.slice(0, low + 1), profile.slice(high, n - high), profile.slice(n - 1 - low)]) skin([ring(-L, 1, 0, 9, run), ring(L, 1, 0, 9, run)], 0, axis);
      const rows = [ring(L)];
      if (end) { for (const [dx, k, rake, top] of o.nose) rows.push(ring(L + dx, k, rake, top)); skin(rows, 0, axis); }
      lid(ring(-L), 0, [-1, 0, 0]);
      const [, , rake] = o.nose.at(-1), tip = o.nose.at(-1)[0];
      if (end) lid(rows.at(-1), 0, [1, 0, 0]); else { skin([ring(L, o.bellows[0]), ring(L + o.bellows[1], o.bellows[0])], 5, axis); lid(ring(L + o.bellows[1], o.bellows[0]), 5, [1, 0, 0]); }
      const reach = end ? L + o.nose[0][0] * 0.6 : L - 0.05;
      for (const s of [-1, 1]) {
        const flush = (x0, x1, z0, z1, part, more = 0) => { const y = s * (W + 0.002 + more); s > 0 ? quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], part, [0, 1, 0]) : quad([x1, y, z0], [x0, y, z0], [x0, y, z1], [x1, y, z1], part, [0, -1, 0]); };
        for (const [z0, z1] of o.stripes) flush(-L + 0.05, reach, z0, z1, 1);
        const doors = o.doors.map(x => (s < 0 && o.doors.length === 1 ? -x : x)).sort((a, b) => a - b), w = o.door[0];
        const edges = [-L + 0.3, ...doors.flatMap(x => [x - w - 0.15, x + w + 0.15]), (end ? L - 0.35 : L - 0.3)];
        // The glass, and round it the dark frame that closes the side: above, below and between the panes.
        const panes = [];
        for (let i = 0; i < edges.length; i += 2) {
          const a = edges[i], b = edges[i + 1]; if (b - a < 0.4) continue;
          const many = Math.max(1, Math.round((b - a) / o.pane)), step = (b - a) / many;
          for (let k = 0; k < many; k++) panes.push([a + k * step + 0.07, a + (k + 1) * step - 0.07]);
        }
        flush(-L, L, o.band[0], o.glass[0], 5); flush(-L, L, o.glass[1], o.band[1], 5);
        let from = -L;
        for (const [a, b] of panes) { flush(from, a, ...o.glass, 5); flush(a, b, ...o.glass, 7, 0.004); from = b; }
        flush(from, L, ...o.glass, 5);
        for (const x of doors) {
          flush(x - w, x + w, o.floor, o.door[1], 3, 0.006);
          for (const k of [-1, 1]) flush(x + k * w / 2 - w * 0.34, x + k * w / 2 + w * 0.34, ...o.doorGlass, 7, 0.01);
          flush(x - 0.015, x + 0.015, o.floor, o.door[1], 5, 0.011);
        }
      }
      // Underneath: machinery, and the bogies with their wheels.
      if (o.skirt > 0.5) box(-L + 1.6, L - 1.6, -W * 0.8, W * 0.8, 0.62, o.floor, 5);
      for (const x of o.bogies) {
        box(x - 1.3, x + 1.3, -0.95, 0.95, Math.max(0.3, o.wheel + 0.08), Math.max(0.5, o.wheel * 1.9), 5);
        for (const dx of [-0.95, 0.95]) for (const s of [-1, 1]) wheel(x + dx, o.wheel, s * o.gauge - 0.07, s * o.gauge + 0.07, o.wheel, 5);
      }
      for (const x of o.ac[end ? 0 : 1]) box(x - 1.6, x + 1.6, -0.76, 0.76, o.roof - 0.04, o.roof + 0.3, 3, 0.18, 0.16);
      const panto = o.panto[end ? 0 : 1];
      if (panto !== null) {
        const top = o.roof + 0.66;
        box(panto - 0.9, panto + 0.9, -0.55, 0.55, o.roof - 0.02, o.roof + 0.08, 5);
        for (const k of [-0.4, 0.4]) { bar([panto - 0.8, k, o.roof + 0.08], [panto + 0.45, k * 0.6, o.roof + 0.38], 0.07, 5); bar([panto + 0.45, k * 0.6, o.roof + 0.38], [panto - 0.35, k * 0.3, top], 0.06, 5); }
        bar([panto - 0.25, -0.88, top], [panto - 0.25, 0.88, top], 0.08, 3);
      }
      // Inside, seen through the glass: the floor, the seats (along the sides in the metro, across in the others),
      // the bars to hold, the lights of the ceiling; and in the head, the driver's desk behind its wall.
      const inW = W - 0.14, fl = o.floor, sorted = (x0, x1, y0, y1, z0, z1, part) => box(Math.min(x0, x1), Math.max(x0, x1), Math.min(y0, y1), Math.max(y0, y1), z0, z1, part);
      box(-L + 0.15, L - 0.15, -inW, inW, fl - 0.03, fl + 0.02, 5);
      box(-L + 0.4, L - 0.4, -0.32, 0.32, o.roof - 0.5, o.roof - 0.44, 4);
      for (const k of [-1, 1]) bar([-L + 0.4, k * 0.62, o.roof - 0.66], [L - 0.4, k * 0.62, o.roof - 0.66], 0.045, 3);
      const spans = [-L + 0.3, ...o.doors.flatMap(x => [x - o.door[0] - 0.2, x + o.door[0] + 0.2]), L - (end ? 1.2 : 0.3)];
      for (let i = 0; i < spans.length; i += 2) for (const k of [-1, 1]) {
        const a = spans[i], b = spans[i + 1]; if (b - a < 0.8) continue;
        if (o.seats === 'long') { sorted(a, b, k * (inW - 0.48), k * inW, fl, fl + 0.46, 1); sorted(a, b, k * (inW - 0.1), k * inW, fl + 0.46, fl + 1.05, 1); }
        else for (let x = a + 0.3; x + 0.6 < b; x += 1.75) for (const face of [0, 1]) { const x0 = x + face * 1.05; sorted(x0, x0 + 0.55, k * 0.32, k * inW, fl + 0.38, fl + 0.48, 1); sorted(face ? x0 + 0.45 : x0, face ? x0 + 0.56 : x0 + 0.1, k * 0.32, k * inW, fl + 0.48, fl + 1.15, 1); }
      }
      for (const x of o.doors) for (const k of [-1, 1]) bar([x + k * 0.55, 0, fl], [x + k * 0.55, 0, o.roof - 0.45], 0.05, 3);
      if (end) { box(L - 0.3, L - 0.18, -inW, inW, fl, o.roof - 0.4, 0); box(L + 0.1, L + tip - 0.55, -0.85, 0.85, fl, fl + 1.0, 5, 0.15, 0); box(L - 0.1, L + 0.35, -0.3, 0.3, fl, fl + 1.15, 1); }
      // Outside: the gutters along the roof, the cables between the boxes, the lights over the doors, the steps.
      for (const k of [-1, 1]) bar([-L + 0.1, k * (W - 0.12), o.roof - 0.25], [L - 0.1, k * (W - 0.12), o.roof - 0.25], 0.05, 3);
      bar([-L + 0.6, 0.25, o.roof + 0.02], [L - 0.6, 0.25, o.roof + 0.02], 0.06, 5);
      for (const x of o.doors) for (const k of [-1, 1]) box(x - 0.12, x + 0.12, k * (W + 0.005) - 0.03, k * (W + 0.005) + 0.03, o.door[1] + 0.04, o.door[1] + 0.12, 6);
      for (const x of o.bogies) for (const dx of [-0.95, 0.95]) for (const k of [-1, 1]) { wheel(x + dx, o.wheel, k * 1.0 - 0.06, k * 1.0 + 0.06, 0.13, 3); box(x + dx - 0.05, x + dx + 0.05, k * 0.93 - 0.08, k * 0.93 + 0.08, o.wheel + 0.1, o.wheel + 0.42, 3); }
      if (end) {
        // The front: its windscreen leaning with it, the sign above, the lights below, the stripe round, the coupler.
        const face = z => L + tip - Math.max(0, z - o.band[0]) * rake + 0.014, [z0, z1, half] = o.screen, k = o.nose.at(-1)[1];
        quad([face(z0), -half, z0], [face(z0), half, z0], [face(z1), half * 0.94, z1], [face(z1), -half * 0.94, z1], 2);
        quad([face(z1 + 0.05), -half * 0.62, z1 + 0.05], [face(z1 + 0.05), half * 0.62, z1 + 0.05], [face(z1 + 0.2), half * 0.6, z1 + 0.2], [face(z1 + 0.2), -half * 0.6, z1 + 0.2], 4);
        bar([face(z0 + 0.1), -half * 0.3, z0 + 0.1], [face(z0 + 0.55) + 0.01, -half * 0.05, z0 + 0.55], 0.035, 5);
        const [l0, l1, ly] = o.lamps;
        for (const y of [-ly, ly]) quad([face(l0), y - 0.22, l0], [face(l0), y + 0.22, l0], [face(l1), y + 0.22, l1], [face(l1), y - 0.22, l1], 4);
        for (const [s0, s1] of o.stripes.slice(0, 1)) quad([face(s0), -W * k, s0], [face(s0), W * k, s0], [face(s1), W * k, s1], [face(s1), -W * k, s1], 1);
        if (o.skirt > 0.5) { box(L + 0.2, L + tip - 0.05, -W * 0.82, W * 0.82, o.skirt - 0.45, o.skirt, 5); box(L + tip - 0.4, L + tip + 0.3, -0.22, 0.22, 0.62, 0.95, 5); }
        else quad([face(0.36), -W * k * 0.95, 0.36], [face(0.36), W * k * 0.95, 0.36], [face(0.6), W * k * 0.95, 0.6], [face(0.6), -W * k * 0.95, 0.6], 5);
      }
    });
  }
  // Someone walking: a sturdy man of about 1.80, short dark hair, longer on top, a goatee and moustache, a dark jacket
  // open over a dark T-shirt, a silver chain, dark trousers. No marks or brands on the clothes. `phase` is the moment
  // of his step (0 to 1): the legs and arms swing, the knee of the one going forward bends, and he rises and falls.
  // Parts here mean: 0 skin, 1 jacket, 2 trousers, 3 chain, 4 shoes, 5 hair and beard, 6 T-shirt (nothing glows).
  // The walker made in Blender (site-mapa-persona.js): shared triangles, then each step's places and normals as whole
  // numbers. With a texture, `part` says where on it: -(1 + u·2048 + v); without one, its colour: 16 + red, green, blue.
  function stepOf(made, i) {
    const unpack = (Kind, text) => new Kind(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer);
    const index = unpack(Uint16Array, made.index), step = unpack(Int16Array, made[`paso${i}`]), spot = made.spot && unpack(Uint16Array, made.spot), color = made.color && unpack(Uint16Array, made.color);
    const out = new Float32Array(index.length * 7);
    // The colour 0, 0, 1 is glass one sees through (7); its triangles go last, so what is behind is drawn first.
    const clear = k => !spot && color[k * 3] === 0 && color[k * 3 + 1] === 0 && color[k * 3 + 2] === 1;
    const order = [];
    for (const glassy of [false, true]) for (let t = 0; t < index.length; t += 3) if (clear(index[t]) === glassy) order.push(t);
    order.forEach((t, n) => {
      for (let v = 0; v < 3; v++) {
        const k = index[t + v], j = n * 3 + v;
        for (let c = 0; c < 3; c++) { out[j * 7 + c] = step[k * 6 + c] / 10000; out[j * 7 + 3 + c] = step[k * 6 + 3 + c] / 32767; }
        out[j * 7 + 6] = spot ? -(1 + spot[k * 2] * 2048 + spot[k * 2 + 1]) : clear(k) ? 7 : 16 + color[k * 3] * 4096 + color[k * 3 + 1] * 64 + color[k * 3 + 2];
      }
    });
    return out;
  }
  function walker(phase) {
    return model((box, {skin, lid, bar, sub, unit, cross}) => {
      const turn = phase * Math.PI * 2, swing = [0.42 * Math.sin(turn), -0.42 * Math.sin(turn)], knee = [0.08 + 0.6 * Math.max(0, Math.cos(turn)), 0.08 + 0.6 * Math.max(0, -Math.cos(turn))];
      const THIGH = 0.45, SHIN = 0.44, ANKLE = 0.08, HIP = 0.95;
      const drop = k => THIGH * Math.cos(swing[k]) + SHIN * Math.cos(swing[k] - knee[k]);
      const lift = ANKLE + Math.max(drop(0), drop(1)) - HIP;
      const P = (x, y, z) => [x, y, z + lift];
      const ring = (c, e1, e2, rx, ry, n = 10) => Array.from({length: n + 1}, (_, i) => { const t = i / n * Math.PI * 2; return c.map((v, k) => v + e1[k] * rx * Math.cos(t) + e2[k] * ry * Math.sin(t)); });
      const near = (a, b) => p => { const u = sub(b, a), t = clamp(((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1] + (p[2] - a[2]) * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1), 0, 1); return a.map((v, k) => v + u[k] * t); };
      // A round limb from a to b, its ends rounded.
      const limb = (a, b, ra, rb, part) => {
        const u = unit(sub(b, a)), side = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], e1 = unit(cross(u, side)), e2 = cross(u, e1);
        const at = (p, k) => p.map((v, i) => v + u[i] * k);
        skin([ring(at(a, -ra * 0.7), e1, e2, ra * 0.45, ra * 0.45), ring(a, e1, e2, ra, ra), ring(b, e1, e2, rb, rb), ring(at(b, rb * 0.7), e1, e2, rb * 0.45, rb * 0.45)], part, near(at(a, -ra), at(b, rb)));
        lid(ring(at(a, -ra * 0.7), e1, e2, ra * 0.45, ra * 0.45), part, u.map(v => -v)); lid(ring(at(b, rb * 0.7), e1, e2, rb * 0.45, rb * 0.45), part, u);
      };
      // A rounded lump: head, ears, hands, beard.
      const lump = (c, rx, ry, rz, part) => {
        const rows = Array.from({length: 9}, (_, i) => { const a = -Math.PI / 2 + i / 8 * Math.PI, z = c[2] + rz * Math.sin(a), k = Math.cos(a); return ring([c[0], c[1], z], [1, 0, 0], [0, 1, 0], rx * k + 1e-4, ry * k + 1e-4, 12); });
        skin(rows, part, () => c);
      };
      // The trunk in the jacket, from the hips to the shoulders, a little belly; the T-shirt and the zip in front.
      const trunk = [[0.92, 0.15, 0.19], [1.08, 0.175, 0.205], [1.24, 0.165, 0.225], [1.38, 0.14, 0.235], [1.46, 0.1, 0.2], [1.5, 0.07, 0.08]];
      skin(trunk.map(([z, rx, ry]) => ring(P(0, 0, z), [1, 0, 0], [0, 1, 0], rx, ry, 14)), 1, p => [0, 0, p[2]]);
      lid(ring(P(0, 0, 0.92), [1, 0, 0], [0, 1, 0], 0.15, 0.19, 14), 1, [0, 0, -1]);
      const front = z => { const row = trunk.findIndex(r => r[0] >= z), [z0, a] = [trunk[row - 1][0], trunk[row - 1][1]], [z1, b] = [trunk[row][0], trunk[row][1]]; return a + (b - a) * (z - z0) / (z1 - z0); };
      for (let z = 0.95; z < 1.44; z += 0.07) { const z1 = Math.min(z + 0.07, 1.44), x0 = front(z) + 0.004, x1 = front(z1) + 0.004; skin([[P(x0, -0.055, z), P(x0, 0.055, z)], [P(x1, -0.055, z1), P(x1, 0.055, z1)]], 6, () => P(0, 0, z)); }
      for (const y of [-0.062, 0.062]) bar(P(front(0.96) + 0.008, y, 0.96), P(front(1.4) + 0.008, y, 1.4), 0.008, 3);
      for (const y of [-1, 1]) bar(P(0.06, y * 0.06, 1.5), P(0.1, y * 0.09, 1.44), 0.035, 1);
      // Neck, head, ears; the face: eyes, brows, nose, moustache and goatee; the hair, short on the sides.
      limb(P(0, 0, 1.47), P(0.01, 0, 1.6), 0.072, 0.068, 0);
      // The head, full and round below, as his.
      const HEAD = [[1.565, 0.01, 0.01], [1.575, 0.055, 0.055], [1.6, 0.097, 0.088], [1.635, 0.113, 0.104], [1.675, 0.118, 0.108], [1.715, 0.116, 0.104], [1.755, 0.1, 0.092], [1.785, 0.068, 0.062], [1.8, 0.01, 0.01]];
      skin(HEAD.map(([z, rx, ry]) => ring(P(0.012, 0, z), [1, 0, 0], [0, 1, 0], rx, ry, 16)), 0, p => P(0.012, 0, 1.68));
      for (const y of [-1, 1]) lump(P(-0.005, y * 0.107, 1.685), 0.018, 0.012, 0.03, 0);
      for (const y of [-1, 1]) { box(0.112, 0.122, y * 0.038 - 0.009, y * 0.038 + 0.009, 1.699 + lift, 1.709 + lift, 5); bar(P(0.118, y * 0.018, 1.727), P(0.11, y * 0.058, 1.729), 0.007, 5); }
      lump(P(0.126, 0, 1.67), 0.017, 0.015, 0.024, 0);
      bar(P(0.124, -0.026, 1.64), P(0.124, 0.026, 1.64), 0.01, 5);
      lump(P(0.1, 0, 1.592), 0.02, 0.03, 0.024, 5);
      for (const y of [-1, 1]) bar(P(0.122, y * 0.027, 1.638), P(0.114, y * 0.02, 1.605), 0.007, 5);
      lump(P(-0.018, 0, 1.752), 0.112, 0.1, 0.09, 5);
      lump(P(0.04, 0, 1.79), 0.075, 0.07, 0.045, 5);
      // The chain round the neck, falling on the T-shirt.
      const link = t => { const fall = ((1 + Math.cos(t)) / 2) ** 2; return P(0.03 + 0.085 * Math.cos(t) + fall * 0.06, 0.078 * Math.sin(t) * (1 + fall * 0.2), 1.5 - fall * 0.13); };
      for (let i = 0; i < 18; i++) bar(link(i / 18 * Math.PI * 2), link((i + 1) / 18 * Math.PI * 2), 0.011, 3);
      // Arms in the sleeves, hands; they swing against the legs.
      for (const [k, y] of [[0, 1], [1, -1]]) {
        const a = -swing[k] * 0.8, elbow = 0.3 + 0.25 * Math.max(0, Math.sin(-a)), shoulder = P(0, y * 0.245, 1.42);
        const e = [shoulder[0] + 0.3 * Math.sin(a), y * 0.27, shoulder[2] - 0.3 * Math.cos(a)], h = [e[0] + 0.26 * Math.sin(a + elbow), y * 0.28, e[2] - 0.26 * Math.cos(a + elbow)];
        limb(shoulder, e, 0.068, 0.06, 1); limb(e, h, 0.058, 0.05, 1);
        lump([h[0] + 0.05 * Math.sin(a + elbow), h[1], h[2] - 0.05 * Math.cos(a + elbow)], 0.035, 0.03, 0.05, 0);
      }
      // Legs in the trousers and the shoes, flat on the ground under the one standing.
      for (const [k, y] of [[0, 0.1], [1, -0.1]]) {
        const hip = P(0, y, HIP), kn = [hip[0] + THIGH * Math.sin(swing[k]), y, hip[2] - THIGH * Math.cos(swing[k])], an = [kn[0] + SHIN * Math.sin(swing[k] - knee[k]), y, kn[2] - SHIN * Math.cos(swing[k] - knee[k])];
        limb(hip, kn, 0.09, 0.07, 2); limb(kn, an, 0.068, 0.058, 2);
        const tilt = Math.max(0, an[2] - ANKLE) * 1.5;
        box(an[0] - 0.06, an[0] + 0.19, y - 0.05, y + 0.05, an[2] - ANKLE - tilt * 0.02, an[2] - 0.005, 4, 0.03, 0.008);
      }
    });
  }
  // Someone on a hired bike, pedalling: a plain city bike (no badge or brand) and the same one who walks, sitting,
  // a little forward, his hands on the bar and his feet on the pedals. Parts: skin, jacket, trousers, frame, tyres
  // and shoes, hair, saddle and grips. `phase` turns the cranks.
  function cyclist(phase, {bike = true, rider = true} = {}) {
    return model((box_, {skin: skin_, lid, bar: bar_, sub, unit, cross}) => {
      // Only the bike, or only the one on it: each piece goes where it is wanted.
      const box = (...a) => { if (bike) box_(...a); }, bar = (a, b, w, part) => { if (bike) bar_(a, b, w, part); }, skin = (rows, part, away) => { if (bike) skin_(rows, part, away); };
      const own = {skin: skin_, bar: bar_, box: box_};
      const ring = (c, e1, e2, rx, ry, n = 10) => Array.from({length: n + 1}, (_, i) => { const t = i / n * Math.PI * 2; return c.map((v, k) => v + e1[k] * rx * Math.cos(t) + e2[k] * ry * Math.sin(t)); });
      const limb = (a, b, ra, rb, part) => {
        const u = unit(sub(b, a)), side = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], e1 = unit(cross(u, side)), e2 = cross(u, e1);
        const at = (q, k) => q.map((v, i) => v + u[i] * k), mid = q => { const t = clamp(((q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1] + (q[2] - a[2]) * u[2]), -ra, Math.hypot(...sub(b, a)) + rb); return a.map((v, k) => v + u[k] * t); };
        skin_([ring(at(a, -ra * 0.7), e1, e2, ra * 0.45, ra * 0.45), ring(a, e1, e2, ra, ra), ring(b, e1, e2, rb, rb), ring(at(b, rb * 0.7), e1, e2, rb * 0.45, rb * 0.45)], part, mid);
        lid(ring(at(a, -ra * 0.7), e1, e2, ra * 0.45, ra * 0.45), part, u.map(v => -v)); lid(ring(at(b, rb * 0.7), e1, e2, rb * 0.45, rb * 0.45), part, u);
      };
      const lump = (c, rx, ry, rz, part) => skin_(Array.from({length: 9}, (_, i) => { const a = -Math.PI / 2 + i / 8 * Math.PI, k = Math.cos(a); return ring([c[0], c[1], c[2] + rz * Math.sin(a)], [1, 0, 0], [0, 1, 0], rx * k + 1e-4, ry * k + 1e-4, 12); }), part, () => c);
      // The wheels: a black tyre round a thin rim, and a few spokes.
      const R = 0.34, AXLE = R + 0.01;
      for (const x of [0.54, -0.54]) {
        const hoop = (r, y) => Array.from({length: 25}, (_, i) => [x + r * Math.cos(i * Math.PI / 12), y, AXLE + r * Math.sin(i * Math.PI / 12)]);
        skin([hoop(R, -0.025), hoop(R, 0.025)], 4, q => [x, q[1], AXLE]); skin([hoop(R - 0.045, -0.025), hoop(R, -0.025)], 4, q => [x, q[1] - 1, AXLE]); skin([hoop(R, 0.025), hoop(R - 0.045, 0.025)], 4, q => [x, q[1] + 1, AXLE]);
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + phase * 2; bar([x, 0, AXLE], [x + (R - 0.05) * Math.cos(a), 0, AXLE + (R - 0.05) * Math.sin(a)], 0.012, 3); }
      }
      // The frame, low in the middle so one steps through; the fork, the bar, the seat post, the basket in front, the mudguards.
      const crank = [0, 0, 0.33], head = [0.44, 0, 0.92], seat = [-0.26, 0, 0.95];
      bar([0.54, 0, AXLE], head, 0.045, 3); bar(head, [0.4, 0, 0.62], 0.05, 3); bar([0.4, 0, 0.62], crank, 0.06, 3);
      bar(crank, [-0.54, 0, AXLE], 0.04, 3); bar([-0.15, 0, 0.82], [-0.54, 0, AXLE], 0.035, 3); bar(crank, [-0.2, 0, 0.82], 0.05, 3); bar([-0.2, 0, 0.82], seat, 0.03, 3);
      bar(head, [0.43, 0, 1.06], 0.035, 3); bar([0.42, -0.24, 1.07], [0.42, 0.24, 1.07], 0.03, 3);
      for (const y of [-1, 1]) bar([0.42, y * 0.24, 1.07], [0.38, y * 0.3, 1.07], 0.04, 6);
      box(0.6, 0.86, -0.17, 0.17, 0.82, 0.98, 3); box(0.62, 0.84, -0.15, 0.15, 0.83, 0.85, 6);
      box(-0.39, -0.14, -0.07, 0.07, 0.95, 1.0, 6, 0.02, 0.01);
      for (const x of [0.54, -0.54]) { const arc = Array.from({length: 9}, (_, i) => { const a = Math.PI * (0.15 + 0.7 * i / 8) ; return [x + (R + 0.05) * Math.cos(a), 0, AXLE + (R + 0.05) * Math.sin(a)]; }); skin([arc.map(q => [q[0], -0.045, q[2]]), arc.map(q => [q[0], 0.045, q[2]])], 3, q => [x, q[1], AXLE]); }
      // The cranks and pedals, half a turn apart.
      const turn = phase * Math.PI * 2, CR = 0.16, pedal = k => [crank[0] + CR * Math.cos(turn + k * Math.PI), (k ? -1 : 1) * 0.14, crank[2] + CR * Math.sin(turn + k * Math.PI)];
      for (const k of [0, 1]) { const q = pedal(k); bar([crank[0], q[1] * 0.6, crank[2]], q, 0.03, 4); box(q[0] - 0.05, q[0] + 0.05, q[1] - 0.05, q[1] + 0.05, q[2] - 0.012, q[2] + 0.012, 4); }
      // The rider, when the one made in Blender has not come (site-mapa-ciclista.js): hips on the saddle, the back leaning to the bar.
      if (!rider) return;
      const {skin: skinR, bar: barR, box: boxR} = own;
      const hip = [-0.17, 0, 1.08], shoulder = [0.12, 0, 1.52], lean = unit(sub(shoulder, hip));
      for (let i = 0; i < 5; i++) { const t = i / 4, c = hip.map((v, k) => v + (shoulder[k] - v) * t), w = [0.16, 0.18, 0.18, 0.16, 0.1][i], d = [0.2, 0.21, 0.23, 0.23, 0.2][i]; if (i) skinR([ring(hip.map((v, k) => v + (shoulder[k] - v) * (i - 1) / 4), [lean[2], 0, -lean[0]], [0, 1, 0], [0.16, 0.18, 0.18, 0.16, 0.1][i - 1], [0.2, 0.21, 0.23, 0.23, 0.2][i - 1], 14), ring(c, [lean[2], 0, -lean[0]], [0, 1, 0], w, d, 14)], 1, q => hip.map((v, k) => v + (shoulder[k] - v) * t)); }
      lid(ring(hip, [lean[2], 0, -lean[0]], [0, 1, 0], 0.16, 0.2, 14), 1, lean.map(v => -v));
      limb(shoulder, [0.2, 0, 1.63], 0.07, 0.065, 0);
      lump([0.24, 0, 1.72], 0.115, 0.105, 0.115, 0); lump([0.215, 0, 1.79], 0.1, 0.095, 0.07, 5);
      for (const y of [-1, 1]) { const sh = [shoulder[0], y * 0.23, shoulder[2] - 0.04], hand = [0.33, y * 0.27, 1.1], el = [0.2, y * 0.27, 1.3]; limb(sh, el, 0.065, 0.058, 1); limb(el, hand, 0.056, 0.048, 1); lump(hand, 0.04, 0.035, 0.04, 0); }
      // Each leg from the hip to its pedal, the knee bent forward and up.
      const THIGH = 0.46, SHIN = 0.46;
      for (const k of [0, 1]) {
        const q = pedal(k), foot = [q[0] - 0.02, q[1] * 0.75, q[2] + 0.06], h = [hip[0], q[1] * 0.75, hip[2]], d = sub(foot, h), L = Math.min(Math.hypot(...d), THIGH + SHIN - 0.01);
        const a = Math.acos(clamp((THIGH ** 2 + L ** 2 - SHIN ** 2) / (2 * THIGH * L), -1, 1)), u = unit(d), perp = unit([-u[2], 0, u[0]]), up = perp[0] > 0 ? perp : perp.map(v => -v);
        const knee = h.map((v, i) => v + u[i] * THIGH * Math.cos(a) + up[i] * THIGH * Math.sin(a));
        limb(h, knee, 0.095, 0.075, 2); limb(knee, foot, 0.07, 0.06, 2);
        boxR(foot[0] - 0.07, foot[0] + 0.17, foot[1] - 0.05, foot[1] + 0.05, foot[2] - 0.05, foot[2] + 0.05, 4, 0.03, 0.008);
      }
    });
  }
  const MODELS = {
    // The one walking: the model made in Blender if it is there (site-mapa-persona.js), or a simple one made here.
    // The bike, and on it the same one who walks, made in Blender (site-mapa-ciclista.js), or a simple one made here.
    ...Object.fromEntries(Array.from({length: 8}, (_, i) => [`bici${i}`, cyclist(i / 8, {rider: false})])),
    // Until the one made in Blender comes (site-mapa-ciclista.js, fetched only for a way by bike), a simple one rides.
    ...Object.fromEntries(Array.from({length: 8}, (_, i) => [`ciclista${i}`, cyclist(i / 8, {bike: false})])),
    ...Object.fromEntries(Array.from({length: 8}, (_, i) => [`persona${i}`, window.bbrPersona ? stepOf(window.bbrPersona, i) : walker(i / 8)])),
    cabeza: carriage(KINDS.metro, true), vagon: carriage(KINDS.metro, false), tranvia: carriage(KINDS.tranvia, true), modulo: carriage(KINDS.tranvia, false), renfe: carriage(KINDS.renfe, true), coche_renfe: carriage(KINDS.renfe, false),
    anden: model(box => { for (const y of [-1, 1]) { box(-6.5, 6.5, y > 0 ? 2.95 : -4.5, y > 0 ? 4.5 : -2.95, 0, 1.5, 3); box(-6.5, 6.5, y > 0 ? 2.95 : -3.35, y > 0 ? 3.35 : -2.95, 1.5, 1.62, 0); } }),
    // A city bus of 12 m, low-floored: the line's colour, a rounded roof, flush glass in a dark band, a raked
    // windscreen, two doors on the kerb side, round wheels in their arches and its machines on the roof.
    bus: model((box, {quad, skin, lid, wheel, bar}) => {
      // The section has corners where the windows begin (1.18) and end (2.76): between them the side is open for the glass.
      const HALF_BUS = [[1.2, 0.3], [1.27, 0.55], [1.27, 1.18], [1.27, 2.76], [1.23, 2.93], [1.08, 3.02], [0.6, 3.07], [0, 3.08]];
      const SHAPE = [...HALF_BUS, ...HALF_BUS.slice(0, -1).reverse().map(([y, z]) => [-y, z])], axis = p => [p[0], 0, 1.7], n = SHAPE.length;
      const ring = (x, k = 1, rake = 0, pick = SHAPE) => pick.map(([y, z]) => [x - Math.max(0, z - 1.0) * rake, y * k, z]);
      skin([ring(-6, 0.97), ring(-5.85)], 1, axis); skin([ring(5.8), ring(6.02, 0.97, 0.06)], 1, axis);
      for (const run of [SHAPE.slice(0, 3), SHAPE.slice(3, n - 3), SHAPE.slice(n - 3)]) skin([ring(-5.85, 1, 0, run), ring(5.8, 1, 0, run)], 1, axis);
      lid(ring(-6, 0.97), 1, [-1, 0, 0]); lid(ring(6.02, 0.97, 0.06), 1, [1, 0, 0]);
      // Inside: the floor, seats in pairs, the grey bars to hold and the light along the ceiling.
      box(-5.8, 5.75, -1.15, 1.15, 0.36, 0.42, 5); box(-5.4, 5.2, -0.3, 0.3, 2.62, 2.68, 4);
      for (const k of [-1, 1]) bar([-5.6, k * 0.62, 2.35], [5.4, k * 0.62, 2.35], 0.04, 3);
      for (const x of [-4.9, -3.9, -2.9, -1.9, 2.0, 3.0]) for (const k of [-1, 1]) { box(x, x + 0.5, Math.min(k * 0.25, k * 1.15), Math.max(k * 0.25, k * 1.15), 0.82, 0.92, 1); box(x - 0.02, x + 0.1, Math.min(k * 0.25, k * 1.15), Math.max(k * 0.25, k * 1.15), 0.92, 1.6, 1); }
      for (const x of [-4.4, -1.4, 1.6, 4.0]) bar([x, 0.4, 0.42], [x, 0.4, 2.6], 0.05, 3);
      box(4.85, 5.6, 0.25, 1.1, 0.42, 1.35, 5); box(5.2, 5.5, 0.35, 0.95, 1.35, 1.55, 3);
      for (const side of [-1, 1]) {
        const flush = (x0, x1, z0, z1, part, more = 0.004) => { const y = side * (1.272 + more); side > 0 ? quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], part, [0, 1, 0]) : quad([x1, y, z0], [x0, y, z0], [x0, y, z1], [x1, y, z1], part, [0, -1, 0]); };
        flush(-5.85, 5.8, 1.18, 1.24, 5, 0); flush(-5.85, 5.8, 2.7, 2.76, 5, 0);
        let from = -5.85;
        for (let x = -5.7; x < 5.4; x += 1.62) { const end = Math.min(x + 1.5, 5.62); flush(from, x, 1.24, 2.7, 5, 0); from = end; flush(x, end, 1.24, 2.7, side < 0 && [[4.0, 5.3], [0.05, 1.35]].some(([a, b]) => end > a && x < b) ? 5 : 7, 0); }
        flush(from, 5.8, 1.24, 2.7, 5, 0);
        for (const x of [-3.4, 3.9]) {
          // The arch over the wheel, dark, as a half circle.
          const arch = Array.from({length: 9}, (_, i) => [x + 0.66 * Math.cos(i * Math.PI / 8), side * 1.276, 0.3 + 0.66 * Math.sin(i * Math.PI / 8)]);
          for (let i = 1; i < arch.length; i++) { const tri = [[x, side * 1.276, 0.3], arch[i - 1], arch[i]]; quad(tri[0], ...(side > 0 ? [tri[1], tri[2]] : [tri[2], tri[1]]), tri[0], 5, [0, side, 0]); }
        }
        flush(-5.85, 5.75, 0.3, 0.42, 5, 0.006);
      }
      for (const x of [4.65, 0.7]) { quad([x + 0.6, -1.284, 0.38], [x - 0.6, -1.284, 0.38], [x - 0.6, -1.284, 2.72], [x + 0.6, -1.284, 2.72], 3, [0, -1, 0]); for (const k of [-1, 1]) quad([x + k * 0.3 + 0.24, -1.29, 0.5], [x + k * 0.3 - 0.24, -1.29, 0.5], [x + k * 0.3 - 0.24, -1.29, 2.62], [x + k * 0.3 + 0.24, -1.29, 2.62], 2, [0, -1, 0]); }
      for (const x of [-3.4, 3.9]) for (const s of [-1, 1]) wheel(x, 0.5, s * 1.18 - 0.14, s * 1.18 + 0.14, 0.5, 5);
      // The front: windscreen leaning back, the sign with the line above, the lights; and the back window.
      const face = z => 6.02 - Math.max(0, z - 1.0) * 0.06 + 0.012;
      quad([face(1.05), -1.16, 1.05], [face(1.05), 1.16, 1.05], [face(2.62), 1.12, 2.62], [face(2.62), -1.12, 2.62], 2);
      quad([face(2.68), -0.95, 2.68], [face(2.68), 0.95, 2.68], [face(2.92), 0.9, 2.92], [face(2.92), -0.9, 2.92], 4);
      for (const y of [-0.95, 0.95]) { quad([6.034, y - 0.22, 0.62], [6.034, y + 0.22, 0.62], [6.034, y + 0.22, 0.86], [6.034, y - 0.22, 0.86], 4, [1, 0, 0]); quad([-6.012, y + 0.2, 0.7], [-6.012, y - 0.2, 0.7], [-6.012, y - 0.2, 1.15], [-6.012, y + 0.2, 1.15], 6, [-1, 0, 0]); }
      quad([-6.012, 1.0, 1.9], [-6.012, -1.0, 1.9], [-6.012, -1.0, 2.7], [-6.012, 1.0, 2.7], 2, [-1, 0, 0]);
      box(-3.4, 0.8, -0.88, 0.88, 3.04, 3.38, 0, 0.2, 0.18); box(-5.6, -4.0, -0.95, 0.95, 3.02, 3.3, 0, 0.15, 0.15);
      // Bumpers, the wipers, and the two mirrors on their arms, hanging in front of the windscreen as on city buses.
      box(5.96, 6.16, -1.22, 1.22, 0.28, 0.56, 5); box(-6.14, -5.96, -1.22, 1.22, 0.28, 0.6, 5);
      for (const y of [-0.55, 0.45]) bar([face(1.12) + 0.01, y, 1.12], [face(1.72) + 0.02, y - 0.35, 1.72], 0.04, 5);
      for (const s of [-1, 1]) { bar([5.75, s * 1.25, 2.72], [6.32, s * 1.42, 2.62], 0.06, 5); bar([6.32, s * 1.42, 2.62], [6.34, s * 1.42, 2.1], 0.05, 5); box(6.24, 6.42, s * 1.42 - 0.13, s * 1.42 + 0.13, 1.72, 2.16, 5); }
      // The grille of the engine at the back, and a sign with the line on the kerb side.
      for (let z = 0.75; z < 1.7; z += 0.18) quad([-6.016, 0.9, z], [-6.016, -0.9, z], [-6.016, -0.9, z + 0.08], [-6.016, 0.9, z + 0.08], 5, [-1, 0, 0]);
      quad([3.6, -1.295, 2.42], [2.0, -1.295, 2.42], [2.0, -1.295, 2.68], [3.6, -1.295, 2.68], 4, [0, -1, 0]);
    }),
    // A low, wide sports SUV in the spirit of a super-SUV (no badge or brand). Real metres: 5.1 long, 2.02 wide,
    // 1.64 high; front axle at +1.52, rear at -1.5. The body is lofted through rounded sections along its length,
    // the glasshouse over it falls in a coupé line to the tailgate; big wheels with five-spoke rims under black arches.
    // The car made in Blender (artwork/map/coche/fuente/coche.py) when it has loaded; this one drawn here otherwise.
    coche: window.bbrCoche ? stepOf(window.bbrCoche, 0) : model((box, {skin, lid, bar, quad}) => {
      const round = (v, n) => Math.sign(v) * Math.abs(v) ** (2 / n);
      // A closed rounded section at x: from its belly up its right side, over the top and down the left.
      const section = (x, low, top, wide, n, k = 14) => {
        const mid = (low + top) / 2, half = (top - low) / 2, side = [];
        for (let j = 0; j <= k; j++) { const a = -Math.PI / 2 + Math.PI * j / k; side.push([wide * round(Math.cos(a), n), mid + half * round(Math.sin(a), n)]); }
        return [...side.map(([y, z]) => [x, y, z]), ...side.slice(0, -1).reverse().map(([y, z]) => [x, -y, z])];
      };
      // Along the car: where, belly, top of the body (bonnet, waist, tail), half its width, how square the section is.
      const BODY = [
        [2.55, 0.36, 0.62, 0.78, 2.6], [2.52, 0.31, 0.7, 0.9, 3], [2.44, 0.27, 0.77, 0.96, 3.4], [2.28, 0.24, 0.83, 0.99, 3.8],
        [2.0, 0.22, 0.88, 1.0, 4], [1.6, 0.21, 0.93, 1.01, 4], [1.15, 0.21, 0.98, 1.0, 4.2], [0.6, 0.21, 1.0, 0.99, 4.4],
        [0, 0.21, 1.0, 0.99, 4.4], [-0.6, 0.21, 1.0, 1.0, 4.4], [-1.15, 0.22, 1.01, 1.02, 4.2], [-1.65, 0.23, 1.01, 1.02, 4],
        [-2.05, 0.25, 1.0, 1.0, 3.8], [-2.32, 0.28, 0.98, 0.97, 3.4], [-2.47, 0.32, 0.94, 0.92, 3], [-2.55, 0.38, 0.86, 0.82, 2.6],
      ];
      const rows = BODY.map(([x, low, top, wide, n]) => section(x, low, top, wide, n));
      skin(rows, 1, p => [p[0], 0, 0.6]);
      lid(rows[0], 1, [1, 0, 0]); lid(rows.at(-1), 1, [-1, 0, 0]);
      // The glasshouse: dark glass all round, from the foot of the windscreen to the tailgate.
      const GLASS_ = [[1.18, 0.99, 1.0, 0.9, 0.8], [0.9, 0.995, 1.28, 0.89, 0.76], [0.55, 1.0, 1.5, 0.88, 0.72], [0.2, 1.0, 1.61, 0.88, 0.7],
        [-0.3, 1.0, 1.64, 0.88, 0.7], [-0.9, 1.0, 1.62, 0.89, 0.7], [-1.4, 1.01, 1.53, 0.9, 0.7], [-1.85, 1.01, 1.37, 0.9, 0.72],
        [-2.2, 1.0, 1.15, 0.89, 0.76], [-2.38, 0.98, 1.0, 0.88, 0.8]];
      const pane = ([x, low, top, wl, wt], from = 0, to = 1, lift = 0, k = 12) => {
        const out = [];
        for (let j = Math.round(from * k); j <= Math.round(to * k); j++) { const a = Math.PI * j / k, c = Math.cos(a), h = Math.abs(Math.sin(a)); out.push([x, (wl + (wt - wl) * h) * round(c, 3.2), low + (top - low) * round(Math.sin(a), 3.2) + lift]); }
        return out;
      };
      skin(GLASS_.map(g => pane(g)), 2, p => [p[0], 0, 0.95]);
      // The roof in the colour of the car over the middle, and a bright line under the side windows.
      skin(GLASS_.slice(2, 8).map(g => pane(g, 0.27, 0.73, 0.012)), 1, p => [p[0], 0, 0.95]);
      for (const sd of [-1, 1]) {
        bar([0.95, sd * 0.905, 1.005], [-2.3, sd * 0.895, 1.005], 0.022, 3);
      }
      // Wheels: tyre, five-spoke rim and hub; black arches over them with a little flare.
      const ringAt = (x, z, y, r, k = 24) => Array.from({length: k + 1}, (_, i) => [x + r * Math.cos(i * 2 * Math.PI / k), y, z + r * Math.sin(i * 2 * Math.PI / k)]);
      for (const x of [1.52, -1.5]) for (const sd of [-1, 1]) {
        const out = sd * 1.0, inn = sd * 0.72, r = 0.37, z = 0.37;
        skin([ringAt(x, z, inn, r), ringAt(x, z, out - sd * 0.02, r), ringAt(x, z, out, r - 0.04)], 5, p => [x, p[1], z]);
        lid(ringAt(x, z, inn, r), 5, [0, -sd, 0]);
        lid(ringAt(x, z, out + sd * 0.004, 0.27), 3, [0, sd, 0]);
        for (let i = 0; i < 5; i++) { const a = i * 2 * Math.PI / 5 + 0.3, b = a + Math.PI / 5; quad([x + 0.07 * Math.cos(b), out + sd * 0.008, z + 0.07 * Math.sin(b)], [x + 0.25 * Math.cos(b - 0.22), out + sd * 0.008, z + 0.25 * Math.sin(b - 0.22)], [x + 0.25 * Math.cos(b + 0.22), out + sd * 0.008, z + 0.25 * Math.sin(b + 0.22)], [x + 0.07 * Math.cos(b), out + sd * 0.008, z + 0.07 * Math.sin(b)], 5, [0, sd, 0]); }
        lid(ringAt(x, z, out + sd * 0.012, 0.06, 10), 5, [0, sd, 0]);
        const arch = (y, r2) => Array.from({length: 13}, (_, i) => { const a = Math.PI * i / 12; return [x + r2 * Math.cos(a), y, z + r2 * Math.sin(a)]; });
        skin([arch(sd * 0.86, 0.47), arch(sd * 1.035, 0.47), arch(sd * 1.035, 0.53), arch(sd * 1.0, 0.56)], 5, () => [x, sd * 0.3, z]);
      }
      // Black sills between the wheels and the lower bumpers with their intakes and the diffuser.
      for (const sd of [-1, 1]) bar([0.98, sd * 1.0, 0.3], [-0.96, sd * 1.0, 0.3], 0.11, 5);
      box(2.25, 2.56, -0.86, 0.86, 0.26, 0.4, 5); box(-2.58, -2.2, -0.84, 0.84, 0.3, 0.46, 5);
      quad([2.56, 0.56, 0.36], [2.56, -0.56, 0.36], [2.535, -0.46, 0.56], [2.535, 0.46, 0.56], 5, [1, 0, 0]);
      for (const sd of [-1, 1]) {
        quad([2.47, sd * 0.92, 0.33], [2.53, sd * 0.64, 0.33], [2.51, sd * 0.66, 0.56], [2.44, sd * 0.88, 0.52], 5, [1, 0, 0]);
        // Door seams, a mirror on its arm.
        for (const x of [0.32, -0.88]) bar([x, sd * 1.012, 0.34], [x - 0.05, sd * 1.008, 0.97], 0.014, 5);
        box(0.86, 1.06, sd > 0 ? 0.98 : -1.13, sd > 0 ? 1.13 : -0.98, 1.06, 1.18, 1);
        bar([0.98, sd * 0.88, 1.06], [0.98, sd * 1.0, 1.1], 0.04, 5);
        // Thin Y headlights on the corners of the bonnet, and the tail lights with the strip between them.
        bar([2.49, sd * 0.42, 0.66], [2.3, sd * 0.88, 0.8], 0.045, 4);
        bar([2.39, sd * 0.66, 0.73], [2.44, sd * 0.84, 0.62], 0.04, 4);
        bar([-2.5, sd * 0.5, 0.9], [-2.36, sd * 0.9, 0.93], 0.05, 6);
        bar([-2.44, sd * 0.72, 0.915], [-2.46, sd * 0.86, 0.8], 0.04, 6);
      }
      bar([-2.535, -0.5, 0.9], [-2.535, 0.5, 0.9], 0.025, 6);
      // Four tailpipes.
      for (const y of [-0.62, -0.46, 0.46, 0.62]) bar([-2.5, y, 0.4], [-2.62, y, 0.4], 0.085, 3);
    }),
  };
  const LONG = {metro: 18.6, ligero: 9.8, tren: 20.4, bus: 12.2, coche: 5.1, pie: 0.6, bici: 1.9}, CARS = {metro: 5, ligero: 3, tren: 4, bus: 1, coche: 1, pie: 1, bici: 1};
  // The car's own colours: white, yellow paint, dark tinted glass, silver rims, headlights, black trim, red lights.
  const SUV = [0.95, 0.96, 0.98, 0.96, 0.7, 0.05, 0.1, 0.11, 0.14, 0.72, 0.74, 0.78, 1, 0.97, 0.86, 0.06, 0.06, 0.07, 0.9, 0.12, 0.12];
  // The colours of the one walking: skin, jacket, trousers, chain, shoes, hair, T-shirt.
  // The one on the bike: skin, jacket, trousers, a light grey frame, black tyres and shoes, hair, dark saddle and grips.
  const BIKER = [0.86, 0.66, 0.55, 0.13, 0.13, 0.14, 0.08, 0.08, 0.09, 0.84, 0.86, 0.88, 0.07, 0.07, 0.08, 0.11, 0.075, 0.055, 0.1, 0.11, 0.13];
  const WALKER = [0.86, 0.66, 0.55, 0.13, 0.13, 0.14, 0.08, 0.08, 0.09, 0.86, 0.87, 0.9, 0.2, 0.2, 0.22, 0.11, 0.075, 0.055, 0.1, 0.11, 0.16];
  const TOY = [1, 1.75, 1.4], REAL = [1, 1, 1], NAMES = {metro: ['cabeza', 'vagon'], ligero: ['tranvia', 'modulo'], tren: ['renfe', 'coche_renfe']};
  // The track of the tram and the train in the film, on the street: ballast, sleepers and the two rails, in metres.
  const BED = [[[-1, 0.03], [1, 0.03], plain([0.42, 0.4, 0.38]), plain([0.42, 0.4, 0.38])], ...[-0.45, 0.45].map(x => [[x - 0.03, 0.16], [x + 0.03, 0.16], plain([0.86, 0.88, 0.94]), plain([0.86, 0.88, 0.94])])];
  const TIES = [[[-0.7, 0.09], [0.7, 0.09], plain([0.62, 0.6, 0.57]), plain([0.62, 0.6, 0.57])]];
  const RAILS = new Set(['ligero', 'tren']);

  function layer({moment, light, calm}) {
    const shade = LIGHT[moment];
    let map, programs = null, shapes = {}, rider = false, riding = false, picture = null, net = null, way = null, origin = null, born = 0, touched = 0, even = 0, last = 0;
    const perMetre = () => 1 / (CIRCLE * Math.cos(origin[1] * rad));
    // Places in metres from the first point: whole-world numbers are too long for a graphics card.
    const local = p => { const [x, y] = world(p), [a, b] = world(origin), k = perMetre(); return [(x - a) / k, (b - y) / k]; };
    // And back: from metres to a longitude and latitude.
    const lngLat = ([mx, my]) => { const [a, b] = world(origin), k = perMetre(), x = a + mx * k, y = b - my * k; return [x * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / rad]; };
    const measured = points => { const at = points.map(local).filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.5), along = [0]; for (let i = 1; i < at.length; i++) along.push(along[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1])); return {at, along, long: along.at(-1)}; };
    function rounded({at}, radius = 7) {
      const out = [at[0]];
      for (let i = 1; i < at.length - 1; i++) {
        const [p, q, r] = [at[i - 1], at[i], at[i + 1]], a = Math.hypot(q[0] - p[0], q[1] - p[1]), b = Math.hypot(r[0] - q[0], r[1] - q[1]), k = Math.min(radius, a * 0.45, b * 0.45);
        const from = [q[0] - (q[0] - p[0]) / a * k, q[1] - (q[1] - p[1]) / a * k], to = [q[0] + (r[0] - q[0]) / b * k, q[1] + (r[1] - q[1]) / b * k];
        for (let j = 0; j <= 6; j++) { const t = j / 6, u = 1 - t; out.push([u * u * from[0] + 2 * u * t * q[0] + t * t * to[0], u * u * from[1] + 2 * u * t * q[1] + t * t * to[1]]); }
      }
      if (at.length > 1) out.push(at.at(-1));
      const along = [0]; for (let i = 1; i < out.length; i++) along.push(along[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
      return {at: out, along, long: along.at(-1)};
    }
    // How someone or a car goes along a way: they pull away and stop gently, and slow down in the bends, the
    // tighter the bend the slower, braking before it and speeding up after. Speeds are a share of the top one:
    // `grip`, how hard it can take a bend (per metre); `pull`, how fast it gets going (per metre).
    // Gives the share of the way covered at each share of the time.
    function driven(path, {grip, pull}) {
      const step = Math.max(1, path.long / 3000), n = Math.max(2, Math.ceil(path.long / step)), ds = path.long / n, v = new Float64Array(n + 1);
      const look = d => { const a = spot(path, clamp(d - 3, 0, path.long)), b = spot(path, clamp(d + 3, 0, path.long)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
      let before = look(0);
      for (let i = 0; i <= n; i++) {
        const now = look(i * ds); let bend = Math.abs(now - before); if (bend > Math.PI) bend = 2 * Math.PI - bend; before = now;
        v[i] = Math.min(1, Math.sqrt(grip / Math.max(bend / ds, 1e-6)));
      }
      v[0] = v[n] = 0.02;
      for (let i = 1; i <= n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * pull * ds));
      for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * pull * ds));
      const time = new Float64Array(n + 1);
      for (let i = 1; i <= n; i++) time[i] = time[i - 1] + 2 * ds / (Math.max(v[i - 1], 0.04) + Math.max(v[i], 0.04));
      return u => { const t = u * time[n]; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (time[m] > t) b = m; else a = m; } return (a + clamp((t - time[a]) / (time[b] - time[a] || 1), 0, 1)) / n; };
    }
    const spot = ({at, along}, d) => { let a = 0, b = along.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (along[m] > d) b = m; else a = m; } const t = clamp((d - along[a]) / (along[b] - along[a] || 1), 0, 1); return [at[a][0] + (at[b][0] - at[a][0]) * t, at[a][1] + (at[b][1] - at[a][1]) * t]; };
    function compile(gl, vertex, ink, names) {
      const program = gl.createProgram();
      for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, ink]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s); }
      gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      return {program, at: Object.fromEntries(names.map(n => [n, gl.getUniformLocation(program, `u_${n}`)]))};
    }
    function shape(gl, {points, faces}, sizes) {
      const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING), array = gl.createVertexArray(), buffers = [gl.createBuffer()], stride = sizes.reduce((a, b) => a + b) * 4;
      gl.bindVertexArray(array); gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      let offset = 0; sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, offset); offset += n * 4; });
      if (faces) { buffers.push(gl.createBuffer()); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW); }
      gl.bindVertexArray(before);
      return {array, buffers, count: faces ? faces.length : points.length * 4 / stride};
    }
    const drop = (gl, s) => { if (s) { gl.deleteVertexArray(s.array); for (const b of s.buffers) gl.deleteBuffer(b); } };
    const RIDE = [2, 2, 2, 1, 3];

    // Where a vehicle is on its way after `t` seconds: it leaves each stop, gathers speed and stops at the next.
    // In the film a long stretch without stops (the car) takes its time, so that the camera can go with it.
    // `ride`: how a stretch is covered over its time, from 0 to 1 (by default it eases in and out).
    function timed(stops, film = false, ride = ease) {
      const marks = []; let t = 0;
      for (let i = 1; i < stops.length; i++) { const long = stops[i] - stops[i - 1], run = Math.max(clamp(0.5 + Math.sqrt(Math.max(0, long)) / 26, 0.7, 4), film ? long / 300 : 0); marks.push([t, run, stops[i - 1], long]); t += run + 0.35; }
      return {total: t, at: s => { const m = marks.findLast(x => s >= x[0]) || marks[0]; return m[2] + m[3] * ride(clamp((s - m[0]) / m[1], 0, 1)); }};
    }

    const self = {
      id: 'viaje', type: 'custom', renderingMode: '3d',
      onAdd(target, gl) {
        map = target;
        try {
          programs = {tube: compile(gl, TUBE, TUBE_INK, ['matrix', 'light', 'size', 'shade', 'tint', 'alpha', 'reach', 'cut', 'rib']), body: compile(gl, BODY, BODY_INK, ['matrix', 'place', 'turn', 'shade', 'light', 'paint', 'alpha', 'stretch', 'lit', 'picture'])};
          for (const [name, points] of Object.entries(MODELS)) shapes[name] = shape(gl, {points}, [3, 3, 1]);
        } catch { programs = null; }
        // The walker's painted picture; until it arrives (or if it never does) he is drawn in plain white.
        if (window.bbrPersona?.spot) {
          const image = new Image();
          image.onload = () => {
            const unit = gl.getParameter(gl.ACTIVE_TEXTURE), flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL), alpha = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
            gl.activeTexture(gl.TEXTURE0); const was = gl.getParameter(gl.TEXTURE_BINDING_2D);
            const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, alpha);
            gl.bindTexture(gl.TEXTURE_2D, was); gl.activeTexture(unit);
            picture = t; map.triggerRepaint();
          };
          image.src = 'persona.png?v=2';
        }
        const wake = () => { touched = performance.now(); map.triggerRepaint(); };
        for (const name of ['move', 'click', 'touchstart']) map.on(name, () => { if (way) wake(); });
        document.addEventListener('visibilitychange', () => { if (way && !document.hidden) wake(); }); addEventListener('focus', () => { if (way) wake(); });
      },
      /* `rides`: [{puntos, paradas, linea: {m, c}, desde}], in the order of the trip; `lines`: the metro network to show around, or none. */
      show({rides, lines = []}) {
        if (!programs || !rides.length) return;
        const gl = map.painter.context.gl; self.hide();
        // The one on the bike, made in Blender, is fetched the first time a way goes by bike: 400 KB nobody else needs.
        if (!rider && !riding && rides.some(r => r.linea.m === 'bici')) {
          riding = true;
          const tag = document.createElement('script'); tag.src = 'site-mapa-ciclista.js?v=1';
          tag.onload = () => { try { for (let i = 0; i < 8; i++) shapes[`ciclista${i}`] = shape(map.painter.context.gl, {points: stepOf(window.bbrCiclista, i)}, [3, 3, 1]); rider = true; map.triggerRepaint(); } catch { /* the simple one stays */ } };
          tag.onerror = () => { riding = false; };
          document.head.append(tag);
        }
        origin = rides[0].puntos[0];
        let before = 0;
        const parts = rides.map(r => {
          // A car turns: its way takes the corners in a curve, a few metres round, instead of on the spot.
          // Someone walking rounds the corners too, closer in.
          const way_ = r.linea.m, path = way_ === 'coche' ? rounded(measured(r.puntos), 9) : way_ === 'bici' ? rounded(measured(r.puntos), 5) : way_ === 'pie' ? rounded(measured(r.puntos), 2.5) : measured(r.puntos), stops = []; let after = 0;
          const going = way_ === 'coche' ? driven(path, {grip: 0.016, pull: 0.012}) : way_ === 'bici' ? driven(path, {grip: 0.08, pull: 0.08}) : way_ === 'pie' ? driven(path, {grip: 0.35, pull: 0.4}) : ease;
          // Where each stop falls along the way, going forwards.
          for (const [n, p] of (r.paradas || [r.puntos[0], r.puntos.at(-1)]).entries()) {
            const at = local(p); let best = [Infinity, after];
            for (let i = 1; i < path.at.length; i++) {
              if (path.along[i] < after) continue;
              const [ax, ay] = path.at[i - 1], dx = path.at[i][0] - ax, dy = path.at[i][1] - ay, long = path.along[i] - path.along[i - 1], t = clamp(((at[0] - ax) * dx + (at[1] - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = path.along[i - 1] + long * t, far = Math.hypot(ax + dx * t - at[0], ay + dy * t - at[1]);
              if (d >= after && far < best[0] - 12) best = [far, d];
            }
            after = n ? best[1] : 0; stops.push(after);
          }
          stops[stops.length - 1] = path.long;
          const out = {...r, path, stops, before, clock: timed(stops, false, going), film: timed(stops, true, going), secs: way_ === 'pie' ? clamp(6 + path.long / 100, 9, 16) : way_ === 'bici' ? clamp(9 + path.long / 250, 13, 22) : way_ === 'coche' ? clamp(9 + path.long / 300, 14, 24) : way_ === 'bus' ? clamp(9 + 1.2 * (stops.length - 1), 12, 22) : clamp(7 + 0.9 * (stops.length - 1), 9.5, 17)}; before += path.long; return out;
        });
        const drawn = (under, section, which = () => true) => { const some = parts.filter(p => (p.linea.m === 'metro') === under && which(p.linea.m)); return some.length ? shape(gl, tubes(some.map(p => ({at: p.path.at, along: p.path.along.map(d => d + p.before), color: seenOn(p.linea.c)})), section), RIDE) : null; };
        way = {parts, long: before, run: 0, tube: drawn(false, undefined, m => m !== 'pie'), trench: drawn(true, TRENCH), mouth: drawn(true, MOUTH), rim: drawn(true, RIM), road: drawn(false, ROUNDED, m => !RAILS.has(m)), bed: drawn(false, BED, m => RAILS.has(m)), ties: drawn(false, TIES, m => RAILS.has(m)), tunnel: drawn(true, TUNNEL), sleepers: drawn(true, SLEEPERS), rings: drawn(true, RINGS), lamps: drawn(true, LAMPS), signals: drawn(true, SIGNALS), boxes: drawn(true, BOXES)};
        if (lines.length) net = shape(gl, tubes(lines.map(l => { const path = measured(l.puntos); return {at: path.at, along: path.along.map(() => 0), color: seenOn(l.linea.c)}; })), RIDE);
        born = touched = performance.now(); map.triggerRepaint();
      },
      /* The film: the vehicles at their real size and a steady pace, from the first stretch to the last. While it
         runs, `focus` says each frame where the one on its way is, which way it goes and which stretch it is. */
      cine(on) { if (!way) return; way.cine = Boolean(on); way.run = 0; self.focus = null; touched = performance.now(); map.triggerRepaint(); },
      focus: null, pace: 1,
      hide() { if (!programs) return; self.focus = null; const gl = map.painter.context.gl; drop(gl, net); for (const name of ['tube', 'road', 'bed', 'ties', 'trench', 'mouth', 'rim', 'tunnel', 'sleepers', 'rings', 'lamps', 'signals', 'boxes']) drop(gl, way?.[name]); net = way = null; map.triggerRepaint(); },
      onRemove(_, gl) { self.hide(); for (const s of Object.values(shapes)) drop(gl, s); if (picture) gl.deleteTexture(picture); picture = null; },
      render(gl, {defaultProjectionData}) {
        if (!programs || !way) return;
        const m = defaultProjectionData.mainMatrix, k = perMetre(), [ox, oy] = world(origin), matrix = new Float32Array(16), still = calm();
        for (let i = 0; i < 4; i++) { matrix[i] = m[i] * k; matrix[4 + i] = -m[4 + i] * k; matrix[8 + i] = m[8 + i] * k; matrix[12 + i] = m[i] * ox + m[4 + i] * oy + m[12 + i]; }
        const age = still ? 1e6 : performance.now() - born, px = CIRCLE * Math.cos(origin[1] * rad) / (512 * 2 ** map.getZoom());
        const GROW = 2200, grown = ease(clamp((age - 350) / GROW, 0, 1)), reach = grown >= 1 ? 1e9 : grown * way.long, arrived = clamp(age / 700, 0, 1);
        const {tube, body} = programs;
        gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const draw = (s, half, high, base, alpha, limit, tint = [0, 0, 0, 0], rib = [0, 0]) => {
          gl.uniform3f(tube.at.size, half, high, base); gl.uniform2fv(tube.at.rib, rib); gl.uniform1f(tube.at.alpha, alpha); gl.uniform1f(tube.at.reach, limit); gl.uniform4f(tube.at.tint, ...tint);
          gl.bindVertexArray(s.array); gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_INT, 0);
        };
        // In the film the way is a flat ribbon on the street, so that the bus or the tram is seen on it.
        const look = [Math.sin(map.getBearing() * rad), Math.cos(map.getBearing() * rad)];
        const flat = way.cine && !still, wide = flat ? 1.5 : Math.max(5, 5.2 * px), thin = Math.max(2.4, 2 * px);
        // The trench is as big as the train in it.
        // In the film it is shallower, so that the camera, lower, still sees the train at the bottom.
        const train = Math.max(1.15, 66 * px / LONG.metro), half = 4.7 * train, deep = (way.cine ? 4.6 : 8) * train;
        // The vehicles, each where it is now: the first leaves when its stretch is drawn.
        const film = way.cine && !still, cars = [], now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        // In the film the camera follows a frame behind: an even step each frame keeps what it follows still in the
        // picture, where the real time between frames would make it judder.
        even = even ? even + (dt - even) * 0.05 : dt;
        const beat = (film ? even : dt) * (film ? self.pace : clamp(px / 4, 0.09, 1)); // and slower
        if (film) touched = now;
        for (const part of way.parts) if (part.linea.m === 'metro') for (const d of part.stops) {
          // From afar the platforms would run into each other.
          if (part.before + d > reach || part.path.long / (part.stops.length - 1) < 30 * train) continue;
          const a = spot(part.path, clamp(d - 4 * train, 0, part.path.long)), b = spot(part.path, clamp(d + 4 * train, 0, part.path.long)), far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          cars.push({name: 'anden', stretch: REAL, at: spot(part.path, clamp(d, 5 * train, Math.max(5 * train, part.path.long - 5 * train))), turn: [(b[0] - a[0]) / far, (b[1] - a[1]) / far], size: train, under: true, base: -deep, color: [1, 1, 1]});
        }
        // The whole trip in order, as it is done: the first line's train runs its stretch, and when it gets there the next
        // one leaves (another line, a bus…). After the last, a short rest and from the start again. It begins once the way is drawn.
        // In the film each stretch lasts a few seconds of its own, whatever its length: a trip is a short film.
        const drawn = film || age >= GROW + 350, whole = film ? way.parts.reduce((sum, p) => sum + p.secs + 0.3, 0) + 0.2 : way.parts.reduce((sum, p) => sum + p.clock.total + 1.6, 0) + 0.8;
        if (!still && drawn) way.run += beat;
        const sinceStart = way.run % whole;
        let begin = 0;
        if (film && way.run >= whole - 0.2) self.focus = {...self.focus, done: true};
        for (const [index, part] of way.parts.entries()) {
          const {path, linea} = part, clock = film ? part.film : part.clock, mode = linea.m, size = film ? 1 : mode === 'pie' || mode === 'bici' ? Math.max(1, 46 * px / 1.8) : Math.max(mode === 'coche' ? 1 : 1.15, (mode === 'coche' ? 30 : mode === 'bus' ? 72 : 66) * px / LONG[mode]), many = CARS[mode], long = LONG[mode] * size;
          const cycle = film ? part.secs + 0.3 : clock.total + 1.6, spent = sinceStart - begin, life = film ? spent * clock.total / part.secs : spent; begin += cycle;
          if (!still && (!drawn || spent < 0 || spent >= cycle)) continue;
          {
            const lead = still ? path.long * 0.5 : clock.at(life), seen = still ? 1 : film ? Math.min(clamp(spent / 0.2, 0, 1), clamp((cycle - spent) / 0.2, 0, 1)) : Math.min(clamp(life / 0.5, 0, 1), clamp((clock.total + 0.9 - life) / 0.6, 0, 1));
            if (film) {
              // The camera looks at the middle of the train, a little behind its head. `speed`: metres per second of film.
              const mid = clamp(lead - long * Math.min(many, 2.2) * 0.5, 0, path.long), a = spot(path, clamp(mid - 12, 0, path.long)), b = spot(path, clamp(mid + 12, 0, path.long));
              const lane = q => { if (mode !== 'coche') return q; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] + (b[1] - a[1]) / d * 1.3, q[1] - (b[0] - a[0]) / d * 1.3]; };
              self.focus = {at: lngLat(lane(spot(path, mid))), head: lngLat(lane(spot(path, clamp(lead - 0.5, 0, path.long)))), length: long * many, heading: (Math.atan2(b[0] - a[0], b[1] - a[1]) / rad + 360) % 360, part: index, mode, small: mode === 'pie' ? 1.4 : mode === 'bici' ? 1.1 : 0, among: way.parts.some(q => q.linea.m !== 'pie'), under: mode === 'metro', moving: life < clock.total, done: false, speed: path.long / part.secs};
            }
            if (seen <= 0) continue;
            for (let i = 0; i < many; i++) {
              // The head goes with its nose at the stop; the rest follow the bends behind it.
              const d = lead - i * long - long / 2;
              if (d < 0 && i) continue;
              // Someone walking or a car looks a little ahead to turn, so that a corner is turned, not snapped.
              const ahead = Math.max(long * 0.3, mode === 'pie' ? 1.2 * size : mode === 'bici' ? 1.3 * size : mode === 'coche' ? 1.6 * size : 0);
              const here = clamp(d, 0, path.long), a = spot(path, clamp(here - ahead, 0, path.long)), b = spot(path, clamp(here + ahead, 0, path.long)), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
              const last = i === many - 1 && many > 1, turn = [(b[0] - a[0]) / far, (b[1] - a[1]) / far];
              // In the film the car keeps to its lane, on the right of the way, rather than astride its middle.
              if (film && mode === 'coche') { c[0] += turn[1] * 1.3; c[1] -= turn[0] * 1.3; }
              cars.push({stretch: REAL, paint: mode === 'pie' ? WALKER : mode === 'bici' ? BIKER : mode === 'coche' ? SUV : null, name: mode === 'pie' ? `persona${Math.floor(here / (1.5 * size) * 8) % 8}` : mode === 'bici' ? `bici${Math.floor(here / (2.2 * size) * 8) % 8}` : mode === 'bus' || mode === 'coche' ? mode : (NAMES[mode] || NAMES.metro)[i && !last ? 1 : 0], at: c, turn: last ? [-turn[0], -turn[1]] : turn, size: size * ease(seen), under: mode === 'metro', base: mode === 'metro' ? size * 0.25 - deep : mode === 'pie' || mode === 'bici' ? 0.05 : mode === 'bus' || mode === 'coche' ? (film ? 0.2 : 0.4) : film ? 0.17 : wide * 0.62, color: mode === 'coche' ? [0.96, 0.7, 0.05] : rgb(linea.c).map(v => v / 255)});
              // On the bike sits the same one who walks, in the same step of the pedals.
              if (mode === 'bici') cars.push({...cars.at(-1), name: cars.at(-1).name.replace('bici', 'ciclista'), paint: rider ? WALKER : BIKER});
            }
          }
        }
        const vehicles = (alpha, under) => {
          gl.useProgram(body.program); gl.uniformMatrix4fv(body.at.matrix, false, matrix); gl.uniform3fv(body.at.light, light); gl.uniform2fv(body.at.shade, shade); gl.uniform1f(body.at.alpha, alpha);
          // The walker's picture on the first texture unit, put back as the map had it afterwards.
          const painted = picture && cars.some(c => c.paint && c.under === under), unit = painted && gl.getParameter(gl.ACTIVE_TEXTURE);
          let was = null;
          if (painted) { gl.activeTexture(gl.TEXTURE0); was = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, picture); gl.uniform1i(body.at.picture, 0); }
          for (const c of cars) {
            if (c.under !== under) continue;
            gl.uniform3fv(body.at.paint, c.paint || [0.95, 0.96, 0.98, ...c.color, ...GLASS[moment], 0.86, 0.88, 0.92, 1, 0.97, 0.86, 0.13, 0.14, 0.2, 0.9, 0.15, 0.15]); gl.uniform1f(body.at.lit, c.paint ? 0 : 1);
            gl.uniform4f(body.at.place, c.at[0], c.at[1], c.base, c.size); gl.uniform2fv(body.at.turn, c.turn); gl.uniform3fv(body.at.stretch, c.stretch);
            gl.bindVertexArray(shapes[c.name].array); gl.drawArrays(gl.TRIANGLES, 0, shapes[c.name].count);
          }
          if (painted) { gl.bindTexture(gl.TEXTURE_2D, was); gl.activeTexture(unit); }
        };
        const tubing = (dark, lit, cut = 0) => { gl.useProgram(tube.program); gl.uniformMatrix4fv(tube.at.matrix, false, matrix); gl.uniform3fv(tube.at.light, light); gl.uniform2f(tube.at.shade, dark, lit); gl.uniform3f(tube.at.cut, look[0], look[1], cut); };
        const lines = ghost => {
          tubing(...shade);
          // The rest of the metro is seen through the ground.
          if (net && !flat) draw(net, thin, thin * 0.6, -deep, arrived * (ghost ? 0.2 : 0.42), 1e9);
          if (flat) {
            if (way.road) { draw(way.road, wide * 1.3, 0.08, 0.06, ghost ? 0.3 : 0.9, reach, [1, 1, 1, 1]); draw(way.road, wide, 0.1, 0.08, ghost ? 0.4 : 0.85, reach); }
            if (way.bed && !ghost) { tubing(1, 1); draw(way.bed, 1.6, 1, 0, 1, reach); draw(way.ties, 1.6, 1, 0, 1, reach, [0, 0, 0, 0], [0.62, 0.4]); tubing(...shade); }
          }
          else if (way.tube) { draw(way.tube, wide * 1.42, wide * 0.5, 0.5, ghost ? 0.5 : 1, reach, [1, 1, 1, 1]); draw(way.tube, wide, wide * 0.9, 0.8, ghost ? 0.62 : 1, reach); }
          if (way.rim && !flat) { tubing(1, 1); draw(way.rim, half, 1, 0.5, ghost ? 0.4 : 1, reach); }
        };
        // In the film the tunnel is seen as if the ground were cut away: drawn in front of everything, in its own
        // thin slice of depth, and then that depth is given back so the rest of the map draws as if it were not there.
        const inside = () => {
          const range = map.painter.depthRangeFor3D || [0, 1], all = [[way.tunnel], [way.sleepers, [0.62, 0.42]], [way.rings, [1.6, 0.07]], [way.lamps, [9, 0.16]], [way.signals, [70, 0.012]], [way.boxes, [45, 0.02]]];
          gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.depthRange(0, 0.003);
          tubing(1, 1, 1); for (const [s, rib] of all) draw(s, half, deep, 0, 1, reach, [0, 0, 0, 0], rib);
          vehicles(1, true);
          gl.colorMask(false, false, false, false); gl.depthFunc(gl.ALWAYS); gl.depthRange(1, 1); tubing(1, 1, 1); draw(way.tunnel, half, deep, 0, 1, reach);
          gl.colorMask(true, true, true, true); gl.depthRange(...range); gl.depthFunc(gl.LEQUAL);
        };
        // The street opens along the way of the metro: what is below only shows inside that opening.
        const underground = () => {
          const range = map.painter.depthRangeFor3D || [0, 1];
          gl.enable(gl.STENCIL_TEST); gl.stencilMask(255); gl.clearStencil(0); gl.clear(gl.STENCIL_BUFFER_BIT);
          gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.colorMask(false, false, false, false);
          // 1 in sight, 2 behind a building.
          gl.stencilFunc(gl.ALWAYS, 2, 255); gl.stencilOp(gl.KEEP, gl.REPLACE, gl.KEEP); tubing(1, 1); draw(way.mouth, half, 1, 0.5, 1, reach);
          gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE); draw(way.mouth, half, 1, 0.5, 1, reach);
          gl.colorMask(true, true, true, true); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.stencilFunc(gl.NOTEQUAL, 0, 255);
          gl.depthFunc(gl.ALWAYS); gl.depthMask(true); gl.depthRange(1, 1); draw(way.mouth, half, 1, 0.5, 1, reach, [0.1, 0.11, 0.16, 1]);
          gl.depthRange(...range); gl.depthFunc(gl.LEQUAL); // The same tunnel as in the film: track, walls, lamps; the sleepers and joints only when they can be told apart.
          for (const [s, rib] of [[way.tunnel], [way.lamps, [9, 0.16]], [way.signals, [70, 0.012]], [way.boxes, [45, 0.02]], ...(px < 0.6 ? [[way.sleepers, [0.62, 0.42]], [way.rings, [1.6, 0.07]]] : [])]) draw(s, half, deep, 0, 1, reach, [0, 0, 0, 0], rib);
          vehicles(1, true);
          // A veil where there is a building above.
          gl.disable(gl.DEPTH_TEST); gl.stencilFunc(gl.EQUAL, 2, 255); tubing(1, 1); draw(way.mouth, half, 1, 0.5, 0.3, reach, [...VEIL[moment], 1]);
          gl.clear(gl.STENCIL_BUFFER_BIT); gl.disable(gl.STENCIL_TEST); gl.depthMask(false);
          map.painter.currentStencilSource = undefined; // the map cuts its tiles with the same buffer
        };
        // First through the buildings, lighter; then what is really in sight.
        gl.disable(gl.DEPTH_TEST); gl.depthMask(false); lines(true);
        if (way.tunnel && flat) inside(); else if (way.trench) underground();
        // Vehicles behind a building show through it, lighter: that goes first, against the map alone, so that a vehicle
        // does not show its own far side (wheels, underside) through itself.
        gl.enable(gl.DEPTH_TEST);
        if (!flat) { gl.depthFunc(gl.GREATER); gl.depthMask(false); vehicles(0.5, false); }
        gl.depthFunc(gl.LEQUAL); gl.depthMask(true); lines(false); vehicles(1, false);
        gl.bindVertexArray(null);
        // It rests after a while without anybody touching the map.
        // The film runs at the screen's own pace; a route just left on the map, at the calmer one.
        if (way?.cine && !document.hidden) map.triggerRepaint(); else if (!still && performance.now() - touched < 90000) soon(map);
      },
    };
    return self;
  }
  window.bbrViaje = {layer, MODELS, BODY, BODY_INK};
})();
