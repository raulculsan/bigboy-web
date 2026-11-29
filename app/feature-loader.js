/* Load optional surfaces when they are opened; the shared shell stays immediately usable.
   The pinned ?v stays compatible; &startup identifies this loader release.
   Explicit ordering preserves the classic-script globals used by the native/offline app. */
(() => {
  'use strict';
  const registry = {
    chat: {styles:[], scripts:['chat-themes.js?v=20261116-epicos-v2-668']},
    collection: {styles:['album.css?v=20261126-search-749'], scripts:['album.js?v=20261126-startup-752']},
    admin: {styles:['admin-grants.css?v=20261115-perfil-638','admin-console.css?v=20261112-inicio-627','achievement-admin.css?v=20261103-admin-557'], scripts:['achievement-admin.js?v=20261103-admin-557','admin-errors.js?v=20261111-errores-626','admin-grants.js?v=20261124-coins-731','admin-console.js?v=20261126-startup-752']},
    games: {styles:['chota-games.css?v=20261126-startup-752'], scripts:['chota-games.js?v=20261124-coins-731']},
    tickets: {styles:['tickets.css?v=20261102-theme-510'], scripts:['tickets.js?v=20261112-inicio-627']},
    spotify: {styles:['spotify-player.css?v=20261103-news-music-554'], scripts:['spotify-player.js?v=20261112-inicio-627']}
  };
  const loaded = new Set(), pending = new Map(), assets = new Map(), initializers = new Map();
  function asset(url, style) {
    if (assets.has(url)) return assets.get(url);
    const promise = new Promise((resolve, reject) => {
      const node = document.createElement(style ? 'link' : 'script');
      if (style) { node.rel = 'stylesheet'; node.href = url; }
      else { node.src = url; node.async = false; }
      node.dataset.featureAsset = 'true';
      const timer = setTimeout(() => fail(), 15000);
      const fail = () => { clearTimeout(timer); node.remove(); assets.delete(url); reject(new Error('No se pudo cargar esta sección. Comprueba la conexión y vuelve a intentarlo.')); };
      node.onload = () => { clearTimeout(timer); resolve(); };
      node.onerror = fail;
      if (style) document.head.insertBefore(node, [...document.querySelectorAll('[data-feature-style]')].find(anchor => anchor.dataset.featureStyle === url) || document.querySelector('link[href^="visual-system.css"]'));
      else document.head.append(node);
    });
    assets.set(url, promise);
    return promise;
  }
  function load(name) {
    if (loaded.has(name)) return Promise.resolve();
    if (pending.has(name)) return pending.get(name);
    const feature = registry[name];
    if (!feature) return Promise.resolve();
    const promise = (async () => {
      await Promise.all((feature.styles || []).map(url => asset(url, true)));
      for (const url of feature.scripts || []) await asset(url, false);
      for (const initialize of initializers.get(name) || []) await initialize();
      loaded.add(name);
    })().finally(() => pending.delete(name));
    pending.set(name, promise);
    return promise;
  }
  // Remember every lifecycle call, including reset, in order. Keep the facade
  // installed while scripts evaluate so calls arriving during download/replay
  // cannot jump ahead of their initialization. Afterwards access is synchronous.
  function lazyService(globalName, feature, {remember=[], actions=[], quiet=[], values={}}) {
    const queue = [];
    let implementation, ready = false, generation = 0, actionTail = Promise.resolve();
    const facade = {...values};
    const invoke = (method, args) => implementation?.[method]?.(...args);
    for (const method of [...remember, 'reset']) facade[method] = (...args) => {
      if (method === 'reset' || method === 'disconnect') generation++;
      if (ready) return invoke(method, args);
      queue.push([method, args]);
    };
    for (const method of actions) facade[method] = (...args) => {
      // Serialize actions as well as lifecycle calls; a slow first action must
      // finish before the next action starts. Failure never poisons the tail.
      const token = generation;
      const result = actionTail.then(async () => { await load(feature); if (token === generation) return invoke(method, args); });
      actionTail = result.catch(() => {});
      return result.catch(error => { feedback(error.message, () => facade[method](...args)); });
    };
    for (const method of quiet) facade[method] = (...args) => ready ? invoke(method, args) : undefined;
    Object.defineProperty(globalThis, globalName, {
      configurable: true,
      get: () => ready ? implementation : facade,
      set: value => { implementation = value; }
    });
    const hooks = initializers.get(feature) || [];
    hooks.push(async () => {
      if (!implementation) throw new Error(`No se pudo iniciar ${globalName}. Vuelve a intentarlo.`);
      while (queue.length) {
        const [method, args] = queue[0];
        await invoke(method, args);
        queue.shift();
      }
      ready = true;
    });
    initializers.set(feature, hooks);
    return facade;
  }
  lazyService('AdminGrants','admin',{remember:['initialize','render','didNavigate'],actions:['open']});
  lazyService('AdminErrors','admin',{actions:['show']});
  lazyService('ChatThemes','chat',{remember:['init','sync','close'],actions:[]});
  lazyService('ClubSpotify','spotify',{remember:['disconnect'],actions:['mount']});
  lazyService('CardAlbum','collection',{remember:['configure','update','didNavigate','catalogUpdated'],actions:['open','openCollection','openOffline'],quiet:['close','closeOffline'],values:{icon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c-3-2-7-2-10-1v15c3-1 7-1 10 1 3-2 7-2 10-1V4c-3-1-7-1-10 1Zm0 0v15M5 8h4M5 11h4M15 8h4M15 11h4"/></svg>'}});
  lazyService('ClubSeasons','collection',{remember:['initialize'],actions:['refresh']});
  const gamesFacade = lazyService('ChotaGames','games',{remember:['initialize'],actions:['open','openGame','mountWeeklyChallenge']});
  gamesFacade.mount = mountGamesEntry;
  lazyService('Tickets','tickets',{remember:['init','render'],actions:['refresh','show'],quiet:['back'],values:{activeId:()=>null,isLoaded:()=>false}});
  // The album's public entry and catalog listener must exist before its viewer.
  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-card-album]');
    if (trigger && !loaded.has('collection')) void globalThis.CardAlbum.open(trigger);
  });
  document.addEventListener('bb:card-catalog-updated', event => {
    if (!loaded.has('collection')) globalThis.CardAlbum.catalogUpdated(event.detail);
  });
  // Presentation applies to everyone; the console itself is created only for
  // an authorized account. Calls before download retain their original order.
  globalThis.AdminConsole = {
    apply: settings => globalThis.ClubPresentation.apply(settings),
    create(options) {
      let instance, tail = Promise.resolve();
      const get = () => instance ||= globalThis.AdminConsole.create(options);
      const call = (method, args) => {
        tail = tail.then(async () => { await load('admin'); return get()[method]?.(...args); })
          .catch(error => feedback(error.message, () => call(method, args)));
        return tail;
      };
      return {
        apply: settings => globalThis.ClubPresentation.apply(settings),
        sync: (...args) => instance ? instance.sync(...args) : options.allowed() ? call('sync', args) : undefined,
        didNavigate: (...args) => instance?.didNavigate(...args),
        refreshStats: (...args) => instance?.refreshStats(...args),
        toggleMenu: (...args) => call('toggleMenu', args),
      };
    }
  };
  function mountGamesEntry(container){
    if(!container)return;
    const root=container;
    root.classList.add('chota-arcade-entry');
    root.innerHTML='<button type="button" data-chota-arcade aria-label="Juegos de El Chota" title="Juegos de El Chota"><svg viewBox="0 0 28 24" aria-hidden="true"><path d="M8 6h12c3 0 4 3 5 9s-2 7-5 3l-2-2h-8l-2 2c-3 4-6 3-5-3S5 6 8 6Z"/><path d="M8 9v6m-3-3h6"/><circle cx="19" cy="10" r="1"/><circle cx="22" cy="13" r="1"/></svg></button>';
    root.querySelector('button').addEventListener('click',()=>globalThis.ChotaGames.open());
  }
  globalThis.AchievementAdmin = {
    create(options) {
      let instance;
      const get = () => instance ||= globalThis.AchievementAdmin.create(options);
      const hooks = initializers.get('admin') || []; hooks.push(get); initializers.set('admin',hooks);
      return {
        render() { if (loaded.has('admin')) get().render(); },
        async openCreate(...args) { try { await load('admin'); get().openCreate(...args); } catch (error) { feedback(error.message); } },
        async openAssignments(...args) { try { await load('admin'); get().openAssignments(...args); } catch (error) { feedback(error.message); } },
        closeCreate() { instance?.closeCreate(); }, closeAssignments() { instance?.closeAssignments(); }
      };
    }
  };
  function forRoute(id) {
    if (['chat','privados','seccion-chat'].includes(id)) return 'chat';
    if (id === 'ayuda') return 'tickets';
    if (['sobres','album','catalogo'].includes(id)) return 'collection';
    if (id === 'administracion' || id.startsWith('admin-') || ['crear-logro','asignar-logro','editar-usuario'].includes(id)) return 'admin';
    return null;
  }
  let notice;
  function feedback(message, retry) {
    notice ||= Object.assign(document.createElement('div'),{className:'feature-load-notice'});
    notice.setAttribute('role','status'); notice.replaceChildren(document.createTextNode(message));
    if (retry) { const button = document.createElement('button'); button.type='button'; button.textContent='Reintentar'; button.onclick=()=>{notice.remove();retry();}; notice.append(button); }
    const close = document.createElement('button'); close.type='button'; close.textContent='Cerrar'; close.onclick=()=>notice.remove(); notice.append(close);
    document.body.append(notice);
  }
  // Two animation frames let the shell paint before idle work competes for CPU.
  const warm = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    const run = () => { void load('chat').then(() => load('collection')).catch(() => {}); };
    if (globalThis.requestIdleCallback) requestIdleCallback(run, {timeout:4000});
    else setTimeout(run, 1500);
  }));
  if (document.readyState === 'complete') warm();
  else globalThis.addEventListener('load', warm, {once:true});
  globalThis.ClubFeatures = Object.freeze({load,feedback,routeReady:id=>!forRoute(id)||forRoute(id)==='chat'||loaded.has(forRoute(id)),forRoute:id=>load(forRoute(id))});
})();
