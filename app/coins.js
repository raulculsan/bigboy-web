/* Shared presentation only. Coin balances remain authoritative server values. */
(() => {
  'use strict';
  const format = value => new Intl.NumberFormat('es-ES', {useGrouping:"always", maximumFractionDigits:0}).format(Number(value) || 0);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mark = () => '<svg class="bb-coin-mark" viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="14.5" fill="#b8a27b" stroke="#77684f"/><circle cx="16" cy="16" r="11.5" stroke="#f1e8d6" stroke-opacity=".65"/><path d="M8 10h4a3 3 0 0 1 2.2 5 3.5 3.5 0 0 1-1.7 7H8V10Zm3 3v2h1a1 1 0 0 0 0-2h-1Zm0 5v1h1.5a1 1 0 0 0 0-2H11v1Zm6-8h4a3 3 0 0 1 2.2 5 3.5 3.5 0 0 1-1.7 7H17V10Zm3 3v2h1a1 1 0 0 0 0-2h-1Zm0 5v1h1.5a1 1 0 0 0 0-2H20v1Z" fill="#302b23"/><path class="bb-coin-glint" d="M7 13a10 10 0 0 1 12-7" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0"/></svg>';
  function render(value, {size='inline', label='monedas', signed=false}={}) {
    const amount = Number(value), known = value !== null && value !== undefined && Number.isFinite(amount);
    return `<span class="bb-money bb-money--${['inline','wallet','reward'].includes(size)?size:'inline'}"${known?` data-coin-value="${amount}"`:''}>${mark()}<strong class="bb-money-amount">${known ? `${signed && amount>=0?'+':''}${format(amount)}` : '—'}</strong>${label?` <span class="bb-money-unit">${escape(label)}</span>`:''}</span>`;
  }
  // For plain copy only; never interpret supplied HTML or decorate editable content.
  function text(value) {
    return escape(value).replace(/([+−-]?\d[\d.,]*) (monedas?)(?![\w])/g, (_, raw, unit) => render(Number(raw.replace(/\./g,'').replace(',','.').replace('−','-')), {label:unit,signed:raw[0]==='+'}));
  }
  const reduced = () => typeof document === 'undefined' || document.hidden || document.documentElement.dataset.motionQuality === 'low' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const running = new Set();
  const counters = new WeakMap();
  function stop() { for (const finish of [...running]) finish(); }
  function animate(node, frames, duration=620) {
    if(reduced() || !node.animate)return;
    const animation=node.animate(frames,{duration,easing:'cubic-bezier(.2,.7,.2,1)'});
    const finish=()=>{animation.cancel();running.delete(finish);node.remove();};running.add(finish);animation.onfinish=finish;
  }
  function effect(delta, target) {
    if(!delta || reduced() || !target?.getBoundingClientRect)return;
    const rect=target.getBoundingClientRect();if(!rect.width || !rect.height)return;
    const host=target.closest('dialog[open]') || [...document.querySelectorAll('dialog[open]')].at(-1) || document.body;
    const layer=document.createElement('span');layer.className='bb-coin-effects';layer.setAttribute('aria-hidden','true');host.append(layer);
    const tag=document.createElement('span');tag.className='bb-coin-delta';tag.textContent=`${delta>0?'+':'−'}${format(Math.abs(delta))}`;
    Object.assign(tag.style,{left:`${rect.left+rect.width/2}px`,top:`${rect.top}px`});layer.append(tag);
    animate(tag,[{transform:'translate(-50%,0)',opacity:0},{transform:'translate(-50%,-12px)',opacity:1,offset:.25},{transform:`translate(-50%,${delta>0?'-30':'24'}px)`,opacity:0}],760);
    if(delta>0)for(let i=0;i<4;i++){
      const coin=document.createElement('span');coin.className='bb-coin-particle';coin.innerHTML=mark();layer.append(coin);
      Object.assign(coin.style,{left:`${rect.left+rect.width/2}px`,top:`${rect.top+rect.height/2}px`});
      animate(coin,[{transform:`translate(${(i-1.5)*19}px,58px) scale(.65)`,opacity:0},{transform:`translate(${(i-1.5)*12}px,28px) scale(.85)`,opacity:.9,offset:.35},{transform:'translate(0,0) scale(.4)',opacity:0}],680+i*45);
    }
    const cleanup=()=>{layer.remove();running.delete(cleanup);};running.add(cleanup);setTimeout(cleanup,900);
  }
  function set(node, value, options={}) {
    if(!node)return;
    counters.get(node)?.();
    const previous=Number(node.dataset.coinBalance), valid=node.hasAttribute('data-coin-balance');
    const next=Number(value), known=value!==null&&value!==undefined&&Number.isFinite(next);
    if(valid && known && previous===next && node.querySelector('.bb-money'))return;
    node.innerHTML=render(known?next:null,options);
    if(!known){delete node.dataset.coinBalance;return;}
    node.dataset.coinBalance=String(next);
    if(!valid || previous===next || reduced())return;
    const amount=node.querySelector('.bb-money-amount'), start=performance.now();let frame;
    const finish=()=>{cancelAnimationFrame(frame);amount.textContent=format(next);amount.style.transform='';amount.style.opacity='';running.delete(finish);counters.delete(node);};running.add(finish);counters.set(node,finish);
    const tick=now=>{if(reduced()||!node.isConnected){finish();return;}const t=Math.min(1,(now-start)/540), eased=1-Math.pow(1-t,3);amount.textContent=format(Math.round(previous+(next-previous)*eased));amount.style.transform=`translateY(${(1-eased)*(next>previous?5:-5)}px)`;amount.style.opacity=String(.65+.35*eased);if(t<1)frame=requestAnimationFrame(tick);else finish();};frame=requestAnimationFrame(tick);
    effect(next-previous,node);
  }
  if(typeof document!=='undefined'){
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',stop);
    new MutationObserver(()=>{if(document.documentElement.dataset.motionQuality==='low')stop();}).observe(document.documentElement,{attributes:true,attributeFilter:['data-motion-quality']});
    // A single restrained glint, separated by at least 45 seconds; never a CSS loop.
    setInterval(()=>{if(reduced())return;const marks=[...document.querySelectorAll('.bb-money--wallet .bb-coin-mark')].filter(n=>n.getBoundingClientRect().width);const coin=marks[0];if(coin?.animate){const a=coin.querySelector('.bb-coin-glint').animate([{transform:'translateY(1px)',opacity:0},{transform:'translateY(0)',opacity:.85},{transform:'translateY(-1px)',opacity:0}],{duration:700});const finish=()=>{a.cancel();running.delete(finish);};running.add(finish);a.onfinish=finish;}},45000);
  }
  globalThis.ClubCoins=Object.freeze({format,mark,render,text,set,effect});
})();
