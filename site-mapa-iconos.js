/* Los lugares emblemáticos de Madrid en el mapa, con su forma de verdad: el Prado, la Cibeles, la
   Puerta de Alcalá... Son modelos propios (scripts/mapa-iconos, los empaqueta
   scripts/build-map-iconos.py en mapa-iconos.bin) que se pintan dentro del mapa, entre los
   edificios lisos y con la luz de la hora. Si algo falla, se quedan los edificios lisos. */
(() => {
  'use strict';
  const FILE = 'mapa-iconos.bin?v=7', VERTEX = 20;
  // Lit side, shaded side and how much the floodlights and windows give at each hour.
  const LIGHT = {
    dia: {sun: [1.05, 1.03, 0.99], shade: [0.83, 0.85, 0.93], lamp: 0},
    tarde: {sun: [1.12, 0.92, 0.88], shade: [0.70, 0.58, 0.82], lamp: 0.3},
    noche: {sun: [0.50, 0.54, 0.88], shade: [0.27, 0.30, 0.58], lamp: 1},
  };
  const VERT = `#version 300 es
    layout(location=0) in vec4 a_at; layout(location=1) in vec4 a_normal; layout(location=2) in vec4 a_color; layout(location=3) in vec2 a_cell;
    uniform mat4 u_matrix; uniform float u_unit, u_rise;
    out vec3 v_normal; out vec4 v_color; out vec2 v_cell; out float v_high; flat out int v_kind;
    void main() {
      vec3 at = a_at.xyz * u_unit;
      v_high = at.z; v_normal = a_normal.xyz / 127.0; v_kind = int(a_normal.w + 0.5); v_color = a_color; v_cell = a_cell / 32.0;
      gl_Position = u_matrix * vec4(at.xy, at.z * u_rise, 1.0);
    }`;
  const FRAG = `#version 300 es
    precision highp float;
    in vec3 v_normal; in vec4 v_color; in vec2 v_cell; in float v_high; flat in int v_kind;
    uniform vec3 u_light, u_sun, u_shade; uniform float u_lamp, u_alpha;
    out vec4 color;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    // 1 inside, 0 outside, soft over one screen pixel. And near: far away the drawing melts into its
    // average tone, before it gets so small that it would sparkle as the map moves.
    float into(float d, float w) { return clamp(0.5 - d / max(w, 1e-4), 0.0, 1.0); }
    void main() {
      vec3 n = normalize(v_normal), base = v_color.rgb;
      vec2 cell = fract(v_cell) - 0.5, w = fwidth(v_cell);
      float wide = max(w.x, w.y), near = 1.0 - smoothstep(0.14, 0.42, wide), lit = 0.0;
      if (v_kind == 1) { // windows
        vec2 d = abs(cell) - vec2(0.2, 0.28); float hole = into(d.x, w.x) * into(d.y, w.y);
        vec2 f = abs(cell) - vec2(0.29, 0.37); float frame = into(f.x, w.x) * into(f.y, w.y);
        base = mix(base, base * 1.07 + 0.03, frame * near);
        base = mix(base, base * vec3(0.46, 0.50, 0.60), mix(0.22, hole, near));
        lit = mix(0.12, hole * step(0.5, hash(floor(v_cell) + floor(n.xy * 7.0))), near);
      } else if (v_kind == 2) { // arches
        float top = length(vec2(cell.x * 1.25, max(0.0, cell.y - 0.08))) - 0.36, hole = into(top, wide) * step(-0.42, cell.y);
        base = mix(base, base * vec3(0.42, 0.42, 0.50), mix(0.28, hole, near)); lit = 0.55 * mix(0.2, hole, near);
      } else if (v_kind == 3) { // glass and its bars
        vec2 d = 0.5 - abs(cell); float bar = max(into(d.x - 0.05, w.x), into(d.y - 0.04, w.y));
        vec3 sky = mix(base * 0.86, base * 1.12 + 0.04, clamp(0.5 + 0.5 * dot(n.xy, u_light.xy) + v_high * 0.0012, 0.0, 1.0));
        base = mix(sky, sky * 1.14 + 0.06, mix(0.14, bar, near));
        lit = 0.75 * mix(0.2, step(0.62, hash(floor(v_cell) + floor(n.xy * 5.0))), near);
      } else if (v_kind == 4) { // bands
        base *= mix(0.94, mix(0.80, 1.04, smoothstep(-0.32, 0.12, cell.y)), near);
      } else if (v_kind == 5) { // ribs
        base *= mix(0.94, mix(0.80, 1.05, smoothstep(0.34, 0.16, abs(cell.x))), near);
      } else if (v_kind == 6) { // water
        base += 0.08 * sin(v_cell.x * 1.7 + sin(v_cell.y * 1.3) * 1.6) * near;
      }
      float sun = clamp(dot(n, u_light), 0.0, 1.0);
      vec3 shade = mix(u_shade, u_sun, smoothstep(0.0, 0.85, sun)) * mix(0.86, 1.0, smoothstep(0.0, 9.0, v_high));
      float lamp = u_lamp * v_color.a * mix(1.0, 0.35, smoothstep(2.0, 70.0, v_high)) * (1.0 - 0.6 * clamp(n.z, 0.0, 1.0));
      vec3 c = base * (shade + vec3(0.78, 0.56, 0.30) * lamp) + vec3(1.0, 0.80, 0.46) * lit * u_lamp * 0.75;
      color = vec4(min(c, 1.0), 1.0) * u_alpha;
    }`;

  // The sun as MapLibre places it ([distance, azimuth, polar] over the map), with y to the north.
  function towards([, azimuth, polar]) {
    const a = (azimuth + 90) * Math.PI / 180, p = polar * Math.PI / 180;
    return [Math.cos(a) * Math.sin(p), -Math.sin(a) * Math.sin(p), Math.cos(p)];
  }
  const mercator = (lng, lat) => [(lng + 180) / 360, (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2];
  // matrix · move(x, y) · size(k, -k, k), in doubles: these numbers are tiny next to the world.
  function placed(m, x, y, k) {
    const out = new Float32Array(16);
    for (let i = 0; i < 4; i++) { out[i] = m[i] * k; out[4 + i] = -m[4 + i] * k; out[8 + i] = m[8 + i] * k; out[12 + i] = m[i] * x + m[4 + i] * y + m[12 + i]; }
    return out;
  }
  async function download() {
    const response = await fetch(FILE);
    if (!response.ok) throw new Error('iconos');
    const buffer = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const size = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))), from = 4 + size;
    return {head, vertices: new Uint8Array(buffer, from, head.nv * VERTEX), indices: new Uint8Array(buffer, from + head.nv * VERTEX)};
  }

  /* `standing(zoom)`: how much of a building stands; `light`: the position of the map's light;
     `ready(list)`: the models are in, so the plain buildings under them can go. */
  function layer({moment, light, standing, calm, ready}) {
    const tone = LIGHT[moment], sun = towards(light);
    let map, program, at, list = null, asked = false, buffers = [], flat = 0, goal = 0, born = 0, last = 0;
    function compile(gl) {
      const part = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      program = gl.createProgram();
      gl.attachShader(program, part(gl.VERTEX_SHADER, VERT)); gl.attachShader(program, part(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      at = Object.fromEntries(['matrix', 'unit', 'rise', 'light', 'sun', 'shade', 'lamp', 'alpha'].map(name => [name, gl.getUniformLocation(program, `u_${name}`)]));
    }
    function upload(gl, {head, vertices, indices}) {
      const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING), data = gl.createBuffer(), faces = gl.createBuffer();
      buffers = [data, faces];
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, data); gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      list = head.l.map(one => {
        const array = gl.createVertexArray(), first = one.v * VERTEX;
        gl.bindVertexArray(array); gl.bindBuffer(gl.ARRAY_BUFFER, data); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
        if (one === head.l[0]) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(0, 4, gl.SHORT, false, VERTEX, first); gl.vertexAttribPointer(1, 4, gl.BYTE, false, VERTEX, first + 8);
        gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX, first + 12); gl.vertexAttribPointer(3, 2, gl.SHORT, false, VERTEX, first + 16);
        const [x, y] = mercator(one.lng, one.lat);
        return {...one, array, x, y, k: 1 / (40075016.686 * Math.cos(one.lat * Math.PI / 180))};
      });
      gl.bindVertexArray(before);
      list.unit = head.u; born = performance.now();
    }
    return {
      id: 'iconos', type: 'custom', renderingMode: '3d',
      onAdd(target, gl) { map = target; this.gl = gl; try { if (typeof DecompressionStream !== 'function') throw new Error('gzip'); compile(gl); } catch { program = null; } },
      onRemove(_, gl) { for (const one of list || []) gl.deleteVertexArray(one.array); for (const b of buffers) gl.deleteBuffer(b); if (program) gl.deleteProgram(program); list = null; },
      // In the 2D view the models lie down, as the rest of the buildings.
      turn(down) { goal = down ? 1 : 0; last = performance.now(); if (calm()) flat = goal; map?.triggerRepaint(); },
      render(gl, {defaultProjectionData}) {
        const zoom = map.getZoom();
        if (!program || zoom < 12.6) return;
        if (!list) {
          if (!asked) { asked = true; download().then(data => { if (!program) return; upload(gl, data); ready(list); map.triggerRepaint(); }).catch(() => {}); }
          return;
        }
        if (zoom <= 13) return;
        const time = performance.now(), grown = calm() ? 1 : Math.min(1, (time - born) / 700);
        if (flat !== goal) { const step = (time - last) / 500; last = time; flat = goal > flat ? Math.min(goal, flat + step) : Math.max(goal, flat - step); }
        if (grown < 1 || flat !== goal) map.triggerRepaint();
        const rise = Math.max(0.015, standing(zoom) * (1 - (1 - grown) ** 3) * (1 - flat)), seen = map.getBounds();
        gl.useProgram(program);
        gl.uniform1f(at.unit, list.unit); gl.uniform1f(at.rise, rise); gl.uniform3fv(at.light, sun); gl.uniform3fv(at.sun, tone.sun); gl.uniform3fv(at.shade, tone.shade);
        gl.uniform1f(at.lamp, tone.lamp); gl.uniform1f(at.alpha, Math.min(1, (zoom - 13) / 0.35));
        gl.disable(gl.CULL_FACE);
        for (const one of list) {
          const north = (one.r + one.h) / 111320, east = north * 1.32;
          if (one.lng + east < seen.getWest() || one.lng - east > seen.getEast() || one.lat + north < seen.getSouth() || one.lat - north > seen.getNorth()) continue;
          gl.uniformMatrix4fv(at.matrix, false, placed(defaultProjectionData.mainMatrix, one.x, one.y, one.k));
          gl.bindVertexArray(one.array);
          gl.drawElements(gl.TRIANGLES, one.c, gl.UNSIGNED_SHORT, one.i * 2);
        }
        gl.bindVertexArray(null);
      },
    };
  }
  window.bbrIconos = {layer, towards};
})();
