// Airsoft fields on the map: each one has its own sewn patch over its own cloth, in the colours of its card.
// The emblems come from the names of the fields and are drawings of ours: none is the field's own logo.
(() => {
  // Thread: light and dark lines over a flat colour, at the angle the piece is sewn.
  const threads = [0, 45, 90, 135].map(a => `<pattern id="hilo${a}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(${a})"><rect width="3" height="1" fill="#fff" opacity=".17"/><rect y="1.7" width="3" height="1" fill="#000" opacity=".2"/></pattern>`).join('');
  const sew = (d, color, angle = 45, more = '') => `<g ${more}><path d="${d}" fill="${color}"/><path d="${d}" fill="url(#hilo${angle})"/></g>`;
  const line = (d, color, width = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="${width}" stroke-dasharray=".8 2"/>`;
  const word = (text, x, y, size, color, stretch = 100) => `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}" style="font:800 ${size}px Archivo,sans-serif;font-stretch:${stretch}%">${text}</text>`;
  const around = (n, f) => Array.from({length: n}, (_, i) => f(i, i * 2 * Math.PI / n)).join('');

  // Outlines of the patches, in a square of 160.
  const SHAPE = {
    escudo: 'M18 16H142V84Q142 124 80 150Q18 124 18 84Z',
    circulo: 'M80 10A70 70 0 1 1 79.9 10Z',
    hexagono: 'M80 8L143 44V116L80 152L17 116V44Z',
    ventana: 'M22 150V74A58 58 0 0 1 138 74V150Z',
    rombo: 'M80 6L154 80L80 154L6 80Z',
    ancho: 'M8 36H152V124H8Z',
    monte: 'M80 12Q88 12 93 21L150 128Q156 144 140 146H20Q4 144 10 128L67 21Q72 12 80 12Z',
    pastilla: 'M50 34H110A46 46 0 0 1 110 126H50A46 46 0 0 1 50 34Z',
  };
  const patch = ({shape, ground, edge, angle = 0, art}) => `<svg class="parche" viewBox="${/ancho|pastilla/.test(shape) ? '-4 18 168 124' : '-4 -4 168 168'}" aria-hidden="true"><defs>${threads}<clipPath id="corte"><path d="${SHAPE[shape]}"/></clipPath></defs>
    ${sew(SHAPE[shape], ground, angle)}<g clip-path="url(#corte)">${art}</g>
    <path d="${SHAPE[shape]}" fill="none" stroke="${edge}" stroke-width="9" stroke-linejoin="round"/><path d="${SHAPE[shape]}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="9" stroke-dasharray="1 2.2"/></svg>`;

  // Cloth: always the same drawing for the same field.
  const dice = seed => () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
  const CLOTH = {
    liso: () => '',
    manchas: ([, b, c], r) => Array.from({length: 26}, (_, i) => {
      const x = r() * 400 - 8, y = r() * 180 - 5, s = 16 + r() * 30, pts = Array.from({length: 7}, (_, k) => { const a = k / 7 * 2 * Math.PI, q = s * (0.55 + r() * 0.7); return [x + Math.cos(a) * q * 1.7, y + Math.sin(a) * q * 0.62]; });
      const mid = (p, q) => `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`;
      return `<path fill="${i % 2 ? b : c}" d="M${mid(pts[6], pts[0])}${pts.map((p, k) => `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, pts[(k + 1) % 7])}`).join('')}Z"/>`;
    }).join(''),
    astillas: ([, b, c], r) => Array.from({length: 24}, (_, i) => {
      const x = r() * 400 - 10, y = r() * 180 - 10, w = 36 + r() * 60, h = 14 + r() * 34, t = (r() - 0.5) * 50;
      return `<path fill="${i % 2 ? b : c}" d="M${x.toFixed()} ${y.toFixed()}l${w.toFixed()} ${(t * 0.3).toFixed()}l${(-w * 0.25).toFixed()} ${h.toFixed()}l${(-w * 0.6).toFixed()} ${(h * 0.2).toFixed()}Z"/>`;
    }).join(''),
    pixeles: ([, b, c], r) => {
      let out = '';
      for (let i = 0; i < 46; i++) { let x = Math.floor(r() * 48) * 8, y = Math.floor(r() * 22) * 8; for (let k = 0; k < 9; k++) { out += `<path fill="${i % 2 ? b : c}" d="M${x} ${y}h${8 * (1 + Math.floor(r() * 3))}v8h-${8 * (1 + Math.floor(r() * 2))}Z"/>`; x += (Math.floor(r() * 3) - 1) * 8; y += (Math.floor(r() * 3) - 1) * 8; } }
      return out;
    },
  };
  const cloth = ({cloth: kind, tones, seed}) => {
    // Rows of webbing sewn every 38, as on a vest.
    const rows = [14, 62, 110, 158].map(y => `<g><rect y="${y + 3}" width="384" height="26" fill="#000" opacity=".25"/><rect y="${y}" width="384" height="26" fill="${tones[0]}"/><rect y="${y}" width="384" height="26" fill="#fff" opacity=".07"/><path d="M0 ${y + 3}H384M0 ${y + 23}H384" stroke="#000" stroke-opacity=".3" stroke-dasharray="3 2"/>${Array.from({length: 11}, (_, i) => `<path d="M${i * 38 + 4} ${y + 1}v24" stroke="#000" stroke-opacity=".45" stroke-width="3" stroke-dasharray="1.4 1"/>`).join('')}</g>`).join('');
    return `<svg viewBox="0 0 384 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><pattern id="trama" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#fff" opacity=".07"/><rect x="2" y="2" width="2" height="2" fill="#000" opacity=".16"/></pattern></defs>
      <rect width="384" height="170" fill="${tones[0]}"/>${CLOTH[kind](tones, dice(seed))}${rows}<rect width="384" height="170" fill="url(#trama)"/></svg>`;
  };

  // `mapa` is the colour of the field on the map; `card` the ones of its card: background, soft text, text, button and its text.
  // `letra`: width, weight and spacing of the name.
  const FIELDS = {
    // A walled place: the plan of a fort with its four bastions.
    'El Enclave': {mapa: '#c9a56a', card: ['#1d2126', '#b3b0a6', '#f4efe2', '#dcc08c', '#1d2126'], letra: [100, 800, '-.01em'],
      cloth: 'astillas', tones: ['#4a4d48', '#33373a', '#6a675a'], seed: 11, patch: {shape: 'escudo', ground: '#2a3036', edge: '#c9a56a', art:
        sew('M38 34L60 44H100L122 34L112 56V88L122 110L100 100H60L38 110L48 88V56Z', '#c9a56a', 45) + sew('M60 57H100V88H60Z', '#2a3036', 0) + sew('M68 65H92V80H68Z', '#e9dfc6', 90) + sew('M75 86H85V103H75Z', '#2a3036', 90) + line('M52 122Q80 136 108 122', '#e9dfc6', 3)}},
    // A district of the city, number nine.
    'Distrito 9 Airsoft': {mapa: '#ee6a34', card: ['#222120', '#b9b4ad', '#f5f2ec', '#ee6a34', '#1b1410'], letra: [68, 800, '-.005em'],
      cloth: 'pixeles', tones: ['#6b6964', '#4b4a47', '#8b8881'], seed: 29, patch: {shape: 'circulo', ground: '#34322f', edge: '#ee6a34', art:
        sew('M0 160V96L16 92V78H34V70L44 76V104H52V58L64 64L70 52H78V160Z', '#77736b', 90) + sew('M160 160V88H146V74L134 80V66H118V98H108V84H96V160Z', '#8f8a80', 90) + [[24, 88], [24, 102], [58, 74], [66, 88], [126, 78], [126, 92], [140, 94]].map(([x, y]) => `<rect x="${x - 3}" y="${y}" width="6" height="8" fill="#1f1d1b"/>`).join('') + word('9', 81, 120, 112, '#1f1d1b', 75) + word('9', 79, 117, 112, '#ee6a34', 75)}},
    // Luck: a four-leaf clover.
    'Fortuna Airsoft': {mapa: '#3f9c5a', card: ['#12291c', '#a9c4ae', '#f1f3e4', '#e9e4c8', '#12291c'], letra: [112, 700, '-.02em'],
      cloth: 'manchas', tones: ['#4d6341', '#34492f', '#7a7f52'], seed: 7, patch: {shape: 'hexagono', ground: '#ece7d0', edge: '#1f5a35', angle: 90, art:
        line('M82 84Q88 116 108 130', '#1f5a35', 7) + [0, 90, 180, 270].map((a, i) => sew('M80 78C58 68 50 50 59 40C67 32 77 36 80 46C83 36 93 32 101 40C110 50 102 68 80 78Z', i % 2 ? '#2f8a4c' : '#3f9c5a', i % 2 ? 135 : 45, `transform="rotate(${a + 45} 80 80)"`)).join('') + [45, 135, 225, 315].map(a => `<path d="M80 76V50" stroke="#ece7d0" stroke-width="2" stroke-linecap="round" transform="rotate(${a} 80 80)"/>`).join('')}},
    // A longship under sail.
    'Valhalla Airsoft Madrid': {mapa: '#6f9fc0', card: ['#17232e', '#a5b7c4', '#eef1ee', '#d8cfb8', '#17232e'], letra: [84, 800, '0'],
      cloth: 'liso', tones: ['#3a4a57', '#2b3843', '#51626f'], seed: 3, patch: {shape: 'escudo', ground: '#23384a', edge: '#d8cfb8', art:
        sew('M76 24H84V100H76Z', '#8a5a34', 0) + [0, 1, 2, 3, 4].map(i => sew(`M${44 + i * 14.4} 36H${58.4 + i * 14.4}L${59.4 + i * 14.4 + (i - 2) * 1.5} 80H${45 + i * 14.4 + (i - 2) * 1.5}Z`, i % 2 ? '#e8e0cb' : '#a63a30', 90)).join('') + sew('M30 66Q22 70 26 80Q32 106 58 112H102Q128 106 134 80Q138 70 130 66Q131 78 120 90Q80 98 40 90Q29 78 30 66Z', '#9c683c', 0) + [52, 66, 80, 94, 108].map((x, i) => `<circle cx="${x}" cy="97" r="6.4" fill="${i % 2 ? '#a63a30' : '#e8e0cb'}" stroke="#17232e" stroke-width="1.6"/><circle cx="${x}" cy="97" r="1.8" fill="#17232e"/>`).join('') + line('M36 120q7-7 14 0t14 0t14 0t14 0t14 0t14 0', '#6f9fc0', 4) + line('M54 131q6-6 13 0t13 0t13 0t13 0', '#6f9fc0', 3)}},
    // A whitewashed farmhouse with its olive tree.
    'Airsoft El Cortijo': {mapa: '#c8663b', card: ['#f3ead9', '#6f5b48', '#35241a', '#a94a25', '#fff8ec'], letra: [106, 700, '-.025em'],
      cloth: 'manchas', tones: ['#b39a6c', '#94794b', '#7d7c4d'], seed: 19, patch: {shape: 'ventana', ground: '#e9b878', edge: '#a94a25', art:
        `<circle cx="112" cy="50" r="13" fill="#c8663b"/><circle cx="112" cy="50" r="13" fill="url(#hilo0)"/>` + sew('M0 118Q40 104 80 112T160 108V160H0Z', '#7d7c4d', 0) + sew('M46 84H114V126H46Z', '#fbf6ea', 90) + sew('M38 86L52 66H108L122 86Z', '#b5532c', 90) + sew('M72 126V106A8 8 0 0 1 88 106V126Z', '#5d3a22', 90) + [56, 98].map(x => `<rect x="${x}" y="95" width="8" height="10" fill="#5d3a22"/>`).join('') + sew('M34 128V106H39V128Z', '#5d3a22', 0) + sew('M36 72C50 70 54 84 48 92C54 102 44 112 36 108C26 112 18 102 24 93C18 84 24 72 36 72Z', '#5c6b3a', 135)}},
    // A city under the snow: chimneys and broken walls.
    'Valleingrado Airsoft': {mapa: '#9b4a3a', card: ['#e4e9ee', '#55616d', '#1d262e', '#8b3a2c', '#f5f1ec'], letra: [62, 800, '.005em'],
      cloth: 'astillas', tones: ['#cfd6db', '#eef2f4', '#a5b0b8'], seed: 41, patch: {shape: 'rombo', ground: '#8fa3b3', edge: '#33414c', art:
        sew('M44 110V58H54V110ZM62 110V44H72V110Z', '#8b3a2c', 0) + line('M50 50q-7-8 2-14t4-14M68 36q-5-7 3-12', '#e8edf0', 5) + sew('M78 112V72L90 64V78L102 70V84L114 76V112Z', '#6d3227', 90) + [[84, 84], [96, 88], [106, 92]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="9" fill="#27160f"/>`).join('') + sew('M0 112Q30 100 56 108T104 106T160 104V160H0Z', '#f3f6f7', 0) + [[34, 74], [58, 30], [100, 46], [122, 70], [90, 34], [30, 92], [128, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#fff"/>`).join('')}},
    // Indoors: a dark corridor and the light of the last door.
    'Warzone Airsoft Indoor': {mapa: '#d8443a', card: ['#101112', '#a2a6a8', '#f2f3f2', '#e8ebea', '#101112'], letra: [74, 900, '-.015em'],
      cloth: 'liso', tones: ['#26282a', '#1b1c1e', '#36393b'], seed: 5, patch: {shape: 'ancho', ground: '#1b1c1e', edge: '#d7dde0', art:
        sew('M8 36H152L98 66H62Z', '#34373a', 0) + sew('M8 124H152L98 100H62Z', '#4a4e51', 0) + sew('M8 36L62 66V100L8 124Z', '#282a2c', 90) + sew('M152 36L98 66V100L152 124Z', '#3c4043', 90) + sew('M70 100V72H90V100Z', '#f6f3e6', 90) + sew('M70 100H90L106 124H54Z', '#b9b7ac', 0) + sew('M24 57L38 64V110L24 116Z', '#111213', 90) + sew('M136 57L122 64V110L136 116Z', '#111213', 90) + sew('M76 82H84L86 100H74Z', '#1b1c1e', 90) + '<circle cx="80" cy="79" r="3.6" fill="#1b1c1e"/>' + sew('M73 62H87V68H73Z', '#e5493d', 0)}},
    // The sea: anchor, rope and a seven.
    'Navy 7 Airsoft': {mapa: '#2f5fa8', card: ['#0f1f3d', '#a9b8d3', '#f3f5f7', '#f3f5f7', '#0f1f3d'], letra: [118, 800, '-.02em'],
      cloth: 'pixeles', tones: ['#2d4160', '#1d2c47', '#54688a'], seed: 13, patch: {shape: 'circulo', ground: '#14294f', edge: '#f1f1ea', art:
        around(40, (_, a) => `<ellipse cx="${(80 + 58 * Math.sin(a)).toFixed(1)}" cy="${(80 - 58 * Math.cos(a)).toFixed(1)}" rx="5" ry="2.5" fill="#cdb98d" stroke="#14294f" stroke-width=".8" transform="rotate(${(a * 180 / Math.PI + 32).toFixed(1)} ${(80 + 58 * Math.sin(a)).toFixed(1)} ${(80 - 58 * Math.cos(a)).toFixed(1)})"/>`) + '<circle cx="80" cy="42" r="8" fill="none" stroke="#f1f1ea" stroke-width="5"/>' + sew('M76 50H84V118H76Z', '#f1f1ea', 0) + sew('M62 58H98V65H62Z', '#f1f1ea', 90) + sew('M40 90L54 84L56 98Q64 112 80 113Q96 112 104 98L106 84L120 90L113 96Q106 124 80 127Q54 124 47 96Z', '#f1f1ea', 45) + sew('M88 70H116V78L103 106H93L105 79H88Z', '#c9403a', 135)}},
    // The sierra: pines in front of the ridge.
    'Ocius Park Airsoft': {mapa: '#4f7f4a', card: ['#1b2a1e', '#adbda6', '#f0f0e2', '#b9d08b', '#1b2a1e'], letra: [92, 700, '-.015em'],
      cloth: 'manchas', tones: ['#57603c', '#3b4a2e', '#6d5a3c'], seed: 23, patch: {shape: 'monte', ground: '#a9c4cf', edge: '#24402b', art:
        sew('M0 112L44 70L62 84L88 54L118 86L132 76L170 116V160H0Z', '#6f8790', 45) + sew('M88 54L78 66L86 72L92 66L99 70Z', '#f2f4f1', 0) + sew('M0 126Q50 108 90 118T160 114V160H0Z', '#5f7f45', 0) + [[48, 78, 1], [80, 66, 1.25], [113, 82, 0.95]].map(([x, y, k], i) => sew('M-3 50H3V62H-3Z', '#5a4028', 0, `transform="translate(${x} ${y}) scale(${k})"`) + sew('M0 0L11 18H6L16 34H9L20 52H-20L-9 34H-16L-6 18H-11Z', i % 2 ? '#24402b' : '#2f5537', 90, `transform="translate(${x} ${y}) scale(${k})"`)).join('')}},
    // Air and a ball crossing it.
    'Airshoft': {mapa: '#3d9bc4', card: ['#e2f0f3', '#4b6570', '#12303c', '#15526b', '#f0f8f9'], letra: [125, 600, '-.035em'],
      cloth: 'liso', tones: ['#8fb0b8', '#7699a2', '#a9c6cc'], seed: 17, patch: {shape: 'pastilla', ground: '#d9edf0', edge: '#15526b', angle: 90, art:
        line('M14 62H66Q80 62 78 51Q75 42 66 47', '#3d9bc4', 5) + line('M10 78H92', '#15526b', 5) + line('M22 94H84Q100 94 98 106Q94 116 84 110', '#3d9bc4', 5) + line('M34 108H60', '#8cc5d8', 4) + '<circle cx="116" cy="78" r="15" fill="#15526b"/><circle cx="116" cy="78" r="15" fill="url(#hilo45)"/><circle cx="111" cy="72" r="4.4" fill="#d9edf0"/>'}},
  };
  const PLAIN = {...FIELDS['Ocius Park Airsoft'], patch: {shape: 'circulo', ground: '#3b4a2e', edge: '#d8cfb8', art: `<circle cx="80" cy="80" r="34" fill="none" stroke="#d8cfb8" stroke-width="5"/>${line('M80 30V60M80 100V130M30 80H60M100 80H130', '#d8cfb8', 5)}`}};
  globalThis.bbrCampos = {de: nombre => FIELDS[nombre] || PLAIN, tela: cloth, parche: f => patch(f.patch), nombres: Object.keys(FIELDS)};
})();
