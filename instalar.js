// Instalar: el paso para agregar la app a la pantalla de inicio, con el ícono de Chanchi.
// Usa el mismo contenedor que el onboarding (#ob).
//
// Cuándo aparece: una vez, al terminar el recorrido de Chanchi o al entrar a la cuenta en otro navegador. Después queda en Más → Perfil y ajustes → Tu app.
// Va después del recorrido y no antes: en el iPhone la app instalada guarda todo aparte de Safari. Si alguien la
// instalara antes, abriría el ícono y nunca vería el recorrido.
//
// Qué muestra según dónde esté abierta (Instalar.donde):
//  · 'instalada' ... nada: ya la abrió desde el ícono.
//  · 'compu' ....... nada: es una app de celular.
//  · 'embebida' .... abierta adentro de Instagram, TikTok, etc.: desde ahí no se puede. Explica cómo pasarla al navegador.
//  · 'ios' ......... los pasos de Safari (Compartir → Agregar a Inicio). El iPhone no deja hacerlo con un botón.
//  · 'android' ..... un botón que la instala, si el navegador lo permite; si no, los pasos del menú.
const Instalar=(()=>{
  // Navegadores que viven adentro de otra app. En iPhone, además, no dicen "Safari" en su nombre.
  const EMB=/instagram|musical_ly|trill|bytedance|fban|fbav|fb_iab|snapchat|\btwitter|linkedinapp|pinterest|\bgsa\/|; wv\)/i;
  function donde(n){
    const ua=String(n.ua||'');
    if(n.instalada)return'instalada';
    const ios=/iphone|ipad|ipod/i.test(ua)||(/macintosh/i.test(ua)&&n.toques>1);  // el iPad dice que es una Mac
    if(ios)return EMB.test(ua)||!/safari\//i.test(ua)?'embebida':'ios';
    if(/android/i.test(ua))return EMB.test(ua)?'embebida':'android';
    return'compu';
  }
  const instalada=()=>typeof window!=='undefined'&&(window.navigator.standalone===true||!!(window.matchMedia&&matchMedia('(display-mode: standalone)').matches));
  const aca=()=>donde({ua:navigator.userAgent,toques:navigator.maxTouchPoints||0,instalada:instalada()});
  const esIOS=ua=>!/android/i.test(String(ua||''));  // sólo se usa con 'ios' o 'embebida'
  return{donde,instalada,aca,esIOS};
})();
// La app queda guardada en el celular (sw.js): abre sin internet. Solo en la dirección publicada: probando en la compu, lo guardado taparía los cambios.
if(typeof window!=='undefined'&&typeof navigator!=='undefined'&&'serviceWorker' in navigator&&(location.hostname==='chanchi.pages.dev'||window.PROBAR_SW))
  window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{})});
if(typeof module!=='undefined')module.exports={Instalar};

let INST=null;      // pantalla abierta: {v: dónde está, p: 'pasos' | 'hecha', luego}
let INST_EV=null;   // permiso de Android para mostrar su cartel de instalar

if(typeof window!=='undefined'&&window.addEventListener){
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();INST_EV=e;if(INST&&INST.v==='android'&&INST.p==='pasos')instRender();});
  window.addEventListener('appinstalled',()=>{INST_EV=null;instGuardar();if(INST&&INST.p!=='hecha'){INST.p='hecha';instRender();}});
}

// Queda pendiente al terminar el recorrido, y se borra cuando la persona responde algo.
function instPendiente(){try{return !!localStorage.getItem('fin_inst_pend')}catch(e){return false}}
function instPedirDespues(){try{localStorage.setItem('fin_inst_pend','1')}catch(e){}}
function instGuardar(){try{localStorage.removeItem('fin_inst_pend')}catch(e){}}
function instSePuede(){const v=Instalar.aca();return v!=='instalada'&&v!=='compu'}
function instOfrecer(){
  if(!instSePuede()){instGuardar();return;}
  instPedirDespues();
  instAbrir();
}

function instAbrir(v){
  INST={v:v||Instalar.aca(),p:'pasos',t:Date.now(),quien:document.activeElement};
  if(DB.estado().activo)DB.sincronizar();  // que todo esté en la cuenta antes de abrirla desde el ícono
  document.querySelectorAll('.ov.open').forEach(x=>x.classList.remove('open'));
  document.getElementById('ob').hidden=false;document.getElementById('app').hidden=true;
  instRender();
}
function instCerrar(){
  if(!INST)return;
  const q=INST.quien;INST=null;instGuardar();
  document.getElementById('ob').hidden=true;document.getElementById('app').hidden=false;
  if(q&&q.isConnected&&q.focus)q.focus({preventScroll:true});
}
const instListo=()=>INST&&Date.now()-INST.t>280;  // el toque que abrió la pantalla no toca también el botón

const INST_COMPARTIR='<svg class="in-comp" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M7.5 10.5H6a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function instPasos(){
  const ios=Instalar.esIOS(navigator.userAgent);
  if(INST.v==='ios')return[
    ['Tocá Compartir '+INST_COMPARTIR,'Si no lo ves, tocá antes los puntitos (···).'],
    ['Elegí “Agregar a Inicio”','Está más abajo en esa lista.'],
    ['Tocá “Agregar”','Si ves “Abrir como app web”, dejalo así.'],
  ];
  if(INST.v==='embebida')return[
    ['Tocá los tres puntitos (···)','Están arriba, en una de las esquinas.'],
    ['Elegí “Abrir en el navegador”','También puede decir “Abrir en '+(ios?'Safari':'Chrome')+'”.'],
    ['Entrá con tu email y tu contraseña','Lo que anotaste ya está ahí.'],
  ];
  return[
    ['Tocá el menú del navegador (⋮)','Está arriba, al lado de la dirección.'],
    ['Elegí “Instalar y crear acceso directo”','O “Agregar a la pantalla principal”.'],
    ['Tocá “Instalar”','El ícono aparece junto a tus otras apps.'],
  ];
}
// Una fila de la pantalla de inicio, con Chanchi entre las otras apps.
const instInicio=()=>`<div class="in-inicio" aria-hidden="true"><span class="in-app"></span><span class="in-app"></span><span class="in-app in-yo"><img src="iconos/icono-192.png" width="58" height="58" alt=""><b>Chanchi</b></span><span class="in-app"></span></div>`;

// Mucha gente cree que tiene que bajar algo. En Android, además, el celular dice "Instalar".
const instNota=v=>`<p class="in-nota"><b>No se descarga.</b> ${v==='ios'?'Es un acceso directo: no pasa por la App Store y casi no ocupa lugar.':'Aunque diga “Instalar”, es un acceso directo: no pasa por Play Store y casi no ocupa lugar.'}</p>`;

function instPantalla(){
  const v=INST.v;
  if(INST.p==='hecha'){
    const s=Cuenta.sesion(),mail=s&&s.modo==='real'?s.user.email:'';
    return cuGuia('¡Ya estoy en tu pantalla de inicio!','Abrime desde el ícono',
      v==='ios'?'La primera vez vas a tener que entrar a tu cuenta. Después ya queda abierta.':'Desde ahora entrás en un toque, sin buscar el link.')+instInicio()+
      (v==='ios'?`<div class="in-cuenta">${mail?`<span>Entrás con</span><b>${esc(mail)}</b>`:'<b>Entrás con tu email y tu contraseña</b>'}<span>Lo que anotaste ya está ahí.</span></div>`:'');
  }
  const boton=v==='android'&&INST_EV;
  const g=v==='embebida'?['Un paso más.','Abrime en '+(Instalar.esIOS(navigator.userAgent)?'Safari':'tu navegador'),'Así me podés agregar a tu pantalla de inicio y entrás en un toque.']
    :['Último paso.','Agregame a tu pantalla de inicio',v==='ios'?'Entrás directo, en un toque.':'Entrás en un toque, sin buscar el link.'];
  return cuGuia(...g)+(v==='embebida'?'':instInicio()+instNota(v))+
    (boton?'':`<ol class="in-pasos">${instPasos().map(([t,s])=>`<li><b>${t}</b><span>${s}</span></li>`).join('')}</ol>`)+
    (v==='embebida'?`<div class="in-link"><span id="in-url">${esc(volverAEstaApp())}</span></div>`:'');
}
function instRender(){
  const el=document.getElementById('ob');
  el.className='ob ob-inst';
  ['ob-back','ob-bar','ob-skip','ob-preview'].forEach(i=>document.getElementById(i).hidden=true);
  const st=document.getElementById('ob-stage');
  st.innerHTML=`<div class="ob-step in">${instPantalla()}</div>`;st.scrollTop=0;
  const cta=document.getElementById('ob-cta'),alt=document.getElementById('ob-alt');
  cta.hidden=false;cta.disabled=false;cta.classList.remove('off');cta.removeAttribute('aria-disabled');
  document.getElementById('ob-hint').textContent='';
  alt.hidden=INST.p==='hecha';alt.disabled=false;alt.textContent='Ahora no';
  alt.onclick=()=>{if(!instListo())return;instCerrar();toast('La encontrás en Más → Perfil y ajustes');};
  if(INST.p==='hecha'){cta.textContent='Entendido';cta.onclick=()=>{if(instListo())instCerrar();};}
  else if(INST.v==='embebida'){cta.textContent='Copiar el link';cta.onclick=()=>{if(instListo())instCopiar();};}
  else if(INST.v==='android'&&INST_EV){cta.textContent='Agregar a mi inicio';cta.onclick=()=>{if(instListo())instPedir();};}
  else{cta.textContent='Ya la agregué';cta.onclick=()=>{if(!instListo())return;INST.p='hecha';INST.t=Date.now();instGuardar();instRender();};}
  const h=st.querySelector('h2');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true});}
}
// Android: abre el cartel del navegador. Sirve una sola vez; si dice que no, quedan los pasos a mano.
async function instPedir(){
  const e=INST_EV;if(!e)return;
  INST_EV=null;
  let r=null;
  try{e.prompt();r=await e.userChoice;}catch(x){}
  if(!INST)return;
  if(r&&r.outcome==='accepted'){INST.p='hecha';INST.t=Date.now();instGuardar();}
  instRender();
}
async function instCopiar(){
  try{await navigator.clipboard.writeText(volverAEstaApp());toast('Link copiado: pegalo en '+(Instalar.esIOS(navigator.userAgent)?'Safari':'tu navegador'));}
  catch(e){
    // Algunas apps no dejan copiar solo: queda seleccionado para copiarlo a mano.
    const u=document.getElementById('in-url'),r=document.createRange();r.selectNodeContents(u);
    const s=getSelection();s.removeAllRanges();s.addRange(r);toast('Mantené apretado el link para copiarlo');
  }
}
// Más → Perfil y ajustes → Tu app
function instAjustesHTML(){
  return instSePuede()?`<button type="button" class="conf-line" onclick="instAbrir()"><span class="cl-t">📲 Agregar a la pantalla de inicio</span><span class="cl-s">No se descarga: queda el ícono y entrás en un toque.</span></button>`:'';
}
