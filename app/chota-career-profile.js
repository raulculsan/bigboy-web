/* Public career summary: RPC decides visibility; profile mounts are race safe. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let config, epoch=0;
  const cache=new Map(), mounts=new WeakMap();
  function render(data, name) {
    if (!data) return '';
    const rank=Math.max(0,Math.min(4,Number(data.job?.rank)||0));
    return `<section class="profile-chota-career" aria-label="${esc(`El Chota de ${name}`)}"><h3>El Chota de ${esc(name)}</h3>${data.job?`<p class="profile-chota-job"><strong>${esc(data.job.title)}</strong> en ${esc(data.job.company)} <span>· Promoción ${rank}/4</span></p>`:'<p>Buscando su próximo trabajo</p>'}${data.working?'<p>Trabajando ahora</p>':data.studying?`<p>Estudiando ${esc(data.studying)}</p>`:''}${data.studies?.length?`<ul class="profile-chota-studies" aria-label="Estudios aprobados">${data.studies.map(name=>`<li>${esc(name)}</li>`).join('')}</ul>`:''}</section>`;
  }
  function reset() {epoch++;cache.clear();}
  async function mount(root, member) {
    if (!root) return;
    const token={}, generation=epoch, owner=config?.session?.(), target=member.authId;
    mounts.set(root,token);
    root.querySelector('.profile-chota-career')?.remove();
    if (member.hidden || !owner || !target) return;
    const key=`${owner}:${target}`, saved=cache.get(key);
    let data=saved?.data;
    try {
      if (!saved || Date.now()-saved.at>60000) {
        const result=await config.rpc('get_member_chota_career',{target});
        if (result.error) return;
        data=result.data;
        if (generation!==epoch || owner!==config.session()) return;
        cache.set(key,{data,at:Date.now()});
      }
      if (generation!==epoch || owner!==config.session() || mounts.get(root)!==token || !root.isConnected) return;
      const markup=render(data,member.name);
      if (markup) root.insertAdjacentHTML('beforeend',markup);
    } catch { /* A profile remains usable if its optional career is unavailable. */ }
  }
  if(typeof document!=='undefined')document.addEventListener('bb:chota-career-updated',()=>cache.clear());
  globalThis.ChotaCareerProfile=Object.freeze({render,mount,reset,initialize(options){reset();config=options;}});
})();
