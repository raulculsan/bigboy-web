/* Shared objective vocabulary. Only server records determine earned progress. */
(() => {
  const metrics = Object.freeze({
    group_messages: Object.freeze({label:'Mensajes en el grupo', unit:'mensajes', hint:'Cada mensaje en el grupo suma, con un máximo de 40 al día. Los adjuntos cuentan; los privados no.'}),
    group_active_days: Object.freeze({label:'Días en la app', unit:'días', hint:'Cuenta cada día que entras en la app, también con sesión guardada. No requiere escribir ni volver a identificarte. Conserva los días registrados para futuros objetivos. Fecha del servidor en Madrid.'}),
    profile_completed: Object.freeze({label:'Completar el perfil', unit:'perfil', hint:'Nombre, foto y biografía. Si el perfil ya está completo al crear el logro, se concede directamente.'}),
    daily_packs_earned: Object.freeze({label:'Sobres diarios conseguidos', unit:'sobres', hint:'Cuenta cada sobre diario acreditado por el servidor después de crear el objetivo. Actualizar el saldo o probar la animación no suma.'}),
    cards_acquired: Object.freeze({label:'Cartas distintas conseguidas', unit:'cartas', hint:'Solo cuentan las cartas que has conseguido de verdad. Las copias repetidas no suman. El progreso y los logros se conservan al descartar y al añadir colecciones.'}),
    cards_explored: Object.freeze({label:'Cartas distintas exploradas', unit:'cartas', hint:'Abre cartas del catálogo en grande. Cada carta suma una sola vez por objetivo; no significa que la hayas conseguido en un sobre.'}),
    special_cards_explored: Object.freeze({label:'Cartas especiales exploradas', unit:'cartas', hint:'Explora cartas de edición Especial. Cada carta distinta suma una vez por objetivo; las legendarias tienen su propia categoría.'}),
    legendary_cards_explored: Object.freeze({label:'Cartas legendarias exploradas', unit:'cartas', hint:'Explora cartas de edición Legendaria. Reabrir o girar la misma carta no vuelve a sumar.'}),
    locations_explored: Object.freeze({label:'Ubicaciones exploradas', unit:'lugares', hint:'Abre cartas de ubicaciones, de cualquier rareza. Cada lugar suma una vez por objetivo. No requiere visitar el lugar físicamente.'}),
    daily_streak_best: Object.freeze({label:'Mejor racha de sobres diarios', unit:'días', hint:'Tu racha más larga recogiendo el sobre diario, contada desde tu historial. Si la racha se rompe, el récord se conserva.'}),
    packs_opened: Object.freeze({label:'Sobres abiertos', unit:'sobres', hint:'Cada sobre abierto suma una vez, desde tu historial. Los sobres guardados sin abrir no cuentan.'}),
    duplicates_discarded: Object.freeze({label:'Repetidas descartadas', unit:'cartas', hint:'Cada copia repetida que cambias por monedas suma una, desde tu historial.'}),
    chota_items_owned: Object.freeze({label:'Objetos para el Chota', unit:'objetos', hint:'Cada objeto o estilo distinto comprado en la tienda del Chota suma una vez, desde tu historial.'}),
    chota_levels_cleared: Object.freeze({label:'Niveles del Chota superados', unit:'niveles', hint:'Fútbol, skate y robot aspirador tienen 5 niveles cada uno. Cada nivel superado suma una vez.'}),
    chota_games_played: Object.freeze({label:'Partidas con el Chota', unit:'partidas', hint:'Cada partida terminada en un juego del Chota suma una.'}),
    chota_weekly_wins: Object.freeze({label:'Retos semanales del Chota', unit:'retos', hint:'Cada semana en la que completas el reto del Chota y cobras su premio suma uno.'}),
  });
  // Trophy ladders: one family per key, climbed step by step from bronze to platinum.
  const tracks = Object.freeze({
    'asistencia':'Asistencia', 'mensajes':'Mensajes', 'racha':'Racha diaria', 'los-nuestros':'Los Nuestros',
    'coleccionista':'Coleccionista', 'leyendas':'Leyendas', 'full-art':'Full Art', 'vice-city':'Vice City', 'halloween':'Halloween', 'wip':'WIP', 'memes':'Memes',
    'abresobres':'Abresobres', 'reciclador':'Reciclador',
    'chota-casa':'Casa del Chota', 'chota-niveles':'Niveles del Chota', 'chota-partidas':'Partidas con el Chota', 'chota-reto':'Reto del Chota',
  });
  const trackLabel = key => tracks[key] || key;
  function validTarget(metric, target) {
    const value = Number(target);
    return Object.hasOwn(metrics, metric) && Number.isInteger(value) && value >= 1 && value <= 100000
      && (metric !== 'profile_completed' || value === 1);
  }
  function objective(rule) {
    if (!rule || !validTarget(rule.metric, rule.target)) return '';
    if (rule.metric === 'profile_completed') return 'Completa tu nombre, foto y biografía';
    const goal = new Intl.NumberFormat('es-ES').format(rule.target);
    const plural = Number(rule.target) !== 1;
    if (rule.metric === 'daily_packs_earned') return `Consigue ${goal} ${plural ? 'sobres diarios' : 'sobre diario'}`;
    if (rule.metric === 'daily_streak_best') return `Recoge el sobre diario ${goal} ${plural ? 'días seguidos' : 'día'}`;
    if (rule.metric === 'packs_opened') return `Abre ${goal} ${plural ? 'sobres' : 'sobre'}`;
    if (rule.metric === 'duplicates_discarded') return `Descarta ${goal} ${plural ? 'cartas repetidas' : 'carta repetida'}`;
    if (rule.metric === 'chota_items_owned') return `Compra ${goal} ${plural ? 'objetos distintos' : 'objeto'} en la tienda del Chota`;
    if (rule.metric === 'chota_levels_cleared') return `Supera ${goal} ${plural ? 'niveles' : 'nivel'} en los juegos del Chota`;
    if (rule.metric === 'chota_games_played') return `Juega ${goal} ${plural ? 'partidas' : 'partida'} con el Chota`;
    if (rule.metric === 'chota_weekly_wins') return `Completa ${goal} ${plural ? 'retos semanales' : 'reto semanal'} del Chota`;
    if (rule.metric === 'group_messages') return `Envía ${goal} ${plural ? 'mensajes' : 'mensaje'} en el grupo · máximo 40 al día`;
    if (rule.metric === 'cards_acquired') {
      const editions = plural ? {common:'comunes',special:'especiales',epic:'épicas',legendary:'legendarias',retro:'retro',full_art:'Full Art',vice_city:'Vice City',halloween:'Halloween',wip:'WIP',meme:'meme'} : {common:'común',special:'especial',epic:'épica',legendary:'legendaria',retro:'retro',full_art:'Full Art',vice_city:'Vice City',halloween:'Halloween',wip:'WIP',meme:'meme'};
      const kinds = {member:'miembros',object:'objetos',location:'ubicaciones'};
      const filters = [rule.edition && editions[rule.edition], rule.kind && `de ${kinds[rule.kind]}`].filter(Boolean).join(' ');
      const scope = rule.collectionKey ? ` · ${rule.collectionName || rule.collectionKey}` : ' · Todas las colecciones';
      return `Consigue ${goal} ${plural ? 'cartas distintas' : 'carta'}${filters ? ' '+filters : ''}${scope}`;
    }
    if (rule.metric === 'locations_explored') return `Explora ${goal} ${plural ? 'ubicaciones distintas' : 'ubicación'}`;
    if (rule.metric.endsWith('cards_explored')) {
      const edition = rule.metric === 'special_cards_explored' ? (plural ? ' especiales' : ' especial')
        : rule.metric === 'legendary_cards_explored' ? (plural ? ' legendarias' : ' legendaria') : '';
      return `Explora ${goal} ${plural ? 'cartas' : 'carta'}${edition}${plural ? ' distintas' : ''}`;
    }
    return `Entra en la app ${goal} ${plural ? 'días distintos' : 'día'}`;
  }
  function progress(rule, record) {
    if (!rule || !validTarget(rule.metric, rule.target)) return null;
    const target = Number(rule.target), raw = Number(record?.value || 0);
    const value = Math.min(target, Math.max(0, Number.isFinite(raw) ? Math.floor(raw) : 0));
    return {value, target, percent:Math.floor(value / target * 100), complete:value === target};
  }
  function pending(definitions, awards, userId) {
    if (!userId) return [];
    const earned = new Set(awards.filter(a=>a.userId === userId).map(a=>String(a.achievementId)));
    return definitions.filter(a=>a.rule && validTarget(a.rule.metric, a.rule.target) && !earned.has(String(a.id)));
  }
  // Only the lowest unearned step of each ladder is a goal; higher steps wait their turn.
  function nextPending(definitions, awards, userId) {
    const open = pending(definitions, awards, userId), lowest = new Map();
    for (const item of open) if (item.trackKey && !(lowest.get(item.trackKey)?.trackStep < item.trackStep)) lowest.set(item.trackKey, item);
    return open.filter(item => !item.trackKey || lowest.get(item.trackKey) === item);
  }
  function ladder(definitions, achievement) {
    if (!achievement?.trackKey) return [];
    return definitions.filter(item => item.trackKey === achievement.trackKey).sort((a,b) => a.trackStep-b.trackStep);
  }
  function orderedPending(definitions, awards, records, userId) {
    const values = new Map((records || []).map(item => [String(item.achievementId), item]));
    const tiers = {bronze:0,silver:1,gold:2,platinum:3};
    return nextPending(definitions, awards, userId).slice().sort((left,right) => {
      const a=progress(left.rule,values.get(String(left.id))), b=progress(right.rule,values.get(String(right.id)));
      return b.percent-a.percent || (a.target-a.value)-(b.target-b.value) || a.target-b.target
        || (tiers[left.tier] ?? 9)-(tiers[right.tier] ?? 9) || String(left.name).localeCompare(String(right.name),'es');
    });
  }
  // This cache only avoids requests; the server is the authority for dates and deduplication.
  function createDailyVisitRecorder({session, visible, rpc, onStatus = () => {}, day = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}) {
    let active = null, cachedUser = null, cachedDay = null;
    const reset = () => { active = null; cachedUser = null; cachedDay = null; onStatus('idle'); };
    function record({force = false} = {}) {
      const userId = session();
      if (!userId || !visible()) return Promise.resolve(false);
      if (active?.userId === userId) return active.promise;
      if (!force && cachedUser === userId && cachedDay === day()) return Promise.resolve(false);
      const request = {userId, promise:null};
      active = request;
      request.promise = (async () => {
        try {
          const {data, error} = await rpc();
          if (active !== request || session() !== userId) return false;
          if (error || !data) {onStatus('error');return false;}
          onStatus('ready');
          cachedUser = userId; cachedDay = data;
          return true;
        } catch { if (active === request && session() === userId) onStatus('error'); return false; } // Offline visits retry; never manufacture progress locally.
        finally { if (active === request) active = null; }
      })();
      return request.promise;
    }
    return Object.freeze({record, reset});
  }
  globalThis.AchievementProgress = Object.freeze({metrics, tracks, trackLabel, validTarget, objective, progress, pending, nextPending, ladder, orderedPending, createDailyVisitRecorder});
})();
