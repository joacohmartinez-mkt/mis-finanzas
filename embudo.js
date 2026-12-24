// Embudo: en qué paso se va la gente. Se cuentan pasos, no personas.
//
// Se manda solo un número al azar de este celular, el nombre del paso y (la pone la base) la hora. Nada de email,
// usuario ni montos, y sin el token de la sesión: la base no sabe de quién es.
// Lo recibe anotar_paso (supabase/migrations/…_embudo.sql) y se mira en Supabase → Table Editor → embudo, uso y motivos.
//
// Nunca frena la app ni tira error. Si un paso no llegó, no queda marcado y se manda la próxima vez que se pase por ahí.
// En MODO PRUEBA (sin proyecto en config.js) no manda ni guarda nada.
// Tampoco se cuentan nuestras pruebas ni los robots: ver seCuenta(). Para mirar la app publicada sin ensuciar los números,
// abrirla una vez con ?nuestro (chanchi.pages.dev/?nuestro): ese navegador no se cuenta más.
const Embudo=(function(){
  const CLAVE='fin_embudo';  // {id, t0: primera vez, v: pasos que ya llegaron}. "Borrar todo" lo borra: pasa a ser otro celular
  const NUESTRO='chanchi_nuestro';  // no empieza con fin_: "Borrar todo" no lo saca
  const DIA=864e5;
  // Los mismos que acepta la base. Cualquier otra pantalla ('listo', 'cargando'…) no se cuenta.
  const PASOS=['abrio','empezo','objetivo','nombre','ing','gastos','metodos','fijos','meta',
    'gasto1','origen','contacto','cuenta','plan','tiempo','planes','intento','pago','activo','volvio_7','entro'];
  let cfg={url:'',anon:''};
  let store=null;try{store=localStorage}catch(e){}
  let red=typeof fetch!=='undefined'?(...a)=>fetch(...a):null;
  let reloj=()=>Date.now();
  let azar=typeof crypto!=='undefined'?crypto:null;
  let robot=typeof navigator!=='undefined'&&!!navigator.webdriver;  // lo maneja un programa
  let zona=()=>new Date().getTimezoneOffset();
  // Además del embudo: si la usa (con plan) y, si lo cuenta, por qué se va. Se miran en las vistas uso y motivos.
  const OTROS=['gastos_3','volvio_1','sale_caro','sale_debito','sale_tarjeta','sale_mirando','baja_caro','baja_uso','baja_falta','baja_otro'];
  const enviando=new Set();  // en camino: tocar dos veces no lo manda dos veces

  function configurar(c){cfg={url:String(c&&c.url||'').trim().replace(/\/+$/,''),anon:String(c&&c.anon||'').trim()};}
  const real=()=>!!(cfg.url&&cfg.anon);  // la misma regla que Cuenta.modo()

  // La app es solo para Uruguay (180 = tres horas menos que Londres). Los robots que revisan los links que se comparten entran de otros países.
  function seCuenta(){return real()&&!robot&&zona()===180&&!store.getItem(NUESTRO)}
  function nuestro(q){try{if(/[?&]nuestro(&|$)/.test(q||''))store.setItem(NUESTRO,'1')}catch(e){}}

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
      if(!e){e={id:uuid(),t0:reloj(),v:[]};if(!guardar(e))return;}
      if(!e.v.includes(n))mandar(e.id,n);
    }catch(x){}
  }
  // Al abrir la app, ya con plan: ¿volvió otro día? ¿Y una semana después (o más) de la primera vez?
  function volvio(){
    const e=leer(),hoy=reloj();if(!e||!e.v.includes('activo'))return;
    if(new Date(hoy).toDateString()!==new Date(e.a||e.t0).toDateString())paso('volvio_1');
    if(hoy-e.t0>=7*DIA)paso('volvio_7');
  }

  return{configurar,nuestro,paso,volvio,PASOS,OTROS,
    _deps:d=>{if(d.store)store=d.store;if(d.red)red=d.red;if(d.reloj)reloj=d.reloj;if('azar' in d)azar=d.azar;if('robot' in d)robot=d.robot;if(d.zona)zona=d.zona;}};  // para los tests
})();
if(typeof window!=='undefined'){Embudo.configurar(window.FIN_SUPABASE);Embudo.nuestro(location.search);}  // config.js ya lo dejó vacío si es modo prueba
if(typeof module!=='undefined')module.exports={Embudo};
