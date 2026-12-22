// Cuenta: se crea y se entra con email y contraseña (Supabase Auth). No hace falta ningún email para entrar.
//
// Crear la cuenta: POST /auth/v1/signup  {email, password, data}       → devuelve la sesión
//                  (con "Confirm email" apagado en Supabase: no se manda email de confirmación)
// Entrar:          POST /auth/v1/token?grant_type=password {email, password} → devuelve la sesión
// Me la olvidé:    POST /auth/v1/recover?redirect_to=… {email}           → manda un link por email
//                  El link vuelve a la app con la sesión en la dirección (#access_token=…&type=recovery)
// Contraseña nueva: PUT /auth/v1/user {password}  (con la sesión del link)
// Renovar sesión:  POST /auth/v1/token?grant_type=refresh_token {refresh_token}  (el acceso dura 1 hora)
// Salir:           POST /auth/v1/logout  (con el token)
//
// Sin proyecto configurado (config.js vacío) es MODO PRUEBA: no hay red y la contraseña no se revisa (al
// crear la cuenta igual se pide de 8 o más, como en la real). Con proyecto configurado ese camino no existe:
// una sesión de prueba guardada no sirve.
const Cuenta=(function(){
  const CLAVE='fin_sesion';
  const LEJOS=8.64e15;  // "no vence" (fecha máxima de JS), para la sesión de prueba
  const MIN_CLAVE=8,MAX_CLAVE=72;  // 72: el máximo que acepta Supabase
  let cfg={url:'',anon:''};
  let store=typeof localStorage!=='undefined'?localStorage:null;
  let red=typeof fetch!=='undefined'?(...a)=>fetch(...a):null;
  let reloj=()=>Date.now();
  let espera=8000;  // sin respuesta en 8 s se toma como sin conexión (la app no se queda en blanco)

  function configurar(c){cfg={url:String(c&&c.url||'').trim().replace(/\/+$/,''),anon:String(c&&c.anon||'').trim()};}
  function modo(){return cfg.url&&cfg.anon?'real':'prueba'}

  // ── Puras ──
  const emailNorm=e=>String(e||'').trim().toLowerCase();
  const claveOk=v=>{const n=String(v||'').length;return n>=MIN_CLAVE&&n<=MAX_CLAVE};
  // Qué le falta a la contraseña, dicho en una frase ('' si está bien).
  const claveFalta=v=>{const n=String(v||'').length;return !n?'Elegí una contraseña.':n<MIN_CLAVE?'Usá al menos '+MIN_CLAVE+' caracteres (te faltan '+(MIN_CLAVE-n)+').':n>MAX_CLAVE?'Usá como mucho '+MAX_CLAVE+' caracteres.':''};
  function sesionDe(r,ahora){
    if(!r||!r.access_token||!r.refresh_token||!r.user||!r.user.id)return null;
    return{modo:'real',access:r.access_token,refresh:r.refresh_token,vence:ahora+(Number(r.expires_in)||3600)*1000,
      user:{id:r.user.id,email:emailNorm(r.user.email),meta:r.user.user_metadata||{}}};
  }
  const porVencer=(s,ahora)=>!s||s.vence-ahora<60000;
  // Error de Supabase → qué le decimos a la persona. Se mira el código del error, nunca el texto.
  function errorDe(status,j){
    const c=j&&(j.error_code||j.error)||'';
    if(!status)return{tipo:'red',msg:'No hay conexión. Revisá internet y probá de nuevo.'};
    if(c==='invalid_credentials'||c==='invalid_grant')return{tipo:'clave',msg:'El email o la contraseña no coinciden.'};
    if(c==='user_already_exists'||c==='email_exists')return{tipo:'ya_existe',msg:'Ya hay una cuenta con ese email.'};
    if(c==='weak_password')return{tipo:'clave',msg:'Esa contraseña es muy fácil de adivinar. Probá con otra más larga.'};
    if(c==='same_password')return{tipo:'clave',msg:'Elegí una contraseña distinta a la que tenías.'};
    if(c==='over_email_send_rate_limit'||c==='over_request_rate_limit'||status===429)return{tipo:'espera',msg:'Probaste varias veces seguidas. Esperá un minuto y probá de nuevo.'};
    if(c==='email_address_invalid'||c==='validation_failed')return{tipo:'email',msg:'Revisá el email: tiene que ser como nombre@gmail.com'};
    if(c==='email_address_not_authorized')return{tipo:'otro',msg:'Todavía no podemos mandar emails a esa dirección. Escribinos y te ayudamos.'};
    if(c==='signup_disabled')return{tipo:'otro',msg:'Por ahora no estamos sumando cuentas nuevas.'};
    if(c==='email_not_confirmed')return{tipo:'otro',msg:'Tu cuenta todavía no está confirmada. Escribinos y te ayudamos.'};
    if(c==='session_not_found'||c==='bad_jwt'||c==='reauthentication_needed'||status===401)return{tipo:'sesion',msg:'Tenés que volver a entrar.'};
    return{tipo:'otro',msg:'Algo falló de nuestro lado. Probá de nuevo en un rato.'};
  }
  // Lo que trae el token por dentro (id, email, datos de la cuenta). Sólo se lee: no se valida acá.
  function delToken(t){
    try{
      let b=String(t).split('.')[1].replace(/-/g,'+').replace(/_/g,'/');while(b.length%4)b+='=';
      const bin=typeof atob==='function'?atob(b):Buffer.from(b,'base64').toString('binary');
      return JSON.parse(decodeURIComponent(bin.split('').map(c=>'%'+('00'+c.charCodeAt(0).toString(16)).slice(-2)).join('')));
    }catch(e){return null}
  }

  // ── Sesión guardada ──
  function leer(){try{return JSON.parse(store.getItem(CLAVE)||'null')}catch(e){return null}}
  function guardar(s){try{store.setItem(CLAVE,JSON.stringify(s))}catch(e){}}
  function borrar(){try{store.removeItem(CLAVE)}catch(e){}}
  // La sesión sirve sólo si es del mismo modo: una de prueba no entra cuando hay proyecto.
  function sesion(){const s=leer();return s&&s.modo===modo()&&s.user&&s.user.id?s:null}

  const llamar=(ruta,cuerpo,token)=>llamarRuta('/auth/v1'+ruta,'POST',cuerpo,token);
  async function llamarRuta(ruta,metodo,cuerpo,token,extra,ms){
    let r,t;
    try{
      const h=Object.assign({},extra||{},{apikey:cfg.anon});
      if(metodo!=='GET')h['Content-Type']='application/json';
      if(token)h.Authorization='Bearer '+token;
      const ac=typeof AbortController!=='undefined'?new AbortController():null;
      const corte=new Promise((_,mal)=>{t=setTimeout(()=>{if(ac)ac.abort();mal(new Error('sin respuesta'))},ms||espera)});
      const o={method:metodo,headers:h,signal:ac&&ac.signal};
      if(metodo!=='GET')o.body=JSON.stringify(cuerpo||{});
      r=await Promise.race([red(cfg.url+ruta,o),corte]);
    }catch(e){return{ok:false,status:0,error:errorDe(0,null)}}
    finally{clearTimeout(t)}
    let j=null;try{j=await r.json()}catch(e){}
    if(!r.ok)return{ok:false,status:r.status,data:j,error:errorDe(r.status,j)};
    return{ok:true,data:j};
  }
  function sesionPrueba(email){
    const s={modo:'prueba',access:'',refresh:'',vence:LEJOS,user:{id:'prueba:'+email,email,meta:{}}};
    guardar(s);return{ok:true,sesion:s};
  }
  function conSesion(r){
    if(!r.ok)return r;
    const s=sesionDe(r.data,reloj());
    // Creó la cuenta pero no devolvió sesión: en Supabase quedó prendido "Confirm email".
    if(!s)return{ok:false,error:r.data&&(r.data.id||r.data.user)?errorDe(400,{error_code:'email_not_confirmed'}):errorDe(500,null)};
    guardar(s);return{ok:true,sesion:s};
  }
  const sinClave=v=>({ok:false,error:{tipo:'clave',msg:claveFalta(v)}});

  // Crea la cuenta y entra. datos: lo que se guarda en la cuenta (nombre, celular, país, permiso de promos).
  async function registrar(email,clave,datos){
    email=emailNorm(email);
    if(!claveOk(clave))return sinClave(clave);
    if(modo()==='prueba')return sesionPrueba(email);
    return conSesion(await llamar('/signup',{email,password:String(clave),data:datos||{}}));
  }
  async function entrar(email,clave){
    email=emailNorm(email);
    if(!String(clave||''))return{ok:false,error:{tipo:'clave',msg:'Escribí tu contraseña.'}};
    if(modo()==='prueba')return sesionPrueba(email);
    return conSesion(await llamar('/token?grant_type=password',{email,password:String(clave)}));
  }
  // Manda el link para elegir una contraseña nueva. volverA: la dirección de la app (tiene que estar
  // permitida en Supabase → Authentication → URL Configuration).
  async function recuperar(email,volverA){
    email=emailNorm(email);
    if(modo()==='prueba')return{ok:true,prueba:true};
    return llamar('/recover'+(volverA?'?redirect_to='+encodeURIComponent(volverA):''),{email});
  }
  // Volvió desde el link del email: la sesión viene en la dirección. Devuelve null si no hay nada.
  // La sesión del link recién se guarda cuando cambia la contraseña: si no, quedaría adentro sin saber con qué entrar.
  let delLink=null;
  function leerLink(hash){
    if(modo()!=='real')return null;
    const q=new URLSearchParams(String(hash||'').replace(/^#/,''));
    if(q.get('error')||q.get('error_code'))return{ok:false,tipo:q.get('type')||'',error:{tipo:'link',msg:'Ese link ya venció o ya se usó. Pedí uno nuevo.'}};
    const access=q.get('access_token'),refresh=q.get('refresh_token');
    if(!access||!refresh)return null;
    if(q.get('type')!=='recovery')return null;  // la app sólo manda links para cambiar la contraseña: otro no puede abrir sesión
    const p=delToken(access);
    const s=p&&sesionDe({access_token:access,refresh_token:refresh,expires_in:q.get('expires_in'),
      user:{id:p.sub,email:p.email,user_metadata:p.user_metadata}},reloj());
    if(!s)return{ok:false,tipo:q.get('type')||'',error:{tipo:'link',msg:'Ese link no funcionó. Pedí uno nuevo.'}};
    delLink=s;return{ok:true,tipo:q.get('type')||'',sesion:s};
  }
  async function cambiarClave(clave){
    if(!claveOk(clave))return sinClave(clave);
    if(modo()==='prueba')return{ok:true};
    const s=delLink||await sesionValida();
    if(!s||s.modo!=='real')return{ok:false,error:errorDe(401,null)};
    const r=await llamarRuta('/auth/v1/user','PUT',{password:String(clave)},s.access);
    if(r.ok&&delLink){guardar(delLink);delLink=null;}
    return r;
  }
  // Cambia los datos guardados en la cuenta (celular, permiso de promos): si apaga las promos, tiene que quedar apagado en todos lados.
  async function guardarDatos(datos){
    const s=await sesionValida();
    if(!s||s.modo!=='real')return{ok:false};
    const r=await llamarRuta('/auth/v1/user','PUT',{data:datos},s.access),x=r.ok&&sesion();
    if(x&&x.user.id===s.user.id){x.user.meta=Object.assign({},x.user.meta,datos);guardar(x);}
    return r;
  }
  // Sesión al día: la renueva si está por vencer. Sin internet se mantiene (los datos están en el celular).
  // Sólo si Supabase dice que ya no vale se borra y hay que volver a entrar: un tropiezo (5xx, 429) no saca a nadie.
  // Una renovación a la vez: el código para renovar sirve una sola vez.
  let renovando=null;
  async function sesionValida(){
    const s=sesion();if(!s)return null;
    if(s.modo==='prueba'||!porVencer(s,reloj()))return s;
    if(!renovando)renovando=renovar(s).finally(()=>{renovando=null});
    return renovando;
  }
  async function renovar(s){
    const r=await llamar('/token?grant_type=refresh_token',{refresh_token:s.refresh});
    if(r.ok){const n=sesionDe(r.data,reloj());if(n){guardar(n);return n;}}
    if(r.ok||!r.status||r.status>=500||r.status===429)return s;
    borrar();return null;
  }
  // Pedido a la base o a una función del servidor, con la sesión al día. Sin sesión real: 401.
  // o.headers: encabezados de más (por ejemplo Prefer, para guardar filas que ya existen). o.espera: ms, si hace falta más que lo común.
  async function api(ruta,o){
    o=o||{};
    const s=await sesionValida();
    if(!s||s.modo!=='real')return{ok:false,status:401,error:{tipo:'sesion',msg:'Tenés que volver a entrar.'}};
    // No se pudo renovar por la conexión: con un token vencido la base diría "sin sesión" y lo sacaría de la cuenta.
    if(s.vence<=reloj())return{ok:false,status:0,error:errorDe(0,null)};
    const pedir=t=>llamarRuta(ruta,o.metodo||'POST',o.cuerpo,t,o.headers,o.espera),r=await pedir(s.access);
    if(r.ok||r.status!==401)return r;
    // El servidor no tomó la sesión aunque acá no figura vencida (el reloj del celular está mal, o la cerraron): se renueva una vez.
    let n=sesion();
    if(n&&n.access===s.access){if(!renovando)renovando=renovar(s).finally(()=>{renovando=null});n=await renovando;}
    if(!n)return r;
    // Sin internet para renovarla no se sabe si vale: no se lo saca de la cuenta.
    return n.access===s.access?{ok:false,status:0,error:errorDe(0,null)}:pedir(n.access);
  }
  async function salir(){
    const s=sesion();
    if(s&&s.modo==='real')await llamar('/logout?scope=local',{},s.access);  // sólo este celular: los otros siguen adentro. Si falla, igual se sale acá
    borrar();
  }

  return{configurar,modo,emailNorm,claveOk,claveFalta,MIN_CLAVE,sesionDe,porVencer,errorDe,
    sesion,sesionValida,registrar,entrar,recuperar,leerLink,cambiarClave,guardarDatos,salir,api,
    _deps:d=>{if(d.store)store=d.store;if(d.red)red=d.red;if(d.reloj)reloj=d.reloj;if(d.espera)espera=d.espera;}};  // para los tests
})();
if(typeof module!=='undefined')module.exports={Cuenta};
