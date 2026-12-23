// Capa de datos. Toda la app lee y escribe con af({action, …}) y las mismas acciones
// que tenía el Apps Script (get, add, update, delete, budgets, setbudget, fijos, setfijo,
// delfijo, invs, setinv, delinv) más perfil, setperfil y renamecat.
//
// Todo se guarda primero en este celular (localStorage, prefijo findb_): la app anda sin internet
// y nunca espera a la red. Con proyecto de Supabase (config.js), cada cambio queda además en una
// cola (findb_cola) que se sube a la base cuando hay sesión e internet, y lo que cambió desde otro
// celular se baja (sincronizar). Sin proyecto (MODO PRUEBA) no hay cola ni red.
//
// Reglas (las mismas en supabase/migrations/20261220000000_datos.sql):
//  · Cada fila sube con `modificado` (cuándo se cambió acá). La base no pisa una versión más nueva.
//  · Borrar sube la fila con borrado=true, así el otro celular también la borra.
//  · Al bajar, una fila con un cambio todavía sin subir desde este celular no se toca.
//  · La primera vez que este celular sincroniza, sube todo lo que tiene y baja todo lo de la cuenta.
//    Si hay datos en los dos lados se juntan; si es la misma fila, queda la de este celular.
//  · Sin el plan activo la base no acepta filas nuevas (sí cambios y borrados): quedan en la cola
//    y suben solas cuando el plan se activa.
// La app guarda además su propia caché (prefijo fin_), igual que con el Sheet.
const DB=(function(){
  const PRE='findb_';
  let store=typeof localStorage!=='undefined'?localStorage:null;
  let cuenta=null,reloj=()=>Date.now(),espera=1500,reintento=15000;
  const C=()=>cuenta||(typeof Cuenta!=='undefined'?Cuenta:null);
  const get=(k,d)=>{try{const v=store.getItem(PRE+k);return v?JSON.parse(v):d}catch(e){return d}};
  const set=(k,v)=>{store.setItem(PRE+k,JSON.stringify(v))};
  const mk=(m,y)=>'m_'+(+y)+'_'+(+m);
  const ok=o=>Object.assign({status:'ok'},o||{});
  const sid=v=>String(v==null?'':v);
  // cuotas: {grupo, n, de, total} en las compras en cuotas con crédito (cada cuota es un movimiento).
  const MOV=['id','fecha','tipo','categoria','motivo','monto','moneda','metodo','nota','cuotas'];
  const pickMov=p=>{const m={};MOV.forEach(k=>{if(p[k]!==undefined)m[k]=p[k]});m.monto=parseFloat(m.monto)||0;return m};
  const upsert=(arr,x,key)=>{const i=arr.findIndex(a=>sid(a[key||'id'])===sid(x[key||'id']));if(i>=0)arr[i]=x;else arr.push(x);return arr};
  const monthKeys=()=>{const out=[];for(let i=0;i<store.length;i++){const k=store.key(i);if(k&&k.indexOf(PRE+'m_')===0)out.push(k.slice(PRE.length))}return out};
  const mesDe=fecha=>{const x=/^(\d{4})-(\d{1,2})/.exec(String(fecha||''));return x?mk(+x[2],+x[1]):null};

  // ── Cómo es cada fila en la base ──
  const filaMov=m=>({id:sid(m.id),fecha:String(m.fecha||''),tipo:m.tipo||'EGRESO',categoria:m.categoria||'',motivo:String(m.motivo||'').slice(0,2000),
    monto:parseFloat(m.monto)||0,moneda:m.moneda||'UYU',metodo:m.metodo||'',nota:String(m.nota||'').slice(0,5000),cuotas:m.cuotas||null});
  const movDe=f=>{const m={id:f.id,fecha:String(f.fecha||'').slice(0,10),tipo:f.tipo,categoria:f.categoria,motivo:f.motivo,monto:Number(f.monto)||0,moneda:f.moneda,metodo:f.metodo,nota:f.nota};if(f.cuotas)m.cuotas=f.cuotas;return m};
  const idPres=b=>b.categoria+'|'+b.desde;
  const filaPres=b=>({id:idPres(b),categoria:b.categoria,desde:b.desde,monto:parseFloat(b.monto)||0,fijo:!!b.fijo});
  const presDe=f=>({categoria:f.categoria,monto:Number(f.monto)||0,desde:f.desde,fijo:!!f.fijo});
  const filaFijo=f=>({id:sid(f.id),nombre:String(f.nombre||'').slice(0,200),categoria:f.categoria||'',monto:parseFloat(f.monto)||0,dia:parseInt(f.dia,10)||null,clave:f.clave||'',metodo:f.metodo||''});
  const fijoDe=f=>({id:f.id,nombre:f.nombre,categoria:f.categoria,monto:Number(f.monto)||0,dia:f.dia==null?null:+f.dia,clave:f.clave,metodo:f.metodo});
  const filaInv=iv=>({id:sid(iv.id),datos:iv});
  const invDe=f=>Object.assign({},f.datos,{id:f.datos&&f.datos.id!=null?f.datos.id:f.id});
  const filaPerfil=p=>({id:'perfil',datos:p||{}});
  // El perfil va primero: es lo único que se acepta sin el plan activo.
  const TABLAS=['perfiles','movimientos','presupuestos','fijos','inversiones'];
  const LISTAS={presupuestos:{clave:'budgets',fila:filaPres,de:presDe,id:idPres},
    fijos:{clave:'fijos',fila:filaFijo,de:fijoDe,id:f=>sid(f.id)},
    inversiones:{clave:'invs',fila:filaInv,de:invDe,id:iv=>sid(iv.id)}};

  // ── Cola de cambios para subir ──
  // Cuándo se cambió. Nunca antes de lo último que bajó de la cuenta: con el reloj del celular atrasado, la base lo tomaría
  // por un cambio viejo y lo ignoraría. (Con el reloj adelantado, la base lo baja a su propia hora.)
  function sello(antes){
    const cur=(get('sync',null)||{}).cur||{},visto=Math.max(0,...Object.keys(cur).map(t=>Date.parse(cur[t])||0));
    return Math.max(reloj(),visto+1,antes?antes.fila.modificado+1:0);
  }
  const sincroniza=()=>{const c=C();return !!(c&&c.modo()==='real')};
  function encolar(t,fila,borrado){
    if(!sincroniza())return;
    const cola=get('cola',{}),k=t+'|'+fila.id;
    cola[k]={t,fila:Object.assign({},fila,{borrado:!!borrado,modificado:sello(cola[k])})};
    set('cola',cola);programar();
  }
  // Primera vez de este celular con la cuenta: todo lo que hay acá va a la cola.
  function encolarTodo(){
    const cola=get('cola',{}),ahora=reloj();
    const pon=(t,f)=>{const k=t+'|'+f.id;if(!cola[k])cola[k]={t,fila:Object.assign({},f,{borrado:false,modificado:ahora})}};
    const p=get('perfil',null);if(p)pon('perfiles',filaPerfil(p));
    monthKeys().forEach(k=>get(k,[]).forEach(m=>{if(m&&m.id!=null)pon('movimientos',filaMov(m))}));
    get('budgets',[]).forEach(b=>pon('presupuestos',filaPres(b)));
    get('fijos',[]).forEach(f=>{if(f&&f.id!=null)pon('fijos',filaFijo(f))});
    get('invs',[]).forEach(iv=>{if(iv&&iv.id!=null)pon('inversiones',filaInv(iv))});
    set('cola',cola);
  }
  function buscarMov(id){
    for(const k of monthKeys()){const x=get(k,[]).find(m=>sid(m.id)===sid(id));if(x)return{k,x}}
    return null;
  }

  const A={
    get:p=>ok({data:get(mk(p.month,p.year),[])}),
    add:p=>{const k=mk(p.month,p.year),m=pickMov(p);set(k,upsert(get(k,[]),m));encolar('movimientos',filaMov(m));return ok()},
    update:p=>{
      const om=p.origMonth||p.month,oy=p.origYear||p.year;
      const ko=mk(om,oy);set(ko,get(ko,[]).filter(x=>sid(x.id)!==sid(p.id)));
      const k=mk(p.month,p.year),m=pickMov(p);set(k,upsert(get(k,[]),m));encolar('movimientos',filaMov(m));return ok();
    },
    delete:p=>{
      let k=mk(p.month,p.year),x=get(k,[]).find(m=>sid(m.id)===sid(p.id));
      if(!x){const b=buscarMov(p.id);if(b){k=b.k;x=b.x}}
      if(x){set(k,get(k,[]).filter(m=>sid(m.id)!==sid(p.id)));encolar('movimientos',filaMov(x),true)}
      return ok();
    },

    // Presupuestos con historial: una fila por categoría y mes desde el que rige.
    budgets:()=>ok({budgets:get('budgets',[])}),
    setbudget:p=>{
      const b=get('budgets',[]),monto=parseFloat(p.monto)||0;
      const i=b.findIndex(x=>x.categoria===p.categoria&&x.desde===p.desde);
      const prev=b.filter(x=>x.categoria===p.categoria&&x.desde<=p.desde).sort((a,c)=>a.desde<c.desde?1:-1)[0];
      const fijo=i>=0?!!b[i].fijo:(p.fijo!==undefined?!!p.fijo:!!(prev&&prev.fijo));
      if(monto>0){const row={categoria:p.categoria,monto,desde:p.desde,fijo};if(i>=0)b[i]=row;else b.push(row);encolar('presupuestos',filaPres(row))}
      // Quitar un tope que viene de un mes anterior: queda anotado en 0 desde este mes, y los meses de antes no cambian.
      else if(b.some(x=>x.categoria===p.categoria&&x.desde<p.desde&&x.monto>0)){const row={categoria:p.categoria,monto:0,desde:p.desde,fijo};if(i>=0)b[i]=row;else b.push(row);encolar('presupuestos',filaPres(row))}
      else if(i>=0){encolar('presupuestos',filaPres(b[i]),true);b.splice(i,1)}
      set('budgets',b);return ok();
    },

    fijos:()=>ok({fijos:get('fijos',[])}),
    setfijo:p=>{
      const f={id:p.id,nombre:p.nombre,categoria:p.categoria,monto:parseFloat(p.monto)||0,dia:parseInt(p.dia,10)||null,clave:p.clave||'',metodo:p.metodo||''};
      set('fijos',upsert(get('fijos',[]),f));encolar('fijos',filaFijo(f));return ok();
    },
    delfijo:p=>{
      const a=get('fijos',[]),x=a.find(f=>sid(f.id)===sid(p.id));
      set('fijos',a.filter(f=>sid(f.id)!==sid(p.id)));if(x)encolar('fijos',filaFijo(x),true);return ok();
    },

    invs:()=>ok({invs:get('invs',[])}),
    setinv:p=>{if(!p.inv||!p.inv.id)return{status:'error',message:'Falta la posición'};set('invs',upsert(get('invs',[]),p.inv));encolar('inversiones',filaInv(p.inv));return ok()},
    delinv:p=>{
      const a=get('invs',[]),x=a.find(iv=>sid(iv.id)===sid(p.id));
      set('invs',a.filter(iv=>sid(iv.id)!==sid(p.id)));if(x)encolar('inversiones',filaInv(x),true);return ok();
    },

    perfil:()=>ok({perfil:get('perfil',null)}),
    setperfil:p=>{set('perfil',p.perfil);encolar('perfiles',filaPerfil(p.perfil));return ok()},

    // Renombrar una categoría la cambia en todos lados: movimientos de todos los meses,
    // presupuestos y gastos fijos. Así nada queda huérfano con el nombre viejo.
    // tipo (EGRESO / INGRESO) evita tocar una categoría del otro lado que se llame igual.
    renamecat:p=>{
      const from=p.from,to=p.to,tipo=p.tipo||'EGRESO';let n=0;
      if(!from||!to||from===to)return ok({n});
      monthKeys().forEach(k=>{const a=get(k,[]);let ch=false;a.forEach(m=>{if(m.categoria===from&&m.tipo===tipo){m.categoria=to;ch=true;n++;encolar('movimientos',filaMov(m))}});if(ch)set(k,a)});
      if(tipo==='EGRESO'){
        set('budgets',get('budgets',[]).map(b=>{
          if(b.categoria!==from)return b;
          const nb=Object.assign({},b,{categoria:to});
          encolar('presupuestos',filaPres(b),true);encolar('presupuestos',filaPres(nb));return nb;
        }));
        set('fijos',get('fijos',[]).map(f=>{
          if(f.categoria!==from)return f;
          const nf=Object.assign({},f,{categoria:to});encolar('fijos',filaFijo(nf));return nf;
        }));
      }
      return ok({n});
    },

    // Borra todo lo de este dispositivo (Ajustes → Empezar de cero). Lo de la cuenta lo borra borrarCuenta().
    reset:()=>{const ks=[];for(let i=0;i<store.length;i++){const k=store.key(i);if(k&&k.indexOf(PRE)===0)ks.push(k)}ks.forEach(k=>store.removeItem(k));return ok()},
  };

  async function af(p){
    const f=A[p&&p.action];
    if(!f)return{status:'error',message:'Acción desconocida: '+(p&&p.action)};
    try{return f(p)}catch(e){return{status:'error',message:String(e&&e.message||e)}}
  }

  // ── Sincronizar con Supabase ──
  const LOTE=200,PAG=1000;
  const falla=r=>({ok:false,motivo:!r.status?'red':r.status===401?'sesion':r.status===403?'sin_plan':'servidor',status:r.status||0});
  // Sólo 400, 409 y 422 son "esta fila tiene datos que la base no acepta". Todo lo demás (sin red, sesión,
  // una tabla que todavía no existe, el servidor caído…) se reintenta más tarde sin tocar la cola.
  const malDato=r=>r.status===400||r.status===409||r.status===422;
  function mandar(t,filas,uid){
    return C().api('/rest/v1/'+t+'?on_conflict=user_id,id',{metodo:'POST',
      cuerpo:filas.map(f=>Object.assign({},f,{user_id:uid})),
      headers:{Prefer:'resolution=merge-duplicates,return=minimal'}});
  }
  // Saca de la cola lo que ya subió, salvo que mientras tanto haya cambiado otra vez.
  function sacar(ops){const cola=get('cola',{});ops.forEach(o=>{const x=cola[o.k];if(x&&x.fila.modificado===o.mod)delete cola[o.k]});set('cola',cola)}
  // Una fila que la base rechaza por sus datos se aparta, para que no trabe al resto.
  function apartar(o,status){
    const cola=get('cola',{}),mala=get('cola_mala',{});
    if(cola[o.k]&&cola[o.k].fila.modificado===o.mod){mala[o.k]=Object.assign({},cola[o.k],{status});delete cola[o.k]}
    set('cola',cola);set('cola_mala',mala);
  }
  // De a lotes. Si un lote no entra, se prueba fila por fila: una fila nueva sin el plan activo (403)
  // queda en la cola para más adelante y no frena al resto; una con datos que la base no acepta se aparta.
  // Sin plan y con muchas filas (un celular con la app de antes) no se prueba de a una: espera al plan.
  const DE_A_UNA=20;
  async function subir(uid){
    let sinPlan=false;
    for(const t of TABLAS){
      const cola=get('cola',{});
      const ops=Object.keys(cola).filter(k=>cola[k].t===t).map(k=>({k,mod:cola[k].fila.modificado,fila:cola[k].fila}));
      for(let i=0;i<ops.length;i+=LOTE){
        const lote=ops.slice(i,i+LOTE);
        const r=await mandar(t,lote.map(o=>o.fila),uid);
        if(r.ok){sacar(lote);continue}
        if(r.status===403&&ops.length>DE_A_UNA){sinPlan=true;break}
        if(r.status!==403&&!malDato(r))return falla(r);
        for(const o of lote){
          const r1=await mandar(t,[o.fila],uid);
          if(r1.ok){sacar([o]);continue}
          if(r1.status===403){sinPlan=true;continue}
          if(!malDato(r1))return falla(r1);
          apartar(o,r1.status);
        }
      }
    }
    return sinPlan?{ok:false,motivo:'sin_plan',status:403}:{ok:true};
  }
  // Las filas apartadas se vuelven a probar una vez cada vez que se abre la app (por si fue un error pasajero).
  let malaRevisada=false;
  function devolverApartadas(){
    if(malaRevisada)return;malaRevisada=true;
    const mala=get('cola_mala',{}),keys=Object.keys(mala);if(!keys.length)return;
    const cola=get('cola',{});
    keys.forEach(k=>{if(!cola[k]){const x=Object.assign({},mala[k]);delete x.status;cola[k]=x}});
    set('cola',cola);set('cola_mala',{});
  }
  // La base devuelve los campos en otro orden: se compara sin mirar el orden, o cada guardado propio parecería un cambio.
  const orden=(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((o,c)=>{o[c]=v[c];return o},{}):v;
  const igual=(a,b)=>JSON.stringify(a,orden)===JSON.stringify(b,orden);
  // Lo que bajó de la cuenta se guarda acá. Anota qué cambió para que la app lo muestre.
  function aplicar(t,filas,cb){
    if(!filas.length)return;
    if(t==='perfiles'){
      const f=filas[filas.length-1];
      // "Borrar todo" desde otro celular: acá también se saca, con el celular y la configuración.
      if(f.borrado){if(get('perfil',null)){store.removeItem(PRE+'perfil');cb.borrado=true;cb.hay=true}return}
      if(f.datos&&!igual(f.datos,get('perfil',null))){set('perfil',f.datos);cb.perfil=f.datos;cb.hay=true}
      return;
    }
    if(t==='movimientos'){
      const meses={},donde={},tocados=new Set();
      monthKeys().forEach(k=>{meses[k]=get(k,[]);meses[k].forEach(m=>{donde[sid(m.id)]=k})});
      filas.forEach(f=>{
        const id=sid(f.id),k0=donde[id],nuevo=f.borrado?null:movDe(f),k1=nuevo?mesDe(nuevo.fecha):null;
        if(nuevo&&!k1)return;  // una fecha que no se entiende no se guarda
        if(k0){
          const viejo=meses[k0].find(m=>sid(m.id)===id);
          if(nuevo&&k0===k1&&JSON.stringify(filaMov(viejo))===JSON.stringify(filaMov(nuevo)))return;  // ya estaba igual
          meses[k0]=meses[k0].filter(m=>sid(m.id)!==id);tocados.add(k0);delete donde[id];
        }
        if(nuevo){(meses[k1]=meses[k1]||[]).push(nuevo);donde[id]=k1;tocados.add(k1)}
      });
      tocados.forEach(k=>{set(k,meses[k]);const[,y,m]=k.split('_');cb.meses.push({m:+m,y:+y})});
      if(tocados.size)cb.hay=true;
      return;
    }
    const L=LISTAS[t];if(!L)return;
    const arr=get(L.clave,[]);let ch=false;
    filas.forEach(f=>{
      const i=arr.findIndex(x=>L.id(x)===sid(f.id));
      if(f.borrado){if(i>=0){arr.splice(i,1);ch=true}return}
      const nuevo=L.de(f);
      if(i>=0&&igual(L.fila(arr[i]),L.fila(nuevo)))return;
      if(i>=0)arr[i]=nuevo;else arr.push(nuevo);
      ch=true;
    });
    if(ch){set(L.clave,arr);cb[L.clave]=true;cb.hay=true}
  }
  // Baja lo que cambió desde la última vez (con 10 s de margen: bajar algo dos veces no hace daño).
  async function bajar(meta){
    const cb={hay:false,borrado:false,meses:[],perfil:null,budgets:false,fijos:false,invs:false};
    for(const t of TABLAS){
      const guardado=meta.cur[t];
      let desde=guardado?new Date(Date.parse(guardado)-10000).toISOString():'1970-01-01T00:00:00Z',ultimo=guardado||null;
      for(;;){
        const r=await C().api('/rest/v1/'+t+'?select=*&actualizado=gte.'+encodeURIComponent(desde)+'&order=actualizado.asc,id.asc&limit='+PAG,{metodo:'GET'});
        if(!r.ok)return falla(r);
        const filas=Array.isArray(r.data)?r.data:[],cola=get('cola',{});
        aplicar(t,filas.filter(f=>!cola[t+'|'+f.id]),cb);
        if(!filas.length)break;
        const u=filas[filas.length-1].actualizado;ultimo=u;
        if(filas.length<PAG||u===desde)break;
        desde=u;
      }
      meta.cur[t]=ultimo;set('sync',meta);
    }
    return{ok:true,cambios:cb};
  }
  // Entró otra cuenta en este celular: ni se le suben ni ve los datos de la anterior.
  function deCuenta(uid){
    const meta=get('sync',null);if(!meta||meta.uid===uid)return;
    const ks=[];for(let i=0;i<store.length;i++){const k=store.key(i);if(k&&k.indexOf(PRE)===0)ks.push(k)}
    ks.forEach(k=>store.removeItem(k));
    set('sync',{uid,cur:{},subido:true});
  }
  async function vuelta(){
    const s=await C().sesionValida();
    if(!s||s.modo!=='real')return{ok:false,motivo:'sesion'};
    deCuenta(s.user.id);
    const meta=get('sync',null)||{uid:s.user.id,cur:{},subido:false};
    if(!meta.subido){encolarTodo();meta.subido=true}
    set('sync',meta);
    devolverApartadas();
    const up=await subir(s.user.id);
    const down=await bajar(meta);
    if(!down.ok)return down;
    if(down.cambios.hay)oyentes.forEach(fn=>{try{fn(down.cambios)}catch(e){}});
    return up.ok?{ok:true,cambios:down.cambios}:Object.assign({},up,{cambios:down.cambios});
  }
  let corriendo=null,otraVez=false,tic=null,fallas=0;
  const oyentes=[],alFinal=[];
  // Una sola a la vez. Si se pide otra mientras corre, se repite al terminar (para subir lo nuevo).
  function sincronizar(){
    if(!sincroniza())return Promise.resolve({ok:false,motivo:'prueba'});
    if(corriendo){otraVez=true;return corriendo}
    corriendo=(async()=>{
      let r;
      try{do{otraVez=false;r=await vuelta()}while(otraVez&&r.ok)}
      catch(e){r={ok:false,motivo:'error',msg:String(e&&e.message||e)}}
      finally{corriendo=null}
      const m=get('sync',null);
      if(m){if(r.ok)m.ultimo=reloj();m.problema=r.ok?'':r.motivo;set('sync',m)}
      if(r.ok)fallas=0;
      alFinal.forEach(fn=>{try{fn(r)}catch(e){}});
      return r;
    })();
    return corriendo;
  }
  function programar(ms){
    if(espera<0||typeof setTimeout==='undefined')return;
    clearTimeout(tic);tic=setTimeout(async()=>{
      const r=await sincronizar();
      // Se venció el plan con la app abierta: se vuelve a leer, así aparece el aviso y no sigue anotando algo que no se guarda.
      if(r.motivo==='sin_plan'&&typeof planReleer==='function'&&!planSoloLectura())planReleer();
      // Falló la conexión o el servidor: prueba de nuevo sola, cada vez más espaciado (15 s, 30 s… hasta 5 minutos).
      if((r.motivo==='red'||r.motivo==='servidor')&&estado().pendientes)programar(Math.min(reintento*2**fallas++,3e5));
    },ms||espera);
    if(tic&&tic.unref)tic.unref();
  }
  // Ajustes → Borrar todo: marca como borrado todo lo de la cuenta (así se borra también en el otro celular).
  async function borrarCuenta(){
    if(!sincroniza())return{ok:true};
    const r=await C().api('/rest/v1/rpc/borrar_mis_datos',{metodo:'POST',cuerpo:{}});
    return r.ok?{ok:true}:falla(r);
  }
  function estado(){
    const m=get('sync',null)||{};
    return{activo:sincroniza(),pendientes:Object.keys(get('cola',{})).length,apartados:Object.keys(get('cola_mala',{})).length,
      ultimo:m.ultimo||0,problema:m.problema||''};
  }

  return {
    af,
    // ¿Hay de dónde leer? Siempre: los datos están en este celular (y se sincronizan si hay cuenta).
    on:()=>true,
    get modo(){return sincroniza()?'supabase':'local'},
    sincronizar,borrarCuenta,estado,deCuenta,
    // Todos los meses que hay, cada uno con sus movimientos. Sale de acá y no de la caché de la app, que solo tiene los meses que se miraron.
    meses:()=>monthKeys().map(k=>{const p=k.split('_');return{y:+p[1],m:+p[2],movs:get(k,[])}}),
    alCambiar:fn=>{oyentes.push(fn)},
    alTerminar:fn=>{alFinal.push(fn)},  // después de cada vuelta, haya cambios o no
    _useStore:s=>{store=s},  // para los tests
    _deps:d=>{if(d.store)store=d.store;if(d.cuenta!==undefined)cuenta=d.cuenta;if(d.reloj)reloj=d.reloj;if(d.espera!==undefined)espera=d.espera;if(d.reintento)reintento=d.reintento;oyentes.length=alFinal.length=0;malaRevisada=false;},
  };
})();
const af=DB.af;
if(typeof module!=='undefined')module.exports={DB};
