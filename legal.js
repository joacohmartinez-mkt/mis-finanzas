// Textos legales (Términos y Política de privacidad), Botón de arrepentimiento y baja de los mails.
//
// Los textos viven en terminos.html y privacidad.html: se pueden abrir sueltos, y la app los muestra en una hoja
// por encima de lo que la persona estaba haciendo, sin sacarla de ahí.
// El plazo, lo que se devuelve y la baja los resuelve el servidor (supabase/functions/arrepentimiento).
const LEGAL=Object.assign({version:'',email:''},window.FIN_LEGAL||{});
const LG_TITULOS={terminos:'Términos',privacidad:'Política de privacidad'};
let LG_VOLVER=false;   // fue a entrar a su cuenta desde el Botón de arrepentimiento: al entrar se vuelve a abrir

// ── Links ──
function legalLink(doc,texto){return `<a href="${doc}.html" onclick="return legalAbrir('${doc}')">${texto||LG_TITULOS[doc]}</a>`}
function arrLink(clase){return `<a href="#arrepentimiento"${clase?` class="${clase}"`:''} onclick="return arrAbrir()">Botón de arrepentimiento</a>`}
// Al final de la pestaña Más, debajo de Perfil y ajustes.
function legalPie(){return `<nav class="lg-pie" aria-label="Textos legales">${arrLink('lg-arr')}${legalLink('terminos')}${legalLink('privacidad','Privacidad')}</nav>`}
// Al crear la cuenta. La versión aceptada y la fecha quedan guardadas en la cuenta (legalAceptado).
function legalRegistro(){return `<p class="ob-legal">Al crear tu cuenta aceptás los ${legalLink('terminos')} y la ${legalLink('privacidad')}, y que tus datos se guarden en servidores en Brasil. No los vendemos.</p>`}
function legalAceptado(){return{terminos:LEGAL.version,terminos_fecha:new Date().toISOString()}}

// ── La hoja ──
function lgHoja(){
  let d=document.getElementById('lg');
  if(d)return d;
  d=document.createElement('dialog');
  if(typeof d.showModal!=='function')return null;  // navegador muy viejo: el link abre la página suelta
  d.id='lg';d.className='lg-dlg';d.setAttribute('aria-labelledby','lg-ttl');
  d.innerHTML='<div class="lg-hdr"><span class="lg-ttl" id="lg-ttl"></span><button type="button" class="lg-x" onclick="lgCerrar()">Cerrar</button></div><div class="lg-cuerpo lg-txt" id="lg-cuerpo" tabindex="-1"></div><div class="lg-pie-dlg" id="lg-pie"></div>';
  // Los links entre un texto y otro se abren acá mismo.
  d.addEventListener('click',ev=>{
    const a=ev.target.closest('.lg-cuerpo a');if(!a)return;
    const h=a.getAttribute('href')||'',doc=/^(terminos|privacidad)\.html$/.exec(h);
    if(doc){ev.preventDefault();legalAbrir(doc[1]);}
    else if(/#arrepentimiento$/.test(h)){ev.preventDefault();arrAbrir();}
  });
  d.addEventListener('cancel',ev=>{if(ARR&&ARR.enviando)ev.preventDefault();});
  d.addEventListener('close',()=>{
    if(d.open)return;  // el aviso de cierre llega un instante después: si ya se abrió otra cosa, no se toca
    const hecho=ARR&&ARR.hecho;ARR=null;d.dataset.que='';if(hecho)arrActualizarApp();
  });
  document.body.appendChild(d);
  return d;
}
function lgPintar(que,titulo,html,botones){
  const d=lgHoja();if(!d)return null;
  d.dataset.que=que;
  document.getElementById('lg-ttl').textContent=titulo;
  const c=document.getElementById('lg-cuerpo');c.innerHTML=html;c.scrollTop=0;
  document.getElementById('lg-pie').innerHTML=botones||'';
  if(!d.open)d.showModal();
  c.focus({preventScroll:true});
  return c;
}
function lgCerrar(){const d=document.getElementById('lg');if(d&&d.open&&!(ARR&&ARR.enviando))d.close();}

// Devuelve false si lo muestra acá (el link no navega) y true si hay que seguir el link.
function legalAbrir(doc){
  ARR=null;
  if(!LG_TITULOS[doc]||!lgPintar(doc,LG_TITULOS[doc],'<p role="status">Un segundo…</p>'))return true;
  legalTexto(doc).then(html=>{
    const d=document.getElementById('lg');
    if(!d.open||d.dataset.que!==doc)return;  // cerró o abrió otra cosa mientras cargaba
    lgPintar(doc,LG_TITULOS[doc],html||'<p>No pudimos abrir el texto. Revisá tu conexión y probá de nuevo.</p>',
      html?'':`<button type="button" class="savebtn" onclick="legalAbrir('${doc}')">Probar de nuevo</button>`);
  });
  return false;
}
const LG_TEXTOS={};
async function legalTexto(doc){
  if(LG_TEXTOS[doc])return LG_TEXTOS[doc];
  try{
    const r=await fetch(doc+'.html?v='+encodeURIComponent(LEGAL.version));if(!r.ok)return '';
    const t=new DOMParser().parseFromString(await r.text(),'text/html').getElementById('texto');
    return t?LG_TEXTOS[doc]=t.innerHTML:'';
  }catch(e){return ''}
}

// ── Botón de arrepentimiento ──
let ARR=null;
const arrMail=()=>`<a href="mailto:${esc(LEGAL.email)}?subject=${encodeURIComponent('Quiero arrepentirme de mi plan')}">${esc(LEGAL.email)}</a>`;
// El servidor manda el primer instante fuera de plazo: el último día es el anterior.
const arrUltimoDia=t=>pwFecha(new Date(t).getTime()-6e4);
function arrAbrir(){
  ARR={e:'cargando'};
  if(!arrPintar())return true;
  if(Cuenta.sesion())arrConsultar();else{ARR.e='entrar';arrPintar();}
  return false;
}
async function arrConsultar(){
  const yo=ARR;yo.e='cargando';arrPintar();
  const r=await Plan.arrepentirse(true);
  if(ARR!==yo)return;
  arrRespuesta(r);
}
function arrRespuesta(r){
  if(r.ok)Object.assign(ARR,{e:r.estado,d:r});
  else if(r.sesion)ARR.e='entrar';
  else{ARR.e='error';ARR.msg=r.msg;}
  arrPintar();
}
function arrVista(){
  const d=ARR.d||{},b=(t,fn,cl)=>`<button type="button" class="savebtn${cl?' '+cl:''}" onclick="${fn}"${ARR.enviando?' disabled':''}>${t}</button>`;
  switch(ARR.e){
  case 'cargando':return{h:'<p role="status">Estamos mirando tu plan…</p>'};
  case 'entrar':return{h:`<h1>¿Te arrepentiste?</h1>
      <p>Tenés 10 días corridos desde que activás tu plan para arrepentirte, sin explicar por qué. Se cancela y te devolvemos todo lo que pagaste.</p>
      <p>Entrá a tu cuenta y lo pedís en un toque. Si no podés entrar, escribinos desde el email de tu cuenta a ${arrMail()}.</p>`,
    b:b('Entrar a mi cuenta','arrEntrar()')};
  case 'sin_plan':return{h:'<h1>No tenés un plan para cancelar</h1><p>Con esta cuenta no hay ningún plan activado, así que no se te cobra nada.</p><p>¿Pagaste en los últimos 10 días? Escribinos a '+arrMail()+' y te devolvemos la plata.</p><p>Si pagaste con otra cuenta, entrá con ese email y volvé a tocar este botón.</p>',b:b('Cerrar','lgCerrar()','suave')};
  case 'en_plazo':return{h:`<h1>¿Te arrepentiste de tu plan?</h1>
      <p>Tenés tiempo hasta el ${esc(arrUltimoDia(d.hasta))} inclusive. Si seguís:</p>
      <ul><li>${d.a_devolver>0?'Te devolvemos <b>'+esc(pwPlata(d.a_devolver))+'</b>, todo lo que pagaste, por el mismo medio de pago.':'No pagás nada: todavía no te cobramos.'}</li>
      <li>Tu plan se cancela ahora y no se te cobra más.</li>
      <li>${d.sigue_hasta?'Seguís usando todo hasta el '+esc(pwFecha(d.sigue_hasta))+', porque esos días ya los tenías de antes.':'Lo que anotaste no se borra: lo ves y lo exportás, pero no anotás nada nuevo.'}</li></ul>
      ${d.a_devolver>0?'':'<p>¿Solo no querés que te cobren? Cancelá el plan desde Más → Perfil y ajustes: seguís con todo hasta que terminen tus días gratis.</p>'}
      ${ARR.err?`<p class="lg-err" role="alert">${esc(ARR.err)}</p>`:''}`,
    b:b(ARR.enviando?'Cancelando tu plan…':'Arrepentirme y cancelar el plan','arrPedir()','peligro')+b('Seguir con mi plan','lgCerrar()','suave')};
  case 'fuera_de_plazo':return{h:`<h1>Ya pasaron los 10 días</h1><p>El plazo para arrepentirte terminó el ${esc(arrUltimoDia(d.hasta))}.</p><p>Seguís con todo hasta que termine lo que ya pagaste. El plan mensual lo cancelás cuando quieras desde Más → Perfil y ajustes, y el anual no se renueva solo. Si tuviste un problema, escribinos a ${arrMail()}.</p>`,b:b('Cerrar','lgCerrar()','suave')};
  case 'pedido':return{h:`<h1>${ARR.hecho?'Listo, cancelamos tu plan':'Ya pediste arrepentirte'}</h1>
      <p style="margin:12px 0 0">Tu número de pedido</p><b class="lg-num">${esc(d.numero)}</b>
      <p>Lo pediste el ${esc(pwFecha(d.pedido))}. ${!(d.a_devolver>0)?'Por este plan todavía no te habíamos cobrado, así que no hay nada para devolver.'
        :d.devuelto?'Te devolvimos '+esc(pwPlata(d.a_devolver))+' el '+esc(pwFecha(d.devuelto))+'.'
        :'Te devolvemos '+esc(pwPlata(d.a_devolver))+' por el mismo medio de pago. Cuándo lo ves depende de tu tarjeta o de Mercado Pago.'}</p>
      <p>Sacale una captura a esta pantalla. Si tenés una duda, escribinos a ${arrMail()} con ese número.</p>`,b:b('Cerrar','lgCerrar()','suave')};
  }
  return{h:`<h1>No pudimos revisar tu plan</h1><p class="lg-err" role="alert">${esc(ARR.msg||'Probá de nuevo en un rato.')}</p><p>También podés pedirlo por email a ${arrMail()}: vale igual.</p>`,b:b('Probar de nuevo','arrConsultar()')};
}
function arrPintar(){const v=arrVista();return lgPintar('arrepentimiento','Botón de arrepentimiento',v.h,v.b);}
async function arrPedir(){
  if(!ARR||ARR.enviando)return;
  const yo=ARR;yo.enviando=true;yo.err='';arrPintar();
  const r=await Plan.arrepentirse();
  yo.enviando=false;
  if(ARR!==yo)return;
  // Si falla, sigue en la misma pantalla con el motivo y el botón para reintentar.
  if(!r.ok&&!r.sesion){yo.err=r.msg;arrPintar();return;}
  if(r.ok&&r.estado==='pedido')yo.hecho=true;
  arrRespuesta(r);
}
// El plan terminó: se vuelve a leer y se actualiza la pantalla que quedó atrás.
async function arrActualizarApp(){
  if(PW){puertaPlan(PW.luego,PW.o);return;}
  await planReleer();
  if(!document.getElementById('app').hidden&&S.tab===2)renderTabMas();
}
function arrEntrar(){
  lgCerrar();LG_VOLVER=true;
  if(CU&&CU.p==='email'&&CU.modo==='entrar')return;  // ya está en esa pantalla
  if(OB)obBorradorGuardar();
  cuAbrir('email',{email:P&&P.contacto&&P.contacto.email||'',modo:'entrar',volver:!(P&&P.onboarded),deBorrador:!!OB});
}
function arrSeguir(){if(LG_VOLVER&&Cuenta.sesion()){LG_VOLVER=false;arrAbrir();}}
// chanchi.pages.dev/#arrepentimiento (el link de los Términos) lo abre directo, cuando ya se sabe si hay sesión.
async function legalInicio(){
  if(/^#baja=/.test(location.hash)){bajaInicio();return;}
  if(location.hash!=='#arrepentimiento')return;
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
  await Cuenta.sesionValida();
  arrAbrir();
}

// ── No recibir más mails ──
// chanchi.pages.dev/#baja=<código> es el link que va al pie de "Te falta un paso" y del mail del primer día y del resumen de los lunes. Anda sin entrar a la cuenta.
// Hay que tocar el botón: algunos correos abren solos todos los links para revisarlos, y eso no puede dar de baja a nadie.
let BAJA=null;
function bajaInicio(){
  const c=/^#baja=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(location.hash);
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
  if(!c)return;
  BAJA={codigo:c[1],e:''};bajaPintar();
}
function bajaPintar(){
  const e=BAJA.e,cerrar=t=>`<button type="button" class="savebtn suave" onclick="lgCerrar()">${t}</button>`;
  if(e==='listo')return lgPintar('baja','Mails de Chanchi','<h1>Listo, no te escribimos más</h1><p>Si tenés un plan, igual te avisamos antes del primer cobro o si un pago no pasa. Así no te llevás sorpresas.</p>',cerrar('Cerrar'));
  return lgPintar('baja','Mails de Chanchi',`<h1>¿Dejamos de escribirte?</h1><p>No te mandamos más ayudas ni el resumen de los lunes. Si tenés un plan, igual te avisamos antes del primer cobro o si un pago no pasa.</p>${e==='error'?'<p class="lg-err" role="alert">No pudimos guardarlo. Revisá tu conexión y probá de nuevo.</p>':''}`,
    `<button type="button" class="savebtn" onclick="bajaPedir()"${e==='va'?' disabled':''}>${e==='va'?'Un segundo…':'No recibir más'}</button>`+cerrar('Seguir recibiendo'));
}
async function bajaPedir(){
  if(BAJA.e==='va')return;
  BAJA.e='va';bajaPintar();
  const c=window.FIN_SUPABASE||{};let ok=false;
  try{ok=(await fetch(String(c.url||'').replace(/\/+$/,'')+'/rest/v1/rpc/dejar_mails',{method:'POST',headers:{apikey:c.anon,'Content-Type':'application/json'},body:JSON.stringify({p_codigo:BAJA.codigo})})).ok}catch(e){}
  BAJA.e=ok?'listo':'error';
  const d=document.getElementById('lg');if(d&&d.open&&d.dataset.que==='baja')bajaPintar();
}
