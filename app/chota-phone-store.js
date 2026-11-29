'use strict';
// ChotaStore and the bank apps of the Chota's phone. The phone (chota-career.js) asks this module for
// the installed apps, the store and bank screens, and hands it the taps it does not know.
(() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
  const num = value => Number(value || 0).toLocaleString('es-ES');
  const BANKS = ['chotander', 'bbchota', 'chotabank', 'revochota', 'suizo'];
  const CORE = {jobs: 'ChotaJobs', campus: 'ChotaCampus', bolsa: 'Bolsa', elecciones: 'Elecciones'};
  const ABOUT = {
    jobs: 'Ofertas, candidaturas y turnos del Chota.',
    campus: 'Cursos y exámenes para subir de nivel.',
    bolsa: 'El Corro BB: precios, noticias y tu cartera.',
    elecciones: 'Vota cada mes al partido que gobierna el mundo del Chota.'
  };
  const MOVES = {bank_bonus: 'Plus de nómina', bank_interest: 'Intereses', bank_cashback: 'Devolución de compras', bank_fee: 'Comisión semanal'};
  const storeMark = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 10h20l-2 18H8zM11 10V8a5 5 0 0 1 10 0v2"/><path d="M12 19l3 3 6-6" stroke-linecap="round"/></svg>';
  const bankMark = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 12 16 5l12 7zM6 13v11m5-11v11m5-11v11m5-11v11m5-11v11M4 27h24"/></svg>';
  // Original symbols shared by the store, the home screen and each bank header.
  const bankSymbol = path => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
  const bankMarks = Object.freeze({
    chotander: bankSymbol('<rect x="4" y="7" width="24" height="20" rx="4"/><path d="M4 12h24m-6 6h6M10 20l3 3 5-6M9 7V4h12v3"/>'),
    bbchota: bankSymbol('<rect x="5" y="5" width="18" height="23" rx="3"/><path d="M10 5v23m5-17h3m-3 5h3"/><circle cx="24" cy="22" r="6"/><path d="M24 19v6m-2-3h4"/>'),
    chotabank: bankSymbol('<path d="m16 3 3.3 8.5 9.2.5-7.2 5.8 2.5 8.9L16 21.5l-7.8 5.2 2.5-8.9L3.5 12l9.2-.5z"/>'),
    revochota: bankSymbol('<rect x="3" y="7" width="26" height="19" rx="4"/><path d="M3 13h26M8 21h6m8-2h2"/>'),
    suizo: bankSymbol('<rect x="5" y="4" width="22" height="24" rx="3"/><circle cx="16" cy="16" r="6"/><path d="M16 10v12m-6-6h12M8 9h1m14 14h1"/>')
  });
  const markForBank = id => bankMarks[id] || bankMark;
  let coreMarks = {};
  let phone = null, loading = false, busy = false, notice = '', error = false, pending = null, rpc = null, rerender = () => {}, token = 0;

  const bank = id => phone?.banks?.find(b => b.id === id);
  const installed = id => {
    if (!phone) return id in CORE;
    return !!phone.apps?.find(a => a.id === id)?.installed;
  };
  const name = id => CORE[id] || bank(id)?.name || id;
  const myBank = () => phone?.account?.bank || null;
  const nextChange = () => phone?.account?.next_change_at ? Date.parse(phone.account.next_change_at) : 0;
  const canChange = () => !phone?.account || nextChange() <= Date.now();
  const day = at => new Date(at).toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid'});
  const time = at => new Date(at).toLocaleDateString('es-ES', {day: 'numeric', month: 'short', timeZone: 'Europe/Madrid'});

  async function refresh() {
    if (!rpc || loading) return;
    const id = ++token; loading = true;
    try { const result = await rpc('get_chota_phone'); if (id !== token) return; phone = result; error = false; if (notice && !busy) notice = ''; }
    catch { if (id !== token) return; error = true; notice = 'No se ha podido cargar ChotaStore.'; }
    finally { if (id === token) loading = false; rerender(); }
  }

  async function act(name, args, done) {
    if (busy) return;
    busy = true; notice = ''; error = false; rerender();
    try { phone = await rpc(name, args); notice = done; }
    catch (failure) { error = true; notice = failure?.message || 'No se ha podido completar.'; }
    finally { busy = false; pending = null; rerender(); }
  }

  // The government's rules change what the banks may give or charge (interest, fees, the Swiss hiding).
  const rule = key => Number(phone?.rules?.[key] ?? 1);
  const eff = b => ({...b, value: b.perk === 'interest' ? b.value * rule('interest') : b.perk === 'tax_shelter' ? b.value * rule('tax_shelter') : b.value, fee: Math.round(b.fee * rule('bank_fees'))});
  const ruleNote = b => {
    const notes = [];
    if (b.fee && rule('bank_fees') < 1) notes.push(rule('bank_fees') === 0 ? 'comisiones prohibidas' : 'comisiones rebajadas');
    if (b.perk === 'interest' && rule('interest') !== 1) notes.push(rule('interest') > 1 ? 'tipos de interés altos' : 'tipos de interés bajos');
    if (b.perk === 'tax_shelter' && rule('tax_shelter') < 1) notes.push('persigue los paraísos fiscales');
    return notes.length && phone?.rules?.party ? `Con el Gobierno de ${phone.rules.party}: ${notes.join(', ')}.` : '';
  };
  const pct = v => num(Math.round(v * 1000) / 10);
  const perkLine = raw => { const b = eff(raw); return b.perk === 'salary' ? `+${pct(b.value)} % en cada turno`
    : b.perk === 'sale_rate' ? `+${pct(b.value)} puntos al vender cartas`
    : b.perk === 'interest' ? `${pct(b.value)} % semanal hasta ${num(Math.floor(b.cap * b.value))} monedas`
    : b.perk === 'cashback' ? `${pct(b.value)} % de lo gastado, hasta ${num(b.cap)}`
    : `Oculta el ${pct(b.value)} % a Hacienda`; };
  const feeLine = raw => { const b = eff(raw); return b.fee ? `Comisión: ${num(b.fee)} monedas cada lunes` : 'Sin comisiones'; };

  const status = () => notice ? `<p class="career-status" role="${error ? 'alert' : 'status'}">${esc(notice)}</p>` : '';

  function storeView() {
    if (!phone) return `<p class="career-empty">${loading ? 'Abriendo ChotaStore…' : 'No se ha podido cargar ChotaStore.'}</p>${loading ? '' : '<button type="button" data-store-refresh>Reintentar</button>'}`;
    const row = (id, mark, title, text, extra = '') => {
      const on = installed(id), locked = id === myBank();
      return `<li class="store-app"><span class="store-app-icon store-icon-${esc(id)}" aria-hidden="true">${mark}</span><span class="store-app-text"><strong>${esc(title)}</strong><small>${esc(text)}</small>${extra}</span>${locked ? '<span class="store-app-state">Tu banco</span>' : `<button type="button" ${on ? `data-store-remove="${esc(id)}"` : `data-store-install="${esc(id)}"`} ${busy ? 'disabled' : ''} aria-label="${on ? 'Eliminar' : 'Instalar'} ${esc(title)}">${on ? 'Eliminar' : 'Obtener'}</button>`}</li>`;
    };
    return `${status()}<h3 tabindex="-1">Apps del Chota</h3><ul class="store-list">${Object.keys(CORE).map(id => row(id, coreMarks[id] || '', CORE[id], ABOUT[id])).join('')}</ul>
      <h3>Bancos</h3><p class="career-muted">Puedes tener la app de todos, pero solo ser cliente de uno. Cambiar de banco: una vez por semana.</p>
      <ul class="store-list">${phone.banks.map(b => row(b.id, markForBank(b.id), b.name, b.tagline, `<small class="store-app-perk">${esc(perkLine(b))} · ${esc(feeLine(b))}</small>${ruleNote(b) ? `<small class="store-app-rule">${esc(ruleNote(b))}</small>` : ''}`)).join('')}</ul>`;
  }

  function bankView(id) {
    const b = bank(id);
    if (!b) return `<p class="career-empty">${loading ? 'Abriendo…' : 'No se ha podido cargar el banco.'}</p>`;
    const mine = myBank() === id, other = myBank() && !mine ? bank(myBank()) : null;
    const preview = mine && phone.preview;
    const moves = (phone.movements || []).filter(m => m.bank === id || (m.reason === 'bank_bonus' && id === 'chotander'));
    const action = mine
      ? (canChange() ? `<button type="button" data-bank-leave ${busy ? 'disabled' : ''}>Cerrar la cuenta</button>` : `<p class="career-muted">Podrás cambiar de banco a partir del ${esc(day(nextChange()))}.</p>`)
      : canChange() ? `<button type="button" class="bank-join" data-bank-join="${esc(id)}" ${busy ? 'disabled' : ''}>${other ? `Cambiarme desde ${esc(other.name)}` : 'Hacerme cliente'}</button>`
      : `<p class="career-muted">Ya eres cliente de ${esc(other?.name || 'otro banco')}. Podrás cambiarte a partir del ${esc(day(nextChange()))}.</p>`;
    const confirm = pending ? `<section class="career-confirm" role="alertdialog" aria-modal="true" aria-labelledby="bankConfirmTitle"><h3 id="bankConfirmTitle" tabindex="-1">${pending.bank ? `¿Hacerte cliente de ${esc(bank(pending.bank).name)}?` : `¿Cerrar tu cuenta en ${esc(b.name)}?`}</h3><p>${pending.bank ? `${esc(perkLine(bank(pending.bank)))}. ${esc(feeLine(bank(pending.bank)))}.${other ? ` Dejarás ${esc(other.name)} y sus ventajas.` : ''}` : 'Perderás sus ventajas.'} No podrás volver a cambiar de banco en 7 días.</p><div><button type="button" data-bank-cancel>Cancelar</button><button type="button" data-bank-confirm>${pending.bank ? 'Abrir cuenta' : 'Cerrar cuenta'}</button></div></section>` : '';
    return `${status()}<section class="bank-card bank-${esc(id)}"><span class="bank-card-mark" aria-hidden="true">${markForBank(id)}</span><p class="bank-account">${esc(b.account)}</p><h3 tabindex="-1">${esc(b.name)}</h3><p>${esc(b.tagline)}</p></section>
      ${mine ? `<section class="bank-balance" aria-label="Cuenta corriente"><p class="bank-balance-label">Cuenta corriente</p><p class="bank-balance-amount"><strong>${num(phone.balance)}</strong> monedas</p>${phone.preview ? `<p class="bank-balance-next">${phone.preview.earn ? `+${num(phone.preview.earn)}` : ''}${phone.preview.earn && phone.preview.fee ? ' · ' : ''}${phone.preview.fee ? `−${num(phone.preview.fee)} de comisión` : ''}${phone.preview.earn || phone.preview.fee ? ' el lunes' : 'Sin movimientos previstos el lunes'}</p>` : ''}</section>` : `<p class="bank-balance-hint career-muted">Hazte cliente para ver aquí tu cuenta corriente.</p>`}
      <dl class="bank-terms"><div><dt>Ventaja</dt><dd>${esc(perkLine(b))}</dd></div><div><dt>Comisión</dt><dd>${eff(b).fee ? `${num(eff(b).fee)} monedas cada lunes` : "Ninguna"}</dd></div><div><dt>Estado</dt><dd>${mine ? 'Eres cliente' : 'No eres cliente'}</dd></div></dl>${ruleNote(b) ? `<p class="bank-rule">${esc(ruleNote(b))}</p>` : ''}
      ${preview && (b.perk === 'interest' || b.perk === 'cashback' || b.fee) ? `<section class="bank-week"><h4>Este lunes</h4><p>${b.perk === 'interest' ? `Intereses: +${num(preview.earn)}` : b.perk === 'cashback' ? `Devolución: +${num(preview.earn)}` : ''}${b.fee ? `${b.perk === 'interest' || b.perk === 'cashback' ? ' · ' : ''}Comisión: −${num(preview.fee)}` : ''}</p><small class="career-muted">Se liquida cada lunes de madrugada.</small></section>` : ''}
      ${action}
      ${mine || moves.length ? `<h4>Movimientos</h4>${moves.length ? `<ul class="bank-moves">${moves.map(m => `<li><span>${esc(MOVES[m.reason] || m.reason)}<small>${esc(time(m.at))}</small></span><strong class="${m.delta > 0 ? 'bank-credit' : 'bank-debit'}">${m.delta > 0 ? '+' : '−'}${num(Math.abs(m.delta))}</strong></li>`).join('')}</ul>` : '<p class="career-muted">Aún no hay movimientos.</p>'}` : ''}
      ${confirm}`;
  }

  // Returns true when the tap belonged to ChotaStore or a bank app.
  function handle(button) {
    if (button.hasAttribute('data-store-refresh')) { void refresh(); return true; }
    if (button.hasAttribute('data-store-install')) { const id = button.dataset.storeInstall; void act('set_chota_phone_app', {p_app: id, p_installed: true}, `${name(id)} ya está en el móvil.`); return true; }
    if (button.hasAttribute('data-store-remove')) { const id = button.dataset.storeRemove; void act('set_chota_phone_app', {p_app: id, p_installed: false}, `${name(id)} se ha quitado del móvil.`); return true; }
    if (button.hasAttribute('data-bank-join')) { pending = {bank: button.dataset.bankJoin}; rerender(); return true; }
    if (button.hasAttribute('data-bank-leave')) { pending = {bank: null}; rerender(); return true; }
    if (button.hasAttribute('data-bank-cancel')) { pending = null; rerender(); return true; }
    if (button.hasAttribute('data-bank-confirm')) { const target = pending?.bank ?? null; void act('set_chota_bank', {p_bank: target}, target ? `Ya eres cliente de ${name(target)}.` : 'Cuenta cerrada.'); return true; }
    return false;
  }

  globalThis.BBRChotaPhoneStore = Object.freeze({
    configure(options) { coreMarks = options.marks || coreMarks; rpc = options.rpc; rerender = options.render || rerender; },
    refresh, installed, handle, storeView, bankView, storeMark, bankMark, markForBank, BANKS,
    myBank: () => myBank(),
    isBank: id => BANKS.includes(id),
    isStoreApp: id => id === 'store' || BANKS.includes(id),
    name: id => id === 'store' ? 'ChotaStore' : name(id),
    homeBanks: () => BANKS.filter(installed).map(id => ({id, name: name(id).replace(/ del Chota$/, ''), mine: myBank() === id})),
    leave() { pending = null; notice = ''; error = false; },
    reset() { token++; phone = null; loading = false; busy = false; pending = null; notice = ''; error = false; }
  });
})();
