/* The sede answers touch: tap the floor and the Chota walks there, tap the sofa,
   window or board and he goes; he reacts to where and how often he is touched,
   keeps an eye on the finger, welcomes the member and lets the season's mood
   colour what he does on his own. Decisions are pure functions; the motion
   engine in app.js performs them. No new art; career reads are lazy and briefly cached. */
(() => {
  'use strict';
  const VISIT_KEY = 'chota-last-visit';
  // Room coordinates are a share of the room's width (the art is square).
  const ZONES = Object.freeze({
    window: {x0: .83, y0: 0, x1: .985, y1: .4},
    sofa: {x0: 0, y0: .5, x1: .215, y1: .74},
    floor: {x0: .04, y0: .6, x1: .96, y1: .96},
  });
  const inside = (zone, x, y) => x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
  function zoneAt(x, y, {board = null} = {}) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    if (board && inside(board, x, y)) return 'board';
    if (inside(ZONES.window, x, y)) return 'window';
    if (inside(ZONES.sofa, x, y)) return 'sofa';
    if (inside(ZONES.floor, x, y)) return 'floor';
    return null;
  }
  // Where on his body (share of the sprite's height) and how insistently.
  function touchReaction({part = .5, taps = 1} = {}) {
    if (taps >= 4) return 'annoyed';
    if (part < .42) return 'happy';
    if (part > .84) return 'shoes';
    return 'greet';
  }
  function tapCount(times, now, windowMs = 2600) {
    return times.filter(time => now - time <= windowMs).length;
  }
  // One welcome per visit: nothing when the member has just been here.
  function welcomeKind({lastVisit = null, now = Date.now(), hour = new Date(now).getHours()} = {}) {
    const away = Number.isFinite(lastVisit) ? now - lastVisit : Infinity;
    if (away < 10 * 60 * 1000) return null;
    if (Number.isFinite(lastVisit) && away >= 3 * 24 * 60 * 60 * 1000) return 'excited';
    if (hour >= 22 || hour < 8) return 'sleepy';
    return 'greet';
  }
  // The daily dilemma's season: money, fame, energy, trouble (0–100 each).
  function moodFrom(season) {
    const n = key => Number.isFinite(Number(season?.[key])) ? Number(season[key]) : null;
    const energy = n('energy'), trouble = n('trouble'), money = n('money'), fame = n('fame');
    if (energy === null && trouble === null) return 'calm';
    if (energy !== null && energy < 30) return 'tired';
    if (trouble !== null && trouble > 65) return 'restless';
    if (money !== null && fame !== null && (money + fame) / 2 > 65 && (trouble ?? 0) < 45) return 'happy';
    return 'calm';
  }
  // What a mood adds to his own routine, at most once per cooldown in the engine.
  function moodAction(mood, random = Math.random()) {
    if (mood === 'tired') return random < .55 ? 'rest' : random < .8 ? 'sofa' : null;
    if (mood === 'restless') return random < .6 ? 'pace' : random < .8 ? 'ears' : null;
    if (mood === 'happy') return random < .4 ? 'jump' : random < .65 ? 'greet' : null;
    return null;
  }

  // Pure situation/line selection: dates and randomness are injected for tests.
  const careerLines = Object.freeze({
    studying: ['Estoy con {course}. El sofá no entra en el temario.', 'Estudio {course}. Subrayar cuenta como deporte, ¿no?', 'Con {course} voy fino. El descanso lo llevo de matrícula.'],
    examToday: ['Hoy tengo el examen de {course}. No me preguntes ni la hora.', 'Examen de {course} hoy. He desayunado apuntes.', 'Hoy me examino de {course}. Que el club rece por mis neuronas.'],
    examTomorrow: ['Mañana tengo el examen de {course}… hoy salgo solo cinco minutos.', 'Mañana cae {course}. He puesto los apuntes debajo de la almohada.', 'Examen de {course} mañana. El plan de hoy es sobrevivir al temario.'],
    passed: ['¡He aprobado {course}! Que alguien enmarque el milagro.', '{course}, aprobado. Mi boli pide una subida de sueldo.', 'He sacado {course}. Ya puedo presumir con fundamento.'],
    failed: ['He suspendido {course}. El examen tenía manía al club.', '{course} me ha tumbado. Vuelvo en la repesca.', 'Suspenso en {course}. Toca estudiar también lo que no subrayé.'],
    unemployed: ['Busco curro. Experiencia en sofá, nivel experto.', 'Estoy echando currículums. Mi talento aún no tiene nómina.', 'Sin trabajo de momento. El club no paga por calentar silla.'],
    waiting: ['He enviado el currículum. Ahora trabajo de mirar el móvil.', 'Estoy esperando respuesta. Ya he actualizado el correo por deporte.', 'La candidatura sigue en proceso. Mis nervios ya son indefinidos.'],
    hired: ['¡Me han cogido en {company}! Voy a parecer una persona formal.', 'Nuevo curro en {company}. La siesta entra en negociación.', 'Ya soy {title}. Decídselo al que dudó de mi currículum.'],
    employed: ['Trabajo en {company}. Ya tengo excusa oficial para madrugar.', 'Soy {title}. Lo de llegar puntual sigue en prácticas.', 'En {company} me tienen fichado. Literalmente.'],
    working: ['Estoy de turno. El club me espera, la nómina también.', 'Currando en {company}. Mi café ya necesita otro café.', 'Hoy toca ser {title}. La cara de profesional me sale sola.'],
    tired: ['Turno acabado. Tengo las patas en modo avión.', 'He terminado de currar. Que nadie me encargue ni una ronda.', 'Después de este turno, el sofá debería pagarme alquiler.'],
    paid: ['¡He cobrado! Durante tres minutos soy responsable con el dinero.', 'Nómina dentro. El banco y yo volvemos a hablarnos.', 'Turno cobrado. Hoy invito… a mirar el saldo.'],
    promoted: ['¡Ascenso! Mismo Chota, más rango y menos humildad.', 'Me han ascendido. Ya puedo quejarme con categoría.', 'Subo de rango. Mi currículum pide una vitrina.'],
    crisis: ['Mi sector está en crisis. Hasta la máquina de café recorta.', 'Las noticias de mi sector dan miedo. Me agarro al contrato.', 'El sector flojea. Mi plan financiero es no mirar mucho.'],
    boom: ['Mi sector va disparado. Hoy el café sabe a ascenso.', 'El sector está de fiesta. A ver si se entera mi nómina.', 'Mi sector sube. Ya camino como si cotizara en Bolsa.'],
    quit: ['He dejado el curro. Mi jefe y mi despertador están destrozados.', 'Ya no sigo en ese trabajo. El sofá ha aceptado mi candidatura.', 'He dimitido. Hoy mi único turno es el de la ducha.'],
  });
  function careerSituation(data, {now = Date.now(), recent = null} = {}) {
    if (!data) return null;
    if (recent && now - recent.at >= 0 && now - recent.at < 10 * 60000 && careerLines[recent.kind]) return {kind:recent.kind, course:recent.course, ...data.job};
    const course = data.studies?.find(c => c.status === 'studying');
    if (course) {
      const end = Date.parse(course.ends_at), day = time => new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(time));
      const remaining = end - now;
      const kind = remaining >= 0 && remaining <= 24 * 3600000 ? day(end) === day(now) ? 'examToday' : 'examTomorrow' : 'studying';
      return {kind, course:course.name};
    }
    if (data.shift) return {kind:data.shift.done || Date.parse(data.shift.ends_at) <= now ? 'tired' : 'working', ...data.job};
    if (!data.job) return {kind:data.offers?.some(o => o.applied && o.accepted == null && Date.parse(o.answer_at) > now) ? 'waiting' : 'unemployed'};
    return {kind:Number(data.job.sector_factor) < 1 ? 'crisis' : Number(data.job.sector_factor) > 1 ? 'boom' : 'employed', ...data.job};
  }
  function careerLine(data, {random = Math.random(), ...options} = {}) {
    const situation = careerSituation(data, options);
    if (!situation) return null;
    const lines = careerLines[situation.kind];
    return lines[Math.min(lines.length - 1, Math.max(0, Math.floor(random * lines.length)))].replace(/\{(\w+)\}/g, (_, key) => situation[key] || 'el club');
  }
  let careerConfig, careerData = null, careerOwner = null, careerAt = 0, careerPending = null, careerEpoch = 0, recentCareer = null, lastCareerSpeech = -Infinity;
  function resetCareer() { careerEpoch++; careerData=null; careerOwner=null; careerAt=0;careerPending=null;recentCareer=null;lastCareerSpeech=-Infinity; }
  function observeCareer(next) {
    const now=Date.now(), before=careerData;
    const finished=next?.studies?.find(c => ['passed','failed'].includes(c.status) && (before?.studies?.some(old=>old.id===c.id&&old.status==='studying') || Date.parse(c.ends_at) <= now && now-Date.parse(c.ends_at)<10*60000));
    if (finished && !(recentCareer?.kind===finished.status && recentCareer?.course===finished.name)) recentCareer={kind:finished.status,course:finished.name,at:Math.min(now,Date.parse(finished.ends_at)||now)};
    else if (before && !before.job && next?.job) recentCareer={kind:'hired',at:now};
    else if (before?.job && !next?.job) recentCareer={kind:'quit',at:now};
    else if (before?.job && Number(next?.job?.rank)>Number(before.job.rank)) recentCareer={kind:'promoted',at:now};
    careerData=next;careerAt=now;
  }
  async function loadCareer() {
    const owner=careerConfig?.session?.();
    if (!owner) { resetCareer(); return null; }
    if (owner!==careerOwner) { resetCareer();careerOwner=owner; }
    if (careerAt && Date.now()-careerAt<60000) return careerData;
    if (careerPending) return careerPending;
    const token=careerEpoch;
    careerPending=(async()=>{try { const result=await careerConfig.rpc('get_chota_career',{});if(token!==careerEpoch||owner!==careerConfig.session())return null;if(!result.error)observeCareer(result.data);return careerData;} catch {return null;} finally {if(token===careerEpoch)careerPending=null;}})();
    return careerPending;
  }
  async function maybeSpeak({random=Math.random(), now=Date.now()}={}) {
    // The existing room routine calls this; there is no extra timer/polling loop.
    if (random>=.35 || now-lastCareerSpeech<75000) return false;
    const pending=loadCareer(), token=careerEpoch, owner=careerOwner;
    const data=await pending;
    if (token!==careerEpoch || owner!==careerConfig?.session?.() || !data) return false;
    const line=careerLine(data,{now,recent:recentCareer});
    const said=!!globalThis.ChotaRoom?.say?.(line);
    if (said)lastCareerSpeech=now;
    return said;
  }

  const taps = [];
  let pending = null, lastLook = 0, welcomed = false;
  const motionFor = room => globalThis.ChotaRoom?.motion?.(room) || null;
  const mood = () => moodFrom(globalThis.ClubPlus?.snapshot?.()?.story?.season);
  function roomPoint(room, event) {
    const box = room.getBoundingClientRect();
    return box.width ? {x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.width, box} : null;
  }
  function boardZone(room, box) {
    const plan = room.querySelector('.clubhouse-plan:not(.clubhouse-plan-empty)')?.getBoundingClientRect();
    return plan?.width ? {x0: (plan.left - box.left) / box.width, y0: (plan.top - box.top) / box.width, x1: (plan.right - box.left) / box.width, y1: (plan.bottom - box.top) / box.width} : null;
  }
  // A neutral ring marks where he is heading; it never tints yellow.
  function mark(room, point) {
    const ring = document.createElement('i');
    ring.className = 'chota-go-mark'; ring.setAttribute('aria-hidden', 'true');
    ring.style.left = `${point.x * 100}%`; ring.style.top = `${point.y * 100}%`;
    room.append(ring); setTimeout(() => ring.remove(), 900);
  }
  // What the next "notice" of a tap on the Chota should be; read once by the engine.
  function takeTouch() { const value = pending; pending = null; return value; }

  if (typeof document !== 'undefined') {
    document.addEventListener('bb:chota-career-updated', event => { if(careerConfig?.session?.()){careerOwner=careerConfig.session();observeCareer(event.detail);} });
    document.addEventListener('bb:chota-career-action', event => { const {name,result}=event.detail||{}; const kind=name==='chota_collect_shift'?(result?.promoted?'promoted':'paid'):name==='chota_take_job'?'hired':name==='chota_quit_job'?'quit':null;if(kind)recentCareer={kind,at:Date.now()}; });
    document.addEventListener('click', event => {
      const sprite = event.target.closest?.('[data-chota-open]');
      if (sprite) {
        const box = sprite.getBoundingClientRect(), now = performance.now();
        taps.push(now); while (taps.length > 8) taps.shift();
        pending = touchReaction({part: box.height ? (event.clientY - box.top) / box.height : .5, taps: tapCount(taps, now)});
      }
    }, true);
    document.addEventListener('click', event => {
      const room = event.target.closest?.('.clubhouse-room, .chota-viewer-room-scene');
      if (!room || event.defaultPrevented || event.target.closest('button, a, input, select, textarea, [role="button"], dialog')) return;
      const motion = motionFor(room), point = roomPoint(room, event);
      if (!point) return;
      const zone = zoneAt(point.x, point.y, {board: boardZone(room, point.box)});
      if (!zone) return;
      if (!motion?.goTo) return;
      if (zone === 'floor') { if (motion.goTo({x: point.x, y: point.y})) mark(room, point); }
      else motion.visit(zone);
    });
    document.addEventListener('pointermove', event => {
      if (!event.isPrimary || event.pointerType === 'mouse' && event.buttons === 0) return;
      const room = event.target.closest?.('.clubhouse-room, .chota-viewer-room-scene'), now = performance.now();
      if (!room || now - lastLook < 380) return;
      lastLook = now; motionFor(room)?.lookAt?.(event.clientX, event.clientY);
    }, {passive: true});
    document.addEventListener('pointerdown', event => {
      const room = event.target.closest?.('.clubhouse-room, .chota-viewer-room-scene');
      if (room && !event.target.closest('[data-chota-open]')) { lastLook = performance.now(); motionFor(room)?.lookAt?.(event.clientX, event.clientY); }
    }, {passive: true});
    // Opening the wardrobe makes him look that way; a purchase makes him celebrate.
    document.addEventListener('click', event => {
      const wardrobe = event.target.closest?.('.chota-room-wardrobe');
      if (wardrobe) motionFor(wardrobe.closest('.clubhouse-room, .chota-viewer-room-scene'))?.glance?.(wardrobe);
    }, true);
    document.addEventListener('bb:chota-items-updated', () => {
      const room = document.querySelector('.clubhouse-room');
      if (room) setTimeout(() => motionFor(room)?.cheer?.(), 600);
    });
  }
  // Called by app.js once the room is on screen and the engine exists.
  function welcome(motion) {
    if (welcomed || !motion?.welcome) return;
    welcomed = true;
    void loadCareer();
    let lastVisit = null;
    try { const raw = localStorage.getItem(VISIT_KEY); lastVisit = raw === null ? null : Number(raw); localStorage.setItem(VISIT_KEY, String(Date.now())); } catch {}
    const kind = welcomeKind({lastVisit: Number.isFinite(lastVisit) ? lastVisit : null});
    // The room may still be scrolling into view: try a few times, then let it go.
    let tries = 0;
    const attempt = () => { if (!motion.welcome(kind) && ++tries < 5) setTimeout(attempt, 1500); };
    if (kind) setTimeout(attempt, 900);
  }
  globalThis.ChotaInteract = Object.freeze({zoneAt, touchReaction, tapCount, welcomeKind, moodFrom, moodAction, takeTouch, mood, welcome, ZONES, careerSituation, careerLine, careerLines, maybeSpeak, initializeCareer: options => {resetCareer();careerConfig=options;}, resetCareer});
})();
