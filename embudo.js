// Embudo: en qué paso se va la gente. Se cuentan pasos, no personas.
//
// Se manda solo un número al azar de este celular, el nombre del paso y (la pone la base) la hora. Nada de email,
// usuario ni montos, y sin el token de la sesión: la base no sabe de quién es.
// De dónde viene (Instagram, TikTok…) es un paso más, 'de_instagram': se decide acá y no se manda ni el link, ni el navegador, ni la página anterior.
// Lo recibe anotar_paso (supabase/migrations/…_embudo.sql) y se mira en Supabase → Table Editor → embudo, origenes, uso y motivos.
//
// Nunca frena la app ni tira error. Si un paso no llegó, no queda marcado y se manda la próxima vez que se pase por ahí.
// En MODO PRUEBA (sin proyecto en config.js) no manda ni guarda nada.
// Tampoco se cuentan nuestras pruebas ni los robots: ver seCuenta(). Para mirar la app publicada sin ensuciar los números,
// abrirla una vez con ?nuestro (chanchi.pages.dev/?nuestro): ese navegador no se cuenta más.
const Embudo=(function(){
  const CLAVE='fin_embudo';  // {id, t0: primera vez, de: de dónde vino, v: pasos que ya llegaron}. "Borrar todo" lo borra: pasa a ser otro celular
  const NUESTRO='chanchi_nuestro';  // no empieza con fin_: "Borrar todo" no lo saca
  const DIA=864e5;
  // Los mismos que acepta la base. Cualquier otra pantalla ('listo', 'cargando'…) no se cuenta.
  const PASOS=['abrio','empezo','objetivo','nombre','ing','gastos','metodos','fijos','meta',
    'gasto1','origen','contacto','registro','cuenta','plan','tiempo','planes','intento','pago','activo','volvio_7','entro'];
  let cfg={url:'',anon:''};
  let store=null;try{store=localStorage}catch(e){}
  let red=typeof fetch!=='undefined'?(...a)=>fetch(...a):null;
  let reloj=()=>Date.now();
  let azar=typeof crypto!=='undefined'?crypto:null;
  let robot=typeof navigator!=='undefined'&&!!navigator.webdriver;  // lo maneja un programa
  let zona=()=>new Date().getTimezoneOffset();
  let aca=null;  // cómo llegó a esta página: {q: lo que trae el link, ua: navegador, ref: página anterior}
  // Además del embudo: si algo falló, si la usa (con plan) y, si lo cuenta, por qué se va. Se miran en embudo, uso y motivos.
  const OTROS=['fallo','gastos_3','volvio_1','sale_caro','sale_debito','sale_tarjeta','sale_mirando','baja_caro','baja_uso','baja_falta','baja_otro'];
  // De dónde puede venir: [nombre, lo que dice el link (?de= o utm_source), la app que lo abrió, la página anterior].
  // Gana la primera que coincide: Threads va antes que Instagram, y el mail y la IA antes que Google, porque comparten dirección.
  const DE=[
    ['threads',/^threads/,/barcelona/i,/(^|\.)threads\.(net|com)$|^com\.instagram\.barcelona/],
    ['instagram',/^(ig$|insta|l\.insta)/,/instagram/i,/(^|\.)instagram\.com$|^com\.instagram\./],
    ['tiktok',/^(tt$|tiktok)/,/musical_ly|trill|bytedance|tiktok/i,/(^|\.)tiktok\.com$|^com\.(zhiliaoapp|ss)\./],
    ['facebook',/^(fb$|facebook|messenger|meta$)/,/fban|fbav|fb_iab/i,/(^|\.)(facebook\.com|fb\.(com|me)|messenger\.com)$|^com\.facebook\./],
    ['whatsapp',/^(wa$|whatsapp)/,/whatsapp/i,/(^|\.)(whatsapp\.com|wa\.me)$|^com\.whatsapp/],
    ['youtube',/^(yt$|youtube)/,null,/(^|\.)(youtube\.com|youtu\.be)$|^com\.google\.android\.youtube/],
    ['x',/^(x$|x\.com|twitter|t\.co$)/,/\btwitter/i,/(^|\.)(t\.co|twitter\.com|x\.com)$|^com\.twitter\./],
    ['linkedin',/^linkedin/,/linkedinapp/i,/(^|\.)(linkedin\.com|lnkd\.in)$|^com\.linkedin\./],
    ['pinterest',/^pinterest/,/pinterest/i,/(^|\.)(pinterest\.[a-z.]+|pin\.it)$|^com\.pinterest/],
    ['snapchat',/^snap/,/snapchat/i,/(^|\.)snapchat\.com$|^com\.snapchat\./],
    ['reddit',/^reddit/,null,/(^|\.)reddit\.com$|^com\.reddit\./],
    ['telegram',/^telegram/,/telegram/i,/(^|\.)(t\.me|telegram\.(org|me))$|^org\.telegram\./],
    ['mail',/^(e?mail|gmail|outlook|newsletter)/,null,/^mail\.|^outlook\.|^com\.google\.android\.gm$|^com\.microsoft\.office\.outlook/],
    ['ia',/^(ia$|chatgpt|openai|claude|gemini|perplexity|copilot)/,null,/(^|\.)(chatgpt\.com|openai\.com|claude\.ai|perplexity\.ai)$|^gemini\.google\.|^copilot\.|^com\.openai\./],
    ['google',/^google/,/\bgsa\//i,/(^|\.)google\.[a-z.]{2,6}$|^com\.google\.android\.googlequicksearchbox/],
    ['buscador',/^(bing|duckduckgo|yahoo|ecosia)/,null,/(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org)$|^search\./],
  ];
  const ORIGENES=[...DE.map(d=>d[0]),'otra','directo'];  // 'directo': escribió la dirección, o la app que lo mandó no lo dice (WhatsApp, por ejemplo)
  const enviando=new Set();  // en camino: tocar dos veces no lo manda dos veces

  function configurar(c){cfg={url:String(c&&c.url||'').trim().replace(/\/+$/,''),anon:String(c&&c.anon||'').trim()};}
  const real=()=>!!(cfg.url&&cfg.anon);  // la misma regla que Cuenta.modo()

  // La app es solo para Uruguay (180 = tres horas menos que Londres). Los robots que revisan los links que se comparten entran de otros países.
  function seCuenta(){return real()&&!robot&&zona()===180&&!store.getItem(NUESTRO)}
  function nuestro(q){try{if(/[?&]nuestro(&|$)/.test(q||''))store.setItem(NUESTRO,'1')}catch(e){}}

  // El link dice más que nadie: Instagram le agrega utm_source=ig al de la bio, y sigue estando si después lo abre en Safari.
  function deDonde(x){
    const de=(i,t)=>{const d=t&&DE.find(d=>d[i]&&d[i].test(t));return d&&d[0]};
    const q=new URLSearchParams(x&&x.q||''),link=(q.get('de')||q.get('utm_source')||'').trim().toLowerCase();
    if(link)return de(1,link)||'otra';
    const app=de(2,x&&x.ua);if(app)return app;
    // La marca que agregan al tocar un link. La de Facebook y la de Instagram se llaman igual, pero la de Instagram empieza con PA.
    if(q.has('ttclid'))return'tiktok';
    if(q.has('gclid')||q.has('gbraid')||q.has('wbraid'))return'google';
    if(q.has('fbclid'))return/^PA/.test(q.get('fbclid'))?'instagram':'facebook';
    let h='';try{h=new URL(x.ref).hostname.toLowerCase()}catch(e){}
    return !h||h==='chanchi.pages.dev'?'directo':de(3,h)||'otra';
  }

  function uuid(){
    if(azar&&azar.randomUUID)return azar.randomUUID();
    const b=new Uint8Array(16);  // navegadores viejos
    if(azar&&azar.getRandomValues)azar.getRandomValues(b);else for(let i=0;i<16;i++)b[i]=Math.floor(Math.random()*256);
    b[6]=b[6]&15|64;b[8]=b[8]&63|128;
    return [...b].map((x,i)=>([4,6,8,10].includes(i)?'-':'')+('0'+x.toString(16)).slice(-2)).join('');
  }
  function leer(){try{const e=JSON.parse(store.getItem(CLAVE)||'null');return e&&e.id&&Array.isArray(e.v)?e:null}catch(e){return null}}
  // Si el navegador no deja guardar no se cuenta: sería un celular nuevo en cada pantalla.
  function guardar(e){try{store.setItem(CLAVE,JSON.stringify(e));return true}catch(x){return false}}

  async function mandar(id,n){
    enviando.add(n);
    try{
      // keepalive: el pedido sigue aunque la página se cierre o se vaya a Mercado Pago.
      const r=await red(cfg.url+'/rest/v1/rpc/anotar_paso',{method:'POST',keepalive:true,
        headers:{apikey:cfg.anon,'Content-Type':'application/json'},body:JSON.stringify({p_aparato:id,p_paso:n})});
      // Se vuelve a leer: mientras viajaba pudo llegar otro paso, o borrarse todo.
      const e=r.ok&&leer();
      if(e&&e.id===id&&!e.v.includes(n)){e.v.push(n);if(n==='activo')e.a=reloj();guardar(e);}
    }catch(x){}
    enviando.delete(n);
  }
  function paso(n){
    try{
      if(!seCuenta()||!(PASOS.includes(n)||OTROS.includes(n))||enviando.has(n))return;
      let e=leer();
      if(!e){
        e={id:uuid(),t0:reloj(),v:[]};
        if(aca)e.de=deDonde(aca());  // solo la primera vez: importa qué lo trajo, no por dónde volvió
        if(!guardar(e))return;
      }
      const de='de_'+e.de;
      if(ORIGENES.includes(e.de)&&!e.v.includes(de)&&!enviando.has(de))mandar(e.id,de);
      if(!e.v.includes(n))mandar(e.id,n);
    }catch(x){}
  }
  // Un archivo nuestro tiró un error. No se manda cuál: solo que a este celular le pasó. Afuera lo que inyectan Instagram y las
  // extensiones (figura sin archivo .js nuestro) y quedarse sin internet, que no es una falla de la app.
  function fallo(ev,origen){
    try{
      const r=ev.reason,donde=String(ev.filename||r&&r.stack||''),i=donde.indexOf(origen+'/');
      if(i<0||!/^\/[\w-]+\.js\b/.test(donde.slice(i+origen.length))||/fetch|load failed|network|abort/i.test(r&&r.message||''))return;
      paso('fallo');
    }catch(x){}
  }
  // Al abrir la app, ya con plan: ¿volvió otro día? ¿Y una semana después (o más) de la primera vez?
  function volvio(){
    const e=leer(),hoy=reloj();if(!e||!e.v.includes('activo'))return;
    if(new Date(hoy).toDateString()!==new Date(e.a||e.t0).toDateString())paso('volvio_1');
    if(hoy-e.t0>=7*DIA)paso('volvio_7');
  }

  return{configurar,nuestro,paso,volvio,fallo,deDonde,PASOS,OTROS,ORIGENES,
    _deps:d=>{if(d.store)store=d.store;if(d.red)red=d.red;if(d.reloj)reloj=d.reloj;if('azar' in d)azar=d.azar;if('robot' in d)robot=d.robot;if(d.zona)zona=d.zona;if('aca' in d)aca=d.aca;}};  // para los tests
})();
if(typeof window!=='undefined'){
  Embudo.configurar(window.FIN_SUPABASE);  // config.js ya lo dejó vacío si es modo prueba
  Embudo.nuestro(location.search);
  const x={q:location.search,ua:navigator.userAgent,ref:document.referrer};  // ahora: después la app limpia la dirección
  Embudo._deps({aca:()=>x});
  for(const e of ['error','unhandledrejection'])window.addEventListener(e,ev=>Embudo.fallo(ev,location.origin));
}
if(typeof module!=='undefined')module.exports={Embudo};
