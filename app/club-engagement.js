/* Club moments after login: the birthday gift, the podium celebration, «El mes en el club», «Tu semana en el club»
   and the club-wide notices for a live x2 event and freshly paid prizes.
   Everything is read through RPCs that only return the member's own data. */
(() => {
  'use strict';
  let config = null, running = false, generation = 0;
  const METRIC = {activity: 'actividad', cards: 'cartas nuevas', coins: 'monedas'};
  const UNIT = {activity: ['mensaje', 'mensajes'], cards: ['carta nueva', 'cartas nuevas'], coins: ['moneda', 'monedas']};
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } }
  };
  const rpc = async (name, args) => {
    const {data, error} = await config.rpc(name, args);
    if (error) throw new Error(error.message || 'No disponible');
    return data;
  };
  const plural = (n, [one, many]) => `${Number(n).toLocaleString('es-ES')} ${Number(n) === 1 ? one : many}`;
  const firstName = id => (config.getMember?.(id)?.name || 'Un miembro').split(' ')[0];
  const ordinal = n => `${n}.º`;
  const dayMonth = value => new Date(value).toLocaleDateString('es-ES', {day: 'numeric', month: 'short', timeZone: 'Europe/Madrid'}).replace('.', '').toUpperCase();

  // Wait until no other full-screen journey (update, release notes) is open.
  function whenScreenFree() {
    return new Promise(resolve => {
      const check = () => {
        const open = document.querySelector('dialog.app-update-gate[open]');
        if (!open) { resolve(); return; }
        open.addEventListener('close', () => setTimeout(check, 400), {once: true});
      };
      check();
    });
  }
  function journey(id, copy, notes, onClose) {
    if (!globalThis.ClubReleaseExperience) return Promise.resolve();
    return new Promise(resolve => {
      const view = globalThis.ClubReleaseExperience.create({id, copy, onClose: () => { onClose?.(); setTimeout(() => view.destroy(), 600); resolve(); }});
      view.update({latest_version: '', notes, message: ''}, {});
      view.show();
    });
  }

  // ---- podium celebration
  async function celebrate(token) {
    let rows;
    try { rows = await rpc('my_ranking_celebrations'); } catch { return; }
    if (token !== generation || !rows?.length) return;
    const monthly = rows.some(row => row.period_key.startsWith('month:'));
    const notes = [];
    for (const row of rows) {
      notes.push(`Has quedado ${ordinal(row.place)} en ${METRIC[row.metric] || row.metric} con ${plural(row.score, UNIT[row.metric] || ['punto', 'puntos'])}.`);
      const podium = (row.podium || []).map(entry => firstName(entry.user_id));
      if (podium.length > 1) notes.push(`Podio de ${METRIC[row.metric] || row.metric}: ${podium.slice(0, -1).join(', ')} y ${podium.at(-1)}.`);
    }
    const coins = rows.reduce((sum, row) => sum + Number(row.coins || 0), 0);
    notes.push(`+${plural(coins, ['moneda', 'monedas'])} ya están en tu cartera.`);
    await whenScreenFree();
    if (token !== generation) return;
    await journey('clubPodium', {
      title: '¡AL PODIO!', subtitle: monthly ? 'RANKING DEL MES' : 'RANKING DE LA SEMANA',
      discover: 'Ver tu premio', label: 'Tu premio del ranking', skip: 'Recoger',
      coverArt: 'throne', finishArt: 'trophies',
      finishTitle: 'BIEN JUGADO', finishBody: 'Sigue así para repetir podio.', finishButton: 'Recoger premio'
    }, notes.slice(0, 8), () => { rpc('ack_ranking_celebrations').catch(() => {}); });
  }

  // ---- «Tu semana en el club»: the first time the member opens the app in the following week
  async function weekRecap(token, userId) {
    let recap;
    try { recap = await rpc('member_week_recap'); } catch { return; }
    if (token !== generation || !recap?.week_key) return;
    const key = `bbr.weekRecap.${userId}`;
    if (store.get(key) === recap.week_key) return;
    const notes = [];
    if (recap.messages > 0) notes.push(`${plural(recap.messages, ['mensaje', 'mensajes'])} en el chat del club.`);
    if (recap.packs > 0) notes.push(`${plural(recap.packs, ['sobre abierto', 'sobres abiertos'])} esta semana.`);
    if (recap.new_cards > 0) notes.push(`${plural(recap.new_cards, ['carta nueva', 'cartas nuevas'])} para tu colección.`);
    if (recap.rank_activity) notes.push(`Puesto ${recap.rank_activity} en el ranking de actividad.`);
    if (recap.rank_cards && recap.rank_cards <= 3) notes.push(`Puesto ${recap.rank_cards} en el ranking de cartas nuevas.`);
    if (recap.coins > 0) notes.push(`${plural(recap.coins, ['moneda ganada', 'monedas ganadas'])}.`);
    if (recap.streak > 1) notes.push(`Llevas una racha de ${recap.streak} días.`);
    if (!notes.length) { store.set(key, recap.week_key); return; }
    await whenScreenFree();
    if (token !== generation) return;
    const end = new Date(new Date(recap.ends_at).getTime() - 1);
    await journey('clubWeekRecap', {
      title: 'TU SEMANA', subtitle: `${dayMonth(recap.starts_at)} – ${dayMonth(end)}`,
      discover: 'Ver tu semana', label: 'Tu semana en el club',
      finishTitle: 'A POR OTRA SEMANA', finishBody: 'El club sigue. Nos vemos dentro.', finishButton: 'Entrar al club'
    }, notes.slice(0, 8), () => store.set(key, recap.week_key));
  }

  // ---- Birthday: on your own birthday (calendar) the club gives you boosted packs, once a year
  async function birthday(token) {
    let gift;
    try { gift = await rpc('claim_birthday_gift'); } catch { return; }
    if (token !== generation || !gift?.packs) return;
    void globalThis.DailyPacks?.refresh?.(true);
    await whenScreenFree();
    if (token !== generation) return;
    await journey('clubBirthday', {
      title: '¡FELIZ CUMPLEAÑOS!', subtitle: 'DE PARTE DEL CLUB',
      discover: 'Abrir tu regalo', label: 'Tu regalo de cumpleaños', skip: 'Recoger',
      coverArt: 'packs', finishArt: 'room-close',
      finishTitle: 'QUE LO DISFRUTES', finishBody: 'Tus sobres te esperan en la colección.', finishButton: 'Ir a mis sobres'
    }, [`${plural(gift.packs, ['sobre mejorado', 'sobres mejorados'])} de regalo.`, 'Cada uno trae al menos una épica o mejor.'], () => {});
  }

  // ---- «El mes en el club»: the last complete month, once, during the first days of the next one
  const RARITY = {meme: 'Meme', wip: 'WIP', halloween: 'Halloween', vice_city: 'Vice City', full_art: 'Full Art', legendary: 'Legendaria', epic: 'Épica'};
  const MONTHS = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
  async function monthRecap(token, userId) {
    const day = Number(new Date().toLocaleDateString('en-GB', {day: 'numeric', timeZone: 'Europe/Madrid'}));
    if (day > 10) return;
    const key = `bbr.monthRecap.${userId}`;
    let recap;
    try { recap = await rpc('club_month_recap'); } catch { return; }
    if (token !== generation || !recap?.month_key || store.get(key) === recap.month_key) return;
    const notes = [];
    const club = [recap.plans > 0 && plural(recap.plans, ['plan', 'planes']), recap.birthdays > 0 && plural(recap.birthdays, ['cumpleaños', 'cumpleaños'])].filter(Boolean);
    if (club.length) notes.push(`${club.join(' y ')} en el club.`);
    if (recap.messages > 0) notes.push(`${plural(recap.messages, ['mensaje', 'mensajes'])} en el chat.`);
    if (recap.top_talker?.name) notes.push(`Quien más habló: ${String(recap.top_talker.name).split(' ')[0]} (${plural(recap.top_talker.messages, ['mensaje', 'mensajes'])}).`);
    for (const item of (recap.rare_cards || []).slice(0, 2)) {
      const name = globalThis.CardCollection?.catalog?.find(card => card.id === item.card_id)?.name || 'una carta';
      notes.push(`Carta ${RARITY[item.edition] || 'rara'}: ${name}, para ${String(item.name || 'alguien').split(' ')[0]}.`);
    }
    if (recap.bolsa && Number.isFinite(Number(recap.bolsa.change))) {
      const change = Number(recap.bolsa.change);
      notes.push(change === 0 ? 'La Bolsa terminó el mes igual que lo empezó.' : `La Bolsa ${change > 0 ? 'subió' : 'bajó'} un ${Math.abs(change).toLocaleString('es-ES')} %.`);
    }
    const me = recap.me || {};
    const mine = [me.messages > 0 && plural(me.messages, ['mensaje', 'mensajes']), me.packs > 0 && plural(me.packs, ['sobre', 'sobres']), me.new_cards > 0 && plural(me.new_cards, ['carta nueva', 'cartas nuevas'])].filter(Boolean);
    if (mine.length) notes.push(`Tú: ${mine.join(', ')}${me.rank_activity ? `; puesto ${me.rank_activity} en actividad` : ''}.`);
    if (!notes.length) { store.set(key, recap.month_key); return; }
    await whenScreenFree();
    if (token !== generation) return;
    const month = MONTHS[Number(recap.month_key.slice(-2)) - 1] || '';
    await journey('clubMonthRecap', {
      title: 'EL MES EN EL CLUB', subtitle: month,
      discover: 'Ver el mes', label: 'Resumen del mes',
      coverArt: 'room', finishArt: 'trophies',
      finishTitle: 'A POR OTRO MES', finishBody: 'Lo que viene lo hacemos juntos.', finishButton: 'Entrar al club'
    }, notes.slice(0, 8), () => store.set(key, recap.month_key));
  }

  // ---- club-wide notices: the server sends each one once, whoever triggers it
  async function announce(token) {
    try {
      const event = await rpc('current_pack_event');
      const now = Date.now();
      if (token === generation && event?.id && new Date(event.starts_at).getTime() <= now && new Date(event.ends_at).getTime() > now) {
        const key = `bbr.announced.event.${event.id}`;
        if (!store.get(key)) { store.set(key, '1'); await config.dispatch?.('pack_event', String(event.id)); }
      }
    } catch { /* optional */ }
    try {
      const period = await rpc('latest_prize_period');
      if (token === generation && period) {
        const key = `bbr.announced.prize.${period}`;
        if (!store.get(key)) { store.set(key, '1'); await config.dispatch?.('ranking_prize', period); }
      }
    } catch { /* optional */ }
  }

  globalThis.ClubEngagement = Object.freeze({
    initialize(options) { config = options; },
    async start() {
      const userId = config?.session?.();
      if (!userId || running) return;
      running = true;
      const token = ++generation;
      try {
        await announce(token);
        await birthday(token);
        await celebrate(token);
        await monthRecap(token, userId);
        await weekRecap(token, userId);
      } finally { if (token === generation) running = false; }
    },
    reset() { generation++; running = false; document.querySelectorAll('#clubPodium,#clubWeekRecap,#clubMonthRecap,#clubBirthday').forEach(node => node.remove()); }
  });
})();
