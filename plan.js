// Plan (suscripción): leer en qué estado está, empezarlo con Mercado Pago y cancelarlo.
//
// La única prueba de pago es la fila de la tabla "suscripciones" en Supabase, que escribe el servidor
// cuando Mercado Pago avisa. La app solo la lee (cada persona ve la suya). Volver del checkout no prueba nada.
//
// En MODO PRUEBA (sin proyecto en config.js) el pago se simula en este celular y la pantalla lo dice.
// Con proyecto configurado ese camino no existe: una fila simulada guardada no cuenta.
const Plan=(function(){
  const CACHE='fin_plan_cache';    // última fila que se vio, por si se abre sin conexión
  const SIMULADO='fin_plan_prueba';  // pagos simulados del modo prueba (por cuenta)
  const DIA=864e5;
  const PAGO_MS=20000;  // el servidor habla con Mercado Pago: puede tardar más que lo común
  let store=typeof localStorage!=='undefined'?localStorage:null;
  let reloj=()=>Date.now();
  let precios={mensual:199,anual:1390,diasPrueba:7};

  function configurar(p){if(p)precios=Object.assign({},precios,p);}
  const getPrecios=()=>Object.assign({},precios);

  // ── Puras ──
  // Misma regla que el servidor (supabase/functions/_shared/mercadopago.ts → nivelDeAcceso).
  function nivelDe(fila,ahora){
    if(!fila)return'sin_suscripcion';
    // Activa: si un cobro no pasó, Mercado Pago lo reintenta y sigue "activa" sin fecha límite. Tiene 10 días.
    if(fila.estado==='authorized')return!fila.acceso_hasta||ahora-new Date(fila.acceso_hasta)<10*DIA?'completo':'solo_lectura';
    if(fila.acceso_hasta&&new Date(fila.acceso_hasta)>ahora)return'completo';
    if(fila.estado==='pending'&&!fila.acceso_hasta)return'sin_suscripcion';
    return'solo_lectura';
  }
  // Cuánto se ahorra con el anual frente a 12 meses del mensual (en %, redondeado para abajo).
  function ahorroAnual(p){const m=(p.mensual||0)*12;return m>0&&p.anual<m?Math.floor((1-p.anual/m)*100):0}
  const anualPorMes=p=>Math.round((p.anual||0)/12);
  // Línea de tiempo de la prueba: cuándo es el primer cobro.
  function fechasPrueba(hoy,dias){return{cobro:new Date(hoy+dias*DIA)}}
  const conPrueba=(fila,p)=>(p.diasPrueba||0)>0&&!(fila&&fila.prueba_usada);

  // Canceló y le quedan días (de prueba o pagos): si reactiva, el primer cobro es cuando terminan. null = se cobra hoy.
  // Días enteros desde ahora, para arriba: así los cuenta Mercado Pago, y nunca cobra antes de que terminen.
  // Misma regla que el servidor (supabase/functions/_shared/mercadopago.ts → primerCobro).
  function primerCobro(fila,ahora){
    if(!fila||!fila.acceso_hasta||fila.estado==='authorized')return null;
    const hoy=Number(ahora===undefined?reloj():ahora),falta=new Date(fila.acceso_hasta).getTime()-hoy;
    return falta>36e5?new Date(hoy+Math.ceil(falta/DIA)*DIA).toISOString():null;
  }
  // El anual es un solo pago y no se renueva: queda como cancelado, con acceso_hasta un año adelante. Se puede volver a pagar
  // en el último mes. Misma regla que el servidor (supabase/functions/_shared/mercadopago.ts → anioVigente).
  const RENOVAR=30;
  const anioVigente=(fila,ahora)=>!!(fila&&fila.pago_unico)&&new Date(fila.acceso_hasta||0).getTime()-Number(ahora===undefined?reloj():ahora)>RENOVAR*DIA;
  // Tiene un plan andando: la suscripción mensual, o el año pago.
  const activo=(fila,ahora)=>!!fila&&(fila.estado==='authorized'||anioVigente(fila,ahora));
  // Canceló y le queda una semana o menos (o un mes del anual): hasta cuándo tiene todo, para avisarle arriba. null = no se avisa.
  function terminaPronto(fila,ahora){
    if(!fila||!fila.acceso_hasta||fila.estado==='authorized')return null;
    const falta=new Date(fila.acceso_hasta).getTime()-(ahora===undefined?reloj():ahora);
    return falta>0&&falta<=(fila.pago_unico?RENOVAR:7)*DIA?fila.acceso_hasta:null;
  }
  const mismaFecha=(a,b)=>!a||!b?!a&&!b:new Date(a).toDateString()===new Date(b).toDateString();  // el día que se le mostró

  // ── Guardado local ──
  const leerJSON=k=>{try{return JSON.parse(store.getItem(k)||'null')}catch(e){return null}};
  const guardarJSON=(k,v)=>{try{store.setItem(k,JSON.stringify(v))}catch(e){}};
  const uid=()=>{const s=Cuenta.sesion();return s&&s.user.id};
  function filaSimulada(){if(Cuenta.modo()!=='prueba')return null;const t=leerJSON(SIMULADO)||{};return t[uid()]||null}
  function guardarSimulada(f){const t=leerJSON(SIMULADO)||{};t[uid()]=f;guardarJSON(SIMULADO,t);}

  // Lee la fila. {ok, fila} o {ok:false, red:true} sin conexión.
  async function leer(){
    const id=uid();if(!id)return{ok:false,sesion:true};
    let fila;
    if(Cuenta.modo()==='prueba')fila=filaSimulada();
    else{
      const r=await Cuenta.api('/rest/v1/suscripciones?select=estado,plan,monto,moneda,proximo_cobro,acceso_hasta,prueba_usada,pago_unico&user_id=eq.'+encodeURIComponent(id),{metodo:'GET'});
      if(!r.ok)return r.status===0?{ok:false,red:true}:r.status===401?{ok:false,sesion:true}:{ok:false,error:true};
      fila=Array.isArray(r.data)&&r.data[0]||null;
    }
    guardarJSON(CACHE,{uid:id,modo:Cuenta.modo(),fila,ts:reloj()});
    return{ok:true,fila};
  }
  // Estado para decidir qué se muestra: {nivel, fila}. Si no se pudo leer (sin conexión o la base falló),
  // usa la última fila vista de esta misma cuenta. Sin nada guardado: {nivel:null, sinRed|error}.
  async function estado(){
    const r=await leer();
    if(r.ok)return{nivel:nivelDe(r.fila,new Date(reloj())),fila:r.fila};
    if(r.sesion)return{nivel:null,sesion:true};
    return memoria()||(r.red?{nivel:null,sinRed:true}:{nivel:null,error:true});
  }
  // Lo último que se supo del plan de esta cuenta, sin preguntarle a nadie. null: nada guardado.
  function memoria(){
    const c=leerJSON(CACHE);
    return c&&c.uid===uid()&&c.modo===Cuenta.modo()?{nivel:nivelDe(c.fila,new Date(reloj())),fila:c.fila,deMemoria:true}:null;
  }
  // Se fue a pagar a Mercado Pago: al volver se muestra "confirmando" en vez de los planes (no prueba el pago).
  const PEND='fin_pago_pend';
  // espera: eligió Abitab o Redpagos y todavía no fue a pagar. Mercado Pago le guarda el lugar hasta 30 días.
  function marcarPago(plan){guardarJSON(PEND,{uid:uid(),plan,ts:reloj()});}
  function marcarEspera(){const m=pagoPendiente();guardarJSON(PEND,Object.assign(m||{uid:uid(),plan:'anual',ts:reloj()},{espera:true}));}
  function pagoPendiente(){const m=leerJSON(PEND);return m&&m.uid===uid()&&reloj()-m.ts<(m.espera?35*DIA:36e5)?m:null}
  function olvidarPago(){try{store.removeItem(PEND)}catch(e){}}

  // Empezar el plan. Real: el servidor crea la suscripción (o el pago del año) y devuelve el link de Mercado Pago.
  // mostrado = {monto, dias, desde}: lo que vio la persona (desde = fecha del primer cobro si reactiva con días a favor).
  // Si el servidor dice otro precio, otros días de prueba u otra fecha, no se abre el pago y se devuelve lo real.
  // emailPago: el de su Mercado Pago, si no es el de la cuenta.
  async function empezar(plan,mostrado,emailPago){
    if(plan!=='mensual'&&plan!=='anual')return{ok:false,error:'plan'};
    if(Cuenta.modo()==='prueba'){
      const ant=filaSimulada(),desde=primerCobro(ant),prueba=conPrueba(ant,precios),hoy=reloj();
      if(plan==='anual'){  // se paga hoy y el año se suma a los días que ya tenía
        const antes=desde?ant.acceso_hasta:null;
        guardarSimulada({estado:'cancelled',plan,pago_unico:true,monto:precios.anual,moneda:'UYU',proximo_cobro:null,acceso_hasta:new Date((antes?new Date(antes).getTime():hoy)+365*DIA).toISOString(),prueba_usada:true,desde:hoy,cobrado:precios.anual,de_antes:antes});
        return{ok:true,simulado:true};
      }
      const hasta=desde||new Date(hoy+(prueba?precios.diasPrueba:30)*DIA).toISOString();
      guardarSimulada({estado:'authorized',plan,monto:precios[plan],moneda:'UYU',proximo_cobro:hasta,acceso_hasta:desde?ant.acceso_hasta:hasta,prueba_usada:true,desde:hoy,cobrado:desde||prueba?0:precios[plan],de_antes:desde?ant.acceso_hasta:null});
      return{ok:true,simulado:true};
    }
    const r=await Cuenta.api('/functions/v1/mp-crear-suscripcion',{cuerpo:emailPago?{plan,email_pago:emailPago}:{plan},espera:PAGO_MS});
    if(!r.ok){
      if(r.status===409)return{ok:false,yaActivo:true};
      if(r.status===401)return{ok:false,sesion:true};
      // Mercado Pago no acepta ese email: probar de nuevo con el mismo no sirve, se le pide el de su Mercado Pago.
      const motivo=r.status===422&&r.data&&r.data.motivo;
      if(motivo)return{ok:false,motivo,msg:motivo==='otro_pais'?'Mercado Pago tiene ese email en otro país. Poné el de tu Mercado Pago de Uruguay.'
        :'Estamos en etapa de prueba: solo puede pagar la cuenta compradora de prueba. Poné su email.'};
      return{ok:false,red:r.status===0,msg:r.status===0?'No hay conexión. Revisá internet y probá de nuevo.':r.status===429?'Esperá unos segundos y probá de nuevo.':'No pudimos abrir el pago. Probá de nuevo en un rato.'};
    }
    const d=r.data||{};
    if(!d.init_point)return{ok:false,msg:'No pudimos abrir el pago. Probá de nuevo en un rato.'};
    const monto=Number(d.monto),dias=Number(d.dias_prueba)||0,desde=d.primer_cobro||null;
    if(mostrado&&d.monto!=null&&(monto!==Number(mostrado.monto)||dias!==(Number(mostrado.dias)||0)||!mismaFecha(desde,mostrado.desde))){
      precios[plan]=monto;
      return{ok:false,cambio:true,monto,dias,desde};
    }
    return{ok:true,url:d.init_point};
  }
  // El servidor le pregunta a Mercado Pago cómo está el plan y corrige la fila, por si se perdió un aviso.
  // pago: 'esperar' si hay un pago hecho que todavía no se acreditó (Abitab, Redpagos).
  async function revisar(){
    if(Cuenta.modo()==='prueba')return{ok:true};
    const r=await Cuenta.api('/functions/v1/mp-crear-suscripcion',{cuerpo:{revisar:true},espera:PAGO_MS});
    return{ok:r.ok,pago:r.ok&&r.data&&r.data.pago||null};
  }
  // Figura activo pero la fecha de cobro (o lo que tenía pago) pasó hace más de un día y no llegó ningún aviso: hay que revisar.
  function atrasado(fila,ahora){
    const hoy=ahora===undefined?reloj():ahora;
    return !!fila&&fila.estado==='authorized'&&[fila.proximo_cobro,fila.acceso_hasta].some(t=>t&&hoy-new Date(t).getTime()>DIA);
  }
  async function cancelar(){
    if(Cuenta.modo()==='prueba'){
      const f=filaSimulada();if(!f)return{ok:true};
      f.estado='cancelled';guardarSimulada(f);return{ok:true,acceso_hasta:f.acceso_hasta};
    }
    const r=await Cuenta.api('/functions/v1/mp-cancelar-suscripcion',{cuerpo:{},espera:PAGO_MS});
    if(!r.ok)return{ok:false,sesion:r.status===401,msg:r.status===0?'No hay conexión. Revisá internet y probá de nuevo.':'No pudimos cancelar ahora. Probá de nuevo en un rato.'};
    return{ok:true,acceso_hasta:r.data&&r.data.acceso_hasta||null};
  }

  // Botón de arrepentimiento: 10 días corridos desde que activó el plan. consultar=true no cambia nada.
  // {ok, estado:'sin_plan'} · {estado:'en_plazo', hasta, a_devolver, sigue_hasta} · {estado:'fuera_de_plazo', hasta} · {estado:'pedido', numero, pedido, a_devolver, devuelto}
  async function arrepentirse(consultar){
    if(Cuenta.modo()==='prueba'){
      const f=filaSimulada();if(!f)return{ok:true,estado:'sin_plan'};
      if(f.arrep)return Object.assign({ok:true,estado:'pedido'},f.arrep);
      const d=new Date(f.desde||reloj()),hasta=new Date(d.getFullYear(),d.getMonth(),d.getDate()+11);
      if(reloj()>=hasta.getTime())return{ok:true,estado:'fuera_de_plazo',hasta:hasta.toISOString()};
      // Días que tenía de antes de reactivar: arrepentirse del plan nuevo no se los saca (mercadopago.ts → sigueHasta).
      const sigue=f.de_antes&&new Date(f.de_antes)>reloj()?f.de_antes:null;
      if(consultar)return{ok:true,estado:'en_plazo',hasta:hasta.toISOString(),a_devolver:f.cobrado||0,sigue_hasta:sigue};
      const ahora=new Date(reloj()).toISOString();
      f.arrep={numero:1001,pedido:ahora,a_devolver:f.cobrado||0,devuelto:null};
      Object.assign(f,{estado:'cancelled',pago_unico:false,acceso_hasta:sigue||ahora,proximo_cobro:null});guardarSimulada(f);
      return Object.assign({ok:true,estado:'pedido'},f.arrep);
    }
    const r=await Cuenta.api('/functions/v1/arrepentimiento',{cuerpo:consultar?{consultar:true}:{},espera:PAGO_MS});
    if(!r.ok||!r.data||!r.data.estado)return{ok:false,sesion:r.status===401,msg:r.status===0?'No hay conexión. Revisá internet y probá de nuevo.':'No pudimos hacerlo ahora. Probá de nuevo en un rato.'};
    return Object.assign({},r.data,{ok:true});
  }

  return{configurar,precios:getPrecios,nivelDe,ahorroAnual,anualPorMes,fechasPrueba,conPrueba,primerCobro,terminaPronto,anioVigente,activo,leer,estado,memoria,empezar,cancelar,arrepentirse,revisar,atrasado,
    marcarPago,marcarEspera,pagoPendiente,olvidarPago,
    _deps:d=>{if(d.store)store=d.store;if(d.reloj)reloj=d.reloj;}};  // para los tests
})();
if(typeof module!=='undefined')module.exports={Plan};
