/* Account applications: drafts stay only in this page; passwords are never stored or visible to admins. */
(() => {
 'use strict';
 function create(api) {
  const GOOGLE_REQUEST='bb-google-application';
  let googleApplicant=null;
  let applicant, review, busy=false, owner=null, generation=0, requests=[];
  const text=(node,value)=>{node.textContent=value;if(value&&node.matches('.request-feedback')&&node.closest('.request-public-dialog[open]'))requestAnimationFrame(()=>{if(node.isConnected)node.scrollIntoView?.({block:'nearest',behavior:'instant'});});};
  const show=node=>{if(node.classList.contains('request-public-dialog'))preparePublicDialog(node);if(globalThis.ClubMotion?.openDialog)globalThis.ClubMotion.openDialog(node);else if(!node.open)node.showModal();if(node.classList.contains('request-public-dialog'))updatePublicViewport();};
  async function invoke(action,values={}) {
   if(!api.client)throw new Error('El servicio de acceso no está disponible.');
   // Mailed links return to where the request started: the app or the web.
   const origin=['submit','submit-google','recover'].includes(action)?{origin:window.Capacitor?.isNativePlatform?.()?'app':'web'}:{};
   const {data,error}=await api.client.functions.invoke('account-requests',{body:{action,...values,...origin}});
   if(error){let detail='';try{detail=(await error.context?.json())?.error||'';}catch{}throw new Error(detail||'No se pudo conectar con las solicitudes. Inténtalo más tarde.');}
   if(data?.error)throw new Error(data.error);return data;
  }
  const submitFor=form=>form.querySelector('[type=submit]')||document.querySelector(`button[form="${form.id}"]`);
  let publicId=0,viewportFrame=0,nativeKeyboardHeight=0,viewportBaseline=window.innerHeight;
  const viewport=window.visualViewport;
  function updatePublicViewport(){
   viewportFrame=0;
   const dialogs=Array.from(document.querySelectorAll('.request-public-dialog[open]'));
   document.documentElement.classList.toggle('request-viewport',dialogs.length>0);
   if(!dialogs.length)return;
   const editing=dialogs.some(node=>node.contains(document.activeElement)&&document.activeElement.matches('input,textarea'));
   const height=Math.min(window.innerHeight,viewport?.height||window.innerHeight);
   if(!editing&&!nativeKeyboardHeight)viewportBaseline=window.innerHeight;
   const available=Math.max(1,Math.round(Math.min(height,nativeKeyboardHeight?viewportBaseline-nativeKeyboardHeight:height)));
   dialogs.forEach(node=>{
    node.style.setProperty('--request-viewport-height',`${available}px`);
    node.style.setProperty('--request-viewport-top',`${Math.max(0,Math.round(viewport?.offsetTop||0))}px`);
    node.classList.toggle('motion-paused',document.hidden);
   });
  }
  const scheduleViewport=()=>{if(!viewportFrame)viewportFrame=requestAnimationFrame(updatePublicViewport);};
  viewport?.addEventListener('resize',scheduleViewport,{passive:true});
  viewport?.addEventListener('scroll',scheduleViewport,{passive:true});
  window.addEventListener('resize',scheduleViewport,{passive:true});
  window.addEventListener('keyboardWillShow',event=>{nativeKeyboardHeight=Math.max(0,event.keyboardHeight??event.detail?.keyboardHeight??0);updatePublicViewport();});
  ['keyboardWillHide','keyboardDidHide'].forEach(name=>window.addEventListener(name,()=>{nativeKeyboardHeight=0;scheduleViewport();}));
  document.addEventListener('visibilitychange',updatePublicViewport);
  function preparePublicDialog(node){
   const content=node.querySelector('.request-content'),actions=node.querySelector('.request-actions');
   Array.from(node.children).filter(child=>!child.matches('.request-dialog-head,.request-scroll,.request-actions')).forEach(child=>content.append(child));
   content.querySelectorAll('h2').forEach(title=>{title.classList.add('app-update-echo');title.dataset.echo=title.textContent;});
   // A form-associated submit remains available outside the scrolling fields.
   // Native validation, Enter, and the existing submit listener still own submission.
   content.querySelectorAll('form').forEach(form=>{
    if(!form.id)form.id=`request-public-form-${++publicId}`;
    const button=form.querySelector('[type=submit]');
    if(button){actions.replaceChildren(button);button.setAttribute('form',form.id);}
   });
   const standalone=content.querySelector('[data-confirm-request]');
   if(standalone)actions.replaceChildren(standalone);
   actions.hidden=!actions.children.length;
   node.querySelectorAll('input[name=username],input[type=email]').forEach(input=>{input.setAttribute('autocapitalize','none');input.setAttribute('autocorrect','off');});
   node.querySelectorAll('input').forEach(input=>input.setAttribute('enterkeyhint',input.name==='confirmation'?'send':'next'));
   scheduleViewport();
  }
  function makeDialog(label,publicFlow=true) {
   const node=document.createElement('dialog');node.className='account-request-dialog';node.setAttribute('aria-label',label);
   node.innerHTML=publicFlow?`<div class="request-dialog-head"><button type="button" data-request-close autofocus><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6M8 12h13"/></svg>Volver</button></div><div class="request-scroll"><div class="request-gaze" aria-hidden="true"><img src="icons/mascot/chota-v2/chota-request-gaze-v1.webp?v=20261130-request-gaze-716" alt="" width="2172" height="724" draggable="false"></div><div class="request-atmosphere" aria-hidden="true"><div class="app-update-rays"></div><div class="app-update-mist"></div><div class="request-dust"></div></div><div class="request-content"></div><footer class="request-legal"><a href="privacidad.html">Privacidad</a><span aria-hidden="true">·</span><a href="terminos.html">Términos</a><span aria-hidden="true">·</span><span>© 2026 The Big Boy Rules</span></footer></div><div class="request-actions"></div>`:`<div class="request-dialog-head"><span class="eyebrow">BIG BOY · ACCESO</span><button type="button" data-request-close aria-label="Cerrar">×</button></div>`;
   if(publicFlow){
    node.classList.add('request-public-dialog');
    const scroll=node.querySelector('.request-scroll');
    let scrollFrame=0;
    scroll.addEventListener('scroll',()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;node.style.setProperty('--request-gaze-shift',`${Math.min(scroll.scrollTop*.24,56)}px`);node.style.setProperty('--request-gaze-opacity',`${Math.max(0,1-scroll.scrollTop/260)}`);});},{passive:true});
    node.addEventListener('keydown',event=>{if(event.key==='Tab')node.classList.add('has-keyboard-focus');});
    node.addEventListener('pointerdown',()=>node.classList.remove('has-keyboard-focus'),{passive:true});
    node.addEventListener('close',scheduleViewport);
    node.addEventListener('focusin',scheduleViewport);
    node.addEventListener('focusout',scheduleViewport);
   }
   const dismiss=()=>globalThis.ClubMotion?.closeDialog?void globalThis.ClubMotion.closeDialog(node):node.close();
   node.addEventListener('click',event=>{if(event.target.closest('[data-request-close]')){if(!busy)dismiss();}});
   node.addEventListener('cancel',event=>{event.preventDefault();if(!busy)dismiss();});document.body.append(node);return node;
  }
  async function openApplication() {
   if(!applicant){
    applicant=makeDialog('Solicitar una cuenta');
    applicant.insertAdjacentHTML('beforeend',`<h2>Solicita tu acceso.</h2><p class="request-intro">Cuéntanos quién eres. La administración revisará tu solicitud y recibirás su decisión por correo.</p><div class="request-identity-choice"><button type="button" data-request-google>Continuar con Google</button><span>o solicita acceso con tu correo</span></div><form class="account-request-form"><label>Tu nombre<input name="displayName" autocomplete="name" maxlength="60" required placeholder="Nombre y apellidos"></label><label>Correo electrónico<input name="email" type="email" autocomplete="email" maxlength="254" required placeholder="tu@email.com"></label><label>Nombre de usuario<div class="request-username"><span>@</span><input name="username" autocomplete="username" minlength="3" maxlength="32" pattern="[a-zA-Z0-9._-]{3,32}" required placeholder="tuusuario"></div></label><label>Contraseña<input name="password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><small class="request-password-hint">Mínimo 8 caracteres y un símbolo. No puede contener tu nombre ni usuario.</small><label>Repite la contraseña<input name="confirmation" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></label><label class="request-honeypot" aria-hidden="true">Web<input name="website" tabindex="-1" autocomplete="off"></label><p class="request-feedback" role="status" aria-live="polite"></p><button type="submit" class="login-submit">Enviar solicitud</button><small class="request-footnote">Te enviaremos un enlace para verificar tu correo. Tu cuenta se activará cuando administración la apruebe.</small></form>`);
    applicant.addEventListener('submit',async event=>{
     event.preventDefault();if(busy)return;const form=event.target,values=Object.fromEntries(new FormData(form)),feedback=form.querySelector('.request-feedback');
     if(values.password!==values.confirmation){text(feedback,'Las contraseñas no coinciden.');return;}
     delete values.confirmation;busy=true;submitFor(form).disabled=true;text(feedback,'Enviando…');
     try{const result=await invoke(googleApplicant?'submit-google':'submit',googleApplicant?Object.fromEntries(Object.entries(values).filter(([k])=>k!=='email')):values);if(googleApplicant){googleApplicant=null;sessionStorage.removeItem(GOOGLE_REQUEST);await api.client.auth.signOut();}form.reset();form.querySelectorAll('label,small,.request-password-hint,button').forEach(n=>n.hidden=true);submitFor(form).hidden=true;text(feedback,result.message);feedback.classList.add('request-success');}
     catch(error){text(feedback,error.message);}finally{busy=false;submitFor(form).disabled=false;}
    });
    applicant.addEventListener('close',()=>{if(googleApplicant){googleApplicant=null;sessionStorage.removeItem(GOOGLE_REQUEST);void api.client.auth.signOut();}});
   }
   const form=applicant.querySelector('form');form.querySelectorAll('label,small,button').forEach(n=>n.hidden=false);form.querySelector('.request-feedback').classList.remove('request-success');text(form.querySelector('.request-feedback'),'');if(submitFor(form))submitFor(form).hidden=false;show(applicant);
   const email=form.elements.email;email.readOnly=!!googleApplicant;form.querySelector('.request-footnote').textContent='Te enviaremos un enlace para verificar tu correo. Tu cuenta se activará cuando administración la apruebe.';if(googleApplicant){email.value=googleApplicant.email;form.querySelector('.request-footnote').textContent='Google ya ha verificado tu correo. Administración debe aprobar la solicitud antes de que puedas entrar.';}
   const submit=submitFor(form);submit.disabled=true;
   try{const status=await invoke('configuration');if(!status.configured)text(form.querySelector('.request-feedback'),'La recepción de solicitudes se está preparando. Vuelve a intentarlo más tarde.');submit.disabled=!status.configured;}catch(error){text(form.querySelector('.request-feedback'),error.message);submit.disabled=true;}
  }
  function requestRow(item) {
   const card=document.createElement('article');card.className='request-review-card';
   const heading=document.createElement('div');heading.className='request-review-person';
   const mark=document.createElement('span');mark.className='request-avatar';text(mark,item.display_name.slice(0,1).toUpperCase());
   const info=document.createElement('div'),name=document.createElement('strong'),username=document.createElement('small'),email=document.createElement('span');
   text(name,item.display_name);text(username,`@${item.username}`);text(email,item.email);info.append(name,username,email);heading.append(mark,info);card.append(heading);
   const meta=document.createElement('p');meta.className='request-review-meta';text(meta,`${new Date(item.created_at).toLocaleDateString('es-ES',{day:'numeric',month:'short'})} · ${({pending_email:'Correo pendiente de verificar',pending:'Correo verificado',approving:'Aprobación pendiente de completar',rejecting:'Rechazo pendiente de completar',approved:'Cuenta creada',rejected:'Solicitud rechazada'})[item.status]||item.status}`);card.append(meta);
   const controls=document.createElement('div');controls.className='request-review-actions';
   const button=(label,action)=>{const node=document.createElement('button');node.type='button';text(node,label);node.dataset.requestAction=action;node.dataset.requestId=item.id;controls.append(node);};
   if(item.status==='pending_email')button('Reenviar verificación','resend-verification');
   if(['pending','approving'].includes(item.status))button(item.status==='approving'?'Completar aprobación':'Aceptar solicitud','approve');
   if(item.status==='pending'&&item.admin_email_status!=='sent')button('Reintentar aviso a administración','retry-admin');
   if(['pending','rejecting'].includes(item.status))button(item.status==='rejecting'?'Completar rechazo':'Rechazar','reject');
   if(['approved','rejected'].includes(item.status)&&item.email_status!=='sent'){const warning=document.createElement('small');text(warning,'Aviso por correo pendiente de envío.');card.append(warning);button('Reintentar correo','retry');}
   card.append(controls);return card;
  }
  const reviewHosts=()=>Array.from(document.querySelectorAll('[data-request-review]'));
  function render() {
   const pending=requests.filter(r=>!['approved','rejected'].includes(r.status)),old=requests.filter(r=>['approved','rejected'].includes(r.status));
   for(const host of reviewHosts()){
    const list=host.querySelector('.request-review-list');list.replaceChildren();
    if(!pending.length){const empty=document.createElement('p');empty.className='request-empty';text(empty,'No hay solicitudes de cuenta pendientes.');list.append(empty);}
    pending.forEach(r=>list.append(requestRow(r)));
    if(old.length){const details=document.createElement('details'),summary=document.createElement('summary');text(summary,`Revisadas · ${old.length}`);details.append(summary,...old.map(requestRow));list.append(details);}
   }
   document.querySelectorAll('[data-request-count]').forEach(node=>{text(node,String(pending.length));node.hidden=!pending.length;});
  }
  function reviewFeedback(message){for(const host of reviewHosts())text(host.querySelector('.request-feedback'),message);}
  async function refresh() {
   if(!api.canManage()||!api.owner())return;
   const current=api.owner(),ticket=++generation;
   try{const result=await invoke('list');if(ticket!==generation||api.owner()!==current||!api.canManage())return;requests=result.requests||[];render();reviewFeedback(result.configured?'':'El correo de solicitudes todavía está pendiente de configuración.');}
   catch(error){if(api.owner()===current)reviewFeedback(error.message);}
  }
  async function openReview() {
   if(!api.canManage())return;
   if(!review){review=makeDialog('Solicitudes de cuenta',false);review.classList.add('request-review-dialog');review.insertAdjacentHTML('beforeend','<h2>Solicitudes de acceso.</h2><div data-request-review><p class="request-intro">Las solicitudes aparecen desde que se envían. El correo debe estar verificado antes de aceptar y activar la cuenta.</p><p class="request-feedback" role="status" aria-live="polite"></p><div class="request-review-list"></div></div>');}
   render();reviewFeedback('Cargando solicitudes…');show(review);await refresh();
  }
  document.addEventListener('click',async event=>{
   const refreshButton=event.target.closest('[data-request-refresh]');
   if(refreshButton&&api.canManage()){if(busy)return;refreshButton.disabled=true;try{reviewFeedback('Actualizando…');await refresh();}finally{refreshButton.disabled=false;}return;}
   const button=event.target.closest('[data-request-action]');if(!button||busy||!api.canManage())return;
   if(button.dataset.requestAction==='reject'&&!button.dataset.confirm){button.dataset.confirm='true';text(button,'Confirmar rechazo');return;}
   busy=true;document.querySelectorAll('[data-request-action],[data-request-refresh]').forEach(n=>n.disabled=true);const current=api.owner();reviewFeedback('Guardando…');
   try{const result=await invoke(button.dataset.requestAction,{id:button.dataset.requestId});if(api.owner()!==current)return;await refresh();if(api.owner()===current)reviewFeedback(result.message||(result.emailSent===false?'La decisión está guardada. El correo está pendiente: puedes reintentarlo.':'Decisión guardada y correo enviado.'));}
   catch(error){if(api.owner()===current)reviewFeedback(error.message);}finally{busy=false;document.querySelectorAll('[data-request-action],[data-request-refresh]').forEach(n=>n.disabled=false);}
  });
  document.addEventListener('club-account-requests-open',()=>{if(api.canManage()){render();reviewFeedback('Actualizando…');void refresh();}});
  function sync() {
   const current=api.canManage()?api.owner():null;if(owner===current)return;owner=current;++generation;requests=[];
   if(!current){review?.close();reviewHosts().forEach(host=>{host.querySelector('.request-review-list').replaceChildren();text(host.querySelector('.request-feedback'),'');});document.querySelectorAll('[data-request-count]').forEach(n=>n.hidden=true);}else void refresh();
  }
  document.addEventListener('click',event=>{if(event.target.closest('[data-request-account]'))void openApplication();if(event.target.closest('[data-open-account-requests]'))void openReview();});
  let confirmation=null,activeVerification='';
  function showVerification(id,token) {
   const key=`${id}.${token}`;if(activeVerification===key&&confirmation?.open)return;
   activeVerification=key;
   if(!confirmation){confirmation=makeDialog('Verificar correo');confirmation.insertAdjacentHTML('beforeend','<h2>Confirma tu correo.</h2><p class="request-intro">Verifica esta dirección para que administración reciba tu solicitud.</p><p class="request-feedback" role="status"></p><button type="button" class="login-submit" data-confirm-request>Confirmar solicitud</button>');
    confirmation.querySelector('[data-confirm-request]').addEventListener('click',async event=>{if(busy)return;busy=true;event.target.disabled=true;const feedback=confirmation.querySelector('.request-feedback');try{const [id,token]=activeVerification.split('.');const result=await invoke('verify',{id,token});text(feedback,result.message);event.target.hidden=true;confirmation.querySelector('[data-open-native]')?.remove();}catch(error){text(feedback,error.message);event.target.disabled=false;}finally{busy=false;}});
   }
   confirmation.querySelector('[data-open-native]')?.remove();
   if(!window.Capacitor?.isNativePlatform?.()){
    const open=document.createElement('a');open.dataset.openNative='';open.className='request-recovery-link';open.textContent='Abrir en la app';open.href=`bigboyrules://account-request/verify?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`;confirmation.append(open);
   }
   const button=confirmation.querySelector('[data-confirm-request]');button.hidden=false;button.disabled=false;text(confirmation.querySelector('.request-feedback'),'');
   show(confirmation);
  }
  const verification=location.hash.match(/^#account-request=([0-9a-f-]{36})\.([0-9a-f-]{72})$/i);
  if(verification){history.replaceState(null,'',location.pathname+location.search);showVerification(verification[1],verification[2]);}
  if(window.Capacitor?.isNativePlatform?.()){
   const bridge=window.Capacitor.registerPlugin('ClubDeepLink');
   const handle=value=>{handleIdentityLink(value);try{const link=new URL(value);if(link.protocol!=='bigboyrules:'||link.hostname!=='account-request'||link.pathname!=='/verify')return;const id=link.searchParams.get('id'),token=link.searchParams.get('token');if(/^[0-9a-f-]{36}$/i.test(id||'')&&/^[0-9a-f-]{72}$/i.test(token||''))showVerification(id,token);}catch{}};
   void bridge.addListener('open',event=>handle(event.url));
   void bridge.consume().then(event=>handle(event.url)).catch(()=>{});
  }
  let recovery;
  function showRecovery(flow='request',token=''){
   if(!recovery){recovery=makeDialog('Recuperar acceso');recovery.addEventListener('close',()=>document.dispatchEvent(new CustomEvent('club-account-action-closed')));recovery.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;const form=event.target,feedback=form.querySelector('.request-feedback'),values=Object.fromEntries(new FormData(form));
    if(values.confirmation!==undefined&&values.password!==values.confirmation){text(feedback,'Las contraseñas no coinciden.');return;}
    busy=true;submitFor(form).disabled=true;
    try{const result=await invoke(form.dataset.flow==='reset'?'reset':form.dataset.flow==='email'?'confirm-email':'recover',form.dataset.flow==='reset'?{token:form.dataset.token,password:values.password}:form.dataset.flow==='email'?{token:form.dataset.token}:{email:values.email});text(feedback,result.message);form.querySelectorAll('label,button').forEach(n=>n.hidden=true);submitFor(form).hidden=true;recovery.querySelector('[data-open-native]')?.remove();delete form.dataset.token;if(form.dataset.flow==='email'){document.dispatchEvent(new CustomEvent('club-contact-confirmed'));try{localStorage.setItem('bb-contact-confirmed',String(Date.now()));}catch{}}}
    catch(error){text(feedback,error.message);}finally{busy=false;submitFor(form).disabled=false;}
   });}
   recovery.querySelector('[data-recovery-content]')?.remove();
   const content=document.createElement('div');content.dataset.recoveryContent='';
   content.innerHTML=`<h2>${flow==='reset'?'Elige tu nueva contraseña.':flow==='email'?'Confirma tu correo.':'Recupera tu acceso.'}</h2><p class="request-intro">${flow==='reset'?'Utiliza una contraseña de al menos 8 caracteres y un símbolo, sin tu nombre ni usuario.':flow==='email'?'Al confirmar, esta dirección quedará vinculada a tu cuenta.':'Te enviaremos un enlace seguro al correo que tengas vinculado.'}</p><form class="account-request-form" data-flow="${flow}">${flow==='reset'?'<label>Nueva contraseña<input name="password" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label><label>Repite la contraseña<input name="confirmation" type="password" minlength="8" maxlength="128" required autocomplete="new-password"></label>':flow==='email'?'':'<label>Correo electrónico<input name="email" type="email" maxlength="254" required autocomplete="email"></label>'}<p class="request-feedback" role="status"></p><button type="submit" class="login-submit">${flow==='reset'?'Guardar contraseña':flow==='email'?'Confirmar correo':'Enviar enlace'}</button></form>`;
   content.querySelector('form').dataset.token=token;
   if(token&&!window.Capacitor?.isNativePlatform?.()){
    const open=document.createElement('a');open.dataset.openNative='';open.className='request-recovery-link';open.textContent='Abrir en la app';open.href=`bigboyrules://account-security/${flow}?token=${encodeURIComponent(token)}`;content.append(open);
   }
   recovery.append(content);show(recovery);
  }
  function handleIdentityLink(value){try{const link=new URL(value);if(link.protocol==='bigboyrules:'&&link.hostname==='account-security'&&['/reset','/email'].includes(link.pathname)&&/^[0-9a-f-]{72}$/i.test(link.searchParams.get('token')||''))showRecovery(link.pathname.slice(1),link.searchParams.get('token'));}catch{}}
  function handleAccountHash(){
   const identityHash=location.hash.match(/^#account-(reset|email)=([0-9a-f-]{72})$/i);
   const requestHash=location.hash.match(/^#account-request=([0-9a-f-]{36})\.([0-9a-f-]{72})$/i);
   if(!identityHash&&!requestHash)return;
   const params=new URLSearchParams(location.search),fromApp=params.get('open')==='app';params.delete('open');
   history.replaceState(null,'',location.pathname+(params.size?`?${params}`:''));
   if(identityHash)showRecovery(identityHash[1],identityHash[2]);else showVerification(requestHash[1],requestHash[2]);
   // Requested in the app: hand the link straight back to it. The page stays as a fallback.
   if(fromApp&&!window.Capacitor?.isNativePlatform?.()){
    const target=identityHash?`bigboyrules://account-security/${identityHash[1]}?token=${encodeURIComponent(identityHash[2])}`:`bigboyrules://account-request/verify?id=${encodeURIComponent(requestHash[1])}&token=${encodeURIComponent(requestHash[2])}`;
    document.querySelectorAll('[data-open-native]').forEach(link=>{link.classList.add('is-primary');link.textContent='Abrir en la app';});
    setTimeout(()=>{location.href=target;},250);
   }
  }
  handleAccountHash();window.addEventListener('hashchange',handleAccountHash);
  const login=document.getElementById('loginForm');if(login&&!login.querySelector('[data-account-recover]')){const button=document.createElement('button');button.type='button';button.className='request-recovery-link';button.dataset.accountRecover='';button.textContent='¿Has olvidado tu contraseña?';login.append(button);}
  document.addEventListener('click',event=>{if(event.target.closest('[data-account-recover]'))showRecovery();if(event.target.closest('[data-request-google]'))void startGoogle();});
  async function startGoogle(){
   if(busy)return;busy=true;
   const feedback=applicant.querySelector('.request-feedback');
   try{
    const pending=JSON.stringify({at:Date.now()});sessionStorage.setItem(GOOGLE_REQUEST,pending);
    const native=window.Capacitor?.isNativePlatform?.();
    const {data,error}=await api.client.auth.signInWithOAuth({provider:'google',options:{redirectTo:native?'bigboyrules://auth/callback':`${location.origin}${location.pathname}`,skipBrowserRedirect:true,queryParams:{prompt:'select_account'}}});
    if(error||!data.url)throw new Error('No se pudo iniciar Google.');
    if(native){if(!globalThis.ClubNativeAuth)throw new Error('Actualiza la app para conectar con Google.');const resultSession=await globalThis.ClubNativeAuth.authenticate(api.client,data.url);await handleAuthUser(resultSession.user);}
    else location.assign(data.url);
   }catch(error){sessionStorage.removeItem(GOOGLE_REQUEST);text(feedback,error.message);}finally{busy=false;}
  }
  async function handleAuthUser(user){
   let pending;try{pending=JSON.parse(sessionStorage.getItem(GOOGLE_REQUEST)||'null');}catch{}
   if(!pending)return false;
   if(Date.now()-pending.at>15*60000){sessionStorage.removeItem(GOOGLE_REQUEST);await api.client.auth.signOut();return true;}
   if(!user?.identities?.some(i=>i.provider==='google'))return false;
   googleApplicant=user;await openApplication();return true;
  }
  return {sync,refresh,handleAuthUser,openApplication};
 }
 globalThis.ClubAccountRequests={create};
})();
