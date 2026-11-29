/* Early shell setup (was inline in index.html; the CSP allows no inline scripts). */
(() => {
  const ios = /iP(?:hone|ad|od)/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const standalone = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  if (!ios || !standalone || !/^https?:$/.test(location.protocol)) return;
  const root = document.documentElement;
  let frame = 0;
  root.dataset.pwaViewport = "ios";
  const sync = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const viewport = window.visualViewport;
      if (viewport && Math.abs(viewport.scale - 1) > .01) return;
      const height = Math.round(viewport?.height || innerHeight);
      const top = Math.max(0, Math.round(viewport?.offsetTop || 0));
      if (height <= 0) return;
      for (const [name, value] of [["--pwa-window-height", `${height}px`], ["--pwa-window-top", `${top}px`]]) {
        if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
      }
    });
  };
  window.addEventListener("resize", sync, {passive:true});
  window.visualViewport?.addEventListener("resize", sync, {passive:true});
  window.visualViewport?.addEventListener("scroll", sync, {passive:true});
  window.addEventListener("pageshow", sync);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { sync(); setTimeout(sync, 200); } });
  sync();
})();
const nativeWebView = location.protocol === "capacitor:" || location.origin === "https://localhost" || Boolean(globalThis.Capacitor?.isNativePlatform?.());
if (nativeWebView && "serviceWorker" in navigator) {
  // Native builds already bundle their shell. Remove workers left by older builds.
  navigator.serviceWorker.getRegistrations().then(registrations =>
    Promise.all(registrations.map(registration => registration.unregister()))).catch(() => {});
}
if (!nativeWebView && "serviceWorker" in navigator) {
  // Asset revisions identify the document actually on screen, including an
  // older document restored by iOS while a newer worker is already active.
  const documentRelease = Math.max(0, ...Array.from(document.querySelectorAll("link[href],script[src]"), element =>
    Number(new URL(element.src || element.href, location.href).searchParams.get("v")?.match(/-(\d+)$/)?.[1]) || 0));
  document.documentElement.dataset.appRelease = String(documentRelease);
  let registration, pendingRelease = 0, lastCheck = 0;
  const dirtyFields = new Map();
  let safeUntil = Date.now() + 30000, scheduled = false;
  const editable = element => element?.matches?.("input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]),textarea,[contenteditable=true]");
  const interacted = () => { safeUntil = 0; };
  for (const type of ["pointerdown", "keydown", "scroll"]) document.addEventListener(type, interacted, {capture:true, passive:true});
  document.addEventListener("beforeinput", event => {
    const field = event.target;
    if (editable(field) && !dirtyFields.has(field)) dirtyFields.set(field, field.value ?? field.textContent);
  }, true);
  document.addEventListener("input", event => {
    const field = event.target;
    if (editable(field) && !dirtyFields.has(field)) dirtyFields.set(field, field.defaultValue ?? "");
  }, true);
  const applyUpdate = () => {
    if (!pendingRelease || document.hidden || Date.now() > safeUntil || editable(document.activeElement)) return;
    if (document.querySelector("dialog[open],.modal-backdrop.open")) return;
    for (const [field, initial] of dirtyFields) {
      if (!field.isConnected) { dirtyFields.delete(field); continue; }
      if (field.getClientRects().length && (field.value ?? field.textContent) !== initial) return;
    }
    // A failed offline navigation must not cause a refresh loop on resume.
    try {
      if (sessionStorage.getItem("bb-pwa-auto-release") === String(pendingRelease)) return;
      sessionStorage.setItem("bb-pwa-auto-release", String(pendingRelease));
    } catch {}
    location.reload();
  };
  const inspectWorker = worker => {
    if (!worker) return;
    const channel = new MessageChannel();
    const timer = setTimeout(() => channel.port1.close(), 1500);
    channel.port1.onmessage = event => {
      clearTimeout(timer); channel.port1.close();
      const release = Number(String(event.data?.release || "").match(/-v(\d+)$/)?.[1]);
      if (release > documentRelease) { pendingRelease = release; setTimeout(applyUpdate, 150); }
    };
    try { worker.postMessage({type:"BB_GET_RELEASE"}, [channel.port2]); }
    catch { clearTimeout(timer); channel.port1.close(); }
  };
  const watchWorker = worker => {
    if (!worker) return;
    const inspect = () => { if (worker.state === "activated") inspectWorker(worker); };
    worker.addEventListener("statechange", inspect); inspect();
  };
  const checkUpdate = () => {
    applyUpdate();
    if (!registration) return;
    inspectWorker(registration.active);
    if (Date.now() - lastCheck < 60000 || !navigator.onLine) return;
    lastCheck = Date.now();
    void registration.update().catch(() => {});
  };
  const resume = () => { safeUntil = Date.now() + 15000; checkUpdate(); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden) resume(); });
  window.addEventListener("pageshow", event => { if (event.persisted) resume(); });
  window.addEventListener("online", checkUpdate);
  window.addEventListener("load", () => {
    const register = () => {
      if (editable(document.activeElement)) {
        setTimeout(schedule, 2000);
        return;
      }
      navigator.serviceWorker.register("./service-worker.js", {scope:"./", updateViaCache:"none"})
        .then(value => {
          registration = value;
          registration.addEventListener("updatefound", () => watchWorker(registration.installing));
          watchWorker(registration.installing);
          checkUpdate();
        })
        .catch(error => console.warn("No se pudo activar el modo PWA:", error));
    };
    const schedule = () => {
      if (window.requestIdleCallback) requestIdleCallback(register, {timeout:3000});
      else setTimeout(register, 500);
    };
    const afterLaunch = () => { if (!scheduled) { scheduled = true; setTimeout(schedule, 1000); } };
    if (document.documentElement.dataset.launchReady === "true") afterLaunch();
    else document.addEventListener("bb:launch-ready", afterLaunch, {once:true});
    setTimeout(afterLaunch, 10000);
  });
}
