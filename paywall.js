// Paywall: la puerta de la app y sus pantallas (tu app → 7 días gratis → planes).
// Usa el mismo contenedor que el onboarding (#ob).
//
// Todo camino a la app pasa por puertaPlan(): al abrirla con sesión, al entrar a la cuenta y al terminar
// el registro (antes del "¡Listo!"). Decide la fila de la base (Plan.estado), nunca la vuelta de Mercado Pago.
//  · Plan activo, en prueba o con días que le quedan ... sigue.
//  · Sin plan ........................................ paywall.
//  · Ya no paga (impago, pausado o vencido) .......... entra en solo lectura: ve y exporta, no anota nada nuevo.
//  · App ya armada en el celular y nunca tuvo plan ..... también solo lectura (por ejemplo, un perfil de antes de
//    cobrar): sus datos no quedan detrás del paywall. Alguien nuevo no llega acá sin pasar por el paywall.
//    (Si todavía no terminó de armar la app no hay nada que ver: paywall.)
//  · No se pudo leer ................................. la última fila vista; sin ninguna, "Probar de nuevo".
//  · Modo prueba sin sesión (perfil de antes) ........ entra como antes: no hay cuenta con la que pagar.

let PW=null;        // pantallas del paywall abiertas
let PLAN_EST=null;  // último estado visto {nivel, fila}: lo usan Ajustes y el aviso de solo lectura
const PW_CADA=3000,PW_INTENTOS=10;  // al volver de Mercado Pago: revisa cada 3 s durante 30 s

Plan.configurar(window.FIN_PLANES);
// Mercado Pago vuelve con ?pago=vuelta: se saca de la dirección (no prueba nada; lo que vale es la base).
const PW_VOLVIO=/[?&]pago=/.test(location.search);
if(PW_VOLVIO)try{history.replaceState(null,'',location.pathname)}catch(e){}

// chanchi.pages.dev/#plan (el link del mail de bienvenida): va derecho a Tu plan, donde se cancela. Sin sesión, primero entra.
let PLAN_LINK=location.hash==='#plan';
if(PLAN_LINK)try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
function planLink(){
  if(!PLAN_LINK)return false;
  PLAN_LINK=false;abrirMas('cfg');
  const el=document.getElementById('tu-plan');if(el)el.scrollIntoView({block:'center'});
  return true;
}

function pwPlata(n){return '$U\u202f'+String(Math.round(Number(n)||0)).replace(/\B(?=(\d{3})+(?!\d))/g,'.')}
// Con el año si falta mucho: "22 de diciembre" a secas parece mañana.
function pwFecha(t){const o={day:'numeric',month:'long'};if(new Date(t)-Date.now()>300*864e5)o.year='numeric';return new Date(t).toLocaleDateString('es-UY',o)}

// ── La puerta ──
async function puertaPlan(luego,o){
  o=o||{};
  const pasos=!!PW&&PW.p==='pasos';if(!pasos)cuCarga(false);  // si ya se ven los pasos, siguen a la vista hasta tener la respuesta
  if(!Cuenta.sesion()){
    if(o.desde==='app'&&Cuenta.modo()==='prueba'){PLAN_EST=null;pwCerrar();luego();planAviso();return;}
    pwSinSesion();return;
  }
  const tok={};puertaPlan.tok=tok;
  const carga=pasos?0:setTimeout(()=>{if(puertaPlan.tok===tok)pwAbrir('cargando',luego,o)},300);
  const lee=Plan.estado();
  let bien=true;  // recién registrado: se tilda "guardado" solo si es verdad (obSubido)
  if(o.antes){bien=await o.antes;o.antes=null;if(bien)await pasoListo();}
  const e=await lee;
  clearTimeout(carga);
  if(bien&&e.nivel)await pasoListo();
  if(puertaPlan.tok!==tok)return;
  if(e.sesion){pwSinSesion();return;}
  if(e.nivel===null){pwAbrir('sinred',luego,o);return;}
  const activo=Plan.activo(e.fila);
  // Volvió de pagar y la base todavía no lo muestra: se espera ahí, también si estaba en solo lectura.
  // Quien reactiva con días a favor ya tiene acceso: se espera solo si viene de Mercado Pago, no si abre la app más tarde.
  if(!activo&&Plan.pagoPendiente()&&(e.nivel!=='completo'||o.directo||PW_VOLVIO)){o.fila=e.fila;pwAbrir('confirmando',luego,o);return;}
  // Con "Reactivar plan" (directo) se muestran los planes aunque le queden días.
  if((e.nivel==='completo'&&(activo||!o.directo))||(o.desde==='app'&&!o.directo&&P&&P.onboarded)){
    PLAN_EST=Object.assign({},e,{lectura:e.nivel!=='completo'});
    if(e.nivel==='completo'){Plan.olvidarPago();Embudo.paso('activo');}
    pwCerrar();luego();planAviso();
    if(Plan.atrasado(e.fila))planRevisar();
    return;
  }
  o.fila=e.fila;
  pwAbrir(o.directo?(!Plan.primerCobro(e.fila)&&Plan.conPrueba(e.fila,Plan.precios())?'tiempo':'planes'):'plan',luego,o);
}
// Se perdió un aviso de Mercado Pago: se consulta sin frenar a la persona y se corrige lo que se ve.
let PLAN_REVISADO=false;  // ya se le preguntó a Mercado Pago: recién ahí se puede decir que un cobro falló
async function planRevisar(){if((await Plan.revisar()).ok){PLAN_REVISADO=true;await planReleer();if(S.tab===2&&!document.getElementById('app').hidden)renderTabMas();}}
// El cobro no pasó y Mercado Pago lo sigue intentando: hasta cuándo tiene todo (10 días de gracia, plan.js → nivelDe). null = está al día.
function planCobroFallo(){
  const f=PLAN_EST&&PLAN_EST.fila;
  return PLAN_REVISADO&&!planSoloLectura()&&f&&f.acceso_hasta&&Plan.atrasado(f)&&new Date(f.acceso_hasta)<new Date()?new Date(new Date(f.acceso_hasta).getTime()+10*864e5):null;
}
// Vuelve a leer el plan y actualiza el aviso de arriba, sin mover a la persona de donde está.
async function planReleer(){
  const e=await Plan.estado();
  if(!e.nivel||PW)return e;
  PLAN_EST=Object.assign({},e,{lectura:e.nivel!=='completo'});planAviso();
  return e;
}
// Entrar a la app desde el inicio o después de entrar a la cuenta.
function entrarConPlan(){
  Embudo.volvio();
  puertaPlan(()=>{CU=null;document.getElementById('ob').hidden=true;entrarApp();},{desde:'app'});
}
// Abrir con lo último que se supo (sesión y plan guardados en este celular), sin esperar a internet: con mala señal entra igual de
// rápido. Atrás se revisa de verdad, y si algo cambió se avisa. No abre nada de más: los datos los cuida la base, no esta pantalla.
// false: falta algo (o viene de pagar) y se entra por el camino de siempre.
function entrarDeMemoria(){
  const s=Cuenta.sesion(),m=s&&Cuenta.modo()==='real'&&Plan.memoria();
  if(!m||m.nivel!=='completo'||!P||!P.onboarded||cuentaDelCelular()!==s.user.id||PW_VOLVIO||Plan.pagoPendiente())return false;
  PLAN_EST=Object.assign({},m,{lectura:false});
  CU=null;document.getElementById('ob').hidden=true;entrarApp();planAviso();
  Embudo.volvio();planDeVerdad();
  return true;
}
async function planDeVerdad(){
  const e=await planReleer();
  if(e.sesion){if(!PW&&!CU)pwSinSesion();return;}
  if(e.deMemoria||!e.nivel)return;  // sin internet: al volver la señal se revisa de nuevo (nubeVolver)
  if(e.nivel==='completo')Embudo.paso('activo');
  if(S.tab===2&&!document.getElementById('app').hidden&&!/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement||{}).tagName||''))renderTabMas();
  if(Plan.atrasado(e.fila))planRevisar();
}
// La sesión venció (o la base no la acepta): se pide entrar de nuevo. El registro a medio terminar queda guardado.
async function pwSinSesion(){
  if(OB)obBorradorGuardar();
  const email=OB?OB.email:(P&&P.contacto&&P.contacto.email)||'';
  pwCerrar();
  if(Cuenta.sesion())await Cuenta.salir();  // la que el servidor ya no acepta se borra de este celular
  cuAbrir('email',{email,volver:false,modo:'entrar',nota:'Por seguridad, entrá de nuevo. '+(P&&P.onboarded?'Lo que anotaste está guardado en este celular.':'Lo que respondiste está guardado.')});
}

// ── Pasos a la vista ──
// En vez de una espera muda: qué se está haciendo, con un tilde cuando cada cosa terminó de verdad.
// Cada paso queda un instante a la vista para poder leerlo, aunque haya terminado antes.
const PASO_MS=380,pwEspera=ms=>new Promise(r=>setTimeout(r,ms));
function pasosAbrir(titulo,lista,hechos){pwAbrir('pasos',()=>{},{titulo,lista,hechos:hechos||0});PW.t0=Date.now();}
function pasosHTML(o){return o.lista.map((t,i)=>`<li class="${i<o.hechos?'hecho':i===o.hechos?'ahora':''}"><i aria-hidden="true"></i>${esc(t)}${i<o.hechos?'<span class="vh"> (listo)</span>':''}</li>`).join('')}
async function pasoListo(){
  const yo=PW;if(!yo||yo.p!=='pasos')return;
  await pwEspera(PASO_MS-(Date.now()-yo.t0));if(PW!==yo)return;
  yo.o.hechos++;yo.t0=Date.now();
  document.getElementById('ob-pasos').innerHTML=pasosHTML(yo.o);
  if(yo.o.hechos===yo.o.lista.length)await pwEspera(PASO_MS);
}

// ── Pantallas ──
function pwAbrir(p,luego,o){
  CU=null;
  const ant=PW;
  const fila=o&&o.fila||null,sigue=fila&&fila.prueba_usada&&fila.plan;  // ya tuvo plan: arranca en ese, no en uno más caro
  // Alguien nuevo arranca en el mensual, que es el de los días gratis que se le acaban de contar.
  PW={p,luego,o:o||{},fila,plan:ant&&ant.p!=='cargando'&&ant.p!=='pasos'&&ant.plan||sigue||(Plan.conPrueba(fila,Plan.precios())?'mensual':'anual'),desde:ant?ant.desde:undefined,emailPago:ant?ant.emailPago:undefined,pideEmail:!!(ant&&ant.pideEmail),enviando:false,err:'',dir:1,sinPrueba:!!(ant&&ant.sinPrueba)};
  const el=document.getElementById('ob');el.hidden=false;document.getElementById('app').hidden=true;
  document.querySelectorAll('.ov.open').forEach(x=>x.classList.remove('open'));
  if(typeof tourCerrar==='function')tourCerrar();
  pwRender();
}
function pwCerrar(){
  if(!PW)return;
  PW=null;
  const sk=document.getElementById('ob-skip');sk.textContent='Saltar';sk.onclick=()=>obSaltar();sk.removeAttribute('aria-label');
}
// Los días gratis son del mensual (la suscripción). El anual es un solo pago, se hace hoy y no se renueva: por eso acepta débito.
// Reactiva con días a favor: fecha del primer cobro (la del servidor si ya la dijo). null = se cobra hoy.
function pwDesde(){return PW.desde!==undefined?PW.desde:Plan.primerCobro(PW.fila)}
function pwConPrueba(){return !PW.sinPrueba&&!pwDesde()&&Plan.conPrueba(PW.fila,Plan.precios())}
function pwPasos(){
  if(PW.o.directo)return pwConPrueba()?['tiempo','planes']:['planes'];
  return pwConPrueba()?['plan','tiempo','planes']:['plan','planes'];
}
function pwIr(p,dir){PW.p=p;PW.err='';PW.dir=dir||1;PW.t=Date.now();pwRender();}
function pwListo(){return !PW.t||Date.now()-PW.t>280}

function pwRender(){
  const el=document.getElementById('ob'),p=PW.p,pasos=pwPasos(),k=pasos.indexOf(p);
  Embudo.paso(p);
  el.className='ob ob-pw ob-pw-'+p+(el.classList.contains('kb')?' kb':'');
  const back=document.getElementById('ob-back');
  back.hidden=!(k>0);back.onclick=()=>{if(pwListo())pwIr(pasos[k-1],-1);};
  const bar=document.getElementById('ob-bar');bar.hidden=!(k>=0&&pasos.length>1);
  if(!bar.hidden){
    bar.setAttribute('aria-valuenow',k+1);bar.setAttribute('aria-valuemax',pasos.length);bar.setAttribute('aria-valuetext','Paso '+(k+1)+' de '+pasos.length);
    document.getElementById('ob-bar-fill').style.transform='scaleX('+((k+1)/pasos.length)+')';
  }
  // Arriba a la derecha: salir de la cuenta (o volver a la app, si vino desde el aviso de solo lectura).
  const sk=document.getElementById('ob-skip');
  sk.hidden=p==='cargando'||p==='pasos';
  // Mientras confirma el pago, quien ya tiene la app vuelve a ella: no hace falta cerrar la sesión.
  const vuelve=PW.o.directo?pwVolverApp:p==='confirmando'&&P&&P.onboarded?pwEntrarIgual:null;
  sk.textContent=vuelve?'Cerrar':'Salir';
  sk.setAttribute('aria-label',vuelve?'Volver a la app':'Salir de esta cuenta');
  sk.onclick=vuelve||pwSalir;
  document.getElementById('ob-preview').hidden=true;
  const st=document.getElementById('ob-stage');
  st.innerHTML=`<div class="ob-step ${PW.dir<0?'in-back':'in'}">${pwPantalla()}</div>`;st.scrollTop=0;
  pwCta();
  const h=st.querySelector('h1,h2');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true});}
  if(p==='confirmando'&&!PW.tarde)pwEsperarPago();
}

// Lo que armó: sale del registro en curso (OB) o del perfil guardado (P).
function pwResumen(){
  const it=[];let nombre='',cats=[],nF=0,meta='',gasto=false,inv=false,libre=null;
  if(OB){
    nombre=OB.nombre.trim();cats=obCatsElegidas();nF=OB.fijos.size;
    meta=Number(OB.goal)>0?obPlata(Number(OB.goal),obGoalCur()):'';
    gasto=!!(OB.gastoOk&&obNum(OB.gasto.monto)>0);inv=!!OB.inv;libre=obLibre();
  }else if(P){
    nombre=P.nombre||'';cats=(P.catsE||[]).filter(c=>!c.arch);nF=(S.fijos||[]).length;
    meta=P.goal&&P.goal.amt>0?(P.goal.cur==='USD'?'US$\u202f':CUR.sym+'\u202f')+Math.round(P.goal.amt).toLocaleString(CUR.loc||'es-UY'):'';
    inv=!!(P.modulos&&P.modulos.inv);
  }
  if(libre>0)it.push({i:'💚',t:'Te quedan '+obPlata(libre)+' libres este mes',s:nF?'Ya sin tus gastos fijos. Cada gasto que anotes lo actualiza.':'Cada gasto que anotes lo actualiza.'});
  if(cats.length)it.push({i:cats.slice(0,2).map(c=>c.i).join(''),t:cats.length+(cats.length===1?' categoría ':' categorías ')+(OB&&OB.salto!=null?(cats.length===1?'lista':'listas')+' para usar':'a tu medida'),s:'Anotás cada gasto en dos toques.'});
  if(nF)it.push({i:'📌',t:nF+(nF===1?' gasto fijo':' gastos fijos'),s:'Sabés de entrada cuánto se te va cada mes.'});
  if(meta)it.push({i:'🎯',t:'Meta: ahorrar '+meta+' por mes',s:'Ves cada mes cuánto te falta.'});
  if(inv)it.push({i:'📈',t:'Tus inversiones',s:'En dólares o en pesos, en el mismo lugar.'});
  else if(gasto)it.push({i:'✅',t:OB?'Tu primer gasto, listo para guardar':'Tu primer gasto ya está anotado',s:''});
  it.push({i:'📊',t:'En qué se te fue la plata',s:'Cada mes ves cuánto gastaste y cuánto te queda libre.'});
  return{nombre,items:it};
}

function pwPantalla(){
  const pr=Plan.precios();
  switch(PW.p){
  // Con la app ya armada se ve la silueta de Principal, que es lo que está por aparecer.
  case 'cargando':return P&&P.onboarded&&!PW.o.directo&&PW.o.desde!=='registro'?siluetaPrincipal():`<div class="ob-fin pw-carga"><div class="ob-listo-chanchi">${CHANCHI}</div><p class="ob-p" role="status">Un segundo…</p></div>`;
  case 'pasos':return `<div class="ob-fin pw-carga"><div class="ob-listo-chanchi">${CHANCHI}</div><h2 class="ob-h2">${esc(PW.o.titulo)}</h2><ul class="pasos" id="ob-pasos" role="status">${pasosHTML(PW.o)}</ul></div>`;
  case 'plan':{
    const r=pwResumen();
    return cuGuia('¡Mirá lo que armamos!',r.nombre?'Tu app, '+r.nombre:'Tu app está lista','Lista para que sepas en qué se te va la plata.')+
      `<ul class="pw-lista">${r.items.map(x=>`<li><span class="pw-li-i" aria-hidden="true">${x.i}</span><span class="pw-li-t"><b>${esc(x.t)}</b>${x.s?`<span>${esc(x.s)}</span>`:''}</span></li>`).join('')}</ul>`;
  }
  case 'tiempo':{
    const f=Plan.fechasPrueba(Date.now(),pr.diasPrueba);
    return cuGuia('Probala gratis, sin sorpresas.',pr.diasPrueba+' días gratis, con todo','')+`<ol class="pw-tl">
      <li class="pw-tl-hoy"><span class="pw-tl-i" aria-hidden="true">🔓</span><span class="pw-tl-t"><b>Hoy</b><span>Tenés todo desbloqueado. No te cobramos nada.</span></span></li>
      <li><span class="pw-tl-i" aria-hidden="true">✏️</span><span class="pw-tl-t"><b>Estos ${pr.diasPrueba} días</b><span>Anotás tus gastos y ves si te sirve.</span></span></li>
      <li><span class="pw-tl-i" aria-hidden="true">🔔</span><span class="pw-tl-t"><b>2 días antes de cobrarte</b><span>Te avisamos por email, así decidís tranqui.</span></span></li>
      <li><span class="pw-tl-i" aria-hidden="true">⭐</span><span class="pw-tl-t"><b>${esc(pwFecha(f.cobro))}</b><span>Empieza tu plan mensual. Si cancelás antes, no pagás nada.</span></span></li>
    </ol>`;
  }
  case 'planes':{
    const con=pwConPrueba(),ah=Plan.ahorroAnual(pr),op=(id,n,precio,sub,badge)=>`<button type="button" role="radio" class="pw-op${PW.plan===id?' on':''}" aria-checked="${PW.plan===id}" data-plan="${id}" onclick="pwElegir('${id}')">
        <span class="pw-op-n">${n}${badge?` <span class="pw-badge">${badge}</span>`:''}</span>
        <span class="pw-op-p">${precio}</span><span class="pw-op-s">${sub}</span></button>`;
    const ya=PW.o.directo||!con,desde=pwDesde(),renueva=desde&&PW.fila&&PW.fila.pago_unico;
    return `<div class="pw-top"><h2 class="ob-h2">${renueva?'Renová tu plan':desde?'Reactivá tu plan':ya?'Activá tu plan':'Elegí tu plan'}</h2><p class="ob-gsub">${desde?'Seguís con todo, sin cortes, cuando terminen los días que ya tenés.':ya?'Volvés a anotar todo. Lo que ya tenías sigue ahí.':'Con los dos tenés la app completa.'}</p></div>
      <div class="pw-planes" role="radiogroup" aria-label="Plan">
        ${op('anual','Anual',pwPlata(pr.anual)+' <small>un solo pago</small>','Con débito o crédito',ah?'Ahorrás '+ah+'%':'')}
        ${op('mensual','Mensual',pwPlata(pr.mensual)+' <small>por mes</small>','Con tarjeta de crédito',con?pr.diasPrueba+' días gratis':'')}
      </div>
      <div id="pw-det">${pwDetalle()}</div>
      ${Cuenta.modo()==='prueba'?'<p class="ob-note cu-prueba">Modo prueba: no se abre Mercado Pago ni se cobra nada. El plan se simula en este celular.</p>':''}
      <div class="ob-err" id="pw-err" role="alert">${esc(PW.err)}</div>`;
  }
  case 'confirmando':
    return PW.tarde&&PW.espera?cuGuia('','Tu pago está pendiente','Si elegiste Abitab o Redpagos, pagá con el código que te dio Mercado Pago. Cuando se acredite, tu plan se activa solo.')
      :PW.tarde?cuGuia('','Todavía no vemos tu pago','A veces Mercado Pago tarda unos minutos en avisarnos. Si ya pusiste tu tarjeta, no hace falta ponerla de nuevo.')
      :cuGuia('','Estamos confirmando tu pago','Mercado Pago nos avisa en unos segundos.')+'<div class="pw-esp"><div class="pw-esp-b" aria-hidden="true"><i id="pw-esp-b"></i></div><p id="pw-esp-t"></p></div>';
  case 'sinred':return cuGuia('','No pudimos revisar tu plan','Revisá tu conexión y probá de nuevo. Lo que anotaste sigue guardado.');
  }
  return '';
}
// Lo que cambia según el plan elegido: qué se paga, cuándo, con qué, y el email de Mercado Pago (solo hace falta en la suscripción).
function pwDetalle(){
  const pr=Plan.precios(),con=pwConPrueba(),desde=pwDesde(),lista=x=>'<ul class="pw-checks">'+x.filter(Boolean).map(t=>'<li>'+t+'</li>').join('')+'</ul>';
  const legal=`<p class="pw-nota">Al seguir aceptás los ${legalLink('terminos')}.${PW.plan==='anual'?'':' Si te arrepentís, tenés 10 días y te devolvemos lo que pagaste.'}</p>`;
  if(PW.plan==='anual')return lista([desde&&'Tu año empieza el '+esc(pwFecha(desde))+', cuando terminan tus días','Te sale '+pwPlata(Plan.anualPorMes(pr))+' por mes','Pagás una sola vez, también con débito','10 días para arrepentirte: te devolvemos lo que pagaste','No se renueva solo'])+
    '<p class="pw-nota">Pagás con Mercado Pago: tarjeta de débito o crédito, Abitab, Redpagos o saldo de tu cuenta.</p>'+legal;
  return lista([(con||desde)&&'No te cobramos nada hoy',(con||desde)&&'Tu primer cobro es el '+esc(pwFecha(desde||Plan.fechasPrueba(Date.now(),pr.diasPrueba).cobro)),'Cancelás cuando quieras, desde Más'])+
    '<p class="pw-nota">Pagás con Mercado Pago: tarjeta de crédito o saldo de tu cuenta. El plan se renueva solo hasta que canceles.</p>'+legal+
    `${PW.emailPago===undefined?(Cuenta.modo()==='real'?'<button type="button" class="cu-link pw-otro" onclick="pwOtroEmail()">¿Usás otro email en Mercado Pago?</button>':''):`<label class="ob-lbl" for="pw-email">Email de tu Mercado Pago</label>
    <div class="ob-campo"><input id="pw-email" class="ob-input ob-input-md" type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="nombre@gmail.com" value="${esc(PW.emailPago)}" aria-describedby="pw-err" oninput="PW.emailPago=this.value.trim().slice(0,120);pwErr('');campoOk('pw-email',false)" onblur="pwEmailSale()" onkeydown="if(event.key==='Enter'){event.preventDefault();pwEmpezar()}"><span class="ob-ok" aria-hidden="true">✓</span></div>`}`;
}
function pwCta(){
  const p=PW.p,pr=Plan.precios(),pasos=pwPasos(),k=pasos.indexOf(p);
  const cta=document.getElementById('ob-cta'),alt=document.getElementById('ob-alt'),hint=document.getElementById('ob-hint');
  cta.hidden=false;cta.disabled=false;cta.classList.remove('off');cta.removeAttribute('aria-disabled');
  alt.hidden=true;alt.disabled=false;alt.onclick=null;hint.textContent='';
  if(p==='cargando'||p==='pasos'){cta.hidden=true;return;}
  if(p==='plan'||p==='tiempo'){
    cta.textContent='Seguir';cta.onclick=()=>{if(pwListo())pwIr(pasos[k+1]);};
    if(p==='tiempo')hint.textContent='Cancelás cuando quieras, desde Más.';
  }else if(p==='planes'){
    const anual=PW.plan==='anual',prueba=pwConPrueba(),con=!anual&&prueba,desde=pwDesde(),monto=pwPlata(pr[PW.plan]);
    cta.textContent=PW.enviando?(Cuenta.modo()==='prueba'?'Activando…':'Abriendo Mercado Pago…')
      :anual?'Pagar '+monto:con?'Empezar mis '+pr.diasPrueba+' días gratis':(desde?'Reactivar plan ':'Activar plan ')+PW.plan;
    cta.disabled=PW.enviando;cta.onclick=pwEmpezar;
    hint.textContent=anual?(prueba?'Se paga hoy. Los '+pr.diasPrueba+' días gratis son del plan mensual.':'Un solo pago, hoy.')
      :con?'Después, '+monto+' por mes.':desde?monto+' el '+pwFecha(desde)+' y después cada mes.':'Se cobra hoy '+monto+' y se renueva cada mes.';
  }else if(p==='confirmando'){
    cta.textContent=PW.tarde?(PW.espera?'Ya pagué, revisar':'Revisar de nuevo'):'Confirmando…';cta.disabled=!PW.tarde;
    cta.onclick=()=>{PW.tarde=PW.espera=false;PW.otra=true;pwRender();};
    // En el registro vuelve a los planes; desde la app, a donde estaba (por ejemplo, solo lectura).
    alt.hidden=false;alt.textContent=PW.espera?'Pagar de otra forma':'No terminé el pago';
    // Mercado Pago rechaza la suscripción si el email no es el de la cuenta con la que se paga: se le muestra cuál va, por si es otro.
    alt.onclick=()=>{const m=Plan.pagoPendiente();Plan.olvidarPago();PW.tarde=PW.espera=false;if(!(m&&m.plan==='anual')&&PW.emailPago===undefined&&Cuenta.modo()==='real')PW.emailPago=Cuenta.sesion().user.email;if(PW.o.desde==='registro')pwIr('planes');else puertaPlan(PW.luego,PW.o);};
  }else if(p==='sinred'){
    cta.textContent='Probar de nuevo';cta.onclick=()=>puertaPlan(PW.luego,PW.o);
  }
}
function pwElegir(plan){
  if(!PW||PW.enviando)return;
  PW.plan=plan;
  document.querySelectorAll('.pw-op').forEach(b=>{const on=b.dataset.plan===plan;b.classList.toggle('on',on);b.setAttribute('aria-checked',on);});
  document.getElementById('pw-det').innerHTML=pwDetalle();
  pwErr('');pwCta();
}
// Paga con una cuenta de Mercado Pago que tiene otro email.
function pwOtroEmail(){
  if(!PW||PW.enviando)return;
  PW.emailPago='';PW.err='';pwRender();
  const i=document.getElementById('pw-email');i.scrollIntoView({block:'center'});i.focus({preventScroll:true});
}
// Al salir del campo: avisa si está mal escrito o parece un error de tipeo. No pisa un aviso del servidor.
function pwEmailSale(){setTimeout(()=>{
  const i=document.getElementById('pw-email');if(!PW||!i||PW.enviando||PW.err||!PW.emailPago||document.activeElement===i)return;
  campoEmailSale('pw-email',PW.emailPago,'pwEmailSug','pw-err');campoOk('pw-email',emailOk(PW.emailPago)&&!emailSugerido(PW.emailPago));
  const e=document.getElementById('pw-err');if(e.textContent)e.scrollIntoView({block:'center'});  // es lo último de la pantalla: sin esto queda tapado por el botón
},150);}
function pwEmailSug(v){if(!PW)return;PW.emailPago=v;document.getElementById('pw-email').value=v;pwErr('');campoOk('pw-email',true);}
function pwErr(m){PW.err=m||'';const e=document.getElementById('pw-err');if(e)e.textContent=PW.err;}

// Empezar el plan. Con proyecto: el servidor arma la suscripción o el pago del año, y se va a pagar a Mercado Pago.
async function pwEmpezar(){
  if(!PW||PW.enviando)return;
  const pr=Plan.precios(),anual=PW.plan==='anual',con=!anual&&pwConPrueba(),mostrado={monto:pr[PW.plan],dias:con?pr.diasPrueba:0,desde:anual?null:pwDesde()};
  if(PW.emailPago===''&&!PW.pideEmail)PW.emailPago=undefined;  // abrió el campo y no lo usó: va el de su cuenta
  if(!anual&&PW.emailPago!==undefined&&!emailOk(PW.emailPago)){pwErr(PW.emailPago?EMAIL_MAL:'Escribí el email de tu Mercado Pago.');document.getElementById('pw-email').focus();return;}
  PW.enviando=true;pwErr('');pwCta();
  Embudo.paso('intento');  // antes de pedir el link: si falla, se ve cuántos quisieron pagar y no pudieron
  const r=await Plan.empezar(PW.plan,mostrado,anual?undefined:PW.emailPago);
  if(!PW)return;
  PW.enviando=false;
  if(r.ok&&r.url){Plan.marcarPago(PW.plan);Embudo.paso('pago');PW.enviando=true;pwCta();location.assign(r.url);return;}
  if(r.ok||r.yaActivo){puertaPlan(PW.luego,PW.o);return;}  // vuelve a leer la fila y sigue
  if(r.sesion){pwSinSesion();return;}
  if(r.motivo){
    // Se abre el campo para el email de su Mercado Pago, con el motivo debajo.
    PW.err=r.msg;PW.pideEmail=true;
    if(PW.emailPago===undefined){PW.emailPago='';PW.dir=1;pwRender();}
    pwCta();pwErr(r.msg);
    const i=document.getElementById('pw-email');i.scrollIntoView({block:'center'});i.focus({preventScroll:true});return;
  }
  if(r.cambio){
    // Se muestra lo real antes de mandar a pagar.
    if(!anual){if(r.dias===0)PW.sinPrueba=true;else Plan.configurar({diasPrueba:r.dias});}
    const otraFecha=(r.desde||'')!==(mostrado.desde||'')&&!(r.desde&&mostrado.desde&&pwFecha(r.desde)===pwFecha(mostrado.desde));
    if(!anual)PW.desde=r.desde||null;
    PW.p='planes';pwRender();
    pwErr(otraFecha?(r.desde?'Tu primer cobro es el '+pwFecha(r.desde)+'. Revisalo y tocá de nuevo para seguir.':'El plan se cobra hoy, no el '+pwFecha(mostrado.desde)+'. Revisalo y tocá de nuevo para seguir.')
      :r.dias!==mostrado.dias?(r.dias?'La prueba gratis es de '+r.dias+' días. Revisalo y tocá de nuevo para seguir.':'Esta cuenta ya usó su prueba gratis, así que el plan empieza hoy. Revisalo y tocá de nuevo para seguir.')
      :'El precio se actualizó: ahora es '+pwPlata(r.monto)+(anual?' por el año':' por mes')+'. Revisalo y tocá de nuevo para seguir.');
    return;
  }
  pwCta();pwErr(r.msg||'No pudimos abrir el pago. Probá de nuevo en un rato.');
}
// Volvió de Mercado Pago: se espera a que la base diga que el plan está activo (lo escribe el aviso de Mercado Pago).
// Mientras tanto se ve cuánto falta como mucho: la barra avanza con cada revisión de verdad.
function pwEsperaPintar(n){
  const b=document.getElementById('pw-esp-b'),t=document.getElementById('pw-esp-t'),s=(PW_INTENTOS-n)*PW_CADA/1000;if(!b)return;
  b.style.transform='scaleX('+Math.min(1,(n+1)/PW_INTENTOS)+')';
  t.textContent=s>PW_CADA/1000?'Quedan unos '+s+' segundos, como mucho.':'Ya casi…';
}
async function pwEsperarPago(){
  const yo=PW;
  void document.getElementById('pw-esp-b').offsetWidth;
  for(let n=0;n<PW_INTENTOS;n++){
    pwEsperaPintar(n);
    await pwEspera(PW_CADA);
    if(PW!==yo||PW.p!=='confirmando'||PW.tarde)return;
    // El aviso no llegó: se le pregunta a Mercado Pago. Si ya se sabe que falta pagar en Abitab, se pregunta enseguida.
    const rev=n===(yo.otra||(Plan.pagoPendiente()||{}).espera?0:2)||n===8?await Plan.revisar():{};
    const e=await Plan.estado();
    if(PW!==yo||PW.p!=='confirmando')return;
    if(e.sesion){pwSinSesion();return;}
    if(Plan.activo(e.fila)){
      // Llegó: se ve un instante que salió bien antes de seguir.
      const b=document.getElementById('pw-esp-b'),t=document.getElementById('pw-esp-t');
      if(b){b.classList.add('ok');b.style.transform='scaleX(1)';t.className='ok';t.textContent='✓ Confirmado';
        document.querySelector('#ob-stage .ob-globo').innerHTML='<h2 class="ob-h2">¡Listo! Tu plan está activo.</h2>';
        document.getElementById('ob-cta').hidden=document.getElementById('ob-alt').hidden=true;await pwEspera(800);if(PW!==yo)return;}
      puertaPlan(PW.luego,PW.o);return;
    }
    if(rev.pago==='esperar'){Plan.marcarEspera();PW.espera=PW.tarde=true;pwRender();return;}
  }
  if(PW===yo&&PW.p==='confirmando'){PW.tarde=true;pwRender();}
}
// Safari puede volver de Mercado Pago (con "atrás") a la página tal como quedó, con el botón en "Abriendo…".
// Se vuelve a pasar por la puerta: con la marca de pago muestra "confirmando".
window.addEventListener('pageshow',ev=>{if(ev.persisted&&PW&&PW.p!=='cargando'&&PW.p!=='pasos'){PW.enviando=false;puertaPlan(PW.luego,PW.o);}});
// Abierta desde el ícono, Mercado Pago se abre encima de la app y esta página no se recarga: al volver, se revisa.
function pwVolvioAlIcono(){if(document.visibilityState==='visible'&&Instalar.instalada()&&PW&&PW.p==='planes'&&PW.enviando&&Plan.pagoPendiente()){PW.enviando=false;puertaPlan(PW.luego,PW.o);}}
document.addEventListener('visibilitychange',pwVolvioAlIcono);
window.addEventListener('focus',pwVolvioAlIcono);
function pwSalir(){
  if(!PW)return;
  // Vio los precios y se va: se le pregunta una sola vez, en un toque.
  let ya=false;try{ya=!!localStorage.getItem('fin_motivo')}catch(e){}
  if(PW.p!=='planes'||PW.enviando||ya){pwSalirYa();return;}
  motivosAbrir('sale','Antes de irte, ¿qué te frenó?','Es un toque y nos ayuda a mejorar.','Salir sin responder',k=>{
    try{localStorage.setItem('fin_motivo','1')}catch(e){}
    if(k!=='sale_debito'||PW.plan==='anual'){pwSalirYa();return;}
    const pr=Plan.precios();
    motivosPintar('Con débito podés pagar el anual','Son '+pwPlata(pr.anual)+' una sola vez: te sale '+pwPlata(Plan.anualPorMes(pr))+' por mes. Si te arrepentís, tenés 10 días y te devolvemos lo que pagaste.',
      [['anual','Ver el plan anual']],'Salir',x=>{if(x)pwElegir('anual');else pwSalirYa();});
  });
}
// ── Por qué se va (de los precios o al cancelar) ── Va como un paso más del embudo: sin nombre ni cuenta.
const MOTIVOS={
  sale:[['sale_caro','Es caro para mí'],['sale_debito','Solo tengo débito'],['sale_tarjeta','No quiero poner mi tarjeta'],['sale_mirando','Solo estaba mirando']],
  baja:[['baja_caro','Es caro para mí'],['baja_uso','No la usé mucho'],['baja_falta','Le falta algo que necesito'],['baja_otro','Otro motivo']],
};
let MOTIVO_FN=null;
function motivosAbrir(tipo,t,sub,no,fn){motivosPintar(t,sub,MOTIVOS[tipo],no,k=>{if(k)Embudo.paso(k);fn(k);});}
function motivosPintar(t,sub,ops,no,fn){
  MOTIVO_FN=fn;
  document.getElementById('mo-ttl').textContent=t;document.getElementById('mo-sub').textContent=sub;
  document.getElementById('mo-ops').innerHTML=ops.map(o=>`<button type="button" class="mo-op${ops.length===1?' pri':''}" onclick="motivoElegir('${o[0]}')">${esc(o[1])}</button>`).join('')+`<button type="button" class="mo-no" onclick="motivoElegir('')">${esc(no)}</button>`;
  document.getElementById('motivos').classList.add('open');
  setTimeout(()=>document.getElementById('mo-ttl').focus(),60);  // al título: marcar la primera respuesta la haría ganar
}
function motivosCerrar(){MOTIVO_FN=null;document.getElementById('motivos').classList.remove('open');}  // tocó afuera: se queda donde estaba
function motivoElegir(k){const fn=MOTIVO_FN;MOTIVO_FN=null;document.getElementById('motivos').classList.remove('open');if(fn)fn(k);}
async function pwSalirYa(){
  if(!PW)return;
  const app=!!(P&&P.onboarded);let enCuenta=false;
  // Lo que respondió ya está en su cuenta: se saca de este celular, así no lo ve quien lo use después.
  if(!app&&DB.estado().activo){
    if(DB.estado().pendientes)await Promise.race([DB.sincronizar(),new Promise(r=>setTimeout(r,2500))]);
    enCuenta=!DB.estado().pendientes;if(enCuenta)obBorradorBorrar();
  }
  await Cuenta.salir();
  pwCerrar();
  if(app)cuAbrir('email',{email:P.contacto&&P.contacto.email||'',volver:false,modo:'entrar'});
  else if(enCuenta)cuAbrir('email',{modo:'entrar',nota:'Lo que armaste quedó guardado en tu cuenta. Entrá cuando quieras y seguís.'});
  else cuAbrir('bienvenida');
}
function pwEntrarIgual(){
  const luego=PW.luego,nivel=Plan.nivelDe(PW.fila,new Date());
  PLAN_EST={nivel,fila:PW.fila,lectura:nivel!=='completo'};
  pwCerrar();luego();planAviso();
}
function pwVolverApp(){pwCerrar();document.getElementById('ob').hidden=true;document.getElementById('app').hidden=false;}

// ── Solo lectura: ve y exporta sus datos, no anota nada nuevo ──
// El mismo aviso de arriba también sale si canceló y le queda una semana o menos, o el último mes del anual: ahí ofrece seguir.
function planSoloLectura(){return !!(PLAN_EST&&PLAN_EST.lectura)}
// Qué le pasó al plan, en las palabras del aviso y del diálogo.
function planMotivo(){
  const f=PLAN_EST&&PLAN_EST.fila;
  return !f||f.estado==='pending'?'Activá tu plan para seguir anotando.':f.estado==='paused'||f.estado==='authorized'?'No pudimos cobrar tu plan.':'Tu plan terminó.';
}
function planActivar(){puertaPlan(()=>{document.getElementById('ob').hidden=true;entrarApp();},{desde:'app',directo:true});}
function planAviso(){
  let a=document.getElementById('plan-aviso');
  const lectura=planSoloLectura(),fallo=planCobroFallo(),hasta=!lectura&&PLAN_EST?Plan.terminaPronto(PLAN_EST.fila):null;
  if(!lectura&&!hasta&&!fallo){if(a)a.remove();return;}
  if(!a){
    a=document.createElement('div');a.id='plan-aviso';a.className='plan-aviso';a.setAttribute('role','status');
    const tb=document.querySelector('#app .top-bar');if(tb)tb.after(a);
  }
  a.innerHTML=fallo?`<span class="pa-t"><b>No pudimos cobrar tu plan.</b> Revisá tu tarjeta en Mercado Pago. Tenés todo hasta el ${esc(pwFecha(fallo))}.</span>`
    :hasta?PLAN_EST.fila.pago_unico?`<span class="pa-t"><b>Tu plan termina el ${esc(pwFecha(hasta))}.</b> No se renueva solo.</span><button type="button" class="pa-btn" onclick="planActivar()">Renovar</button>`
    :`<span class="pa-t"><b>${PLAN_EST.fila.estado==='paused'?'Tu plan está en pausa.':'Cancelaste tu plan.'}</b> Tenés todo hasta el ${esc(pwFecha(hasta))}.</span><button type="button" class="pa-btn" onclick="planActivar()">Reactivar</button>`
    :`<span class="pa-t"><b>${esc(planMotivo())}</b> Tus datos siguen acá.</span><button type="button" class="pa-btn" onclick="planActivar()">Activar</button>`;
}
function planAvisoLectura(){
  confirmar(planMotivo().replace(/\.$/,''),'Tus datos siguen acá: los ves y los exportás desde Más. Para anotar algo nuevo, activá tu plan.','Ver planes',planActivar);
  document.getElementById('cc-ok').classList.add('neutro');
}
// Todo lo que crea algo nuevo: un movimiento (también "registrar" un fijo), un gasto fijo, una inversión,
// un tope, o volver a armar la app (puede sumar fijos). Ver, editar y borrar lo que ya estaba sigue andando.
['openAdd','openAddRec','addInv','addInvCripto','setBudgetInp','catRename','catArch','rehacerOnboarding'].forEach(n=>{
  const f=window[n];if(typeof f!=='function')return;
  window[n]=function(){if(planSoloLectura()){if(n==='setBudgetInp'||n==='catRename')renderTabMas();planAvisoLectura();return;}return f.apply(this,arguments);};
});

// ── Más → Perfil y ajustes → Tu plan ──
// Si cancela, hasta cuándo sigue con todo: los días que ya tiene, no el próximo cobro (puede ser unas horas después).
function planHasta(f){const t=f&&(f.acceso_hasta||f.proximo_cobro);return t&&new Date(t)>new Date()?pwFecha(t):'';}
function planAjustesHTML(){
  const e=PLAN_EST,f=e&&e.fila;
  if(!Cuenta.sesion()||!e||(!f&&!e.lectura))return '';
  const sim=Cuenta.modo()==='prueba'?' (simulado)':'',pl=f&&f.plan==='mensual'?'mensual':'anual';
  let t,s,b='';
  // Mientras la suscripción exista en Mercado Pago (activa o en pausa) se puede cancelar, también en solo lectura.
  const cancela=sub=>`<button type="button" class="conf-line danger" onclick="planCancelar()"><span class="cl-t">Cancelar plan</span><span class="cl-s">${sub}</span></button>`,viva=f&&(f.estado==='authorized'||f.estado==='paused'),fallo=planCobroFallo();
  if(e.nivel==='completo'&&f&&f.estado==='authorized'){
    t=fallo?'No pudimos cobrar tu plan':'Plan '+pl+sim;
    s=fallo?'Revisá tu tarjeta en Mercado Pago. Tenés todo hasta el '+pwFecha(fallo)+'.':f.proximo_cobro?'Próximo cobro: '+pwFecha(f.proximo_cobro)+(f.monto?', '+pwPlata(f.monto):'')+'.':'';
    b=cancela(planHasta(f)?'Seguís con todo hasta el '+esc(planHasta(f))+'.':'No se te cobra más.');
  }else if(e.nivel==='completo'&&f&&f.pago_unico){
    t='Tenés todo hasta el '+pwFecha(f.acceso_hasta)+sim;s='Ya está pago: no se renueva solo ni se te cobra más.';
    if(!Plan.activo(f))b=`<button type="button" class="conf-line" onclick="planActivar()"><span class="cl-t">Renovar plan</span><span class="cl-s">Los días que te quedan se suman.</span></button>`;
  }else if(e.nivel==='completo'&&f){
    t=(f.estado==='paused'?'Tu plan está en pausa':'Cancelaste tu plan')+sim;s=f.acceso_hasta?'Tenés todo hasta el '+pwFecha(f.acceso_hasta)+'. No se te cobra más.':'No se te cobra más.';
    const desde=Plan.primerCobro(f);
    b=`<button type="button" class="conf-line" onclick="planActivar()"><span class="cl-t">Reactivar plan</span><span class="cl-s">${desde?'Hoy no pagás nada: el primer cobro es el '+esc(pwFecha(desde))+'.':'Desde '+esc(pwPlata(Plan.precios().mensual))+' por mes.'}</span></button>`+(viva?cancela('No se te cobra más.'):'');
  }else{
    t=(!f||f.estado==='pending'?'Todavía no activaste tu plan':f.estado==='paused'||f.estado==='authorized'?'No pudimos cobrar tu plan':'Tu plan terminó')+sim;s='Ves y exportás tus datos. Para anotar algo nuevo, activalo.';
    b=`<button type="button" class="conf-line" onclick="planActivar()"><span class="cl-t">Activar plan</span><span class="cl-s">Desde ${esc(pwPlata(Plan.precios().mensual))} por mes.</span></button>`+(viva?cancela('No se te cobra más.'):'');
  }
  return `<div class="conf-block" id="tu-plan"><div class="conf-lbl">Tu plan${e.nivel==='completo'&&f&&f.estado==='authorized'&&pl==='mensual'?ay('plan'):''}</div><div class="conf-ro">${esc(t)}</div>${s?`<div class="conf-note">${esc(s)}</div>`:''}${b?`<div style="margin-top:10px">${b}</div>`:''}</div>`;
}
function planCancelar(){
  const f=PLAN_EST&&PLAN_EST.fila,hasta=planHasta(f);
  confirmar('¿Cancelar tu plan?',(hasta?'Seguís con todo hasta el '+hasta+' y no se te cobra más. ':'No se te cobra más. ')+'Después ves y exportás tus datos, pero no anotás nada nuevo.','Cancelar plan',async()=>{
    toast('Cancelando tu plan…');
    const r=await Plan.cancelar();
    if(r.sesion){pwSinSesion();return;}
    if(!r.ok){toast(r.msg);return;}
    const e=await Plan.estado();if(e.nivel)PLAN_EST=Object.assign({},e,{lectura:e.nivel!=='completo'});
    planAviso();renderTabMas();
    motivosAbrir('baja','Listo, cancelaste tu plan',(hasta?'Tenés todo hasta el '+hasta+'. ':'')+'¿Nos contás por qué? Es un toque y nos ayuda a mejorar.','Prefiero no decir',k=>{
      if(k)toast(k==='baja_caro'&&!(f&&f.pago_unico)?'Gracias. Si volvés, el anual te sale '+pwPlata(Plan.anualPorMes(Plan.precios()))+' por mes':'Gracias por contarnos');
    });
  },'Seguir con mi plan');
}

// ── Exportar: todos los movimientos en un archivo para Excel o Google Sheets ──
function exportarDatos(){
  const movs=[];
  for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    if(k&&k.indexOf('findb_m_')===0){try{(JSON.parse(localStorage.getItem(k))||[]).forEach(m=>movs.push(m))}catch(e){}}
  }
  if(!movs.length){toast('Todavía no anotaste nada para exportar');return;}
  movs.sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)));
  const q=v=>{const s=String(v==null?'':v);return /[";\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  const filas=movs.map(m=>[m.fecha,m.tipo==='INGRESO'?'Ingreso':'Gasto',m.categoria,m.motivo,String(m.monto).replace('.',','),m.moneda,m.metodo,m.nota].map(q).join(';'));
  const csv='\ufeff'+['Fecha;Tipo;Categoría;Detalle;Monto;Moneda;Método;Nota'].concat(filas).join('\r\n');
  const nombre='chanchi-'+todayS()+'.csv',tipo='text/csv;charset=utf-8',arch=new File([csv],nombre,{type:tipo});
  // En el celular se abre "Compartir" (guardar en Archivos, mandarlo por mail): con la app instalada en el iPhone, bajar un archivo no lleva a ningún lado.
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[arch]})){navigator.share({files:[arch],title:nombre}).catch(()=>{});return;}
  const url=URL.createObjectURL(arch);
  const a=document.createElement('a');a.href=url;a.download=nombre;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
  toast(movs.length+(movs.length===1?' movimiento exportado':' movimientos exportados'));
}
