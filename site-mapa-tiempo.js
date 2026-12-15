/* El tiempo de Madrid sobre el mapa del club: si llueve, llueve; si hay niebla, la hay. Lo da
   Open-Meteo (CC BY 4.0) para un punto fijo del centro: nunca se envía dónde está quien mira. */
(() => {
  'use strict';
  const URL_ = 'https://api.open-meteo.com/v1/forecast?latitude=40.4168&longitude=-3.7038&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m&timezone=Europe%2FMadrid';
  // What falls (drops or flakes per 10,000 px of map), how thick the mist and how grey the light.
  const SKIES = {
    despejado: {}, nubes: {grey: 0.07}, cubierto: {grey: 0.15}, niebla: {fog: 0.8, grey: 0.05}, llovizna: {rain: 0.9, grey: 0.12}, lluvia: {rain: 2.1, grey: 0.17, fog: 0.16},
    chaparrón: {rain: 3.4, grey: 0.22, fog: 0.22}, tormenta: {rain: 3.8, grey: 0.3, fog: 0.25, storm: true}, nieve: {snow: 1.5, grey: 0.08, fog: 0.28},
  };
  const named = code => (code < 2 ? 'despejado' : code === 2 ? 'nubes' : code === 3 ? 'cubierto' : code < 50 ? 'niebla' : code < 60 ? 'llovizna' : code === 65 || code === 67 ? 'chaparrón' : code < 70 ? 'lluvia' : code < 80 ? 'nieve'
    : code === 80 ? 'lluvia' : code < 83 ? 'chaparrón' : code < 90 ? 'nieve' : 'tormenta');
  const plain = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '');

  function start({stage, before, label, mist, light, night = false, calm}) {
    const make = className => { const node = document.createElement('div'); node.className = className; node.setAttribute('aria-hidden', 'true'); before.after(node); return node; };
    const sky = document.createElement('canvas'); sky.className = 'map-sky'; sky.setAttribute('aria-hidden', 'true'); before.after(sky);
    const fog = make('map-fog'), grey = make('map-grey'), clouds = make('map-clouds'), flash = make('map-flash'), ctx = sky.getContext('2d');
    let now = {}, wind = 0, bits = [], frame = 0, last = 0, thunder = 0;

    // One sheet of soft puffs that meets itself at the sides, so it can drift for ever.
    function puffs(tint = mist, many = 46, big = 110, strong = 0.16, seed = 7) {
      const canvas = Object.assign(document.createElement('canvas'), {width: 640, height: 320}), g = canvas.getContext('2d');
      const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < many; i++) {
        const r = 60 + dice() * big, x = dice() * 640, y = dice() * 320, a = 0.1 + dice() * strong;
        for (const dx of [-640, 0, 640]) for (const dy of [-320, 0, 320]) {
          const soft = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          soft.addColorStop(0, `rgb(${tint} / ${a})`); soft.addColorStop(1, `rgb(${tint} / 0)`);
          g.fillStyle = soft; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
        }
      }
      return `url(${canvas.toDataURL()})`;
    }
    const fit = () => {
      sky.width = stage.clientWidth; sky.height = stage.clientHeight;
      const kind = now.rain ? 'rain' : 'snow', many = Math.min(700, Math.round((now.rain || now.snow || 0) * sky.width * sky.height / 1e4));
      bits = Array.from({length: many}, () => { const deep = Math.random(); return {kind, deep, x: Math.random() * sky.width, y: Math.random() * sky.height, sway: Math.random() * 7}; });
      bits.sort((a, b) => a.deep - b.deep);
    };
    function draw(t) {
      frame = requestAnimationFrame(draw);
      if (t - last < 30) return; // thirty times a second is plenty for rain
      const dt = Math.min(0.08, (t - last) / 1000); last = t;
      const {width, height} = sky, side = Math.max(-0.45, Math.min(0.45, wind));
      ctx.clearRect(0, 0, width, height);
      if (now.rain) {
        for (const [from, to, alpha, thick] of [[0, 0.5, 0.22, 1], [0.5, 1.01, 0.4, 1.4]]) {
          ctx.beginPath(); ctx.lineWidth = thick; ctx.strokeStyle = light ? `rgb(54 72 120 / ${alpha})` : `rgb(222 230 255 / ${alpha})`;
          for (const b of bits) {
            if (b.deep < from || b.deep >= to) continue;
            const fall = 620 + b.deep * 620, long = 9 + b.deep * 15;
            b.y += fall * dt; b.x += fall * side * dt;
            if (b.y > height + 20) { b.y = -20; b.x = Math.random() * (width + 200) - 100 - side * height / 2; }
            ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - side * long, b.y - long);
          }
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = light ? '#ffffff' : '#eef2ff';
        for (const b of bits) {
          const fall = 26 + b.deep * 52;
          b.y += fall * dt; b.x += (fall * side * 1.6 + Math.sin(t / 1300 + b.sway) * 12) * dt;
          if (b.y > height + 5) { b.y = -5; b.x = Math.random() * width; }
          if (b.x > width + 5) b.x = -5; else if (b.x < -5) b.x = width + 5;
          ctx.globalAlpha = 0.45 + b.deep * 0.5; ctx.beginPath(); ctx.arc(b.x, b.y, 0.9 + b.deep * 1.9, 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    function run() {
      cancelAnimationFrame(frame); frame = 0;
      const falls = (now.rain || now.snow) && !calm() && !document.hidden;
      sky.hidden = !(now.rain || now.snow) || calm();
      if (falls) { last = performance.now(); frame = requestAnimationFrame(draw); } else if (!sky.hidden) ctx.clearRect(0, 0, sky.width, sky.height);
    }
    // A flash now and then while there is a storm: one strong, sometimes a second one after it.
    function storm() {
      clearTimeout(thunder);
      if (!now.storm || calm()) return;
      thunder = setTimeout(() => {
        if (!document.hidden) flash.animate(Math.random() < 0.5 ? [{opacity: 0}, {opacity: 0.55, offset: 0.08}, {opacity: 0.08, offset: 0.3}, {opacity: 0.4, offset: 0.42}, {opacity: 0}]
          : [{opacity: 0}, {opacity: 0.5, offset: 0.1}, {opacity: 0}], {duration: 700, easing: 'ease-out'});
        storm();
      }, 5000 + Math.random() * 11000);
    }
    function show(name, degrees, cover = {despejado: 0, nubes: 50, cubierto: 95}[name] ?? 80) {
      now = SKIES[name] || {};
      // The shadows of the clouds drift over the city by day; under a grey sky there are none to see.
      const shade = night || cover < 15 ? 0 : Math.min(1, (cover - 15) / 45) * (cover > 88 ? 0.35 : 1) * (now.rain || now.snow ? 0.5 : 1);
      if (shade && !clouds.style.backgroundImage) clouds.style.backgroundImage = puffs(light ? '38 48 92' : '30 20 60', 26, 160, 0.3, 19);
      clouds.style.opacity = (shade * (light ? 0.5 : 0.4)).toFixed(2);
      clouds.style.animationDirection = wind < 0 ? 'reverse' : 'normal';
      clouds.classList.toggle('is-still', calm() || !shade);
      if (now.fog && !fog.style.backgroundImage) fog.style.backgroundImage = puffs();
      fog.style.opacity = now.fog || 0; grey.style.opacity = now.grey || 0;
      fog.classList.toggle('is-still', calm() || !now.fog);
      if (label) label.textContent = [Number.isFinite(degrees) ? `${Math.round(degrees)}°` : '', name].filter(Boolean).join(' ');
      fit(); run(); storm();
    }
    // mapa.html?tiempo=lluvia|niebla|nieve… shows another sky.
    const asked = plain(new URLSearchParams(location.search).get('tiempo') || '').toLowerCase(), forced = Object.keys(SKIES).find(name => plain(name) === asked);
    let read = 0;
    async function look() {
      if (forced || document.hidden || Date.now() - read < 14 * 60e3) return;
      read = Date.now();
      try {
        const response = await fetch(URL_, {signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer', credentials: 'omit'});
        const {current} = await response.json();
        if (!Number.isFinite(current?.weather_code)) return;
        // A wind from the west leans the rain to the east.
        wind = -Math.sin(current.wind_direction_10m * Math.PI / 180) * current.wind_speed_10m / 60;
        blowing = {x: wind * 60, y: -Math.cos(current.wind_direction_10m * Math.PI / 180) * current.wind_speed_10m, speed: current.wind_speed_10m};
        show(named(current.weather_code), current.temperature_2m, current.cloud_cover);
      } catch { /* without weather the map stays as it is */ }
    }
    if (forced) { wind = 0.16; blowing = {x: 9.6, y: 3, speed: 10}; show(forced); } else look();
    setInterval(look, 60e3);
    document.addEventListener('visibilitychange', () => { run(); look(); storm(); });
    new ResizeObserver(() => { if (now.rain || now.snow) fit(); }).observe(stage);
  }
  // The wind now, for the trees: km/h towards the east (x) and the north (y).
  let blowing = {x: 4, y: 1, speed: 4};
  window.bbrTiempo = {start, named, viento: () => blowing};
})();
