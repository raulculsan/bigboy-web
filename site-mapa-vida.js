/* Lo que da vida al mapa: árboles en los parques, agua que brilla, tejados con su tono y ventanas
   encendidas de noche. Los árboles son una capa propia (scripts/build-map-arboles.py los planta en
   tiles/arboles). Lo demás se añade al pintado de la librería, que es una copia fija
   (vendor/maplibre): si un día cambia por dentro, el mapa se queda liso, como antes. */
(() => {
  'use strict';
  // What moves on its own (traffic, trees, water, the way) is drawn some 30 times a second, not at the screen's
  // 120: it looks the same and costs a quarter. Only while the window is in front; all layers share one timer.
  const soon = map => { if (map.__soon || document.hidden || !document.hasFocus()) return; map.__soon = setTimeout(() => { map.__soon = 0; map.triggerRepaint(); }, window.bbrRitmo?.paso || 33); };
  const TREES = 'tiles/arboles/', MOST = 9000, VERSION = '?v=2', N = 2 ** 14;
  const LOOK = {
    dia: {roof: [0.93, 0.80, 0.70], slab: [0.80, 0.83, 0.90], warm: 0, lit: 0, glint: [0.75, 0.93, 0.98], deep: 0.05,
      leaf: [[0.45, 0.63, 0.43], [0.55, 0.69, 0.45]], pine: [0.38, 0.56, 0.44], trunk: [0.55, 0.48, 0.44], sun: [1.1, 1.08, 1], shade: [0.74, 0.82, 0.88], under: [0.2, 0.3, 0.36, 0.2]},
    tarde: {roof: [0.76, 0.60, 0.74], slab: [0.74, 0.62, 0.85], warm: 0.12, lit: 0.45, glint: [1, 0.80, 0.72], deep: 0.05,
      leaf: [[0.34, 0.48, 0.50], [0.44, 0.53, 0.48]], pine: [0.29, 0.43, 0.49], trunk: [0.42, 0.32, 0.46], sun: [1.25, 1, 0.94], shade: [0.72, 0.68, 0.95], under: [0.13, 0.1, 0.28, 0.3]},
    noche: {roof: [0.31, 0.28, 0.43], slab: [0.30, 0.34, 0.56], warm: 0.2, lit: 1, glint: [0.56, 0.60, 0.95], deep: 0.04,
      leaf: [[0.14, 0.30, 0.34], [0.18, 0.35, 0.35]], pine: [0.11, 0.25, 0.33], trunk: [0.14, 0.14, 0.26], sun: [1.15, 1.15, 1.2], shade: [0.72, 0.74, 0.95], under: [0.02, 0.03, 0.1, 0.35]},
  };
  const vec = v => `vec${v.length}(${v.map(n => n.toFixed(4)).join(',')})`;

  // --- The library's own drawing of buildings and water, with a little more on it ---------------
  // A layer says what it is with a shift too small to see: [0.01, 0] real buildings or water,
  // [0, 0.01] the towns, whose pieces are twice as big.
  const MARK = {city: [0.01, 0], towns: [0, 0.01]};
  const NOISE = 'float bbrHash(highp vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float bbrIn(float d,float w){return clamp(0.5-d/max(w,1e-4),0.0,1.0);}';
  // One wall's windows with 2^level of them joined: the light of those that are on, and (w) the dark of those that are off.
  const WINDOW = `vec4 bbrWindow(highp vec2 at,highp float across,highp float slope,highp vec2 w,float level){
    highp float size=exp2(level);highp vec2 id=floor(at/size),cell=fract(at/size)-0.5;w/=size;
    highp float middle=(id.x+0.5)*size;highp vec2 house=mod(floor(vec2(middle,across+(middle-at.x)*slope)/8.0),64.0);
    id=vec2(mod(id.x,512.0/size),id.y);float seed=bbrHash(house)*61.0,home=0.10+0.24*bbrHash(house.yx+5.0);
    float hole=bbrIn(abs(cell.x)-0.23,w.x)*bbrIn(abs(cell.y)-0.27,w.y)*step(1.0,at.y),on=step(bbrHash(id+seed+level*5.0),home);
    return vec4(mix(vec3(1.0,0.78,0.46),vec3(0.95,0.88,0.72),bbrHash(id.yx+seed))*hole*on,hole*(1.0-on)*step(level,0.5));}`;
  const PARTS = tone => [
    // Walls: how far along and how high each point is, in metres. Roofs: their own tone, clay on the low old houses.
    ['color+=ambientlight;', `color+=ambientlight;bbrOn=u_fill_translate.x+u_fill_translate.y>0.0?1.0:0.0;if(bbrOn>0.0&&normal.z>8192.0){color.rgb=mix(color.rgb,mix(${vec(tone.roof)},${vec(tone.slab)},smoothstep(20.0,42.0,height)),0.6);}`],
    // Some walls come twice, in the same place: from a building and its parts, or from two pieces of the map that share it.
    // Their windows go by the place (512 fit in a piece, so both count the same), and the taller one wins by a hair of depth.
    // Otherwise they would take turns as the map moves. bbrWall: place along, height, is it a wall, place across.
    ['v_color*=u_opacity;}', `v_color*=u_opacity;vec2 face=floor(normal.xy*0.5);bool side=abs(face.x)>abs(face.y);highp vec2 spot=a_pos*(u_fill_translate.y>0.0?0.125:0.0625);
      bbrSlope=side?-face.y/face.x:(face.y==0.0?0.0:-face.x/face.y);
      bbrWall=vec4(side?spot.y:spot.x,elevation/max(u_bbr.y,0.05)/3.3,normal.z>8192.0?0.0:1.0,side?spot.x:spot.y);
      if(bbrOn>0.0)gl_Position.z-=height*5e-7*gl_Position.w;}`],
    ['in vec2 a_pos;in vec4 a_normal_ed;', 'in vec2 a_pos;in vec4 a_normal_ed;uniform highp vec2 u_bbr;out highp vec4 bbrWall;flat out highp float bbrSlope;flat out highp float bbrOn;'],
    ['in vec4 v_color;void main() {fragColor=v_color;', `in vec4 v_color;in highp vec4 bbrWall;flat in highp float bbrSlope;flat in highp float bbrOn;${NOISE}${WINDOW}void main() {fragColor=v_color;${tone.lit ? `
      if(bbrOn>0.0&&bbrWall.z>0.5){
        highp vec2 at=bbrWall.xy,w=fwidth(at);
        // Farther away the windows join in twos and fours: single lights still show, and none gets so small that it sparkles.
        float far=max(0.0,log2(max(max(w.x,w.y),1e-4)/0.16)),level=floor(far),seen=1.0-smoothstep(1.4,2.6,far);
        vec4 light=mix(bbrWindow(at,bbrWall.w,bbrSlope,w,level),bbrWindow(at,bbrWall.w,bbrSlope,w,level+1.0),smoothstep(0.3,1.0,far-level));
        fragColor.rgb*=1.0-0.16*light.w*seen;
        fragColor.rgb=mix(fragColor.rgb,fragColor.rgb*0.35+light.rgb*fragColor.a,max(light.r,light.g)*seen*${(0.9 * tone.lit).toFixed(3)});
        fragColor.rgb+=vec3(1.0,0.66,0.36)*fragColor.a*${tone.warm.toFixed(3)}*(1.0-smoothstep(0.0,2.7,bbrWall.y));
      }` : ''}`],
    // Water: two sizes of slow waves and a glint on their crests. A whole number of them fits in each piece, so there is no seam.
    ['gl_Position=projectTile(a_pos+u_fill_translate,a_pos);}', 'gl_Position=projectTile(a_pos+u_fill_translate,a_pos);bbrSpot=vec3(a_pos/8192.0*6.2831853,(u_fill_translate.x>0.0&&u_fill_translate.x<1.0)?1.0:0.0);}'],
    ['fragColor=color*opacity;', `fragColor=color*opacity;if(bbrSpot.z>0.5){
      highp vec2 p=bbrSpot.xy;highp float t=u_bbr.x,bend=sin(p.x*37.0+p.y*23.0+t*0.5);
      highp float a=sin(p.x*61.0+p.y*148.0+bend*1.4+t*0.9),b=sin(p.x*-97.0+p.y*121.0-bend+t*0.7);
      highp float c=sin(p.x*233.0+p.y*541.0+a*1.3+t*1.6),d=sin(p.x*-367.0+p.y*431.0+b*1.5-t*1.3);
      highp vec2 w=fwidth(p);highp float px=max(w.x,w.y);
      float big=1.0-smoothstep(0.35,1.1,px*150.0),small=1.0-smoothstep(0.35,1.1,px*560.0);
      fragColor.rgb*=1.0+${tone.deep.toFixed(3)}*(a+b)*big;
      float crest=smoothstep(0.55,0.95,a*0.5+b*0.5)*0.22*big*(1.0-0.5*small)+smoothstep(0.62,0.98,(c+d)*0.5)*(0.4+0.3*a)*small;
      fragColor.rgb=mix(fragColor.rgb,${vec(tone.glint)}*fragColor.a,clamp(crest,0.0,0.7));}`],
  ];
  /* `gl`: that of the map, before it draws anything. `stand()`: how much of a building stands now. */
  function dress(gl, {moment, stand}) {
    const parts = PARTS(LOOK[moment]), own = {source: gl.shaderSource, attach: gl.attachShader, use: gl.useProgram}, touched = new WeakSet(), places = new Map(), start = performance.now();
    const FILL = 'fragColor=color*opacity;', TURN = 'gl_Position=projectTile(a_pos+u_fill_translate,a_pos);}';
    gl.shaderSource = (shader, source) => {
      // Only the plain fill: its outline and patterned sisters have other varyings.
      const fill = source.includes(FILL) || source.includes(TURN), solid = source.includes(parts[1][0]) || source.includes(parts[3][0]);
      let out = source;
      if (fill || solid) {
        for (const [from, to] of solid ? parts.slice(0, 4) : parts.slice(4)) out = out.replace(from, () => to);
        if (fill) out = out.replace('void main()', () => `${source.includes(FILL) ? 'in' : 'out'} highp vec3 bbrSpot;uniform highp vec2 u_bbr;void main()`);
        touched.add(shader);
      }
      own.source.call(gl, shader, out);
    };
    gl.attachShader = (program, shader) => { own.attach.call(gl, program, shader); if (touched.has(shader)) places.set(program, undefined); };
    gl.useProgram = program => {
      own.use.call(gl, program);
      if (!places.has(program)) return;
      if (places.get(program) === undefined) places.set(program, gl.getUniformLocation(program, 'u_bbr'));
      gl.uniform2f(places.get(program), ((performance.now() - start) / 1000) % 3600, stand());
    };
  }
  // The water only moves while there is some on screen and someone is looking: it rests after a while.
  function stir(map, {layers, calm}) {
    const REST = 30000;
    let touched = performance.now(), wet = false;
    const look = () => { touched = performance.now(); try { wet = map.getZoom() > 14 && map.queryRenderedFeatures({layers: layers.filter(id => map.getLayer(id))}).length > 0; } catch { wet = false; } };
    map.on('moveend', look); map.once('idle', look);
    setInterval(() => { if (wet && !calm() && performance.now() - touched < (window.bbrRitmo?.descanso || REST)) soon(map); }, 50);
  }

  // --- The trees -------------------------------------------------------------------------------
  const VERT = tone => `#version 300 es
    precision highp float;
    layout(location=0) in vec4 a_mesh; layout(location=1) in vec3 a_normal; layout(location=2) in vec2 a_spot; layout(location=3) in vec2 a_look;
    uniform mat4 u_matrix; uniform vec3 u_light, u_wind; uniform float u_count, u_share, u_rise, u_metre, u_alpha, u_time;
    out vec4 v_color;
    void main() {
      // From afar only the first ones of each piece, a bit bigger; the rest grow as you come in.
      float grow = smoothstep(0.0, 0.25, u_share * 1.25 - float(gl_InstanceID) / u_count), size = a_look.x / 16.0 * grow * (1.35 - 0.35 * u_share);
      bool pine = mod(a_look.y, 2.0) > 0.5; float luck = floor(a_look.y * 0.5) / 63.0, part = a_mesh.w;
      vec3 at; vec4 color;
      if (part > 1.5) { // shadow, away from the sun
        vec2 away = -u_light.xy / max(u_light.z, 0.4) * size * 0.45 * u_rise;
        at = vec3(a_mesh.xy * size * 0.36 + away, 0.12); color = ${vec(tone.under)}; color.rgb *= color.a;
      } else if (part > 0.5) { // trunk
        at = vec3(a_mesh.xy * size * 0.035, a_mesh.z * size * 0.5); color = vec4(${vec(tone.trunk)} * mix(${vec(tone.shade)}, ${vec(tone.sun)}, 0.3), 1.0);
      } else {
        float low = pine ? 0.5 : 0.16, wide = pine ? 0.44 : 0.33 + 0.07 * luck;
        at = vec3(a_mesh.xy * size * wide, mix(low, 1.0, a_mesh.z) * size);
        vec3 leaf = pine ? ${vec(tone.pine)} : mix(${vec(tone.leaf[0])}, ${vec(tone.leaf[1])}, luck);
        float sun = smoothstep(-0.25, 0.95, dot(normalize(a_normal), u_light));
        color = vec4(min(leaf * mix(${vec(tone.shade)}, ${vec(tone.sun)}, sun) * mix(0.84, 1.04, a_mesh.z), 1.0), 1.0);
      }
      // The wind bends the crowns, more at the top, in slow gusts that do not reach every tree at once.
      if (part < 1.5) {
        float phase = dot(a_spot, vec2(2300.0, 1700.0)) + luck * 6.0, high = at.z / max(size, 1e-3);
        float gust = 0.55 + 0.3 * sin(u_time * 0.9 + phase * 0.13) + 0.15 * sin(u_time * 2.3 + phase);
        at.xy += u_wind.xy * u_wind.z * size * high * high * gust;
      }
      v_color = color * u_alpha;
      gl_Position = u_matrix * vec4(a_spot + vec2(at.x, -at.y) * u_metre, at.z * u_rise, 1.0);
    }`;
  const FRAG = '#version 300 es\nprecision mediump float; in vec4 v_color; out vec4 color; void main() { color = v_color; }';
  // A tree: shadow, trunk and a round crown of few faces. [x, y, z, part, normal x3]
  function mesh() {
    const points = [], faces = [], SIDES = 6;
    const ring = (n, r, z, part, up, turn = 0) => { const first = points.length / 7; for (let i = 0; i < n; i++) { const a = (i + turn) / n * Math.PI * 2; points.push(Math.cos(a) * r, Math.sin(a) * r, z, part, Math.cos(a), Math.sin(a), up); } return first; };
    const tip = (z, part, up) => { points.push(0, 0, z, part, 0, 0, up); return points.length / 7 - 1; };
    const join = (a, b, n) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push(a + i, a + j, b + i, b + i, a + j, b + j); } };
    const close = (a, top, n) => { for (let i = 0; i < n; i++) faces.push(a + i, a + (i + 1) % n, top); };
    close(ring(8, 1, 0, 2, 1), tip(0, 2, 1), 8);
    join(ring(3, 1, 0, 1, 0), ring(3, 1, 1, 1, 0), 3);
    const low = ring(SIDES, 0.62, 0, 0, -0.9), mid = ring(SIDES, 1, 0.34, 0, 0.1, 0.5), high = ring(SIDES, 0.72, 0.76, 0, 1.1);
    join(low, mid, SIDES); join(mid, high, SIDES); close(high, tip(1, 0, 1), SIDES);
    return {points: new Float32Array(points), faces: new Uint16Array(faces)};
  }
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function trees({moment, sun, standing, calm}) {
    const tone = LOOK[moment], pieces = new Map();
    let map, program, at, shape, plan = null, asked = false, flat = 0, goal = 0, last = 0, touched = performance.now();
    function compile(gl) {
      const part = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      program = gl.createProgram();
      gl.attachShader(program, part(gl.VERTEX_SHADER, VERT(tone))); gl.attachShader(program, part(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      at = Object.fromEntries(['matrix', 'light', 'count', 'share', 'rise', 'metre', 'alpha', 'wind', 'time'].map(name => [name, gl.getUniformLocation(program, `u_${name}`)]));
      const {points, faces} = mesh(), before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
      shape = {points: gl.createBuffer(), faces: gl.createBuffer(), count: faces.length};
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, shape.points); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.faces); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
      gl.bindVertexArray(before);
    }
    async function bring(gl, piece) {
      piece.asked = true;
      try {
        const response = await fetch(`${TREES}${piece.x}/${piece.y}.bin${VERSION}`);
        if (!response.ok) throw new Error('arboles');
        const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        if (!program) return;
        const before = gl.getParameter(gl.VERTEX_ARRAY_BINDING);
        piece.array = gl.createVertexArray(); piece.data = gl.createBuffer();
        gl.bindVertexArray(piece.array);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.faces); gl.bindBuffer(gl.ARRAY_BUFFER, shape.points);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0);
        gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16);
        gl.bindBuffer(gl.ARRAY_BUFFER, piece.data); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, true, 6, 0); gl.vertexAttribDivisor(2, 1);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.UNSIGNED_BYTE, false, 6, 4); gl.vertexAttribDivisor(3, 1);
        gl.bindVertexArray(before);
        piece.count = Math.floor(data.byteLength / 6); piece.born = performance.now(); map.triggerRepaint();
      } catch { /* that area stays without trees */ }
    }
    return {
      id: 'arboles', type: 'custom', renderingMode: '3d',
      onAdd(target, gl) { map = target; for (const name of ['move', 'click', 'touchstart']) map.on(name, () => { touched = performance.now(); }); try { if (typeof DecompressionStream !== 'function') throw new Error('gzip'); compile(gl); } catch { program = null; } },
      onRemove(_, gl) { for (const p of pieces.values()) { if (p.array) gl.deleteVertexArray(p.array); if (p.data) gl.deleteBuffer(p.data); } if (shape) { gl.deleteBuffer(shape.points); gl.deleteBuffer(shape.faces); } if (program) gl.deleteProgram(program); program = null; },
      turn(down) { goal = down ? 1 : 0; last = performance.now(); if (calm()) flat = goal; map?.triggerRepaint(); },
      render(gl, {defaultProjectionData}) {
        const zoom = map.getZoom(), START = 14.2;
        if (!program || zoom < START - 0.4) return;
        if (!plan) {
          if (!asked) { asked = true; fetch(`${TREES}index.json${VERSION}`).then(r => (r.ok ? r.json() : {})).then(list => { for (const [key, count] of Object.entries(list)) { const [x, y] = key.split('/').map(Number); pieces.set(key, {x, y, count}); } plan = true; map.triggerRepaint(); }).catch(() => {}); }
          return;
        }
        const m = defaultProjectionData.mainMatrix, time = performance.now(), seen = map.getBounds(), middle = map.getCenter();
        const px = lng => (lng + 180) / 360 * N, py = lat => (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * N;
        const depth = (x, y) => m[3] * x / N + m[7] * y / N + m[15], here = depth(px(middle.lng), py(middle.lat));
        if (flat !== goal) { const step = (time - last) / 500; last = time; flat = goal > flat ? Math.min(goal, flat + step) : Math.max(goal, flat - step); map.triggerRepaint(); }
        const k = 1 / (40075016.686 * Math.cos(middle.lat * Math.PI / 180)), shown = [];
        for (let x = Math.floor(px(seen.getWest())); x <= px(seen.getEast()); x++) for (let y = Math.floor(py(seen.getNorth())); y <= py(seen.getSouth()); y++) {
          const piece = pieces.get(`${x}/${y}`);
          if (!piece) continue;
          // How close the nearest side of the piece is: the far ones show fewer trees.
          const close = Math.max(0.2, Math.min(depth(x, y), depth(x + 1, y), depth(x, y + 1), depth(x + 1, y + 1)) / here), reach = zoom - Math.log2(close), share = smooth(START, 16.3, reach);
          if (reach > START - 0.3 && !piece.asked) bring(gl, piece);
          if (piece.array && share > 0.004) shown.push([piece, share]);
        }
        if (!shown.length) return;
        // Never more than a phone can draw at ease: over the Casa de Campo each piece shows a smaller part.
        const wanted = shown.reduce((sum, [piece, share]) => sum + piece.count * Math.min(1, share * 1.25), 0), ease = Math.min(1, MOST / wanted);
        gl.useProgram(program); gl.disable(gl.CULL_FACE);
        gl.uniform3fv(at.light, sun); gl.uniform1f(at.metre, k * N); gl.uniform1f(at.alpha, 1);
        // From a breeze to a storm: how far the top of a crown leans, in parts of the tree.
        const air = window.bbrTiempo?.viento?.() || {x: 4, y: 1, speed: 4}, along = Math.hypot(air.x, air.y) || 1, sways = !calm() && zoom > 14.8;
        gl.uniform3f(at.wind, air.x / along, air.y / along, sways ? Math.min(0.2, 0.035 + air.speed / 220) : 0); gl.uniform1f(at.time, (time / 1000) % 3600);
        const matrix = new Float32Array(16);
        for (const [piece, share] of shown) {
          const age = calm() ? 1 : Math.min(1, (time - piece.born) / 700);
          if (age < 1) map.triggerRepaint();
          for (let i = 0; i < 4; i++) { matrix[i] = m[i] / N; matrix[4 + i] = m[4 + i] / N; matrix[8 + i] = m[8 + i] * k; matrix[12 + i] = m[i] * piece.x / N + m[4 + i] * piece.y / N + m[12 + i]; }
          const part = share * ease * (1 - (1 - age) ** 3);
          gl.uniformMatrix4fv(at.matrix, false, matrix); gl.uniform1f(at.count, piece.count); gl.uniform1f(at.share, part);
          gl.uniform1f(at.rise, Math.max(0.02, Math.min(1, standing(zoom)) * (1 - flat)));
          gl.bindVertexArray(piece.array);
          gl.drawElementsInstanced(gl.TRIANGLES, shape.count, gl.UNSIGNED_SHORT, 0, Math.min(piece.count, Math.ceil(piece.count * part * 1.25)));
        }
        gl.bindVertexArray(null);
        // They keep moving while someone is looking; after a while without touching the map they rest.
        if (sways && time - touched < (window.bbrRitmo?.descanso || 30000)) soon(map);
      },
    };
  }
  window.bbrVida = {dress, stir, trees, MARK};
})();
