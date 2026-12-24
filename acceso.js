// Acceso: la primera pantalla ("Empezar" / "Ya tengo cuenta") y entrar con email y contraseña.
// Usa el mismo contenedor que el onboarding (#ob): misma columna de celular y el mismo ajuste al teclado.
//
// Qué pasa al abrir la app (inicio):
//  · Sin perfil y sin sesión ............ primera pantalla. Si la abrió desde el ícono, directo a entrar: en el
//    iPhone la app instalada arranca vacía, y "Empezar" le haría armar todo de nuevo.
//  · Con perfil y con sesión ............ entra directo a la app. Si ya se sabía que tiene plan, sin esperar a internet.
//  · Con perfil, sin sesión ............. pide entrar con el email de ese perfil (los datos quedan).
//    Si ese perfil nunca tuvo cuenta (de antes de conectar Supabase), le ofrece crearla con lo que ya tiene.
//    (En modo prueba, un perfil que nunca tuvo cuenta entra directo, como antes.)
//  · Con sesión pero sin perfil ......... si la cuenta ya tiene la app, la baja. Si no, sigue el registro a medio terminar
//    de ese mismo email (el de este celular o el que quedó en la cuenta), y si no hay, se la arma.
//  · Registro a medio terminar, sin sesión  vuelve a la pregunta donde estaba, con todo lo que ya respondió.
//  · Vuelve de pagar sin sesión ......... (empezó en Instagram y volvió en Safari) entra a su cuenta y termina.
//  · Vuelve del link "Me olvidé la contraseña" ... pantalla para elegir la contraseña nueva.

let CU=null;

function cuAbrir(p,o){
  o=o||{};
  CU={p,email:o.email||'',clave:'',verClave:false,tel:'',modo:o.modo||(perfilSinCuenta()?'crear':'entrar'),
    error:o.error||'',errTipo:'',enviando:false,enviado:false,volver:o.volver!==false,deBorrador:!!o.deBorrador,desdeIcono:!!o.desdeIcono,nota:o.nota||'',deVuelta:!!o.deVuelta};
  OB=null;cuCarga(false);
  const el=document.getElementById('ob');el.hidden=false;document.getElementById('app').hidden=true;
  document.querySelectorAll('.ov.open').forEach(x=>x.classList.remove('open'));
  if(typeof tourCerrar==='function')tourCerrar();
  cuRender();
}
// Con internet lento, al abrir no queda la pantalla en blanco: a los 300 ms aparece la silueta de Principal (o "Un segundo…", si todavía no tiene app).
let CARGA=0;
function cuCarga(si){
  clearTimeout(CARGA);
  if(si)CARGA=setTimeout(()=>pwAbrir('cargando',()=>{},{}),300);
  else if(PW&&(PW.p==='cargando'||PW.p==='pasos'))pwCerrar();
}
function cuIr(p){CU.p=p;CU.error='';CU.errTipo='';CU.enviado=false;CU.t=Date.now();cuRender();}
function cuListo(){return !CU.t||Date.now()-CU.t>280}
function cuCerrar(){CU=null;document.getElementById('ob').hidden=true;}

function cuGuia(d,q,s){
  return `<div class="ob-guia"><div class="ob-chanchi">${CHANCHI}</div>
    <div class="ob-globo">${d?`<p class="ob-dice">${esc(d)}</p>`:''}<h2 class="ob-h2">${esc(q)}</h2>${s?`<p class="ob-gsub">${esc(s)}</p>`:''}</div></div>`;
}
// Campo de contraseña con "Mostrar": en el celular es fácil equivocarse con una letra sin verla.
// autocomplete new-password / current-password: el iPhone sugiere una segura o completa la guardada.
function claveCampoHTML(id,valor,ver,ac,oninput,onblur,onenter){
  const nueva=ac==='new-password';
  return `<label class="ob-lbl" for="${id}">${nueva?'Elegí una contraseña':'Contraseña'}</label>
    <div class="ob-clave"><input id="${id}" class="ob-input ob-input-md" type="${ver?'text':'password'}" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" maxlength="72" placeholder="${nueva?'Al menos '+Cuenta.MIN_CLAVE+' caracteres':''}" value="${esc(valor)}" aria-describedby="${id}-err" oninput="${oninput}"${onblur?` onblur="${onblur}"`:''} onkeydown="if(event.key==='Enter'){event.preventDefault();${onenter}}"><span class="ob-ok" aria-hidden="true">✓</span>
    <button type="button" class="ob-clave-ver" aria-pressed="${!!ver}" aria-controls="${id}" onclick="verClave('${id}',this)">${ver?'Ocultar':'Mostrar'}</button></div>
    <div class="ob-err" id="${id}-err" role="alert"></div>`;
}
function campoErr(id,msg){
  const e=document.getElementById(id+'-err'),i=document.getElementById(id);
  if(e)e.textContent=msg||'';if(i)i.setAttribute('aria-invalid',msg?'true':'false');
}
const EMAIL_MAL='Revisá el email: tiene que ser como nombre@gmail.com';
const NOTA_PRUEBA='<p class="ob-note cu-prueba">Modo prueba: no se manda ningún email y la contraseña no se revisa.</p>';
// Cuenta a la que pertenece la app de este celular. Un id del modo prueba no cuenta cuando hay proyecto.
function cuentaDelCelular(){
  const id=P&&P.cuentaId;
  return id&&!(Cuenta.modo()==='real'&&String(id).indexOf('prueba:')===0)?id:null;
}
// Hay un perfil armado que todavía no está atado a una cuenta (por ejemplo, de antes de conectar Supabase):
// se le ofrece crear la cuenta con los datos del perfil. Nunca se rehace la app.
function perfilSinCuenta(){return !!(P&&P.onboarded&&!cuentaDelCelular())}
function datosDelPerfil(){
  const c=P&&P.contacto||{};
  return{nombre:P&&P.nombre||'',telefono:telDelPerfil()||(CU&&telNorm(CU.tel))||'',pais:PAIS.id,promos:!!c.promos,promos_texto:c.promosTexto||OB_TXT_PROMOS,...legalAceptado()};
}
// El celular del perfil, si ya lo tiene bien escrito. Los perfiles de antes del registro pueden no tenerlo.
function telDelPerfil(){const c=P&&P.contacto||{};return c.tel&&telNorm(c.tel)||''}
// Crear la cuenta de una app ya armada: el celular también es obligatorio, se pide si el perfil no lo tiene.
const pideTel=()=>CU&&CU.modo==='crear'&&!!(P&&P.onboarded)&&!telDelPerfil();
function enmascarar(e){const [u,d]=String(e||'').split('@');return u&&d?u[0]+'•••@'+d:'otra cuenta'}
const volverAEstaApp=()=>location.origin+location.pathname;

function cuRender(){
  const el=document.getElementById('ob'),p=CU.p;
  if(p==='bienvenida')Embudo.paso('abrio');
  el.className='ob ob-cu ob-cu-'+p+(p==='bienvenida'?' ob-hola':'')+(el.classList.contains('kb')?' kb':'');
  const back=document.getElementById('ob-back');
  // Con la app ya armada en este celular no hay bienvenida a la que volver (de ahí se arma una app de cero).
  back.hidden=!((p==='email'&&CU.volver&&!(P&&P.onboarded))||p==='olvido'||(p==='nueva'&&CU.desdeAjustes));
  back.onclick=()=>{
    if(!cuListo())return;
    if(p==='olvido'){cuIr('email');return;}
    if(p==='nueva'){cuCerrar();document.getElementById('app').hidden=false;return;}
    // Vino desde "Creá tu cuenta" del registro: vuelve ahí, con todo lo que ya respondió.
    const b=CU.deBorrador&&obBorradorLeer();
    if(b){abrirOnboarding({borrador:b});return;}
    cuIr('bienvenida');
  };
  document.getElementById('ob-bar').hidden=true;
  document.getElementById('ob-skip').hidden=true;
  document.getElementById('ob-preview').hidden=true;
  const st=document.getElementById('ob-stage');
  st.innerHTML=`<div class="ob-step in">${cuPantalla()}</div>`;st.scrollTop=0;
  cuCta();
  if(CU.error&&(p==='email'||p==='olvido'))campoErr(p==='email'&&CU.errTipo==='clave'?'cu-clave':'cu-email',CU.error);
  // Con el email ya escrito, el foco va a la contraseña.
  const f=document.getElementById(p==='nueva'?'cu-clave':p==='email'&&emailOk(CU.email)?'cu-clave':(p==='email'||p==='olvido')&&!CU.enviado?'cu-email':'');
  cuOk(true);
  if(f)setTimeout(()=>f.focus(),80);
  else{const h=st.querySelector('h1,h2');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true});}}
}
function cuEmailCampo(ac,enter){
  return `<label class="ob-lbl" for="cu-email">Email</label>
      <div class="ob-campo"><input id="cu-email" class="ob-input ob-input-md" type="email" inputmode="email" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next" placeholder="nombre@gmail.com" value="${esc(CU.email)}" aria-describedby="cu-email-err" oninput="cuEmail(this.value)" onblur="cuEmailSale()" onkeydown="if(event.key==='Enter'){event.preventDefault();${enter}}"><span class="ob-ok" aria-hidden="true">✓</span></div>
      <div class="ob-err" id="cu-email-err" role="alert"></div>`;
}
function cuTelCampo(){
  return `<label class="ob-lbl" for="cu-tel">Celular</label>
      <div class="ob-tel"><span class="ob-tel-pre" aria-hidden="true">🇺🇾 +598</span><div class="ob-campo"><input id="cu-tel" class="ob-input ob-input-md" type="tel" inputmode="tel" autocomplete="tel-national" enterkeyhint="next" placeholder="099 123 456" value="${esc(telVivo(CU.tel))}" aria-describedby="cu-tel-err" oninput="cuTel(this)" onkeydown="if(event.key==='Enter'){event.preventDefault();document.getElementById('cu-clave').focus()}"><span class="ob-ok" aria-hidden="true">✓</span></div></div>
      <div class="ob-err" id="cu-tel-err" role="alert"></div>`;
}
function cuPantalla(){
  const prueba=Cuenta.modo()==='prueba';
  switch(CU.p){
  // Primera pantalla (modelo Duolingo): Chanchi grande, una frase y dos botones.
  // Las dos tarjetitas muestran lo que la app te da: en qué se fue y cuánto te queda.
  case 'bienvenida':return `<div class="cu-bienv">
      <div class="bv-escena" aria-hidden="true">
        <div class="bv-tj bv-tj1"><span class="bv-tj-i">🛒</span><span class="bv-tj-t">Súper</span><b>−$U 1.240</b></div>
        <div class="bv-chanchi">${CHANCHI}<span class="bv-moneda">$</span></div>
        <div class="bv-tj bv-tj2"><span class="bv-tj-ok">✓</span><span class="bv-tj-t">Te quedan libres</span><b>$U 18.400</b></div>
      </div>
      <h1 class="ob-h1">Mirá en qué se te va la plata</h1>
      <p class="ob-p">Anotás un gasto en segundos y Chanchi te arma la app a tu medida.</p>
    </div>`;
  // Entrar, o crear la cuenta para una app que ya está armada en este celular.
  case 'email':{
    const crear=CU.modo==='crear';
    const icono=CU.desdeIcono&&!crear;
    return cuGuia(icono?'¡Ya estoy en tu pantalla de inicio!':'',crear?'Creá tu cuenta':'Entrá a tu cuenta',
        CU.nota&&!crear?CU.nota:icono?'Es una sola vez. Lo que anotaste ya está ahí.':crear?'Así lo que ya anotaste queda guardado y lo ves desde cualquier celular.':'Con el email y la contraseña de tu cuenta.')+`<div class="ob-campos">
      ${cuEmailCampo('username',"document.getElementById('"+(pideTel()?'cu-tel':'cu-clave')+"').focus()")}
      ${pideTel()?cuTelCampo():''}
      ${claveCampoHTML('cu-clave',CU.clave,CU.verClave,crear?'new-password':'current-password','cuClave(this.value)','','cuEntrar()')}
      <div class="cu-links">
        ${crear?`<button type="button" class="cu-link" onclick="cuModo('entrar')">Ya tengo cuenta</button>`
          :`<button type="button" class="cu-link" onclick="cuIr('olvido')">Me olvidé la contraseña</button>
            ${perfilSinCuenta()?`<button type="button" class="cu-link" onclick="cuModo('crear')">Todavía no tengo cuenta</button>`
              :P&&P.onboarded&&cuentaDelCelular()?`<button type="button" class="cu-link" onclick="cuOtraCuenta()">Usar otra cuenta en este celular</button>`
              :!(P&&P.onboarded)?`<button type="button" class="cu-link" onclick="cuCrearCon()">Crear una cuenta</button>`:''}`}
      </div>
      ${crear?legalRegistro():''}
      ${prueba?NOTA_PRUEBA:''}
    </div>`;
  }
  case 'olvido':
    if(CU.enviado)return cuGuia('','Revisá tu email','Si '+Cuenta.emailNorm(CU.email)+' tiene cuenta, te llega un link en unos minutos para elegir una contraseña nueva.')
      +`<div class="ob-campos"><p class="ob-note">¿No llega? Fijate en Spam o Promociones, o si te registraste con otro email.${Instalar.instalada()?' El link se abre en tu navegador: cambiá la contraseña ahí y volvé a este ícono para entrar.':''}</p>${prueba?NOTA_PRUEBA:''}</div>`;
    return cuGuia('','¿Te olvidaste la contraseña?','Te mandamos un link a tu email para elegir una nueva. Tus datos no se tocan.')+`<div class="ob-campos">
      ${cuEmailCampo('email','cuPedirLink()')}
      ${prueba?NOTA_PRUEBA:''}
    </div>`;
  // Volvió del link del email.
  case 'nueva':return cuGuia('','Elegí tu contraseña nueva','Es la de '+Cuenta.emailNorm(CU.email)+'. Con ella entrás desde cualquier celular.')+`<div class="ob-campos">
      ${claveCampoHTML('cu-clave',CU.clave,CU.verClave,'new-password','cuClave(this.value)','','cuGuardarNueva()')}
    </div>`;
  // Entró, pero no se pudieron bajar sus datos: no se le ofrece armar la app de nuevo, porque pisaría la que tiene.
  case 'sindatos':return cuGuia('','No pudimos traer tus datos','Están guardados en tu cuenta. Revisá tu conexión y probá de nuevo.');
  case 'nuevo':return `<div class="ob-fin">
      <div class="ob-listo-chanchi">${CHANCHI}</div>
      <h2 class="ob-h1">¡Entraste!</h2>
      <p class="ob-p">${prueba?'En modo prueba lo que anotás queda en el celular donde lo anotaste, así que en este arrancás de cero. Te armo la app en un minuto.'
        :'Tu cuenta todavía no tiene la app armada. Te la armo en un minuto y después la ves igual en cualquier celular.'}</p>
    </div>`;
  }
  return '';
}
function cuCta(){
  const p=CU.p,cta=document.getElementById('ob-cta'),alt=document.getElementById('ob-alt'),hint=document.getElementById('ob-hint');
  cta.hidden=false;cta.disabled=false;cta.classList.remove('off');cta.removeAttribute('aria-disabled');
  alt.hidden=true;alt.disabled=false;alt.onclick=null;hint.textContent='';
  // El botón queda tocable aunque falte algo: así explica qué falta en vez de no hacer nada.
  const apagado=x=>{if(x){cta.classList.add('off');cta.setAttribute('aria-disabled','true');}};
  if(p==='bienvenida'){
    cta.textContent='Empezar';cta.onclick=()=>{if(cuListo()){const b=obBorradorSirve(null);cuCerrar();abrirOnboarding(b?{borrador:b}:{desdeBienvenida:true});}};
    alt.hidden=false;alt.textContent='Ya tengo cuenta';alt.onclick=()=>{if(cuListo()){CU.modo='entrar';cuIr('email');}};
  }else if(p==='email'){
    const crear=CU.modo==='crear';
    cta.textContent=CU.enviando?(crear?'Creando tu cuenta…':'Entrando…'):(crear?'Crear mi cuenta':'Entrar');cta.onclick=cuEntrar;
    if(CU.enviando)cta.disabled=true;
    else apagado(!emailOk(CU.email)||(pideTel()&&!telNorm(CU.tel))||(crear?!Cuenta.claveOk(CU.clave):!CU.clave));
  }else if(p==='olvido'){
    if(CU.enviado){cta.textContent='Volver a entrar';cta.onclick=()=>{if(cuListo())cuIr('email');};}
    else{cta.textContent=CU.enviando?'Mandando…':'Mandame el link';cta.onclick=cuPedirLink;if(CU.enviando)cta.disabled=true;else apagado(!emailOk(CU.email));}
  }else if(p==='nueva'){
    cta.textContent=CU.enviando?'Guardando…':CU.desdeAjustes?'Guardar':'Guardar y entrar';cta.onclick=cuGuardarNueva;
    if(CU.enviando)cta.disabled=true;else apagado(!Cuenta.claveOk(CU.clave));
  }else if(p==='sindatos'){
    cta.textContent=CU.enviando?'Buscando tus datos…':'Probar de nuevo';cta.disabled=!!CU.enviando;
    cta.onclick=async()=>{const s=await Cuenta.sesionValida();if(s)cuDespuesDeEntrar(s);else cuAbrir('email',{email:CU&&CU.email||'',modo:'entrar',volver:false});};
    alt.hidden=false;alt.textContent='Salir de esta cuenta';alt.onclick=async()=>{await Cuenta.salir();cuAbrir('bienvenida');};
  }else if(p==='nuevo'){
    cta.textContent='Armar mi app';cta.onclick=()=>{if(cuListo()){cuCerrar();abrirOnboarding({conCuenta:true});}};
    alt.hidden=false;alt.textContent='Salir de esta cuenta';alt.onclick=async()=>{await Cuenta.salir();cuAbrir('bienvenida');};
  }
}

// ── Entrar: email y contraseña ──
function cuEmail(v){CU.email=String(v||'').trim().slice(0,120);if(CU.error){CU.error='';CU.errTipo='';}campoErr('cu-email','');cuOk();cuCta();}
// Al salir del email: si está mal escrito lo dice ahí mismo, y si parece un error de tipeo (gmail.con) lo pregunta.
// Espera un instante: si salió del campo porque tocó un botón, el aviso no se lo mueve de lugar.
function cuEmailSale(){setTimeout(()=>{
  const i=document.getElementById('cu-email');if(!CU||!i||CU.enviando||CU.error||document.activeElement===i)return;
  campoEmailSale('cu-email',CU.email,'cuEmailSug');cuOk(true);
},150);}
function cuEmailSug(v){CU.email=v;cuRender();}
function campoEmailSale(id,v,fn,err){
  const sug=emailSugerido(v),e=document.getElementById(err||id+'-err');
  campoErr(id,v&&!emailOk(v)?EMAIL_MAL:'');if(err&&e)e.textContent=v&&!emailOk(v)?EMAIL_MAL:'';
  if(sug&&emailOk(v)&&e)e.innerHTML=`<button type="button" class="cu-link" onclick="${fn}('${ja(sug)}')">¿Quisiste decir ${esc(sug)}?</button>`;
}
// Los tildes verdes van solo al crear la cuenta: al entrar parecería que ya comprobamos que esa cuenta existe.
function cuOk(sale){
  const c=CU&&CU.p==='email'&&CU.modo==='crear';
  campoOk('cu-email',c&&sale&&emailOk(CU.email)&&!emailSugerido(CU.email));campoOk('cu-tel',c&&telNorm(CU.tel));campoOk('cu-clave',c&&Cuenta.claveOk(CU.clave));
}
function cuClave(v){CU.clave=String(v||'');if(CU.errTipo==='clave'){CU.error='';CU.errTipo='';}campoErr('cu-clave','');campoOk('cu-clave',CU.p==='email'&&CU.modo==='crear'&&Cuenta.claveOk(CU.clave));cuCta();}
function cuTel(el){CU.tel=campoTel(el).slice(0,24);campoErr('cu-tel','');campoOk('cu-tel',telNorm(CU.tel));cuCta();}
function cuModo(m){if(!CU)return;CU.modo=m;CU.clave='';CU.verClave=false;cuIr('email');}
async function cuEntrar(){
  if(!CU||CU.enviando||!cuListo())return;
  const crear=CU.modo==='crear';
  if(!emailOk(CU.email)){campoErr('cu-email',CU.email?EMAIL_MAL:'Escribí tu email.');document.getElementById('cu-email').focus();return;}
  if(pideTel()&&!telNorm(CU.tel)){campoErr('cu-tel',telFalta(CU.tel));document.getElementById('cu-tel').focus();return;}
  const falta=crear?Cuenta.claveFalta(CU.clave):CU.clave?'':'Escribí tu contraseña.';
  if(falta){campoErr('cu-clave',falta);document.getElementById('cu-clave').focus();return;}
  CU.enviando=true;cuCta();
  if(crear)Embudo.paso('registro');
  let r=crear?await Cuenta.registrar(CU.email,CU.clave,datosDelPerfil()):await Cuenta.entrar(CU.email,CU.clave);
  const nueva=crear&&r.ok;
  // Quería crearla pero ya existe: si la contraseña es la de esa cuenta, entra igual.
  if(crear&&!r.ok&&r.error.tipo==='ya_existe'){
    const e=await Cuenta.entrar(CU.email,CU.clave);
    r=e.ok?e:e.error.tipo==='clave'?{ok:false,error:{tipo:'clave',msg:'Ese email ya tiene cuenta. Entrá con su contraseña.'}}:e;
    if(!e.ok&&CU)CU.modo='entrar';
  }
  if(!CU)return;
  CU.enviando=false;
  if(!r.ok){
    CU.error=r.error.msg;CU.errTipo=r.error.tipo==='clave'?'clave':'email';
    if(r.error.tipo==='clave')CU.clave='';
    cuRender();return;
  }
  CU.clave='';
  Embudo.paso(nueva?'cuenta':'entro');
  if(CU.deVuelta){CU.deVuelta=false;Plan.marcarPago('anual');}  // pagó en otro navegador: se espera la confirmación
  await cuDespuesDeEntrar(r.sesion);
  arrSeguir();
}
// "Crear una cuenta" desde la pantalla de entrar → directo a email, celular y contraseña, con el email ya escrito.
function cuCrearCon(){
  if(P&&P.onboarded){cuModo('crear');return;}  // con una app armada en el celular nunca se abre el onboarding de cero
  const b=obBorradorSirve(null),e=CU.email;
  cuCerrar();
  if(b){if(emailOk(e))b.email=e;abrirOnboarding({borrador:b});return;}  // tenía el registro empezado: sigue ahí, con lo que ya respondió
  abrirOnboarding({desdeBienvenida:true,email:e,alRegistro:true});
}
// "Me olvidé la contraseña": manda el link. Al abrirlo vuelve a esta misma dirección de la app.
async function cuPedirLink(){
  if(!CU||CU.enviando||!cuListo())return;
  if(!emailOk(CU.email)){campoErr('cu-email',CU.email?EMAIL_MAL:'Escribí tu email.');document.getElementById('cu-email').focus();return;}
  CU.enviando=true;cuCta();
  const r=await Cuenta.recuperar(CU.email,volverAEstaApp());
  if(!CU)return;
  CU.enviando=false;
  if(!r.ok){CU.error=r.error.msg;CU.errTipo='email';cuRender();return;}
  CU.enviado=true;cuRender();
}
async function cuGuardarNueva(){
  if(!CU||CU.enviando||!cuListo())return;
  const falta=Cuenta.claveFalta(CU.clave);
  if(falta){campoErr('cu-clave',falta);document.getElementById('cu-clave').focus();return;}
  CU.enviando=true;cuCta();
  const r=await Cuenta.cambiarClave(CU.clave);
  if(!CU)return;
  CU.enviando=false;
  if(!r.ok){
    if(r.error.tipo==='sesion'){cuAbrir('olvido',{email:CU.email,error:CU.desdeAjustes?'Hace mucho que entraste. Te mandamos un link para cambiarla.':'El link ya venció. Pedí uno nuevo.',modo:'entrar'});return;}
    cuCta();campoErr('cu-clave',r.error.msg);return;
  }
  CU.clave='';toast('Listo: ya tenés tu contraseña nueva');
  const s=await Cuenta.sesionValida();
  if(s){Embudo.paso('entro');cuDespuesDeEntrar(s);}else cuAbrir('email',{email:CU.email,modo:'entrar'});
}
// Ya entró: si este celular tiene la app de esa cuenta, a la app. Si es de otra cuenta, no se muestra.
async function cuDespuesDeEntrar(s){
  if(P&&P.onboarded){
    const id=cuentaDelCelular();
    if(id&&id!==s.user.id){
      await Cuenta.salir();
      cuAbrir('email',{email:P.contacto&&P.contacto.email||'',volver:false,modo:'entrar',error:'Este celular tiene la app de '+enmascarar(P.contacto&&P.contacto.email)+'. Entrá con ese email.'});
      return;
    }
    if(!id){
      // La app de este celular queda atada a la cuenta. Si el perfil no tenía email o celular, los toma de ahí.
      P.cuentaId=s.user.id;
      const c=P.contacto||{},m=s.user.meta||{},ahora=new Date().toISOString();
      if(!c.email||!c.tel)P.contacto=Object.assign({promos:!!m.promos,promosTexto:OB_TXT_PROMOS,promosFecha:ahora,fecha:ahora,via:'cuenta'},c,
        {email:c.email||s.user.email,tel:c.tel||telNorm(CU&&CU.tel||m.telefono||'')||''});
      guardarPerfil();
    }
    entrarConPlan();return;
  }
  // En este celular no está la app, pero su cuenta ya la tiene: se baja y entra directo.
  if(CU&&CU.p==='email'&&Cuenta.modo()==='real')pasosAbrir('Abriendo tu app',['Entraste a tu cuenta','Buscando lo que anotaste','Revisando tu plan'],1);
  else if(CU){CU.enviando=true;cuCta();}
  const deLaNube=await cuBajarDeLaNube(s);
  if(CU){CU.enviando=false;if(!deLaNube)cuCta();}
  if(deLaNube)return;
  if(deLaNube===false)await pasoListo();
  if(deLaNube===null){cuAbrir('sindatos',{email:s.user.email});return;}
  // Tenía el registro a medio terminar con este email (por ejemplo, se le venció la sesión en el paywall): sigue ahí.
  const b=obBorradorSirve(s);
  if(b){abrirOnboarding({borrador:b});return;}
  if(CU)cuIr('nuevo');else cuAbrir('nuevo',{email:s.user.email});
}

// ── Registro a medio terminar ──
// Se guarda en cada paso: si la página se recarga o el celular la cierra, sigue en la misma pregunta.
// Al crear la cuenta se guarda también ahí, sin terminar: si paga y vuelve en otro navegador, entra y sigue.
// La contraseña nunca se guarda.
const BORRADOR='fin_ob_borrador';
function obBorradorDatos(){
  const o={};
  Object.keys(OB).forEach(k=>{
    const v=OB[k];
    if(k==='t'||k==='tap'||k==='_fin'||k==='planOk'||k==='clave'||k==='verClave'||k==='enviando'||typeof v==='function')return;
    o[k]=v instanceof Set?{__set:[...v]}:v instanceof Map?{__map:[...v]}:v;
  });
  return o;
}
function obBorradorEscribir(ob){try{localStorage.setItem(BORRADOR,JSON.stringify({ts:Date.now(),ob}))}catch(e){}}
function obBorradorGuardar(){
  if(!OB||OB.rehacer||!(OB.i>0||OB.objetivos.size))return;  // todavía no respondió nada
  obBorradorEscribir(obBorradorDatos());
}
// Se llama solo cuando ya se sabe que la cuenta no tiene una app armada: nunca la pisa. Al terminar, el perfil de verdad lo reemplaza.
function obBorradorSubir(){
  if(!OB||OB.rehacer||Cuenta.modo()!=='real')return;
  af({action:'setperfil',perfil:{v:1,onboarded:false,borrador:obBorradorDatos()}});return DB.sincronizar();
}
// El registro guardado que se puede seguir: con sesión, solo el de ese mismo email; sin sesión, uno que todavía pida crear la cuenta.
function obBorradorSirve(ses){
  const b=obBorradorLeer();
  return b&&(ses?Cuenta.emailNorm(b.email)===ses.user.email:b.pasos.includes('contacto'))?b:null;
}
function obBorradorLeer(){
  try{
    const b=JSON.parse(localStorage.getItem(BORRADOR)||'null');
    if(!b||!b.ob||!Array.isArray(b.ob.pasos)||Date.now()-b.ts>7*864e5)return null;
    const o={};
    Object.keys(b.ob).forEach(k=>{const v=b.ob[k];o[k]=v&&v.__set?new Set(v.__set):v&&v.__map?new Map(v.__map):v;});
    return o;
  }catch(e){return null}
}
function obBorradorBorrar(){try{localStorage.removeItem(BORRADOR)}catch(e){}}

// ── Al abrir la app ──
async function accesoInicio(){
  Cuenta.configurar(window.FIN_SUPABASE||{});
  // Vuelve del link "Me olvidé la contraseña": la sesión viene en la dirección (y se saca de ahí enseguida).
  const link=Cuenta.leerLink(location.hash);
  if(link){
    try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
    const email=link.ok?link.sesion.user.email:(P&&P.contacto&&P.contacto.email)||'';
    if(!link.ok){cuAbrir('olvido',{email,error:link.error.msg,modo:'entrar'});return;}
    if(link.tipo==='recovery'){cuAbrir('nueva',{email,volver:false,modo:'entrar'});return;}
  }
  if(entrarDeMemoria())return;
  cuCarga(true);
  const ses=await Cuenta.sesionValida();
  const pago='Si ya pagaste, entrá con tu email y contraseña para terminar.',verPlan='Entrá con tu email y contraseña para ver tu plan.';
  if(P&&P.onboarded){
    const id=cuentaDelCelular(),pideCuenta=Cuenta.modo()==='real'||!!id;
    if(ses&&id&&id!==ses.user.id){await Cuenta.salir();cuAbrir('email',{email:P.contacto&&P.contacto.email||'',volver:false,modo:'entrar'});return;}
    if(ses||!pideCuenta){if(ses&&!id){P.cuentaId=ses.user.id;guardarPerfil();}entrarConPlan();return;}
    cuAbrir('email',{email:P.contacto&&P.contacto.email||'',volver:false,nota:PW_VOLVIO?pago:PLAN_LINK?verPlan:''});return;
  }
  // Con sesión manda la cuenta: un registro viejo de este celular no puede pisar la app que ya tiene, ni mostrar datos de otra persona.
  if(ses){await cuDespuesDeEntrar(ses);return;}
  const b=obBorradorSirve(null);
  if(PW_VOLVIO){cuAbrir('email',{email:b&&b.email||'',modo:'entrar',nota:pago,deVuelta:true});return;}
  if(PLAN_LINK){cuAbrir('email',{modo:'entrar',nota:verPlan});return;}
  if(b){abrirOnboarding({borrador:b});return;}
  if(Instalar.instalada()){cuAbrir('email',{modo:'entrar',desdeIcono:true});return;}
  cuAbrir('bienvenida');
}
// Entró en un celular sin la app armada: si la cuenta ya la tiene guardada (de otro celular), la baja.
// true: la trajo. false: la cuenta no tiene app. null: no se pudo leer (no hay que ofrecerle armarla de cero).
async function cuBajarDeLaNube(s){
  if(Cuenta.modo()!=='real')return false;
  const r=await DB.sincronizar();
  if(!r.ok&&r.motivo!=='sin_plan')return null;
  const q=await af({action:'perfil'}),p=q&&q.perfil;
  if(!p||!p.onboarded){
    // Creó la cuenta y no terminó, en otro navegador: lo que respondió está en la cuenta.
    if(p&&p.borrador&&!obBorradorSirve(s))obBorradorEscribir(Object.assign({},p.borrador,{email:s.user.email}));
    return false;
  }
  P=p;if(!P.cuentaId)P.cuentaId=s.user.id;
  try{localStorage.setItem('fin_perfil',JSON.stringify(P))}catch(e){}
  obBorradorBorrar();
  OB=null;
  instPedirDespues();  // navegador nuevo (otro celular, o salió de Instagram): se le ofrece el ícono al entrar
  await pasoListo();
  entrarConPlan();return true;
}
// Este celular tiene la app de otra cuenta (la prestó, o no se acuerda la contraseña): se saca de acá para entrar con otra.
function cuOtraCuenta(){
  const n=DB.estado().pendientes;
  confirmar('¿Usar otra cuenta?','La app de '+enmascarar(P.contacto&&P.contacto.email)+' se saca de este celular. '
    +(n?'Ojo: hay '+(n===1?'1 cambio que no se guardó':n+' cambios que no se guardaron')+' en esa cuenta y se '+(n===1?'pierde.':'pierden.'):'Sus datos siguen guardados en su cuenta.'),'Usar otra',()=>{
    Object.keys(localStorage).filter(k=>/^fin(db)?_/.test(k)).forEach(k=>localStorage.removeItem(k));
    location.reload();
  });
}
// Más → Tu cuenta → Cambiar contraseña: la misma pantalla del link del email, con la sesión que ya tiene.
function cambiarContrasena(){cuAbrir('nueva',{email:Cuenta.sesion().user.email,modo:'entrar'});CU.desdeAjustes=true;cuRender();}
// Más → Tu cuenta → Cerrar sesión. Los datos quedan en este celular (y en la cuenta, si hay proyecto).
function cerrarSesion(){
  const n=DB.estado().activo?DB.estado().pendientes:0;
  const sub=n?'Hay '+(n===1?'1 cambio que todavía no se guardó':n+' cambios que todavía no se guardaron')+' en tu cuenta: '+(n===1?'queda':'quedan')+' en este celular y se '+(n===1?'sube':'suben')+' cuando vuelvas a entrar acá.'
    :DB.estado().activo?'Tus datos quedan guardados en tu cuenta. Para volver a verlos, entrás con tu email y tu contraseña.'
    :'Tus datos quedan en este celular. Para volver a verlos, entrás con tu email y tu contraseña.';
  confirmar('¿Cerrar sesión?',sub,'Cerrar sesión',async()=>{
    await Cuenta.salir();
    cuAbrir('email',{email:P&&P.contacto&&P.contacto.email||'',volver:false,modo:'entrar'});
  });
}
