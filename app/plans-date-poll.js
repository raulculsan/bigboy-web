/* Plan date proposals and foreground reminders. Server RPCs own permissions. */
(() => {
  'use strict';
  let config, timer;
  const pending = new Set(), sessionReminders = new Set();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const madridDay = value => new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Madrid'}).format(new Date(value));
  const uid = () => config?.getUser?.()?.id;
  const isOpen = event => Boolean(event?.datePollOpen ?? event?.date_poll_open);
  function setupEditor() {
    const dates = document.getElementById('eventDateFields');
    if (!dates || document.getElementById('eventVoteDay')) return;
    const section = document.createElement('section');
    section.id = 'eventDatePollEditor'; section.className = 'plan-date-editor';
    section.innerHTML = '<label class="plan-date-toggle"><input type="checkbox" id="eventVoteDay"><span>Votar el día</span></label><div id="eventDatePollFields" hidden><p>Propón entre 2 y 4 días distintos, con más de 24 horas de antelación.</p><div data-plan-date-inputs></div><button type="button" class="secondary-button" data-plan-date-add>Añadir día</button></div>';
    dates.before(section);
    section.querySelector('input').addEventListener('change', syncEditor);
    section.querySelector('[data-plan-date-add]').addEventListener('click', () => { addDate(); syncEditor(); });
    section.addEventListener('click', e => { const button=e.target.closest('[data-plan-date-remove]'); if(button && section.querySelectorAll('[data-plan-date-value]').length>2){button.closest('.plan-date-input').remove();syncEditor();} });
    resetEditor();
  }
  function addDate(value='') {
    const root=document.querySelector('[data-plan-date-inputs]');
    if(!root || root.children.length>=4)return;
    const row=document.createElement('div');row.className='plan-date-input';
    row.innerHTML='<label><span></span><input type="datetime-local" data-plan-date-value></label><button type="button" class="text-button" data-plan-date-remove>Quitar</button>';
    row.querySelector('input').value=value;root.append(row);
  }
  function resetEditor() {
    setupEditor();
    const toggle=document.getElementById('eventVoteDay'), root=document.querySelector('[data-plan-date-inputs]');
    if(!toggle || !root)return;
    const form=document.getElementById('eventForm');if(form)delete form.dataset.planDatePollPending;
    toggle.checked=false;root.replaceChildren();addDate();addDate();syncEditor();
  }
  function syncEditor() {
    const section=document.getElementById('eventDatePollEditor');if(!section)return;
    const birthday=document.getElementById('eventType')?.value==='birthday';
    const editing=Boolean(document.getElementById('eventId')?.value) && !document.getElementById('eventForm')?.dataset.planDatePollPending;
    section.hidden=birthday || editing;
    const active=!section.hidden && document.getElementById('eventVoteDay').checked;
    document.getElementById('eventDatePollFields').hidden=!active;
    document.getElementById('eventDateFields').hidden=birthday || active;
    document.getElementById('eventStartsAt').required=!birthday && !active;
    const inputs=section.querySelectorAll('[data-plan-date-value]');
    inputs.forEach((input,index)=>{input.required=active;input.disabled=!active;input.previousElementSibling.textContent=`Día ${index+1}`;input.closest('.plan-date-input').querySelector('button').hidden=inputs.length<=2;});
    section.querySelector('[data-plan-date-add]').hidden=inputs.length>=4;
  }
  function editorOptions() {
    if(!document.getElementById('eventVoteDay')?.checked || document.getElementById('eventDatePollEditor')?.hidden)return null;
    const inputs=[...document.querySelectorAll('[data-plan-date-value]')];
    const dates=inputs.map(input=>new Date(input.value));
    if(dates.length<2 || dates.length>4)throw new Error('Propón entre 2 y 4 días.');
    if(dates.some(date=>!Number.isFinite(+date) || +date<=Date.now()+86400000))throw new Error('Todos los días deben tener más de 24 horas de antelación.');
    if(new Set(dates.map(madridDay)).size!==dates.length)throw new Error('Elige días distintos para la votación.');
    return dates.map(date=>date.toISOString()).sort();
  }
  function markup(event) { return isOpen(event)?`<section class="plan-date-poll" data-plan-date-poll="${esc(event.id)}" aria-label="Votar el día"><p role="status">Cargando días…</p></section>`:''; }
  async function mount(root=document) {
    if(!config?.db || !uid())return;
    await Promise.all([...root.querySelectorAll('[data-plan-date-poll]')].map(async node => {
      const owner=uid();
      try {const {data,error}=await config.db.rpc('get_plan_date_poll',{p_event:node.dataset.planDatePoll});if(error)throw error;if(uid()!==owner||!node.isConnected)return;render(node,data);}
      catch(error){if(node.isConnected)node.innerHTML=`<p role="status">${esc(error.message || 'No se pudieron cargar los días.')}</p><button type="button" data-plan-date-retry>Reintentar</button>`;}
    }));
  }
  function render(node,poll) {
    node._datePoll=poll;
    if(!poll){node.innerHTML='<p>No hay una votación de días para este plan.</p>';return;}
    if(!poll.open){node.innerHTML='<p>Día elegido. Actualizando el plan…</p>';void config?.onChange?.();return;}
    node.innerHTML=`<h3>¿Qué días te vienen bien?</h3><p>Puedes marcar más de uno.</p><div class="plan-date-options">${poll.options.map(option=>`<div class="plan-date-option"><button type="button" data-plan-date-vote="${esc(option.id)}" aria-pressed="${Boolean(option.mine)}"><span>${esc(new Date(option.starts_at).toLocaleString('es-ES',{timeZone:'Europe/Madrid',weekday:'long',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}</span><strong>${option.votes} ${option.votes===1?'voto':'votos'}${option.mine?' · Te viene bien':''}</strong></button><div class="plan-date-voters">${(option.voters||[]).map(id=>{const member=config.getMember?.(id), name=member?.name || (id===uid()?'Tú':'Miembro del club');return `<span title="${esc(name)}" aria-label="${esc(name)}">${member&&config.avatar?config.avatar(member):esc(name.charAt(0))}</span>`;}).join('')}</div>${poll.can_choose?`<button type="button" class="plan-date-choose" data-plan-date-choose="${esc(option.id)}">Elegir este día</button>`:''}</div>`).join('')}</div><p class="group-interaction-status" role="status" data-plan-date-status></p>`;
  }
  async function mutate(node,option,choose) {
    const poll=node._datePoll, owner=uid();if(!poll || pending.has(node) || !owner)return;
    const focused=document.activeElement?.closest('[data-plan-date-vote],[data-plan-date-choose]');
    const focusAttribute=focused?.hasAttribute('data-plan-date-vote')?'data-plan-date-vote':'data-plan-date-choose';
    pending.add(node);node.querySelectorAll('button').forEach(button=>button.disabled=true);
    try {
      const ids=poll.options.filter(item=>String(item.id)===option?!item.mine:item.mine).map(item=>item.id);
      const {data,error}=await config.db.rpc(choose?'choose_plan_date':'vote_plan_date',choose?{p_event:poll.event_id,p_option:option}:{p_event:poll.event_id,p_option_ids:ids});
      if(error)throw error;if(uid()!==owner||!node.isConnected)return;
      if(data)render(node,data);else await mount(node.parentElement);
    } catch(error){if(node.isConnected){const status=node.querySelector('[data-plan-date-status]');if(status)status.textContent=error.message || 'No se pudo guardar. Vuelve a intentarlo.';}}
    finally {pending.delete(node);node.querySelectorAll('button').forEach(button=>button.disabled=false);if(focused && node.isConnected)node.querySelector(`[${focusAttribute}="${option}"]`)?.focus({preventScroll:true});}
  }
  async function checkReminders() {
    const owner=uid();if(!owner || document.hidden || globalThis.navigator?.onLine===false || !config?.dispatch || !config?.db)return;
    for(const event of config.getEvents?.()||[]) {
      const delta=+new Date(event.startsAt)-Date.now();
      if(event.eventType==='birthday' || isOpen(event) || !(delta>0 && delta<=7200000))continue;
      const key=`bbr:plan-reminder:${owner}:${event.id}`, flight=`reminder:${key}`;
      let saved=sessionReminders.has(key);try{saved ||= localStorage.getItem(key)==='1';}catch{}
      if(saved || pending.has(flight))continue;
      pending.add(flight);
      try {const result=await config.dispatch('plan_reminder',String(event.id));if(result && !result.error && owner===uid()){sessionReminders.add(key);try{localStorage.setItem(key,'1');}catch{}}}catch{}finally{pending.delete(flight);}
    }
  }
  document.addEventListener('click',event=>{const button=event.target.closest?.('button'),node=button?.closest('[data-plan-date-poll]');if(!node)return;if(button.hasAttribute('data-plan-date-retry'))void mount(node.parentElement);else if(button.dataset.planDateVote)void mutate(node,button.dataset.planDateVote,false);else if(button.dataset.planDateChoose)void mutate(node,button.dataset.planDateChoose,true);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){void checkReminders();void mount();}});
  globalThis.PlanDatePoll=Object.freeze({init(options){config=options;setupEditor();clearInterval(timer);timer=setInterval(()=>{void checkReminders();void mount();},180000);void checkReminders();},setupEditor,resetEditor,syncEditor,editorOptions,isOpen,markup,mount,checkReminders});
})();
