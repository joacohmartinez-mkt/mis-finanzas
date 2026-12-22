// Onboarding: una sola vez, casi todo con toques. Arma el perfil que personaliza la app.
// Chanchi (la alcancía) va guiando: cada pregunta reacciona a la respuesta anterior.
// Arriba se ve "tu app" armándose con cada respuesta. Antes de terminar se carga un primer gasto
// de prueba y se piden los datos de contacto. Al terminar entra a la app real y Chanchi muestra
// tres cosas de la app (guía corta, una sola vez).
// Desde Más → Perfil y ajustes se puede volver a correr con lo que ya hay (no borra nada).

// En iPhone el teclado tapa lo que está fijo abajo: la pantalla del onboarding se ajusta a lo visible
// (visualViewport), así el botón queda arriba del teclado. Con zoom de pellizco no se toca nada.
(function obTeclado(){
  const vv=window.visualViewport;if(!vv)return;
  const r=document.documentElement.style;let alto=0,ancho=0;
  function medir(){
    if(Math.abs(vv.scale-1)>.01){r.removeProperty('--vv-h');r.removeProperty('--vv-top');return;}
    if(vv.width!==ancho){ancho=vv.width;alto=0;}  // giró la pantalla: se vuelve a medir el alto sin teclado
    alto=Math.max(alto,vv.height,window.innerHeight);
    r.setProperty('--vv-h',vv.height+'px');r.setProperty('--vv-top',vv.offsetTop+'px');
    const ob=document.getElementById('ob');if(ob)ob.classList.toggle('kb',alto-vv.height>140);
  }
  vv.addEventListener('resize',medir);vv.addEventListener('scroll',medir);medir();
})();

// La primera vez tiene el gasto de prueba, "cómo nos conociste" y el registro. Al rehacerla, no.
// La bienvenida es la pantalla de "Empezar" / "Ya tengo cuenta" (acceso.js): no se repite acá.
const OB_NUEVO=['objetivo','nombre','pais','ingtipo','ing','gastos','metodos','fijos','meta','extras','gasto1','origen','contacto','listo'];
// Al rehacerla no se pide el registro de nuevo: email y celular se cambian desde Más → Perfil y ajustes.
const OB_REHACER=['objetivo','nombre','pais','ingtipo','ing','gastos','metodos','fijos','meta','extras','listo'];
// Preguntas de una sola respuesta: avanzan solas al tocar.
const OB_AUTO=new Set(['pais','ingtipo','origen']);
// Lo que dice el permiso de promos. Se guarda tal cual junto con el sí o el no y la fecha.
const OB_TXT_PROMOS='Quiero recibir promos exclusivas y tips de finanzas por email. Me puedo dar de baja cuando quiera.';
const OB_MONEDAS={UYU:'pesos uruguayos',ARS:'pesos argentinos',MXN:'pesos mexicanos',CLP:'pesos chilenos',COP:'pesos colombianos',PEN:'soles',PYG:'guaraníes',EUR:'euros',USD:'dólares'};
let OB=null;

function abrirOnboarding(opt){
  opt=opt||{};cuCarga(false);
  if(typeof CU!=='undefined'&&CU)cuCerrar();
  // Registro a medio terminar (se recargó la app antes de crear la cuenta o en el paywall): vuelve con todo lo respondido.
  if(opt.borrador){
    OB=opt.borrador;OB.t=0;OB._fin=false;OB.planOk=false;  // el plan se vuelve a revisar siempre
    // Borradores de antes de este cambio: la bienvenida era un paso y el objetivo era uno solo.
    if(OB.pasos[0]==='hola'){OB.pasos=OB.pasos.slice(1);OB.i=Math.max(0,OB.i-1);}
    if(!(OB.objetivos instanceof Set))OB.objetivos=new Set(OB.objetivo?[OB.objetivo]:[]);
    if(OB.cuotas===undefined)OB.cuotas=true;
    // Borradores de cuando se entraba con código: ese paso ya no existe.
    const kc=OB.pasos.indexOf('codigo');if(kc>=0){OB.pasos.splice(kc,1);if(OB.i>=kc)OB.i=Math.max(0,OB.i-1);}
    OB.clave='';OB.verClave=false;OB.enviando=false;  // la contraseña nunca se guarda en el borrador
    // Ya creó la cuenta (o completó sus datos): sigue en el plan. Si no, en la pregunta donde estaba; sin sesión, nunca más allá de crear la cuenta.
    const ses=Cuenta.sesion(),mia=!!ses&&ses.user.email===Cuenta.emailNorm(OB.email),ko=OB.pasos.indexOf('contacto');
    if(ko>=0&&mia&&OB.i>=ko&&telNorm(OB.tel,OB.pais)){OB.contactoOk=true;OB.i=OB.pasos.length-1;}
    else if(ko>=0)OB.i=Math.min(OB.i,ko);
    OB.dir=1;OB.otra=null;
    document.getElementById('ob').hidden=false;document.getElementById('app').hidden=true;
    obRender();
    if(OB&&OB.i>0&&obPaso()!=='listo')chanchiPop('Seguimos donde quedaste.');
    return;
  }
  const rehacer=!!(opt.rehacer&&P);
  const base=rehacer?P:perfilBase('UY');
  const act=a=>a.filter(c=>!c.arch).map(c=>c.k);
  const ct=rehacer&&P.contacto?P.contacto:null,sc=opt.conCuenta?Cuenta.sesion():null;
  OB={
    // Si al rehacerla todavía no tiene cuenta (perfil de antes del registro), se la pide antes del final.
    pasos:rehacer?(ct&&ct.email&&ct.tel?OB_REHACER:[...OB_REHACER.slice(0,-1),'contacto','listo'])
      // Ya entró a su cuenta (en otro celular): no se le pide registrarse de nuevo.
      // Solo si su cuenta no tiene el celular, que es obligatorio.
      :sc&&(sc.user.meta||{}).telefono?OB_NUEVO.filter(x=>x!=='contacto'):OB_NUEVO,
    i:0,dir:1,rehacer,desdeBienvenida:!!opt.desdeBienvenida,conCuenta:!!opt.conCuenta,
    // Lo que quiere lograr: puede marcar varias cosas.
    objetivos:new Set(base.objetivos&&base.objetivos.length?base.objetivos:base.objetivo?[base.objetivo]:[]),deudasAuto:false,origen:'',
    gVis:null,verTodas:false,  // gastos: las que se ven sin tocar "Ver las otras"
    cuotas:base.cuotas!==false,  // con crédito, al anotar se elige en cuántas cuotas
    nombre:base.nombre||'',pais:base.pais,paisElegido:rehacer,ingresoTipo:base.ingresoTipo||'f',ingTocado:rehacer,tipoElegido:rehacer,
    gastos:new Set(act(base.catsE)),ing:new Set(act(base.catsI)),met:new Set(base.metodos.map(m=>m.k)),
    // Lo propio que no está en el catálogo (lo que la persona agregó con "+ Otra").
    extraE:base.catsE.filter(c=>!SUG_GASTOS.some(s=>s.k===c.k)).map(c=>({k:c.k,i:c.i})),
    extraI:base.catsI.filter(c=>!SUG_INGRESOS.some(s=>s.k===c.k)).map(c=>({k:c.k,i:c.i})),
    extraM:base.metodos.filter(m=>!SUG_METODOS.some(s=>s.k===m.k)),
    fijos:new Map(),  // nombre → monto (texto, opcional)
    inv:!!(base.modulos&&base.modulos.inv),hideBal:!!base.hideBal,
    goal:base.goal&&base.goal.amt?String(base.goal.amt):'',goalCur:(base.goal&&base.goal.cur==='USD')?'USD':'',goalOtro:false,
    gasto:{monto:'',cat:''},gastoOk:false,
    email:ct?ct.email||'':sc?sc.user.email:(opt.email||''),tel:ct&&ct.tel?ct.tel:'',promos:!!(ct&&ct.promos),contactoOk:null,
    clave:'',verClave:false,enviando:false,  // la contraseña sólo vive en memoria
    visto:new Set(),otra:null,
  };
  OB.goalOtro=!!OB.goal&&!obMetas().includes(Number(OB.goal));
  const el=document.getElementById('ob');
  el.hidden=false;document.getElementById('app').hidden=true;
  document.querySelectorAll('.ov.open').forEach(x=>x.classList.remove('open'));
  tourCerrar();
  if(opt.alRegistro){obSaltar();return;}
  obRender();
}
// Lo que está escribiendo también se guarda si sale de la app en el medio.
[[window,'pagehide'],[document,'visibilitychange']].forEach(([o,e])=>o.addEventListener(e,()=>{if(OB&&(e==='pagehide'||document.visibilityState==='hidden'))obBorradorGuardar();}));
function rehacerOnboarding(){abrirOnboarding({rehacer:true});}

// ── Navegación ──
function obPaso(){return OB.pasos[OB.i]}
function obYa(p){const k=OB.pasos.indexOf(p);return k>=0&&OB.i>=k}
function obIr(d){
  OB.dir=d;OB.otra=null;OB.t=Date.now();
  OB.i=Math.max(0,Math.min(OB.pasos.length-1,OB.i+d));
  obRender();
}
function obIrA(p){const k=OB.pasos.indexOf(p);if(k<0)return;OB.dir=1;OB.otra=null;OB.t=Date.now();OB.i=k;obRender();}
// Un doble toque no salta pantallas: el botón se ignora un instante después de cada cambio de paso.
function obListo(){return !OB.t||Date.now()-OB.t>280}
function obSeguir(){
  if(!obListo())return;
  // Escribió en "Otra" y no tocó "Sumar": se suma sola.
  const n=OB.otra&&document.getElementById('ob-otra-n');if(n&&n.value.trim())obOtraOk();
  if(obPuedeSeguir())obIr(1);
}
function obAtras(){
  if(!obListo())return;
  // Desde la primera pregunta, "atrás" vuelve a la pantalla de Empezar / Ya tengo cuenta.
  if(OB.i<=0&&OB.desdeBienvenida){obBorradorGuardar();cuAbrir('bienvenida');return;}
  if(OB.i<=0&&OB.rehacer){OB=null;document.getElementById('ob').hidden=true;document.getElementById('app').hidden=false;return;}
  // Si saltó las preguntas, vuelve a la que estaba viendo y no a una que nunca vio.
  if(obPaso()==='contacto'&&OB.salto!=null){const i=OB.salto;OB.salto=null;obIr(i-OB.i);return;}
  obIr(-1);
}
// "Saltar" deja lo sugerido y va directo al registro (email y celular, obligatorios).
function obSaltar(){if(!obListo())return;OB.salto=OB.i;obIrA(OB.pasos.includes('contacto')?'contacto':'listo');}
// Las preguntas de una sola respuesta avanzan solas, salvo que ya se haya avanzado (doble toque o "Seguir").
function obAuto(){const i=OB.i;setTimeout(()=>{if(OB&&OB.i===i)obIr(1)},260);}
function obVibrar(){if(navigator.vibrate)try{navigator.vibrate(12)}catch(e){}}

function obPuedeSeguir(){
  const p=obPaso();
  if(p==='objetivo')return OB.objetivos.size>0;
  if(p==='ing')return OB.ing.size>0;
  if(p==='gastos')return OB.gastos.size>0;
  if(p==='metodos')return OB.met.size>0;
  if(p==='gasto1')return obNum(OB.gasto.monto)>0&&!!OB.gasto.cat;
  // Los tres son obligatorios. Si ya entró a su cuenta (rehace la app), la contraseña no se pide.
  if(p==='contacto')return emailOk(OB.email)&&!!telNorm(OB.tel,OB.pais)&&(!!Cuenta.sesion()||Cuenta.claveOk(OB.clave));
  return true;
}

// ── Datos de cada pantalla ──
function obSugGastos(){return SUG_GASTOS.map(s=>({k:s.k,i:s.i})).concat(OB.extraE)}
function obSugIng(){return SUG_INGRESOS.map(s=>({k:s.k,i:s.i})).concat(OB.extraI)}
function obSugMet(){return metodosDe(OB.pais).map(s=>({k:s.k,i:s.i})).concat(OB.extraM.filter(m=>!metodosDe(OB.pais).some(s=>s.k===m.k)))}
function obCatsElegidas(){return obSugGastos().filter(c=>OB.gastos.has(c.k))}
function obFijosSug(){
  const ya=new Set(OB.rehacer?S.fijos.map(f=>f.nombre.toLowerCase()):[]);
  return fijosDe(OB.pais).filter(f=>!ya.has(f.n.toLowerCase()));
}
function obToggle(set,k){if(set.has(k))set.delete(k);else set.add(k);}
function obNum(v){return montoDe(v)}
function obGoalCur(){const pa=paisDe(OB.pais);return OB.goalCur||pa.cur}
function obMetas(){return obGoalCur()==='USD'?[25,50,100,200]:metasDe(OB.pais)}
// Montos en la moneda del país elegido (todavía no existe CUR: se arma al terminar).
function obPlata(n,cur){
  const pa=paisDe(OB.pais),c=cur||pa.cur;
  const sym=c==='USD'?'US$':pa.sym,loc=c==='USD'?'en-US':pa.loc;
  return sym+'\u202f'+Math.round(n).toLocaleString(loc);
}

// ── Acciones ──
// Se pueden marcar varias. Quien quiere salir de deudas arranca con esa categoría marcada
// (si la desmarca enseguida, se saca la que se había sumado sola).
function obObjetivo(id){
  const on=!OB.objetivos.has(id);
  if(on)OB.objetivos.add(id);else OB.objetivos.delete(id);
  if(id==='deudas'){
    if(on&&!OB.gastos.has('Tarjeta/Deudas')){OB.gastos.add('Tarjeta/Deudas');OB.deudasAuto=true;if(OB.gVis)OB.gVis.add('Tarjeta/Deudas');}
    else if(!on&&OB.deudasAuto){OB.gastos.delete('Tarjeta/Deudas');OB.deudasAuto=false;}
  }
  obVibrar();obRender(true);
}
function obVerTodas(){OB.verTodas=true;obRender(true);}
function obNombre(v){OB.nombre=String(v||'').slice(0,30);obPreview();obCta();}
function obPais(id){
  const antes=OB.pais;OB.pais=id;OB.paisElegido=true;
  // Métodos que no existen en el país nuevo se sacan; los propios quedan.
  if(antes!==id){OB.met.forEach(k=>{if(!obSugMet().some(m=>m.k===k))OB.met.delete(k)});if(OB.goalCur!=='USD'){OB.goal='';OB.goalOtro=false;}}
  if(!OB.met.size)metodosDe(id).filter(m=>m.d).forEach(m=>OB.met.add(m.k));
  obRender(true);obAuto();
}
function obIngTipo(t){
  OB.ingresoTipo=t;OB.tipoElegido=true;
  if(!OB.ingTocado){OB.ing=new Set(ingresosSugeridos(t));}
  obRender(true);obAuto();
}
function obTap(lista,k){
  if(lista==='ing'){obToggle(OB.ing,k);OB.ingTocado=true;}
  else if(lista==='gastos')obToggle(OB.gastos,k);
  else if(lista==='met')obToggle(OB.met,k);
  else if(lista==='fijos'){if(OB.fijos.has(k))OB.fijos.delete(k);else OB.fijos.set(k,'');}
  obRender(true);
  // El monto del fijo que marcó aparece abajo de la lista: se lleva a la vista.
  if(lista==='fijos'&&OB.fijos.has(k)){const i=[...document.querySelectorAll('.ob-monto')].find(x=>x.firstElementChild.textContent===k);if(i)i.scrollIntoView({block:'nearest'});}
}
function obFijoMonto(n,v){if(OB.fijos.has(n))OB.fijos.set(n,v);}
function obOtra(lista){OB.otra=lista;obRender(true);setTimeout(()=>{const i=document.getElementById('ob-otra-n');if(i)i.focus()},50);}
function obOtraOk(){
  const lista=OB.otra,ni=document.getElementById('ob-otra-n'),ii=document.getElementById('ob-otra-i');
  const n=(ni&&ni.value||'').trim().slice(0,lista==='met'?24:28);
  if(!n){if(ni)ni.focus();return;}
  const ic=unIcono(ii&&ii.value)||(lista==='met'?'💳':'🏷️');
  const pool=lista==='gastos'?obSugGastos():lista==='ing'?obSugIng():obSugMet();
  const ya=pool.find(c=>c.k.toLowerCase()===n.toLowerCase());
  const k=ya?ya.k:n;
  if(!ya)(lista==='gastos'?OB.extraE:lista==='ing'?OB.extraI:OB.extraM).push({k:n,i:ic});
  if(lista==='gastos'&&OB.gVis)OB.gVis.add(k);
  (lista==='gastos'?OB.gastos:lista==='ing'?OB.ing:OB.met).add(k);
  if(lista==='ing')OB.ingTocado=true;
  OB.otra=null;obRender(true);
}
// Meta
function obMetaCur(c){if(obGoalCur()===c)return;OB.goalCur=c;OB.goal='';OB.goalOtro=false;obRender(true);}
function obMeta(n){OB.goal=String(n);OB.goalOtro=false;obRender(true);obVibrar();}
function obMetaOtro(){OB.goalOtro=true;if(obMetas().includes(Number(OB.goal)))OB.goal='';obRender(true);setTimeout(()=>{const i=document.getElementById('ob-goal');if(i)i.focus()},50);}
function obMetaNo(){OB.goal='';OB.goalOtro=false;obRender(true);}
function obGoalInput(v){OB.goal=String(v||'').replace(/[^\d]/g,'').slice(0,10);obPreview();obCta();}
// Primer gasto de prueba
function obGastoMonto(el){
  // Sólo números y una coma: "1500", "1.500" o "12,50".
  let v=String(el.value||'').replace(/[^\d.,]/g,'');
  const c=v.indexOf(',');if(c>=0)v=v.slice(0,c+1)+v.slice(c+1).replace(/[.,]/g,'').slice(0,2);
  if(v!==el.value)el.value=v;
  OB.gasto.monto=v;obPreview();obCta();
}
function obGastoCat(k){OB.gasto.cat=k;obRender(true);}
function obGastoListo(){if(!obListo()||!obPuedeSeguir())return;OB.gastoOk=true;obVibrar();obIr(1);}
function obGastoDespues(){if(!obListo())return;OB.gastoOk=false;obIr(1);}
// De dónde nos conoció
function obOrigen(id){OB.origen=id;obRender(true);obAuto();}
// Contacto
function obEmail(v){OB.email=String(v||'').trim().slice(0,120);obErr('email',false);obCta();}
function obTel(v){OB.tel=String(v||'').slice(0,24);obErr('tel',false);obCta();}
function obClave(v){OB.clave=String(v||'');obErr('clave',false);obCta();}
// Mostrar u ocultar la contraseña (sin perder lo escrito ni el foco).
function verClave(id,btn){
  const i=document.getElementById(id);if(!i)return;
  const ver=i.type==='password';i.type=ver?'text':'password';
  btn.textContent=ver?'Ocultar':'Mostrar';btn.setAttribute('aria-pressed',String(ver));
  if(OB&&id==='ob-clave')OB.verClave=ver;
  if(CU&&id==='cu-clave')CU.verClave=ver;
  i.focus();
}
function obErr(c,mostrar){
  if(!OB)return;  // el campo pierde el foco justo cuando se cierra el registro (por ejemplo, al ir a "Entrar")
  const e=document.getElementById('ob-'+c+'-err'),i=document.getElementById('ob-'+c);if(!e)return;
  let msg='';
  if(mostrar){
    if(c==='email'&&OB.email&&!emailOk(OB.email))msg='Revisá el email: tiene que ser como nombre@gmail.com';
    if(c==='tel'&&(OB.tel.trim()||mostrar==='todo'))msg=telFalta(OB.tel,OB.pais);
    if(c==='email'&&!OB.email&&mostrar==='todo')msg='Falta tu email.';
    if(c==='clave'&&(OB.clave||mostrar==='todo'))msg=Cuenta.claveFalta(OB.clave);
  }
  e.textContent=msg;if(i)i.setAttribute('aria-invalid',msg?'true':'false');
  // Un error de tipeo común (gmail.con): se pregunta, no se frena.
  const sug=c==='email'&&mostrar&&!msg&&emailSugerido(OB.email);
  if(sug)e.innerHTML=`<button type="button" class="cu-link" onclick="obEmailSug('${ja(sug)}')">¿Quisiste decir ${esc(sug)}?</button>`;
}
function obEmailSug(v){OB.email=v;obRender(true);}
// El error de crear la cuenta va abajo de todo: en un celular chico hay que llevarlo a la vista.
function obErrEnvio(msg,extra){
  const e=document.getElementById('ob-envio-err');if(!e)return;
  e.textContent=msg||'';if(extra)e.insertAdjacentHTML('beforeend',extra);
  if(msg)e.scrollIntoView({block:'center'});
}
function obContactoListo(){
  if(!obListo()||OB.enviando)return;
  if(!obPuedeSeguir()){
    // Dice qué falta y lleva al primer campo con problema.
    obErr('email','todo');obErr('tel','todo');obErr('clave','todo');
    const f=!emailOk(OB.email)?'ob-email':!telNorm(OB.tel,OB.pais)?'ob-tel':'ob-clave',i=document.getElementById(f);if(i)i.focus();return;
  }
  // Ya está en su cuenta (volvió atrás desde el final, o rehace la app): no se crea otra.
  const ses=Cuenta.sesion();
  if(ses){OB.email=ses.user.email;OB.contactoOk=true;obBorradorGuardar();obVibrar();obIrA('listo');return;}
  obCrearCuenta();
}
// Crea la cuenta con email y contraseña. La cuenta guarda nombre, celular, país y el permiso de promos.
// Si ese email ya tiene cuenta, prueba entrar con la misma contraseña: si es suya, sigue sin pedir nada más.
async function obCrearCuenta(){
  const email=Cuenta.emailNorm(OB.email);
  OB.enviando=true;obCta();obErrEnvio('');
  let r=await Cuenta.registrar(email,OB.clave,{nombre:OB.nombre.trim(),telefono:telNorm(OB.tel,OB.pais),pais:OB.pais,promos:OB.promos,promos_texto:OB_TXT_PROMOS,...legalAceptado()});
  let yaTenia=false;
  if(!r.ok&&r.error.tipo==='ya_existe'){
    const e=await Cuenta.entrar(email,OB.clave);
    if(e.ok){r=e;yaTenia=true;}
    else if(e.error.tipo==='clave')r={ok:false,error:{tipo:'ya_existe',msg:'Ese email ya tiene cuenta y la contraseña no coincide. Si es tuya, entrá con tu contraseña.'}};
    else r=e;
  }
  if(!OB)return;
  if(!r.ok){
    OB.enviando=false;obCta();
    if(r.error.tipo==='email'){OB.contactoOk=null;const e=document.getElementById('ob-email-err');if(e)e.textContent=r.error.msg;document.getElementById('ob-email').focus();}
    else if(r.error.tipo==='clave'){const e=document.getElementById('ob-clave-err');if(e)e.textContent=r.error.msg;document.getElementById('ob-clave').focus();}
    else{
      obErrEnvio(r.error.msg,r.error.tipo==='ya_existe'&&`<span class="ob-err-acciones"><button type="button" class="cu-link" onclick="obIrAEntrar()">Entrar con mi cuenta</button><button type="button" class="cu-link" onclick="obIrAEntrar(true)">Me olvidé la contraseña</button></span>`);
    }
    return;
  }
  if(!OB.rehacer)Embudo.paso(yaTenia?'entro':'cuenta');
  if(!OB.rehacer&&Cuenta.modo()==='real')DB.deCuenta(r.sesion.user.id);
  // Ese email ya tenía la app armada (de otro celular): se trae esa, sin pisar su perfil ni duplicar fijos.
  if(yaTenia&&!OB.rehacer&&Cuenta.modo()==='real'){
    const ya=await cuBajarDeLaNube(r.sesion);
    if(ya){toast('Ya tenías tu app en esta cuenta: te la traje ✓');return;}
    if(!OB)return;
    // No se pudo leer si ya tenía app: seguir de largo podría pisarla.
    if(ya===null){await Cuenta.salir();if(!OB)return;OB.enviando=false;obCta();obErrEnvio('No hay conexión. Revisá internet y probá de nuevo.');return;}
  }
  OB.clave='';OB.enviando=false;OB.contactoOk=true;
  obBorradorGuardar();obVibrar();obIrA('listo');
}
// "Ese email ya tiene cuenta" → a la pantalla de entrar (o de recuperar la contraseña), con el email escrito.
// Lo que respondió queda en el borrador: si al entrar la cuenta no tiene app, sigue el registro donde estaba.
function obIrAEntrar(olvido){
  const email=OB.email;obBorradorGuardar();
  cuAbrir(olvido?'olvido':'email',{email,modo:'entrar',deBorrador:true});
}

// ── Chanchi ──
const CHANCHI=`<svg viewBox="0 0 80 64" aria-hidden="true">
  <path d="M12 31c-6-1-6-8-1-8 3 0 3 4 0 5" fill="none" stroke="#f472b6" stroke-width="2.4" stroke-linecap="round"/>
  <rect x="17" y="47" width="8" height="12" rx="3.5" fill="#ec4899"/><rect x="45" y="47" width="8" height="12" rx="3.5" fill="#ec4899"/>
  <rect x="25" y="48" width="8" height="12" rx="3.5" fill="#f472b6"/><rect x="53" y="48" width="8" height="12" rx="3.5" fill="#f472b6"/>
  <ellipse cx="38" cy="35" rx="27" ry="21" fill="#f9a8d4"/>
  <path d="M45 17l9-9 3 13z" fill="#f472b6"/>
  <rect x="27" y="15" width="15" height="3.6" rx="1.8" fill="#9d174d"/>
  <ellipse cx="64" cy="37" rx="7.5" ry="8.5" fill="#f472b6"/>
  <ellipse cx="62.6" cy="34" rx="1.3" ry="1.7" fill="#9d174d"/><ellipse cx="62.6" cy="40" rx="1.3" ry="1.7" fill="#9d174d"/>
  <g class="ch-ojo"><circle cx="52" cy="29" r="3.2" fill="#0f172a"/><circle cx="53.1" cy="27.9" r="1.1" fill="#fff"/></g>
  <ellipse cx="53" cy="39" rx="3.6" ry="2.3" fill="#f472b6" opacity=".6"/>
  <path d="M47 45q4 3 9 0" fill="none" stroke="#9d174d" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

// Lo que dice Chanchi en cada paso: una reacción a la respuesta anterior (opcional), la pregunta y una ayuda.
function obGuia(p){
  const pa=paisDe(OB.pais),nom=OB.nombre.trim(),objs=OB.objetivos,obj=[...objs][0];
  switch(p){
  case 'objetivo':return{d:OB.rehacer?'':'Hola, soy Chanchi. Te armo la app en un par de minutos.',q:'¿Qué querés lograr con tu plata?',s:'Marcá todas las que quieras.'};
  case 'nombre':return{d:objs.size>1?'Buenísimo, vamos con todo eso.':{donde:'Vamos a encontrar en qué se te va.',finmes:'Vamos a que llegues a fin de mes más tranqui.',ahorro:'Ahorrar, buenísimo. Vamos a que te quede algo cada mes.',deudas:'Salir de deudas se puede. Vamos de a poco.',orden:'Ordenarse es el primer paso. Arranquemos.'}[obj],q:'¿Cómo te llamás?',s:'Así se va a llamar tu app.'};
  case 'pais':return{d:nom?'Un gusto, '+nom+'.':'',q:'¿Dónde vivís?',s:'Para mostrarte todo en tu moneda.'};
  case 'ingtipo':return{d:OB.paisElegido?'Todo en '+(OB_MONEDAS[pa.cur]||pa.cur)+'.'+(OB.pais==='UY'?'':' Por ahora el plan se paga solo con Mercado Pago de Uruguay.'):'',q:'¿Cómo te entra la plata?',s:'Así te sugiero tus ingresos y no tenés que escribirlos.'};
  case 'ing':return{d:OB.tipoElegido?{f:'Ingresos fijos: eso ayuda a planificar.',v:'Si cambia cada mes, igual vas a ver cuánto te queda libre.',fv:'Un poco de cada uno: te sugiero los dos tipos.'}[OB.ingresoTipo]:'',q:'¿De dónde viene?',s:'Las que marques te quedan a un toque cuando anotes un ingreso.'};
  case 'gastos':return{d:objs.has('donde')?'Esta es la clave para ver en qué se te va.':'',q:'¿En qué se te va la plata?',s:'Ya marqué lo más común. Así anotás cada gasto en dos toques.'};
  case 'metodos':return{q:'¿Cómo pagás?',s:OB.met.size===1?'Con uno solo, la app ni te lo va a preguntar.':'Así ves cuánto se fue por cada uno.'};
  case 'fijos':return{d:objs.has('finmes')?'Esto es lo que más ayuda a llegar a fin de mes.':'',q:'¿Qué pagás todos los meses?',s:'Así te aviso qué te falta pagar. El monto es opcional.'};
  case 'meta':return{d:objs.has('ahorro')?'Tu objetivo es ahorrar: pongámosle un número.':objs.has('deudas')?'Si ahora toca pagar deudas, la podés dejar para después.':'',q:'¿Cuánto querés ahorrar por mes?',s:'Mejor una meta chica que se cumpla. La cambiás cuando quieras.'};
  case 'extras':return{q:'Dos cosas más',s:'Las cambiás cuando quieras desde Más.'};
  case 'gasto1':return{d:'Tu app ya está casi lista.',q:'Probemos: ¿cuánto fue tu último gasto?',s:'Aunque sea un café. Así ves cómo funciona.'};
  case 'origen':return{d:OB.gastoOk?'¡Primer gasto anotado! Así de fácil.':'',q:'¿Cómo nos conociste?',s:'Nos ayuda a seguir mejorando la app para vos.'};
  case 'contacto':return Cuenta.sesion()
    ?{d:nom?'Ya casi, '+nom+'.':'Ya casi.',q:'Completá tus datos',s:'Así te podemos avisar lo importante de tu cuenta.'}
    :{d:nom?'Ya casi, '+nom+'.':'Ya casi.',q:'Creá tu cuenta',s:'Con tu email y una contraseña entrás a tu app desde cualquier celular.'};
  }
  return{q:''};
}
// Aviso corto de Chanchi arriba de todo: aparece, se lee y se va solo. No tapa ni frena nada.
function chanchiPop(txt){
  const ob=document.getElementById('ob');if(!ob)return;
  let el=document.getElementById('ob-pop');
  if(!el){el=document.createElement('div');el.id='ob-pop';el.className='ob-pop';el.setAttribute('role','status');ob.appendChild(el);}
  el.innerHTML=CHANCHI+'<span>'+esc(txt)+'</span>';
  el.classList.remove('in');void el.offsetWidth;el.classList.add('in');
  clearTimeout(chanchiPop.t);chanchiPop.t=setTimeout(()=>el.classList.remove('in'),2600);
}
function obGuiaHTML(p){
  const g=obGuia(p);
  return `<div class="ob-guia"><div class="ob-chanchi${OB.tap?' salta':''}">${CHANCHI}</div>
    <div class="ob-globo">${g.d?`<p class="ob-dice">${esc(g.d)}</p>`:''}<h2 class="ob-h2" id="ob-q">${esc(g.q)}</h2>${g.s?`<p class="ob-gsub">${esc(g.s)}</p>`:''}</div></div>`;
}

// ── Pantallas ──
function obTile(lista,c,on){return `<button type="button" class="ob-tile${on?' on':''}" aria-pressed="${on}" onclick="obTap('${lista}','${ja(c.k)}')"><span class="ob-tile-i" aria-hidden="true">${c.i}</span><span class="ob-tile-n">${esc(c.k)}</span></button>`}
// Fila de una lista para tildar: ícono, nombre y la casilla.
function obCk(lista,c,on){return `<button type="button" class="ob-ck${on?' on':''}" aria-pressed="${on}" onclick="obTap('${lista}','${ja(c.k)}')"><span class="ob-ck-i" aria-hidden="true">${c.i}</span><span class="ob-ck-n">${esc(c.k)}</span><span class="ob-ck-box" aria-hidden="true"></span></button>`}
function obChip(lista,c,on){return `<button type="button" class="ob-chip${on?' on':''}" aria-pressed="${on}" onclick="obTap('${lista}','${ja(c.k)}')">${c.i?`<span aria-hidden="true">${c.i}</span> `:''}${esc(c.k)}</button>`}
function obOtraUI(lista,tipo){
  if(OB.otra!==lista&&tipo==='ck')return `<button type="button" class="ob-ck ob-ck-add" onclick="obOtra('${lista}')"><span class="ob-ck-i" aria-hidden="true">＋</span><span class="ob-ck-n">Otra</span></button>`;
  if(OB.otra!==lista)return `<button type="button" class="${tipo==='tile'?'ob-tile ob-tile-add':'ob-chip ob-chip-add'}" onclick="obOtra('${lista}')"><span class="ob-tile-i" aria-hidden="true">＋</span><span class="ob-tile-n">${lista==='met'?'Otro':'Otra'}</span></button>`;
  return `<div class="ob-otra"><input id="ob-otra-i" class="ob-otra-i" placeholder="${lista==='met'?'💳':'🏷️'}" aria-label="Ícono (opcional)"><input id="ob-otra-n" class="ob-otra-n" placeholder="${lista==='met'?'Cómo pagás':'Nombre'}" aria-label="Nombre" maxlength="28" enterkeyhint="done" onkeydown="if(event.key==='Enter'){event.preventDefault();obOtraOk()}"><button type="button" class="ob-otra-ok" onclick="obOtraOk()">Sumar</button></div>`;
}
function obPantalla(){
  const p=obPaso(),pa=paisDe(OB.pais),nom=OB.nombre.trim();
  switch(p){
  case 'objetivo':return obGuiaHTML(p)+`<div class="ob-opts ob-opts-sm" role="group" aria-labelledby="ob-q">${OBJETIVOS.map(o=>{const on=OB.objetivos.has(o.id);return `<button type="button" class="ob-opt ob-opt-multi${on?' on':''}" aria-pressed="${on}" onclick="obObjetivo('${o.id}')"><span class="ob-opt-i" aria-hidden="true">${o.i}</span><span class="ob-opt-t">${esc(o.n)}</span><span class="ob-ck-box" aria-hidden="true"></span></button>`}).join('')}</div>`;
  case 'nombre':return obGuiaHTML(p)+`<input id="ob-nombre" class="ob-input" value="${esc(OB.nombre)}" maxlength="30" placeholder="Tu nombre" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" aria-labelledby="ob-q" oninput="obNombre(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();obSeguir()}">`;
  case 'pais':return obGuiaHTML(p)+`<div class="ob-grid ob-grid-3">${PAISES.map(x=>`<button type="button" class="ob-tile${OB.paisElegido&&OB.pais===x.id?' on':''}" aria-pressed="${OB.paisElegido&&OB.pais===x.id}" onclick="obPais('${x.id}')"><span class="ob-tile-i" aria-hidden="true">${x.f}</span><span class="ob-tile-n">${esc(x.n)}</span><span class="ob-tile-s">${x.cur}</span></button>`).join('')}</div>`;
  case 'ingtipo':return obGuiaHTML(p)+`<div class="ob-opts">${TIPOS_INGRESO.map(t=>`<button type="button" class="ob-opt${OB.ingresoTipo===t.id&&OB.tipoElegido?' on':''}" aria-pressed="${OB.ingresoTipo===t.id&&OB.tipoElegido}" onclick="obIngTipo('${t.id}')"><span class="ob-opt-i" aria-hidden="true">${t.i}</span><span class="ob-opt-t">${t.n}</span><span class="ob-opt-s">${t.s}</span></button>`).join('')}</div>`;
  case 'ing':return obGuiaHTML(p)+`<div class="ob-chips">${obSugIng().map(c=>obChip('ing',c,OB.ing.has(c.k))).join('')}${obOtraUI('ing','chip')}</div>`;
  case 'gastos':{
    // Lista para tildar: se ven las más comunes y lo ya elegido; el resto, a un toque.
    // Lo que se ve queda fijo mientras se tilda, así nada salta de lugar.
    const todas=obSugGastos();
    if(!OB.gVis)OB.gVis=new Set(todas.filter(c=>OB.gastos.has(c.k)||(SUG_GASTOS.find(s=>s.k===c.k)||{}).d).map(c=>c.k));
    const ver=OB.verTodas?todas:todas.filter(c=>OB.gVis.has(c.k)),resto=todas.length-ver.length;
    return obGuiaHTML(p)+`<div class="ob-cklist" role="group" aria-labelledby="ob-q">${ver.map(c=>obCk('gastos',c,OB.gastos.has(c.k))).join('')}${resto?`<button type="button" class="ob-ck ob-ck-mas" onclick="obVerTodas()"><span class="ob-ck-n">Ver ${resto} más</span><span class="ob-ck-flecha" aria-hidden="true">⌄</span></button>`:obOtraUI('gastos','ck')}</div>`;
  }
  case 'metodos':{
    const cred=[...OB.met].some(esCredito);
    return obGuiaHTML(p)+`<div class="ob-chips">${obSugMet().map(c=>obChip('met',c,OB.met.has(c.k))).join('')}${obOtraUI('met','chip')}</div>
      ${cred?`<label class="ob-cuotas" for="ob-cuotas"><span class="ob-cuotas-t"><span aria-hidden="true">🗓️</span> Con crédito compro en cuotas</span><input type="checkbox" role="switch" class="sw" id="ob-cuotas"${OB.cuotas?' checked':''} onchange="OB.cuotas=this.checked;chanchiPop(this.checked?'Al anotar elegís las cuotas y cada una va a su mes.':'Listo, sin cuotas.')"></label>`:''}`;
  }
  case 'fijos':{
    const sug=obFijosSug(),sel=sug.filter(f=>OB.fijos.has(f.n));
    return obGuiaHTML(p)+`${OB.rehacer&&S.fijos.length?`<p class="ob-note">Los ${S.fijos.length} que ya tenés siguen en Más → Gastos fijos.</p>`:''}
      <div class="ob-chips">${sug.map(f=>obChip('fijos',{k:f.n,i:''},OB.fijos.has(f.n))).join('')}</div>
      ${sel.length?`<div class="ob-montos">${sel.map((f,i)=>`<label class="ob-monto" for="ob-fm-${i}"><span>${esc(f.n)}</span><span class="ob-monto-in"><span class="ob-monto-cur">${esc(pa.sym)}</span><input id="ob-fm-${i}" type="text" inputmode="decimal" placeholder="opcional" value="${esc(OB.fijos.get(f.n))}" oninput="this.value=this.value.replace(/[^\\d.,]/g,'');obFijoMonto('${ja(f.n)}',this.value)"></span></label>`).join('')}</div>`:''}`;
  }
  case 'meta':{
    const cur=obGoalCur(),metas=obMetas(),g=Number(OB.goal)||0;
    return obGuiaHTML(p)+`${pa.cur==='USD'?'':`<div class="seg ob-seg" role="group" aria-label="Moneda de la meta">${[pa.cur,'USD'].map(c=>`<button type="button" class="seg-b${cur===c?' on':''}" aria-pressed="${cur===c}" onclick="obMetaCur('${c}')">${c==='USD'?'En dólares':'En '+esc(OB_MONEDAS[c]||c)}</button>`).join('')}</div>`}
      <div class="ob-metas">${metas.map(n=>`<button type="button" class="ob-mchip${!OB.goalOtro&&g===n?' on':''}" aria-pressed="${!OB.goalOtro&&g===n}" onclick="obMeta(${n})">${esc(obPlata(n,cur))}</button>`).join('')}
        <button type="button" class="ob-mchip ob-mchip-otro${OB.goalOtro?' on':''}" aria-pressed="${OB.goalOtro}" onclick="obMetaOtro()">Otro monto</button></div>
      ${OB.goalOtro?`<label class="ob-goal-in" for="ob-goal"><span class="ob-goal-cur">${esc(cur==='USD'?'US$':pa.sym)}</span><input id="ob-goal" type="text" inputmode="numeric" placeholder="0" value="${esc(OB.goal)}" aria-label="Cuánto por mes" oninput="obGoalInput(this.value);this.value=OB.goal" enterkeyhint="done" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}"></label>`:''}
      ${g>0||OB.goalOtro?`<button type="button" class="ob-link" onclick="obMetaNo()">Todavía no sé</button>`:''}`;
  }
  case 'extras':return obGuiaHTML(p)+`<div class="ob-extras-list">
        <label class="ob-sw" for="ob-inv"><span class="ob-sw-i" aria-hidden="true">📈</span><span class="ob-sw-txt"><span class="ob-sw-t">Seguir mis inversiones</span><span class="ob-sw-s">Acciones, plazos fijos, fondos, cripto.</span></span><input type="checkbox" role="switch" class="sw" id="ob-inv"${OB.inv?' checked':''} onchange="OB.inv=this.checked"></label>
        <label class="ob-sw" for="ob-hide"><span class="ob-sw-i" aria-hidden="true">🙈</span><span class="ob-sw-txt"><span class="ob-sw-t">Abrir con los montos ocultos</span><span class="ob-sw-s">Para mirarla en público tranquilo.</span></span><input type="checkbox" role="switch" class="sw" id="ob-hide"${OB.hideBal?' checked':''} onchange="OB.hideBal=this.checked"></label>
      </div>`;
  case 'gasto1':{
    const cats=obCatsElegidas();
    if(!OB.gasto.cat||!cats.some(c=>c.k===OB.gasto.cat))OB.gasto.cat=cats.length?cats[0].k:'';
    return obGuiaHTML(p)+`<label class="ob-plata" for="ob-g-monto"><span class="ob-plata-cur">${esc(pa.sym)}</span><input id="ob-g-monto" type="text" inputmode="decimal" placeholder="0" value="${esc(OB.gasto.monto)}" aria-label="Cuánto gastaste" autocomplete="off" enterkeyhint="done" oninput="obGastoMonto(this)" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}"></label>
      <div class="ob-lbl" id="ob-g-cat-lbl">¿En qué?</div>
      <div class="ob-chips" role="group" aria-labelledby="ob-g-cat-lbl">${cats.map(c=>`<button type="button" class="ob-chip${OB.gasto.cat===c.k?' on':''}" aria-pressed="${OB.gasto.cat===c.k}" onclick="obGastoCat('${ja(c.k)}')"><span aria-hidden="true">${c.i}</span> ${esc(c.k)}</button>`).join('')}</div>`;
  }
  case 'origen':return obGuiaHTML(p)+`<div class="ob-chips">${ORIGENES.map(o=>`<button type="button" class="ob-chip${OB.origen===o.id?' on':''}" aria-pressed="${OB.origen===o.id}" onclick="obOrigen('${o.id}')">${esc(o.n)}</button>`).join('')}</div>`;
  case 'contacto':{
    // Con la cuenta ya abierta, el email es el de la cuenta y no se toca.
    const ses=Cuenta.sesion();if(ses)OB.email=ses.user.email;
    return obGuiaHTML(p)+`<div class="ob-campos">
      <label class="ob-lbl" for="ob-email">Email</label>
      <input id="ob-email" class="ob-input ob-input-md" type="email" inputmode="email" autocomplete="username"${ses?' readonly aria-readonly="true"':''} autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next" placeholder="nombre@gmail.com" value="${esc(OB.email)}" aria-describedby="ob-email-err" oninput="obEmail(this.value)" onblur="obErr('email',true)" onkeydown="if(event.key==='Enter'){event.preventDefault();document.getElementById('ob-tel').focus()}">
      <div class="ob-err" id="ob-email-err" role="alert"></div>
      <label class="ob-lbl" for="ob-tel">Celular</label>
      <div class="ob-tel">${pa.tel?`<span class="ob-tel-pre" aria-hidden="true">${pa.f} +${pa.tel}</span>`:''}<input id="ob-tel" class="ob-input ob-input-md" type="tel" inputmode="tel" autocomplete="${pa.tel?'tel-national':'tel'}" enterkeyhint="next" placeholder="${pa.tel?'099 123 456':'+ código y número'}" value="${esc(OB.tel)}" aria-describedby="ob-tel-err" oninput="obTel(this.value)" onblur="obErr('tel',true)" onkeydown="if(event.key==='Enter'){event.preventDefault();const c=document.getElementById('ob-clave');if(c)c.focus();else obContactoListo();}"></div>
      <div class="ob-err" id="ob-tel-err" role="alert"></div>
      ${ses?'':claveCampoHTML('ob-clave',OB.clave,OB.verClave,'new-password','obClave(this.value)',"obErr('clave',true)","obContactoListo()")}
      <label class="ob-sw ob-sw-promo" for="ob-promos"><span class="ob-sw-txt"><span class="ob-sw-t">Quiero recibir promos exclusivas y tips de finanzas por email</span><span class="ob-sw-s">Te das de baja cuando quieras.</span></span><input type="checkbox" role="switch" class="sw" id="ob-promos"${OB.promos?' checked':''} onchange="OB.promos=this.checked"></label>
      <div class="ob-err" id="ob-envio-err" role="alert"></div>
      ${ses?'':legalRegistro()}
    </div>`;
  }
  case 'listo':{
    const nE=OB.gastos.size,nM=OB.met.size,nF=OB.fijos.size;
    return `<div class="ob-fin">
      <div class="ob-listo-chanchi">${CHANCHI}<span class="ob-moneda" aria-hidden="true">$</span></div>
      <h2 class="ob-h1">${nom?'¡Listo, '+esc(nom)+'!':'¡Tu app está lista!'}</h2>
      <p class="ob-p">${OB.rehacer?'Actualizamos tu app con lo que elegiste. Lo que ya habías cargado sigue igual.':'Armamos tu app con lo que elegiste. Cambiás cualquier cosa desde Más.'}</p>
      <div class="ob-resumen"><span><b>${nE}</b> categorías</span><span><b>${nM}</b> ${nM===1?'forma':'formas'} de pago</span>${nF?`<span><b>${nF}</b> ${nF===1?'gasto fijo':'gastos fijos'}</span>`:''}${Number(OB.goal)>0?`<span>Meta <b>${esc(obPlata(Number(OB.goal),obGoalCur()))}</b></span>`:''}</div>
    </div>`;
  }
  }
  return '';
}

// "Tu app": se arma en vivo. Lo que aparece por primera vez entra con un pop chiquito.
function obPreview(){
  const el=document.getElementById('ob-preview');if(!el)return;
  const p=obPaso();
  // En la primera pregunta todavía no hay nada armado: la tarjeta aparece desde el nombre.
  if(p==='objetivo'){el.hidden=true;return;}
  el.hidden=false;
  const pa=paisDe(OB.pais),nom=OB.nombre.trim();
  const cats=obCatsElegidas();
  const mets=obSugMet().filter(m=>OB.met.has(m.k));
  const nuevo=k=>{const n=!OB.visto.has(k);OB.visto.add(k);return n?' pop':''};
  const MAX=8;  // una sola fila: lo que no entra se resume en +N (la tarjeta no cambia de alto al tocar)
  // Desde el gasto de prueba, el número grande pasa a ser "Gastos del mes" y se mueve mientras se escribe.
  const g=obNum(OB.gasto.monto),verGasto=p==='gasto1'||(OB.gastoOk&&obYa('gasto1'));
  const gc=verGasto&&g>0?cats.find(c=>c.k===OB.gasto.cat):null;
  const meta=Number(OB.goal)||0;
  el.innerHTML=`<div class="obp${p==='listo'?' obp-big':''}">
    <div class="obp-top"><span class="obp-name">${esc(nom?'Finanzas · '+nom:'Tu app')}</span>${OB.paisElegido?`<span class="obp-cur${nuevo('cur:'+pa.cur)}">${pa.f} ${pa.cur}</span>`:''}</div>
    <div class="obp-lbl">${verGasto?'Gastos del mes':'Saldo del mes'}</div>
    <div class="obp-num${OB.paisElegido?'':' obp-ph'}${verGasto?' gasto':''}">${OB.paisElegido?(gc?`<span class="obp-gi" aria-hidden="true">${gc.i}</span> `:'')+esc(obPlata(verGasto?g:0)):'—'}</div>
    ${meta>0&&obYa('meta')?`<div class="obp-meta${nuevo('meta:'+meta+obGoalCur())}">🎯 Meta: ahorrar ${esc(obPlata(meta,obGoalCur()))} por mes</div>`:''}
    ${cats.length&&obYa('gastos')?`<div class="obp-cats">${cats.slice(0,cats.length>MAX?MAX-1:MAX).map(c=>`<span class="obp-cat${nuevo('e:'+c.k)}" title="${esc(c.k)}">${c.i}</span>`).join('')}${cats.length>MAX?`<span class="obp-more">+${cats.length-MAX+1}</span>`:''}</div>`:''}
    ${mets.length&&obYa('metodos')?`<div class="obp-mets">${mets.map(m=>`<span class="obp-met${nuevo('m:'+m.k)}">${m.i} ${esc(m.k)}</span>`).join('')}</div>`:''}
  </div>`;
}

function obRender(mismaPantalla){
  const el=document.getElementById('ob');if(!el)return;
  const p=obPaso();
  // Antes del "¡Listo!" pasa por el plan (paywall). Al rehacerla ya está en la app: no se vuelve a pedir.
  if(p==='listo'&&!OB.rehacer&&!OB.planOk){
    // Al ir a pagar la página se recarga: lo que respondió queda guardado (también si entró a una cuenta que ya tenía).
    const s=Cuenta.sesion();if(s){if(!Cuenta.emailNorm(OB.email))OB.email=s.user.email;obBorradorGuardar();obBorradorSubir();}
    puertaPlan(()=>{if(!OB)return;OB.planOk=true;document.getElementById('ob').hidden=false;document.getElementById('app').hidden=true;obRender();},{desde:'registro'});
    return;
  }
  if(!mismaPantalla&&!OB.rehacer){if(!OB.conCuenta)Embudo.paso('empezo');Embudo.paso(p);}
  obBorradorGuardar();
  el.className='ob ob-'+p+(el.classList.contains('kb')?' kb':'');
  // Barra: cuenta las preguntas (sin el final).
  const n=OB.pasos.length-1,k=Math.max(0,Math.min(n,OB.i+1));
  const back=document.getElementById('ob-back');
  back.hidden=(OB.i<=0&&!OB.desdeBienvenida&&!OB.rehacer)||p==='listo';back.onclick=obAtras;
  document.getElementById('ob-skip').hidden=obYa('contacto')||(p==='objetivo'&&!OB.rehacer&&OB.pasos.includes('contacto'));
  const bar=document.getElementById('ob-bar');bar.hidden=p==='listo';
  bar.setAttribute('aria-valuenow',k);bar.setAttribute('aria-valuemax',n);bar.setAttribute('aria-valuetext','Paso '+k+' de '+n);
  document.getElementById('ob-bar-fill').style.transform='scaleX('+(k/n)+')';
  const st=document.getElementById('ob-stage');
  const y=mismaPantalla?st.scrollTop:0;
  OB.tap=!!mismaPantalla;
  st.innerHTML=`<div class="ob-step${mismaPantalla?'':(OB.dir<0?' in-back':' in')}">${obPantalla()}</div>`;
  st.scrollTop=y;
  obPreview();
  obCta();
  // A mitad de camino Chanchi aparece un momento para dar ánimo (una sola vez, no al rehacerla).
  if(!mismaPantalla&&OB.dir>0&&!OB.rehacer&&!OB.mitad&&k===Math.ceil(n/2)){OB.mitad=true;chanchiPop('¡Vas por la mitad! Ya casi está.');}
  if(!mismaPantalla){
    const f=document.getElementById('ob-nombre');
    if(f&&p==='nombre')setTimeout(()=>f.focus(),80);
    else{const h=st.querySelector('h1,h2');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true});}}
  }
}
// Botón principal (dice qué pasa al tocarlo) y, en algunos pasos, uno secundario para dejarlo para después.
function obCta(){
  const p=obPaso();
  const cta=document.getElementById('ob-cta'),alt=document.getElementById('ob-alt'),hint=document.getElementById('ob-hint'),ok=obPuedeSeguir();
  // En las de una sola respuesta no hace falta botón (avanzan solas), salvo al rehacer y en "cómo nos conociste".
  cta.hidden=OB_AUTO.has(p)&&!OB.rehacer&&p!=='origen';
  cta.disabled=!ok;cta.classList.remove('off');cta.removeAttribute('aria-disabled');
  let t='Seguir',fn=obSeguir,a='',afn=null;
  // El que solo quiere la cuenta lo ve de entrada; en las otras preguntas queda "Saltar" arriba.
  if(p==='objetivo'){t=ok?'Seguir':'Elegí al menos una';if(!OB.rehacer&&OB.pasos.includes('contacto')){a='Saltar y crear mi cuenta';afn=obSaltar;}}
  else if(p==='nombre')t=OB.nombre.trim()?'Seguir':'Seguir sin nombre';
  else if(p==='gastos')t=ok?'Seguir con '+OB.gastos.size+(OB.gastos.size===1?' categoría':' categorías'):'Elegí al menos una';
  else if(p==='ing'||p==='metodos')t=ok?'Seguir':'Elegí al menos '+(p==='ing'?'una':'uno');
  else if(p==='fijos')t=OB.fijos.size?'Seguir':'No tengo fijos, seguir';
  else if(p==='meta')t=Number(OB.goal)>0?'Seguir':'Seguir sin meta';
  else if(p==='origen'){t='Prefiero no decir';fn=()=>{if(!obListo())return;OB.origen='';obIr(1);};}
  else if(p==='gasto1'){t='Anotar gasto';fn=obGastoListo;a='Lo hago después';afn=obGastoDespues;}
  else if(p==='contacto'){
    // El botón queda tocable aunque falte algo: así puede explicar qué falta en vez de no hacer nada.
    t=OB.enviando?'Creando tu cuenta…':Cuenta.sesion()?'Seguir':'Crear mi cuenta';fn=obContactoListo;
    cta.disabled=!!OB.enviando;if(!ok&&!OB.enviando){cta.classList.add('off');cta.setAttribute('aria-disabled','true');}
  }
  else if(p==='listo'){t='Entrar a mi app';fn=()=>{if(obListo())obTerminar()};}
  cta.textContent=t;cta.onclick=fn;
  alt.hidden=!a;alt.disabled=false;alt.textContent=a;alt.onclick=afn;
  hint.textContent='';
}

// ── Final: el perfil queda guardado y se entra a la app real ──
function obArmarCats(prev,sugs,sel){
  const out=prev.map(c=>Object.assign({},c));
  out.forEach(c=>{if(sel.has(c.k))delete c.arch;else c.arch=true;});
  const usados=new Set(out.map(c=>c.c));let ci=0;
  const color=()=>{let c=CAT_PAL.find(x=>!usados.has(x));if(!c)c=CAT_PAL[(ci++)%CAT_PAL.length];usados.add(c);return c};
  sugs.forEach(s=>{if(sel.has(s.k)&&!out.some(c=>c.k===s.k))out.push({k:s.k,i:s.i,c:color()});});
  return out;
}
function obContacto(prev){
  // Si no pasó por esa pantalla (no debería: es obligatoria), queda lo que había.
  if(OB.contactoOk!==true){
    // Entró con su cuenta y arma la app en este celular: el contacto sale de la cuenta.
    const ses=OB.conCuenta&&Cuenta.sesion();
    if(ses){const m=ses.user.meta||{},ahora=new Date().toISOString();
      return{email:ses.user.email,tel:m.telefono||'',promos:!!m.promos,promosTexto:OB_TXT_PROMOS,promosFecha:ahora,fecha:ahora,via:'cuenta'};}
    return prev&&prev.contacto?prev.contacto:null;
  }
  const antes=prev&&prev.contacto,ahora=new Date().toISOString();
  const cambioPromos=!antes||!!antes.promos!==OB.promos;
  return{
    email:OB.email.trim().toLowerCase(),tel:telNorm(OB.tel,OB.pais),
    // El permiso de promos se guarda con el texto que se mostró y cuándo se respondió.
    promos:OB.promos,promosTexto:OB_TXT_PROMOS,promosFecha:cambioPromos?ahora:antes.promosFecha,
    fecha:antes&&antes.fecha||ahora,via:'registro',
  };
}
async function obTerminar(){
  if(OB._fin)return;OB._fin=true;
  const pa=paisDe(OB.pais),prev=OB.rehacer?P:null;
  const metodos=obSugMet().filter(m=>OB.met.has(m.k)).map(m=>({k:m.k,i:m.i}));
  // Cada fijo necesita su categoría: si no la eligió, se suma sola (con su ícono del catálogo).
  const fijos=obFijosSug().filter(f=>OB.fijos.has(f.n));
  const catsSel=new Set(OB.gastos);fijos.forEach(f=>catsSel.add(f.cat));
  let catsE=obArmarCats(prev?prev.catsE:[],obSugGastos(),catsSel);
  fijos.forEach(f=>{if(!catsE.some(c=>c.k===f.cat))catsE.push({k:f.cat,i:(SUG_GASTOS.find(s=>s.k===f.cat)||{i:'📌'}).i,c:CAT_PAL[catsE.length%CAT_PAL.length]});});
  const catsI=obArmarCats(prev?prev.catsI:[],obSugIng(),OB.ing);
  const gAmt=Number(OB.goal)||0;
  P=Object.assign({},prev||{},{
    v:1,nombre:OB.nombre.trim(),pais:pa.id,ingresoTipo:OB.ingresoTipo,objetivo:[...OB.objetivos][0]||'',objetivos:[...OB.objetivos],cuotas:OB.cuotas,
    catsE,catsI,metodos,
    modulos:Object.assign({},prev&&prev.modulos,{inv:OB.inv}),
    goal:{amt:gAmt,cur:OB.goalCur||pa.cur},
    hideBal:OB.hideBal,onboarded:true,
    contacto:obContacto(prev),
  });
  // La app de este celular queda atada a la cuenta con la que entró.
  const ses=Cuenta.sesion();if(ses)P.cuentaId=ses.user.id;
  obBorradorBorrar();
  if(!prev)P.origen=OB.origen||'';
  // Una categoría que se archiva deja de tener tope (igual que al archivarla desde Más).
  if(prev){const tops=vigenteBudgets(curMonthFirst());catsE.forEach(c=>{if(c.arch&&!(prev.catsE.find(x=>x.k===c.k)||{}).arch&&tops[c.k]&&tops[c.k].monto>0)apiSetBudget(c.k,0);});}
  guardarPerfil();
  aplicarPerfil();
  fijos.forEach((f,i)=>apiSetFijo({id:'f'+Date.now().toString(36)+i,nombre:f.n,categoria:f.cat,monto:montoDe(OB.fijos.get(f.n)),dia:null,clave:f.clave,metodo:metodos[0].k}));
  // El gasto de prueba se guarda una sola vez, acá, cuando ya existen el perfil y la moneda.
  const g=obNum(OB.gasto.monto);
  if(!prev&&OB.gastoOk&&g>0&&OB.gasto.cat){
    const fecha=todayS(),{m,y}=mFrom(fecha);
    const mov={id:Date.now()+Math.random().toString(36).slice(2,5),fecha,tipo:'EGRESO',categoria:OB.gasto.cat,motivo:OB.gasto.cat,monto:g,moneda:CUR.code,metodo:metodos[0].k,nota:''};
    await af({action:'add',...mov,month:m,year:y});
    const oc=lc(m,y);if(oc){oc.push(mov);sc(oc,m,y);}
  }
  const eraRehacer=OB.rehacer;
  OB=null;
  document.getElementById('ob').hidden=true;
  S.tab=eraRehacer?2:0;
  entrarApp();
  if(eraRehacer)toast('Tu app quedó actualizada ✓');
  else{try{localStorage.setItem('fin_tour_pend','1')}catch(e){} setTimeout(tourEmpezar,450);}
}

// ── Recorrido de Chanchi (una sola vez, después del primer onboarding) ──
// Va pantalla por pantalla: cambia de sección, oscurece todo menos lo que explica y solo deja tocar "Siguiente".
// No se puede saltear; "fin_tour" se guarda recién al terminar.
const TOUR=[
  {tab:0,nav:'#nav0',zona:()=>document.querySelector('.action-btns'),
   t:'Esta es <b>Principal</b>. Con estos dos botones anotás cada gasto o ingreso: es lo único que tenés que hacer todos los días.'},
  {tab:3,nav:'#nav3',zona:()=>document.getElementById('mg-card'),
   t:'En <b>Mes actual</b> ves cuánto te queda libre este mes, después de tus gastos fijos.'},
  {tab:1,nav:'#nav1',zona:()=>document.querySelector('#tc .chart-card'),
   t:()=>hayMovs()?'En <b>Análisis</b> ves en qué se te va la plata: por categoría, por día y mes contra mes.':'En <b>Análisis</b> vas a ver en qué se te va la plata: por categoría, por día y mes contra mes. Se arma solo con lo que anotás.'},
  {tab:2,nav:'#nav2',zona:()=>document.querySelector('#tc .collapse'),
   t:'En <b>Más</b> cambiás tus categorías, formas de pago, tu meta y todo lo demás, cuando quieras.'},
  {tab:0,nav:null,zona:()=>document.querySelector('.first-step .fs-btn')||document.querySelector('.action-btns'),
   t:()=>hayMovs()?'¡Eso es todo! Cada vez que gastes algo, anotalo acá en un toque.':'¡Eso es todo! Arrancá con tu primer gasto: el café de hoy, el súper, lo que sea.'},
];
let TOUR_I=-1,TOUR_OBS=null,TOUR_RAF=0;
// Se puede volver a ver abriendo la app con ?tour=1 (sirve para probarlo en el celular).
function tourPendiente(){
  try{
    if(/[?&]tour=1\b/.test(location.search)){localStorage.removeItem('fin_tour');localStorage.setItem('fin_tour_pend','1');history.replaceState(null,'',location.pathname);}
    return !localStorage.getItem('fin_tour')&&!!localStorage.getItem('fin_tour_pend');
  }catch(e){return false}
}
function tourEmpezar(){
  if(TOUR_I>=0)return;
  try{if(localStorage.getItem('fin_tour'))return;}catch(e){}
  if(!document.querySelector('.action-btns'))return;
  TOUR_I=0;
  const app=document.getElementById('app');if(app)app.inert=true;
  addEventListener('resize',tourProgramar);
  const tc=document.getElementById('tc');
  if(tc&&window.MutationObserver){TOUR_OBS=new MutationObserver(tourProgramar);TOUR_OBS.observe(tc,{childList:true});}
  tourPintar();
}
function tourPintar(){
  const paso=TOUR[TOUR_I];if(!paso)return tourCerrar(true);
  if(S.tab!==paso.tab)setTab(paso.tab);
  const tc=document.getElementById('tc');if(tc)tc.scrollTop=0;
  let c=document.getElementById('coach');
  if(!c){
    c=document.createElement('div');c.id='coach';c.className='coach';
    c.setAttribute('role','dialog');c.setAttribute('aria-modal','true');c.setAttribute('aria-label','Recorrido por la app');
    document.body.appendChild(c);
  }
  const ult=TOUR_I===TOUR.length-1;
  c.innerHTML=`<div class="coach-chanchi">${CHANCHI}</div>
    <div class="coach-body"><p class="coach-t" aria-live="polite">${typeof paso.t==='function'?paso.t():paso.t}</p>
      <div class="coach-acc"><span class="coach-dots" aria-label="Paso ${TOUR_I+1} de ${TOUR.length}">${TOUR.map((_,i)=>`<i${i===TOUR_I?' class="on"':''}></i>`).join('')}</span>
      <button type="button" class="coach-ok" onclick="tourSig()">${ult?'¡Empezar!':'Siguiente'}</button></div></div>`;
  tourUbicar();
  c.classList.remove('in');void c.offsetWidth;c.classList.add('in');
  const b=c.querySelector('.coach-ok');if(b)b.focus({preventScroll:true});
  // Algunas secciones se vuelven a dibujar cuando terminan de cargar: se reubica un momento después
  setTimeout(tourProgramar,350);
}
function tourProgramar(){if(TOUR_I<0)return;cancelAnimationFrame(TOUR_RAF);TOUR_RAF=requestAnimationFrame(tourUbicar);}
// Recorta lo que se explica (el botón de la sección + la zona de la pantalla) y pone la tarjeta donde no tape nada.
function tourUbicar(){
  const paso=TOUR[TOUR_I],c=document.getElementById('coach');if(!paso||!c)return;
  const app=document.getElementById('app').getBoundingClientRect();
  const navEl=document.querySelector('.bot-nav'),navTop=navEl?navEl.getBoundingClientRect().top:innerHeight;
  const barra=document.querySelector('.top-bar'),arriba=barra?barra.getBoundingClientRect().bottom:0;
  const m=12;
  c.style.left=(app.left+m)+'px';c.style.width=(app.width-m*2)+'px';
  const alto=c.offsetHeight;
  const huecos=[];
  const nav=paso.nav&&document.querySelector(paso.nav);
  if(nav){const r=nav.getBoundingClientRect();huecos.push({x:r.left+3,y:r.top+3,w:r.width-6,h:r.height-6,rx:16});}
  const z=paso.zona&&paso.zona();
  let top=navTop-m-alto;
  if(z){
    const r=z.getBoundingClientRect(),pad=4;
    const y1=Math.max(r.top-pad,arriba+4);
    if(r.bottom+pad+m+alto<=navTop-m){
      // Entra abajo de lo marcado
      huecos.push({x:r.left-pad,y:y1,w:r.width+pad*2,h:r.bottom+pad-y1,rx:14});
      top=r.bottom+pad+m;
    }else if(y1-m-alto>=arriba+m){
      // No entra abajo, pero sí arriba (por ejemplo, un botón que quedó bajo en la pantalla)
      huecos.push({x:r.left-pad,y:y1,w:r.width+pad*2,h:Math.min(r.bottom+pad,navTop-4)-y1,rx:14});
      top=y1-m-alto;
    }else{
      // Zona muy alta: se marca solo su parte de arriba y la tarjeta va abajo, sin taparla
      const y2=Math.max(y1+56,navTop-m-alto-m);
      huecos.push({x:r.left-pad,y:y1,w:r.width+pad*2,h:y2-y1,rx:14});
      top=y2+m;
    }
  }
  c.style.top=Math.max(arriba+m,top)+'px';
  let v=document.getElementById('tour-velo');
  if(!v){v=document.createElementNS('http://www.w3.org/2000/svg','svg');v.id='tour-velo';v.setAttribute('class','tour-velo');v.setAttribute('aria-hidden','true');document.body.appendChild(v);}
  const rr=h=>`x="${h.x}" y="${h.y}" width="${Math.max(0,h.w)}" height="${Math.max(0,h.h)}" rx="${h.rx}"`;
  v.innerHTML=`<defs><mask id="tour-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="#fff"/>${huecos.map(h=>`<rect ${rr(h)} fill="#000"/>`).join('')}</mask></defs>
    <rect width="100%" height="100%" fill="rgba(15,23,42,.62)" mask="url(#tour-mask)"/>${huecos.map(h=>`<rect class="tour-aro" ${rr(h)}/>`).join('')}`;
}
function tourSig(){TOUR_I++;tourPintar();}
function tourCerrar(fin){
  const c=document.getElementById('coach');if(c)c.remove();
  const v=document.getElementById('tour-velo');if(v)v.remove();
  const app=document.getElementById('app');if(app)app.inert=false;
  if(TOUR_OBS){TOUR_OBS.disconnect();TOUR_OBS=null;}
  removeEventListener('resize',tourProgramar);cancelAnimationFrame(TOUR_RAF);
  const estaba=TOUR_I>=0;TOUR_I=-1;
  if(fin){try{localStorage.setItem('fin_tour','1');localStorage.removeItem('fin_tour_pend')}catch(e){} if(estaba&&S.tab!==0)setTab(0);
    if(estaba)instOfrecer();}  // terminó el recorrido: ahora sí, el ícono en la pantalla de inicio
}
