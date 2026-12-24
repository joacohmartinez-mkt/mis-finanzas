// ── CONSTANTS ────────────────────────────────────────────────────
const MESES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
// Categorías, íconos y colores salen del perfil (ver aplicarPerfil). Los archivados
// no se ofrecen al cargar, pero sus movimientos viejos conservan ícono y color.
let CAT_E=[],CAT_I=[];
const ICO={},CAT_COL={};

// ── INVERSIONES ──────────────────────────────────────────────────
// buyPrice = precio por unidad. fee = comisión. totalCost = qty*buyPrice+fee.
const INV_NUM=['qty','buyPrice','fee','curPrice'];
function invCost(iv){return Math.round(((parseFloat(iv.qty)||0)*(parseFloat(iv.buyPrice)||0)+(parseFloat(iv.fee)||0))*100)/100}
function fmtInvDate(d){if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return'';const a=d.split('-');return a[2]+'/'+a[1]+'/'+a[0].slice(2)}
function loadInvs(){
  try{const a=JSON.parse(localStorage.getItem('fin_invs')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}
}

// ── STATE ────────────────────────────────────────────────────────
const S={
  tab:0,month:new Date().getMonth()+1,year:new Date().getFullYear(),
  movs:[],loading:false,tipo:'EGRESO',cat:'',met:'',
  fmod:'h',fcust:'',npStr:'',editId:null,editOM:null,editOY:null,pendDel:null,pendDelRec:null,
  period:localStorage.getItem('fin_period')||'mes',
  metf:localStorage.getItem('fin_metf')||'todos',
  hideBal:false,
  usdRate:0,  // lo pone aplicarPerfil(), según la moneda
  goal:{amt:0,cur:''},
  fijos:JSON.parse(localStorage.getItem('fin_fijos')||'[]'),
  _fijErr:false,_invErr:false,simAmt:'',simCat:'',
  budsheet:JSON.parse(localStorage.getItem('fin_budsheet')||'[]'),
  _budErr:false,
  rfNpStr:'',rfCat:'',rfMet:'',rfEditId:null,
  invs:loadInvs(),
  cots:(()=>{try{return JSON.parse(localStorage.getItem('fin_cots')||'{}')||{}}catch(e){return{}}})(),
  cotsTs:parseInt(localStorage.getItem('fin_cots_ts')||'0',10)||0,
  invRng:'todo',  // gráfico conjunto: '1m' | '3m' | 'todo'
};

// ── PERFIL ────────────────────────────────────────────────────────
// Lo personal (nombre, categorías, métodos, módulos, meta) vive en el perfil.
// El onboarding lo arma una sola vez; después se edita en Más. Nada está fijo en el código.
let P=null,CUR={code:'UYU',sym:'$U',loc:'es-UY'};
function leerPerfil(){try{return JSON.parse(localStorage.getItem('fin_perfil')||'null')}catch(e){return null}}
function guardarPerfil(){try{localStorage.setItem('fin_perfil',JSON.stringify(P))}catch(e){}af({action:'setperfil',perfil:P});}
function rateKey(){return 'fin_usd_'+CUR.code}
// Íconos, colores y la meta bajan de la base y van directo al HTML: acá quedan en un emoji, un color y un número de verdad.
function limpiarPerfil(p){
  const ic=(v,d)=>unIcono(String(v||'').replace(/[<>&"'`]/g,''))||d;
  [...(p.catsE||[]),...(p.catsI||[])].forEach(c=>{c.i=ic(c.i,'🏷️');if(!/^#[0-9a-f]{3,8}$/i.test(c.c||''))delete c.c;});
  (p.metodos||[]).forEach(m=>{m.i=ic(m.i,'💳')});
  if(p.goal)p.goal.amt=Number(p.goal.amt)||0;
  if(p.sinGasto)p.sinGasto=[].concat(p.sinGasto).filter(d=>/^\d{4}-\d\d-\d\d$/.test(d));
}
function aplicarPerfil(){
  limpiarPerfil(P);
  P.pais=PAIS.id;  // perfiles de cuando se podía elegir otro país
  CUR={code:PAIS.cur,sym:PAIS.sym,loc:PAIS.loc};
  S.usdRate=parseFloat(localStorage.getItem(rateKey()))||PAIS.usd;
  Object.keys(ICO).forEach(k=>delete ICO[k]);Object.keys(CAT_COL).forEach(k=>delete CAT_COL[k]);
  [...P.catsE,...P.catsI].forEach((c,i)=>{ICO[c.k]=c.i;CAT_COL[c.k]=c.c||CAT_PAL[i%CAT_PAL.length];});
  CAT_E=P.catsE.filter(c=>!c.arch);CAT_I=P.catsI.filter(c=>!c.arch);
  if(!P.goal)P.goal={amt:0,cur:CUR.code};
  if(P.goal.cur!=='USD')P.goal.cur=CUR.code;
  S.goal=P.goal;
  if(S.metf!=='todos'&&!P.metodos.some(m=>m.k===S.metf))S.metf='todos';
  const nom=P.nombre?'Chanchi · '+P.nombre:'Chanchi';
  const an=document.getElementById('app-name');if(an)an.textContent=P.nombre||'Chanchi';
  document.title=nom;
  document.querySelectorAll('.cur-sym').forEach(e=>e.textContent=CUR.sym);
  const una=P.metodos.length<2;
  ['fg-met','rf-fg-met','met-bar'].forEach(id=>{const el=document.getElementById(id);if(el)el.hidden=una;});
  if(una)S.metf='todos';
  syncMetF();
}
// Texto para un argumento JS dentro de un atributo onclick (nombres con comillas o barras).
function ja(s){return esc(String(s??'').replace(/\\/g,'\\\\').replace(/'/g,"\\'"))}
// Primer emoji (o primer carácter) de lo que se tipee en un campo de ícono.
function unIcono(v){const t=String(v||'').trim();if(!t)return'';try{if(window.Intl&&Intl.Segmenter)return[...new Intl.Segmenter().segment(t)][0].segment}catch(e){}return[...t].slice(0,2).join('')}
function nuevoColor(){const usados=new Set([...P.catsE,...P.catsI].map(c=>c.c));return CAT_PAL.find(c=>!usados.has(c))||CAT_PAL[(P.catsE.length+P.catsI.length)%CAT_PAL.length]}

// Lleva a Más con esa sección abierta (recs: gastos fijos, bud: topes).
function dejarAbierta(id){const o=JSON.parse(localStorage.getItem('fin_opens')||'{}');o[id]=true;try{localStorage.setItem('fin_opens',JSON.stringify(o))}catch(e){}}
function abrirMas(id){dejarAbierta(id);setTab(2);const el=document.getElementById('col-'+id);if(el)el.scrollIntoView({block:'start'});}
// ¿Cargó algo alguna vez? (en cualquier mes)
function hayMovs(){return Object.keys(localStorage).some(k=>{if(k.indexOf('fin_m_')!==0)return false;try{return (JSON.parse(localStorage.getItem(k))||[]).length>0}catch(e){return false}})}
// Con 3 gastos anotados el análisis ya dice algo: se avisa una vez en Principal, hasta que lo mira.
const UMBRAL_AN=3;
function gastosAnotados(){let n=0;Object.keys(localStorage).forEach(k=>{if(k.indexOf('fin_m_')===0)try{n+=(JSON.parse(localStorage.getItem(k))||[]).filter(m=>m.tipo==='EGRESO').length}catch(e){}});return n}
function verAnalisis(){
  try{
    if(gastosAnotados()<UMBRAL_AN)return false;
    if(typeof Embudo!=='undefined')Embudo.paso('gastos_3');
    return !localStorage.getItem('fin_vio_an');
  }catch(e){return false}
}
// Racha: los días con algo anotado, más los que marcó "No gasté" (van en su perfil, así están en todos sus celulares).
function rachaHoy(){
  const dias=new Set(P&&P.sinGasto||[]);
  Object.keys(localStorage).forEach(k=>{if(k.indexOf('fin_m_')===0)try{(JSON.parse(localStorage.getItem(k))||[]).forEach(m=>dias.add(m.fecha))}catch(e){}});
  return racha(dias,todayS());
}
function rachaHTML(){
  if(planSoloLectura())return'';
  const r=rachaHoy(),seg=r.n===1?'1 día seguido':r.n+' días seguidos';
  const t=!r.hoy?['¿Gastaste algo hoy?',r.n?'Llevás '+seg+'.':'Anotalo y arrancás tu racha.']:r.n===1?['Hoy ya está','Mañana seguís.']:[seg,'Así no se te escapa nada.'];
  const der=!r.hoy?'<button type="button" class="racha-btn" onclick="hoyNoGaste()">No gasté</button>'
    :`<span class="racha-sem" role="img" aria-label="Esta semana anotaste ${r.semana.filter(d=>d.on).length} de 7 días">${r.semana.map(d=>`<i class="${d.on?'on':d.fut?'fut':''}">${d.l}</i>`).join('')}</span>`;
  return `<div class="home-tip racha"><span class="home-tip-c" aria-hidden="true">${CHANCHI}</span><span><b>${t[0]}</b><span>${t[1]}</span></span>${der}</div>`;
}
function hoyNoGaste(){
  const h=todayS();P.sinGasto=[...new Set([...(P.sinGasto||[]),h])].slice(-60);
  guardarPerfil();renderContent();toast('¡Bien ahí! Un día sin gastar ✓');
}
// ── FORMAT ────────────────────────────────────────────────────────
function fU(n){const a=Math.round(Math.abs(n)),s=n<0&&a?'-':'';return s+CUR.sym+'\u202f'+a.toLocaleString(CUR.loc)}
function fUSD(n){return 'US$\u202f'+Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}
function p2(n){return String(n).padStart(2,'0')}
function todayS(){const d=new Date();return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())}
function yestS(){const d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())}
function getF(){return S.fmod==='h'?todayS():S.fmod==='a'?yestS():S.fcust||todayS()}
function mFrom(ds){const[y,m]=ds.split('-').map(Number);return{m,y}}
function shortM(m,y){return MESES[m-1].slice(0,3)+" '"+String(y).slice(2)}
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
function fmtDateHdr(ds){
  const[y,m,d]=ds.split('-').map(Number);const dt=new Date(y,m-1,d);
  const t=new Date(),ye=new Date();ye.setDate(ye.getDate()-1);
  const sd=(a,b)=>a.getDate()===b.getDate()&&a.getMonth()===b.getMonth()&&a.getFullYear()===b.getFullYear();
  return{day:d,wd:sd(dt,t)?'Hoy':sd(dt,ye)?'Ayer':dt.toLocaleDateString(CUR.loc,{weekday:'long'}),mo:dt.toLocaleDateString(CUR.loc,{month:'long',year:'numeric'})};
}

// ── CACHE ─────────────────────────────────────────────────────────
function ck(m,y){return`fin_m_${y||S.year}_${m||S.month}`}
function sc(d,m,y){try{localStorage.setItem(ck(m,y),JSON.stringify(d))}catch(e){}}
function lc(m,y){try{const d=localStorage.getItem(ck(m,y));return d?JSON.parse(d):null}catch(e){return null}}
function saveInvs(){try{localStorage.setItem('fin_invs',JSON.stringify(S.invs))}catch(e){}}
function saveFijos(){try{localStorage.setItem('fin_fijos',JSON.stringify(S.fijos))}catch(e){}}
function saveBudSheet(){try{localStorage.setItem('fin_budsheet',JSON.stringify(S.budsheet))}catch(e){}}
function curMonthFirst(){const d=new Date();return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-01'}
// Presupuesto vigente: por categoría, la fila con Vigente_desde <= 1° del mes más reciente
function vigenteFor(cat,first){
  let best=null;
  S.budsheet.forEach(b=>{if(b.categoria===cat&&b.desde<=first&&(!best||b.desde>best.desde))best=b;});
  return best&&best.monto>0?best:null;  // en 0: lo quitó desde ese mes
}
function vigenteBudgets(first){
  const map={};
  S.budsheet.forEach(b=>{if(b.desde<=first&&(!map[b.categoria]||b.desde>map[b.categoria].desde))map[b.categoria]=b;});
  Object.keys(map).forEach(k=>{if(!(map[k].monto>0))delete map[k];});
  return map;
}

// ── EXCHANGE RATE AUTO ─────────────────────────────────────────────
async function fetchRate(){
  const b=document.getElementById('rate-badge');
  if(b){b.style.display='';b.textContent='Dólar '+fmtRate(S.usdRate);}
  try{
    const r=await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json');
    const d=await r.json(),v=d.usd&&d.usd[CUR.code.toLowerCase()];
    if(v){
      S.usdRate=v>=100?Math.round(v):Math.round(v*100)/100;
      localStorage.setItem(rateKey(),S.usdRate);
      if(b){b.textContent='Dólar '+fmtRate(S.usdRate);b.className='rate-badge fresh';b.title='1 dólar = '+CUR.sym+' '+fmtRate(S.usdRate)+' (se actualiza solo)';}
    }
  }catch(e){}
}
// Un monto guardado, como se escribe acá (con coma): va en los campos para editar y montoDe() lo entiende igual.
function montoTxt(v){v=+v||0;return Number.isInteger(v)?v.toLocaleString('es-UY'):String(v).replace('.',',')}
// ── Campos que se acomodan solos mientras se escribe ──
// La persona escribe como quiere y el campo le da la forma (catalogo.js), con el cursor detrás del mismo número.
function campoVivo(el,fn){
  const fin=el.selectionStart===el.value.length,n=(el.value.slice(0,el.selectionStart).match(/[\d,]/g)||[]).length;
  const v=fn(el.value,el._antes===undefined?el.defaultValue:el._antes);
  if(v!==el.value){el.value=v;const c=fin?v.length:cursorEn(v,n);el.setSelectionRange(c,c);}
  return el._antes=v;
}
function campoMonto(el){return campoVivo(el,montoVivo)}
function campoTel(el){return campoVivo(el,telVivo)}
function fmtRate(v){return (+v||0).toLocaleString(CUR.loc,{maximumFractionDigits:2})}

// ── API ───────────────────────────────────────────────────────────
async function loadMovs(){
  S.loading=true;renderContent();
  const c=lc();if(c){S.movs=c;S.loading=false;renderContent();}
  if(DB.on()){const r=await af({action:'get',month:S.month,year:S.year});if(r&&r.status==='ok'){S.movs=r.data||[];sc(S.movs);}else if(r===null){toast(c?'Sin conexión · mostrando datos guardados':'Sin conexión con el servidor');}}
  S.loading=false;renderContent();
}
async function apiAdd(m){const f=mFrom(m.fecha);if(f.m===S.month&&f.y===S.year){S.movs.push(m);sc(S.movs);}else{const oc=lc(f.m,f.y);if(oc){oc.push(m);sc(oc,f.m,f.y);}}renderContent();if(!DB.on())return;const{m:mo,y}=mFrom(m.fecha);af({action:'add',...m,month:mo,year:y});}
async function apiUpd(m){
  const i=S.movs.findIndex(x=>x.id===m.id);if(i>=0){S.movs[i]=m;sc(S.movs);}
  // Lo pasó a otro mes: la copia de ese mes también cambia (si no está en este celular, se lee completa cuando se abra).
  else{const f=mFrom(m.fecha),oc=lc(f.m,f.y);if(oc)sc(oc.filter(x=>x.id!==m.id).concat([m]),f.m,f.y);}
  renderContent();if(!DB.on())return;const{m:mo,y}=mFrom(m.fecha);af({action:'update',...m,month:mo,year:y,origMonth:S.editOM,origYear:S.editOY});}
async function apiDel(id){S.movs=S.movs.filter(x=>x.id!==id);sc(S.movs);renderContent();if(!DB.on())return;af({action:'delete',id,month:S.editOM,year:S.editOY});}
async function apiBudgets(){
  if(!DB.on())return;
  const r=await af({action:'budgets'});
  
  if(r&&r.status==='ok'&&Array.isArray(r.budgets)){
    // Re-renderiza sólo si cambió algo: un render de más borra lo que se esté tipeando en el simulador
    const ch=S._budErr||JSON.stringify(r.budgets)!==JSON.stringify(S.budsheet);
    S.budsheet=r.budgets;S._budErr=false;saveBudSheet();
    if(ch&&S.tab!==1)renderContent();
  }else if(r&&r.status==='error'){
    S._budErr=true;
    if(S.tab===3)renderTab3();else if(S.tab===2)renderTabMas();
  }
}
async function apiSetBudget(cat,monto){
  const desde=curMonthFirst();
  const prev=vigenteFor(cat,desde);
  const i=S.budsheet.findIndex(b=>b.categoria===cat&&b.desde===desde);
  const fijo=i>=0?S.budsheet[i].fijo:(prev?prev.fijo:false);
  if(monto>0){
    if(i>=0)S.budsheet[i]={categoria:cat,monto,desde,fijo};
    else S.budsheet.push({categoria:cat,monto,desde,fijo});
  }else if(S.budsheet.some(b=>b.categoria===cat&&b.desde<desde&&b.monto>0)){const f={categoria:cat,monto:0,desde,fijo};if(i>=0)S.budsheet[i]=f;else S.budsheet.push(f);}
  else if(i>=0)S.budsheet.splice(i,1);
  saveBudSheet();
  if(!DB.on())return;
  const r=await af({action:'setbudget',categoria:cat,monto,desde});
  
  if(!r||r.status!=='ok'){
    if(r&&/desconocida/i.test(r.message||''))S._budErr=true;
    toast('No se pudo guardar');
    apiBudgets();
  }
}

// Gastos fijos e inversiones: viven en la capa de datos (datos.js); localStorage es caché.
function isUnknownAction(r){return !!(r&&r.status==='error'&&/desconocida/i.test(r.message||''))}
async function apiFijos(){
  if(!DB.on())return;
  const r=await af({action:'fijos'});
  
  if(r&&r.status==='ok'&&Array.isArray(r.fijos)){
    const ch=S._fijErr||JSON.stringify(r.fijos)!==JSON.stringify(S.fijos);
    S.fijos=r.fijos;S._fijErr=false;saveFijos();
    if(ch&&S.tab!==1)renderContent();
  }else if(isUnknownAction(r)&&!S._fijErr){S._fijErr=true;if(S.tab!==1)renderContent();}
}
async function apiSetFijo(f){
  const i=S.fijos.findIndex(x=>x.id===f.id);
  if(i>=0)S.fijos[i]=f;else S.fijos.push(f);
  saveFijos();renderContent();
  if(!DB.on())return;
  const r=await af({action:'setfijo',...f,dia:f.dia||''});
  
  if(!r||r.status!=='ok'){if(isUnknownAction(r))S._fijErr=true;toast('No se pudo guardar');apiFijos();}
}
async function apiDelFijo(id){
  S.fijos=S.fijos.filter(x=>x.id!==id);saveFijos();renderContent();
  if(!DB.on())return;
  const r=await af({action:'delfijo',id});
  
  if(!r||r.status!=='ok'){toast('No se pudo borrar');apiFijos();}
}
async function apiInvs(){
  if(!DB.on())return;
  const r=await af({action:'invs'});
  if(!(r&&r.status==='ok'&&Array.isArray(r.invs)))return;
  if(JSON.stringify(r.invs)===JSON.stringify(S.invs))return;
  S.invs=r.invs.map(iv=>Object.assign({},iv,{totalCost:invCost(iv)}));saveInvs();
  if(S.tab===2)renderTabMas();
  apiCots();
}
async function apiSetInv(iv){
  if(!DB.on())return;
  const r=await af({action:'setinv',inv:iv});
  if(!r||r.status!=='ok')toast('No se pudo guardar');
}
async function apiDelInv(id){
  if(!DB.on())return;
  const r=await af({action:'delinv',id});
  if(!r||r.status!=='ok')toast('No se pudo borrar');
}
// Precio automático de las cripto (cotiza.js). El precio se pide como mucho cada 10 minutos y la historia, una vez por día.
// Si no hay conexión queda el último que se vio. Las demás inversiones siguen con el precio que se carga a mano.
let COTS_EN=null;
function apiCots(ya){return COTS_EN=(COTS_EN||Promise.resolve()).then(()=>cotsTraer(ya)).catch(()=>{});}
async function cotsTraer(ya){
  const con=S.invs.filter(iv=>iv.cl);
  if(!con.length||typeof Cotiza==='undefined')return;
  const hoy=hoyISO(),h=hoy+'|'+con.map(iv=>iv.id+':'+iv.cl).sort().join();
  let hist=true;try{hist=localStorage.getItem('fin_cots_h')!==h}catch(e){}
  if(!ya&&!hist&&Date.now()-S.cotsTs<6e5)return;
  const r=await Cotiza.traer(con,S.cots,hoy,hist);
  if(!r.ok)return;
  S.cots=r.cots;S.cotsTs=Date.now();
  try{localStorage.setItem('fin_cots',JSON.stringify(S.cots));localStorage.setItem('fin_cots_ts',String(S.cotsTs));if(hist&&r.historia)localStorage.setItem('fin_cots_h',h);}catch(e){}
  S.invs.forEach(iv=>{const l=invLast(S.cots,iv.id);if(l)iv.curPrice=l[1];});
  saveInvs();
  // Si está escribiendo en un campo, no se redibuja: se ve la próxima vez.
  const act=document.activeElement;
  if(S.tab===2&&!(act&&/^(INPUT|SELECT)$/.test(act.tagName)&&document.getElementById('tc').contains(act)))renderTabMas();
}
// Las cripto pueden valer menos de un centavo: ahí van cuatro cifras.
function precioTxt(n){return n>=1?n.toLocaleString(CUR.loc,{minimumFractionDigits:2,maximumFractionDigits:2}):n.toLocaleString(CUR.loc,{maximumSignificantDigits:4})}
function invAbbr(iv){return (iv.ticker||iv.name.split(/[\s\/]/)[0]).slice(0,4).toUpperCase()}
function invCur(iv){const l=invLast(S.cots,iv.id);return l?l[1]:(parseFloat(iv.curPrice)||0)}
function setInvRng(v){S.invRng=v;renderTabMas()}
function hoyISO(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fDM(iso){const p=String(iso).split('-');return p.length===3?(+p[2])+'/'+(+p[1]):''}
const MES_C=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
// Gráfico conjunto (% desde la compra de cada posición).
function buildInvChart(){
  const hoy=hoyISO();
  const compras=S.invs.filter(iv=>iv.buyDate).map(iv=>iv.buyDate).sort();
  if(!compras.length)return'';
  const desde=S.invRng==='1m'?isoAdd(hoy,-30):S.invRng==='3m'?isoAdd(hoy,-90):compras[0];
  const ser=invPctSeries(S.cots,S.invs,desde);
  if(!ser.length)return'';
  const t=d=>Date.parse(d+'T00:00:00Z'),T0=t(desde),T1=Math.max(t(hoy),T0+864e5);
  const ys=ser.flatMap(s=>s.pts.map(p=>p[1])).concat([0]);
  const ticks=pctTicks(Math.min(...ys),Math.max(...ys));
  const mn=Math.min(ticks[0],...ys),mx=Math.max(ticks[ticks.length-1],...ys),pad=(mx-mn)*.06||1;
  // Coordenadas en % (0–100): las líneas van en un SVG que se estira, y los textos y
  // puntos en HTML, así en una pantalla ancha no se agrandan las letras ni el trazo.
  const W=100,H=100,x=d=>(t(d)-T0)/(T1-T0)*W,y=v=>4+(H-8)*(1-(v-mn+pad)/(mx-mn+2*pad));
  const col=id=>INV_COL[Math.max(0,S.invs.findIndex(iv=>iv.id===id))%INV_COL.length];
  let g=`<div class="ic-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Porcentaje desde la compra de cada inversión">`,lab='';
  ticks.forEach(v=>{g+=`<line x1="0" x2="${W}" y1="${y(v).toFixed(2)}" y2="${y(v).toFixed(2)}" stroke="${v===0?'#b8b8b4':'#ececea'}" stroke-width="1" vector-effect="non-scaling-stroke"${v===0?' stroke-dasharray="3 3"':''}/>`;
    lab+=`<span class="ic-yl" style="top:${y(v).toFixed(2)}%">${v>0?'+':''}${v}%</span>`;});
  ser.forEach(s=>{
    const c=col(s.id),pts=s.pts;
    if(pts.length>1)g+=`<polyline fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts.map(p=>x(p[0]).toFixed(2)+','+y(p[1]).toFixed(2)).join(' ')}"/>`;
    const l=pts[pts.length-1];
    lab+=`<span class="ic-dot" style="left:calc((100% - 34px) * ${(x(l[0])/W).toFixed(4)});top:${y(l[1]).toFixed(2)}%;background:${c}"></span>`;
  });
  g+='</svg>'+lab+'</div>';
  const lbl=d=>S.invRng==='todo'?MES_C[+d.split('-')[1]-1]:fDM(d);
  const leg=ser.map(s=>{const iv=S.invs.find(v=>v.id===s.id),l=s.pts[s.pts.length-1][1];
    return `<span class="ic-leg" title="${esc(iv.name)} · precio contra el de compra (sin comisión)"><span class="ic-sw" style="background:${col(s.id)}"></span>${esc(invAbbr(iv))} <b class="${l>=0?'up':'dn'}">${l>=0?'+':'−'}${Math.abs(l).toFixed(1)}%</b></span>`;}).join('');
  const seg=[['1m','1M'],['3m','3M'],['todo','Desde compra']].map(([k,t])=>`<button class="ic-seg${S.invRng===k?' on':''}" onclick="setInvRng('${k}')">${t}</button>`).join('');
  const last=Object.keys(S.cots).map(k=>invLast(S.cots,k)).filter(Boolean).map(r=>r[0]).sort().pop();
  return `<div class="inv-chart"><div class="ic-top"><div class="ic-legs" title="Cuánto cambió el precio desde tu compra, sin contar comisiones">${leg}</div>${last?`<span class="ic-upd" title="Precio diario de CoinLore">auto ${fDM(last)}</span>`:''}</div>${g}
    <div class="ic-x"><span>${lbl(desde)}</span><span>${lbl(isoAdd(desde,Math.round((T1-T0)/864e5/2)))}</span><span>${lbl(hoy)}</span></div>
    <div class="ic-segs">${seg}</div></div>`;
}
// Línea de cada tarjeta: precio, con la línea punteada del precio de compra.
function buildInvSpark(iv,c){
  const g=invSparkSvg(iv,c,40);
  return g?`<div class="pos-spark" title="Punteado: tu precio de compra. Tramo claro: antes de comprar.">${g}</div>`:'';
}
function invSparkSvg(iv,c,H){
  const s=invSerie(S.cots,iv,hoyISO());
  if(s.length<2)return'';
  const buy=parseFloat(iv.buyPrice)||0,vals=s.map(r=>r[1]),all=buy?vals.concat([buy]):vals;
  const mn=Math.min(...all),mx=Math.max(...all),pd=(mx-mn)*.1||1,W=300;
  const y=v=>H-2-(H-4)*((v-mn+pd)/(mx-mn+2*pd)),x=i=>i*(W/(vals.length-1));
  const bi=iv.buyDate?s.findIndex(r=>r[0]>=iv.buyDate):-1;
  let g=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" width="100%" height="${H}" style="display:block" role="img" aria-label="Precio de ${esc(iv.name)}">`;
  if(buy)g+=`<line x1="0" x2="${W}" y1="${y(buy)}" y2="${y(buy)}" stroke="#a8a8a4" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`;
  if(bi>0)g+=`<polyline fill="none" stroke="${c}" stroke-opacity=".35" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round" points="${vals.slice(0,bi+1).map((v,i)=>x(i).toFixed(1)+','+y(v).toFixed(1)).join(' ')}"/>`;
  const from=Math.max(0,bi);
  g+=`<polyline fill="none" stroke="${c}" stroke-width="1.75" vector-effect="non-scaling-stroke" stroke-linejoin="round" points="${vals.slice(from).map((v,i)=>x(i+from).toFixed(1)+','+y(v).toFixed(1)).join(' ')}"/></svg>`;
  return g;
}
function selInv(id){S.invSel=S.invSel===id?null:id;renderTabMas()}

// ── PERIOD ────────────────────────────────────────────────────────
// Filtro por método. Un solo punto de verdad: lo consumen getMovsPeriod y el trend.
// OJO: dataFor() queda SIN filtrar a propósito — renderTab3 (semáforo de presupuesto)
// la usa, y los topes son totales, no por método.
function fMet(arr){return S.metf==='todos'?arr:arr.filter(m=>(m.metodo||'')===S.metf);}
function tData(mo,y){return fMet(dataFor(mo,y));}
function metfLbl(){return S.metf==='todos'?'':S.metf;}
function getMovsPeriod(){return fMet(getMovsPeriodRaw());}
// "Semana" es la de hoy; mirando otro mes, la última de ese mes.
function semanaRef(){const n=new Date();return esMesActual()?n:new Date(S.year,S.month,0)}
function esMesActual(){const n=new Date();return S.month===n.getMonth()+1&&S.year===n.getFullYear()}
function getMovsPeriodRaw(){
  if(S.period==='mes')return S.movs;
  if(S.period==='semana'){
    // Semana calendario (lun-dom): con cota superior y sumando el mes de al lado si la semana lo cruza
    const now=semanaRef(),day=now.getDay(),diff=now.getDate()-day+(day===0?-6:1);
    const mon=new Date(now.getFullYear(),now.getMonth(),diff);
    const sun=new Date(mon);sun.setDate(sun.getDate()+6);
    const monS=mon.getFullYear()+'-'+p2(mon.getMonth()+1)+'-'+p2(mon.getDate());
    const sunS=sun.getFullYear()+'-'+p2(sun.getMonth()+1)+'-'+p2(sun.getDate());
    let pool=[...S.movs];
    [mon,sun].forEach(d=>{if(d.getMonth()+1!==S.month)pool=pool.concat(lc(d.getMonth()+1,d.getFullYear())||[]);});
    return pool.filter(m=>m.fecha>=monS&&m.fecha<=sunS);
  }
  if(S.period==='anual'){
    let movs=[];
    for(let mo=1;mo<=12;mo++){
      if(mo===S.month) movs=movs.concat(S.movs);
      else movs=movs.concat(lc(mo,S.year)||[]);
    }
    return movs;
  }
  let movs=[...S.movs];for(let i=1;i<=2;i++){let mo=S.month-i,y=S.year;if(mo<=0){mo+=12;y--;}movs=movs.concat(lc(mo,y)||[]);}return movs;
}

// ── RENDER ────────────────────────────────────────────────────────
function renderML(){
  const el=document.getElementById('mlbl');
  if(S.tab===3){const d=new Date();el.textContent=MESES[d.getMonth()]+' '+d.getFullYear();}
  else el.textContent=MESES[S.month-1]+' '+S.year;
}
function renderContent(){document.getElementById('app').classList.toggle('oculta',!!S.hideBal);if(S.tab===0)renderTab0();else if(S.tab===1){syncPS();renderTab1();}else if(S.tab===3)renderTab3();else renderTabMas();}
function toggleBal(){S.hideBal=!S.hideBal;syncPS();renderContent();}

// Lo de los meses anteriores va aparte de "Hoy tenés", con su detalle mes a mes. Se ve recién cuando hay un mes para mostrar.
function mesesAntHTML(){
  const x=mesActualCtx(),a=mesesAnteriores(DB.meses(),x.cy,x.cm);
  if(!a.hay)return'';
  const HID=S.hideBal?' class="amt-hidden"':'',MAX=12,ver=a.filas.slice(0,MAX),resto=a.filas.slice(MAX).reduce((s,f)=>s+(f.sinIng?0:f.hay),0);
  return `<details class="ant"${S.antOpen?' open':''} ontoggle="S.antOpen=this.open"><summary><span>${a.total<0?'Te faltó en meses anteriores':'Te sobró de meses anteriores'}</span><b${HID}>${fU(a.total)}</b><i aria-hidden="true">▾</i></summary>
  <div class="ant-d">${ver.map(f=>`<button type="button" class="ant-f" onclick="irAlMes(${f.y},${f.m})"><span>${MESES[f.m-1]}${f.y===x.cy?'':' '+f.y}</span>${f.sinIng?'<em>Sin ingresos anotados</em>':`<b class="${f.hay<0?'dn':''}${S.hideBal?' amt-hidden':''}">${fU(f.hay)}</b>`}<i aria-hidden="true">›</i></button>`).join('')}
  ${a.filas.length>MAX?`<div class="ant-f"><span>Antes de eso</span><b${HID}>${fU(resto)}</b><i></i></div>`:''}<p>Va aparte: no está sumado en “Hoy tenés”.</p></div></details>`;
}
function irAlMes(y,m){S.year=y;S.month=m;S._prefetchedKey=null;renderML();loadMovs();window.scrollTo(0,0);}

// ── TAB 0: PRINCIPAL ──────────────────────────────────────────────
// Mientras carga se ve la forma de lo que viene, no una rueda: Principal entera al abrir la app, o solo la lista de un mes.
function siluetaFilas(n){return '<div class="sil" aria-hidden="true">'+'<div class="sil-fila"><i></i><span><b></b><b></b></span><em></em></div>'.repeat(n)+'</div>'}
function siluetaPrincipal(){
  return `<p class="vh" role="status">Abriendo tu app…</p><div class="sil-card" aria-hidden="true"><b></b><b class="g"></b><hr><b class="f"></b><b class="f"></b><div><b></b><b></b></div></div>`+siluetaFilas(4);
}
function renderTab0(){
  const mes=esMesActual(),mg=mes?margenActual():null;
  // En el mes en curso, arriba va lo que hay hoy. En otros meses, con cuánto cerró.
  const{ing,egr,hay}=saldoHoy(S.movs,mes?todayS():'9999');
  // Este mes todavía no anotó lo que cobra: un saldo negativo en rojo no dice nada. Se muestra lo que gastó y qué falta.
  const sinIng=mes&&!mg.ing,num=sinIng?egr:hay;
  const HID=S.hideBal?' amt-hidden':'';
  // Aparte, con cuánto termina el mes. En los primeros días todavía no hay ritmo para proyectar: va lo que falta pagar.
  const pend=mg&&mg.nPend?(mg.nPend===1?'falta 1 pago':`faltan ${mg.nPend} pagos`):'';
  const irMes=(ico,t,d,v,c)=>`<div class="saldo-row link" role="button" tabindex="0" onclick="setTab(3)" onkeydown="if(event.key==='Enter'){this.click()}"><div class="saldo-row-l"><div class="saldo-ico n">${ico}</div><span>${t}${d?`<span class="saldo-det">${d}</span>`:''}</span></div><div class="saldo-val${c}">${v} ›</div></div>`;
  const finRow=!mg||sinIng?'':mg.cp&&(mg.cp.resta||mg.falta)
    ?irMes('◔','Proyectado a fin de mes',[mg.cp.resta?'A tu ritmo':'',pend].filter(Boolean).join(' · ').replace(/^f/,'F'),fU(mg.cp.cierre),(mg.cp.cierre<0?' r':'')+HID)
    :mg.nPend?irMes('◔','Falta pagar',mg.nPend===1?'1 pago este mes':`${mg.nPend} pagos este mes`,mg.falta?fU(mg.falta):'Poné el monto',mg.falta?HID:''):'';
  let h=`<div class="home-card">
    <div class="saldo-top">
      <button class="saldo-eye" onclick="toggleBal()" title="${S.hideBal?'Mostrar montos':'Ocultar montos'}" aria-label="${S.hideBal?'Mostrar montos':'Ocultar montos'}">${S.hideBal?'👁️':'🙈'}</button>
      <div class="saldo-lbl">${sinIng?'Gastaste este mes':mes?'Hoy tenés'+ay('hoy'):'Saldo total del mes'}</div>
      <div class="saldo-num ${sinIng?'zer':num>0?'pos':num<0?'neg':'zer'}${HID}" onclick="toggleBal()">${fU(num)}</div>
      ${mes&&!sinIng&&hay<0?'<div class="saldo-sub">Gastaste más de lo que te entró este mes.</div>':''}
    </div>
    <div class="saldo-breakdown">
      ${sinIng?`<div class="saldo-row link" onclick="openAddTipo('INGRESO')"><div class="saldo-row-l"><div class="saldo-ico g">↑</div>¿Cuánto tenés? Anotá lo que cobrás</div><div class="saldo-val g">›</div></div>`
      :`<div class="saldo-row"><div class="saldo-row-l"><div class="saldo-ico g">↑</div>Ingresos</div><div class="saldo-val g${HID}" onclick="toggleBal()">${fU(ing)}</div></div>`}
      <div class="saldo-row"><div class="saldo-row-l"><div class="saldo-ico r">↓</div>Gastos</div><div class="saldo-val r${HID}" onclick="toggleBal()">${fU(egr)}</div></div>
      ${finRow}
    </div>
    <div class="action-btns">
      <button class="act-btn egr" onclick="openAddTipo('EGRESO')">▼ Gasto</button>
      <button class="act-btn ing" onclick="openAddTipo('INGRESO')">▲ Ingreso</button>
    </div>
  </div>`;
  if(mes)h+=mesesAntHTML();

  if(S.loading&&!S.movs.length){h+=siluetaFilas(4);document.getElementById('tc').innerHTML=h;return;}
  const movs=[...S.movs].sort((a,b)=>b.fecha.localeCompare(a.fecha)||b.id.localeCompare(a.id));
  if(!movs.length){
    const x=mesActualCtx(),esteMes=S.month===x.cm&&S.year===x.cy,nada=esteMes&&!hayMovs();
    if(esteMes&&!nada)h+=rachaHTML();
    h+=nada?`<div class="first-step"><div class="fs-ttl">Cargá tu primer gasto</div><div class="fs-sub">El café, el súper, el taxi: con cada gasto ves en qué se te va la plata.</div><button type="button" class="fs-btn" onclick="openAddTipo('EGRESO')">▼ Cargar un gasto</button>${S.fijos.some(f=>!f.monto)?`<button type="button" class="fs-link" onclick="abrirMas('recs')">Completar los montos de tus gastos fijos ›</button>`:''}</div>`
      :`<div class="empty"><div class="empty-ico">📋</div><div class="empty-ttl">Sin movimientos en ${MESES[S.month-1].toLowerCase()}</div><div class="empty-sub">Usá los botones de arriba para registrar.</div></div>`;
    document.getElementById('tc').innerHTML=h;return;}
  if(mes&&verAnalisis())h+=`<button type="button" class="home-tip" onclick="setTab(1)"><span class="home-tip-c" aria-hidden="true">${CHANCHI}</span><span><b>Ya podés ver en qué se te va la plata</b><span>Con ${UMBRAL_AN} gastos se arma tu análisis. Miralo.</span></span><span class="mov-chev" aria-hidden="true">›</span></button>`;
  else if(mes)h+=rachaHTML();
  const groups={};movs.forEach(m=>{if(!groups[m.fecha])groups[m.fecha]=[];groups[m.fecha].push(m)});
  Object.keys(groups).sort((a,b)=>b.localeCompare(a)).forEach(date=>{
    const{day,wd,mo}=fmtDateHdr(date);
    h+=`<div class="date-grp"><div class="date-hdr"><div class="date-day">${p2(day)}</div><div class="date-info"><div class="date-wd">${esc(wd)}</div><div class="date-mo">${esc(mo)}</div></div></div>`;
    groups[date].forEach(m=>{
      const c=m.tipo==='INGRESO'?'i':'e',s=m.tipo==='INGRESO'?'+':'-';
      h+=`<button type="button" class="mov-item" onclick="openEdit('${ja(m.id)}')" aria-label="Editar ${esc(m.motivo||m.categoria)}${S.hideBal?'':', '+s+fU(m.monto)}"><span class="mov-ico ${c}" aria-hidden="true">${ICO[m.categoria]||'📌'}</span><span class="mov-info"><span class="mov-motivo">${esc(m.motivo||m.categoria)}</span><span class="mov-meta"><span class="cat-tag">${esc(m.categoria)}</span>${m.metodo?`<span class="mov-met">· ${esc(m.metodo)}</span>`:''}</span>${m.nota?`<span class="mov-nota">${esc(m.nota)}</span>`:''}</span><span class="mov-amt ${c}">${s}${fU(m.monto)}</span><span class="mov-chev" aria-hidden="true">›</span></button>`;
    });
    h+='</div>';
  });
  document.getElementById('tc').innerHTML=h;
}

// ── TAB 1: DASHBOARD ──────────────────────────────────────────────
function setPeriod(p){
  S.period=p;
  try{localStorage.setItem('fin_period',p)}catch(e){}
  syncPS();
  renderTab1();
}
// Sincroniza botones de período + ícono del ojo (el estado puede venir persistido o cambiar desde otro tab)
function setMetF(m){
  S.metf=m;
  try{localStorage.setItem('fin_metf',m)}catch(e){}
  syncMetF();
  renderTab1();
}
// Métodos de pago: salen del perfil. Si un movimiento viejo tiene uno que ya no está, se sigue mostrando.
function metDef(){return (P&&P.metodos[0]||{k:''}).k}
// Al anotar viene marcada la última forma de pago que usó.
function metUlt(){let k='';try{k=localStorage.getItem('fin_met')||''}catch(e){} return P&&P.metodos.some(m=>m.k===k)?k:metDef()}
function metList(cur){const l=(P?P.metodos:[]).slice();if(cur&&!l.some(m=>m.k===cur))l.push({k:cur,i:'•'});return l}
function metChipsHTML(sel,fn){return metList(sel).map(m=>`<button type="button" class="chip${m.k===sel?' s':''}" aria-pressed="${m.k===sel}" onclick="${fn}('${ja(m.k)}')">${m.i} ${esc(m.k)}</button>`).join('')}
function setMet(m){S.met=m;const el=document.getElementById('met-chips');if(el)el.innerHTML=metChipsHTML(m,'setMet');renderCuotas();}

// ── Cuotas con crédito ──
// Se anota el total de la compra; cada cuota queda como un gasto en su mes ("Motivo · cuota 2/6").
// Cada cuota es un movimiento común: se edita o se borra de a una.
const CUOTAS_OPC=[1,2,3,6,10,12];
function cuotasVisibles(){return !S.editId&&S.tipo==='EGRESO'&&esCredito(S.met)&&!(P&&P.cuotas===false)}
function renderCuotas(){
  const fg=document.getElementById('fg-cuotas');if(!fg)return;
  const ver=cuotasVisibles();fg.hidden=!ver;if(!ver)return;
  const n=S.cuotas||1,otra=S.cuotaOtra||!CUOTAS_OPC.includes(n);
  document.getElementById('cuota-chips').innerHTML=CUOTAS_OPC.map(k=>`<button type="button" class="chip${!otra&&n===k?' s':''}" aria-pressed="${!otra&&n===k}" onclick="setCuotas(${k})">${k===1?'1 pago':k}</button>`).join('')+
    (otra?`<input id="cuota-in" class="cuota-in" type="text" inputmode="numeric" maxlength="2" placeholder="18" aria-label="Cantidad de cuotas" value="${n>1&&!CUOTAS_OPC.includes(n)?n:''}" oninput="cuotaOtraInput(this)">`
      :`<button type="button" class="chip" onclick="cuotaOtra()">Otra</button>`);
  cuotaHint();
}
function setCuotas(n){S.cuotas=n;S.cuotaOtra=false;renderCuotas();}
function cuotaOtra(){S.cuotaOtra=true;S.cuotas=1;renderCuotas();setTimeout(()=>{const i=document.getElementById('cuota-in');if(i)i.focus()},40);}
function cuotaOtraInput(el){el.value=el.value.replace(/[^\d]/g,'');const n=parseInt(el.value,10);S.cuotas=n>=2&&n<=48?n:1;cuotaHint();}
function cuotaHint(){
  const h=document.getElementById('cuota-hint');if(!h)return;
  const n=cuotasVisibles()?(S.cuotas||1):1,amt=parseFloat(S.npStr)||0;
  if(n<2){h.textContent='';return;}
  const f=mFrom(getF()),fin=new Date(f.y,f.m-1+n-1,1),mes=(m,y)=>MESES[m].toLowerCase()+(y!==f.y?' '+y:'');
  h.textContent=(amt>0?'Anotás el total: '+n+' cuotas de '+fU(cuotaDe(amt,n)):'Anotá el total de la compra: van '+n+' cuotas')+
    ', de '+mes(f.m-1,f.y)+' a '+mes(fin.getMonth(),fin.getFullYear())+'.';
}
// Misma fecha k meses después (el 31 pasa al último día de los meses más cortos).
function sumarMeses(ds,k){const[y,m,d]=ds.split('-').map(Number);const ult=new Date(y,m+k,0).getDate();const t=new Date(y,m-1+k,Math.min(d,ult));return t.getFullYear()+'-'+p2(t.getMonth()+1)+'-'+p2(t.getDate())}
// Cada cuota en centavos justos: 5.142,90 y no 5.142,89 (los decimales de la compu a veces dan un pelo menos). La última lleva lo que sobra.
function cuotaDe(monto,n){return Math.floor(Math.round(monto*100)/n)/100}
function guardarCuotas(base,n){
  const grupo='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
  const c=cuotaDe(base.monto,n),ult=Math.round((base.monto-c*(n-1))*100)/100;
  for(let i=0;i<n;i++){
    const m=Object.assign({},base,{id:grupo+'-'+(i+1),fecha:sumarMeses(base.fecha,i),monto:i===n-1?ult:c,motivo:base.motivo+' · cuota '+(i+1)+'/'+n,cuotas:{grupo,n:i+1,de:n,total:base.monto}});
    const{m:mo,y}=mFrom(m.fecha);
    if(mo===S.month&&y===S.year)apiAdd(m);
    else{const oc=lc(mo,y);if(oc){oc.push(m);sc(oc,mo,y);}af({action:'add',...m,month:mo,year:y});}
  }
  renderContent();toast('Guardado en '+n+' cuotas ✓');
}
function rfSetMet(m){S.rfMet=m;const el=document.getElementById('rf-met-chips');if(el)el.innerHTML=metChipsHTML(m,'rfSetMet');}
function syncMetF(){
  const el=document.getElementById('met-bar');if(!el||!P)return;
  const b=(k,t)=>`<button type="button" class="chip${S.metf===k?' s':''}" aria-pressed="${S.metf===k}" onclick="setMetF('${ja(k)}')">${t}</button>`;
  el.innerHTML=b('todos','Todos')+P.metodos.map(m=>b(m.k,m.i+' '+esc(m.k))).join('');
}
function syncPS(){
  syncMetF();
  const map={sem:'semana',mes:'mes',tri:'trimestre',ano:'anual'};
  Object.keys(map).forEach(x=>{const el=document.getElementById('ps-'+x);if(el)el.className='ps-btn'+(map[x]===S.period?' a':'');});
  const eye=document.getElementById('ps-eye');
  if(eye){eye.textContent=S.hideBal?'👁️':'🙈';eye.className='ps-btn ps-eye';}
}

function renderTab1(){
  const movs=getMovsPeriod();
  const ing=movs.filter(m=>m.tipo==='INGRESO').reduce((a,m)=>a+parseFloat(m.monto||0),0);
  const egr=movs.filter(m=>m.tipo==='EGRESO').reduce((a,m)=>a+parseFloat(m.monto||0),0);
  const bal=ing-egr;
  const hoy=esMesActual(),mesV=MESES[S.month-1].toLowerCase();
  const pLabel=S.period==='semana'?(hoy?'esta semana':'en la última semana de '+mesV):S.period==='trimestre'?'en el último trimestre':S.period==='anual'?(S.year===new Date().getFullYear()?'este año':'en '+S.year):hoy?'este mes':'en '+mesV;
  // Privacidad: mismo mecanismo que la home — montos con blur hasta tocar el ojo o el número
  const HID=S.hideBal?' amt-hidden':'';
  const REV=S.hideBal?' onclick="event.stopPropagation();toggleBal()"':'';
  let h='';

  // Aviso si el prefetch de meses anteriores falló (sin esto, los "s/d" podrían ser mentira silenciosa)
  if(S._prefetchErr){
    h+=`<div class="chart-card" style="margin-top:12px;display:flex;align-items:center;gap:10px;padding:12px 14px">
      <span style="font-size:18px;flex-shrink:0">⚠️</span>
      <span style="flex:1;font-size:12px;color:var(--t2);line-height:1.4">No se pudieron cargar algunos meses anteriores. Los gráficos pueden estar incompletos.</span>
      <button onclick="retryPrefetch()" style="flex-shrink:0;border:1px solid var(--brd);background:var(--bg);border-radius:8px;padding:10px 12px;font-family:'Inter',sans-serif;font-size:12px;font-weight:600;color:var(--t1);cursor:pointer;min-height:44px">Reintentar</button>
    </div>`;
  }

  // Estado vacío: sin movimientos en el período no hay nada que analizar
  if(!movs.length){
    h+=`<div class="chart-card" style="margin-top:12px;text-align:center;padding:24px 18px">
      <div style="font-size:26px;margin-bottom:8px">📭</div>
      <div style="font-size:13.5px;font-weight:700;color:var(--t1);margin-bottom:4px">Sin movimientos ${metfLbl()?'por '+esc(metfLbl())+' ':''}${pLabel}</div>
      <div style="font-size:12px;color:var(--t2);line-height:1.5">${metfLbl()?'Tenés el filtro <b>'+esc(metfLbl())+'</b> puesto. Puede haber movimientos con otro método.':'Agregá gastos o ingresos desde Principal y acá aparece el análisis.'}</div>
      ${metfLbl()?`<button onclick="setMetF('todos')" style="margin-top:12px;border:1px solid var(--brd);background:var(--bg);border-radius:8px;padding:10px 14px;font-family:'Inter',sans-serif;font-size:12px;font-weight:600;color:var(--t1);cursor:pointer;min-height:44px">Ver todos los métodos</button>`:''}
    </div>`;
    const trend0=buildTrendData();
    if(trend0&&trend0.some(d=>!d.nd)){
      const tt0={semana:hoy?'Últimas 4 semanas':'Últimas 4 semanas de '+mesV,mes:'Últimos 4 meses',trimestre:'Últimos 4 trimestres',anual:'Últimos 4 años'}[S.period];
      h+=`<div class="chart-card" style="margin-top:12px">
        <div class="chart-title">${tt0}</div>
        ${buildBars(trend0)}
        <div class="trend-labels">${trend0.map(d=>`<span class="trend-lbl">${esc(d.label)}</span>`).join('')}</div>
        <div class="bar-legend"><span><i style="background:#16a34a"></i>Ingreso</span><span><i style="background:#dc2626"></i>Gasto</span></div>
      </div>`;
    }
    h+='<div style="height:8px"></div>';
    document.getElementById('tc').innerHTML=h;
    schedulePrefetch();
    return;
  }

  // Meta: es sobre todo lo del mes, así que con un método filtrado no se muestra
  if(S.period==='mes'&&S.goal.amt>0&&S.metf==='todos'){
    let gUYU=S.goal.amt;if(S.goal.cur==='USD')gUYU*=S.usdRate;
    const pct=Math.min(100,Math.max(0,Math.round(bal/gUYU*100)));
    h+=`<div class="progress-card"><div class="prog-head"><span class="prog-ttl">Meta de ahorro</span><span class="prog-vals${HID}"${REV}>${fU(bal)} / ${fU(gUYU)}</span></div><div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div><div class="prog-pct">${pct}% alcanzado ${hoy?'este mes':'en '+mesV}</div></div>`;
  }

  // 1. Gastos por categoría (PRIMERO)
  const catT={};movs.filter(m=>m.tipo==='EGRESO').forEach(m=>{catT[m.categoria]=(catT[m.categoria]||0)+parseFloat(m.monto||0)});
  const catArr=Object.entries(catT).sort((a,b)=>b[1]-a[1]);
  if(catArr.length){
    h+=`<div class="chart-card" style="margin-top:12px"><div class="chart-title">Gastos por categoría</div><div class="donut-wrap">${buildDonut(catArr,egr)}<div class="donut-legend">`;
    catArr.slice(0,5).forEach(([cat,amt])=>{const p=egr>0?Math.round(amt/egr*100):0;h+=`<div class="leg-item"><div class="leg-dot" style="background:${CAT_COL[cat]||'#9ca3af'}"></div><span class="leg-name">${esc(cat)}</span><span class="leg-pct">${p}%</span></div>`;});
    if(catArr.length>5){
      const rest=catArr.slice(5);
      const restP=egr>0?Math.round(rest.reduce((a,[,v])=>a+v,0)/egr*100):0;
      h+=`<div class="leg-item"><div class="leg-dot" style="background:var(--brd)"></div><span class="leg-name" style="color:var(--t3)">+${rest.length} más</span><span class="leg-pct" style="color:var(--t3)">${restP}%</span></div>`;
    }
    h+=`</div></div>`;
    catArr.forEach(([cat,amt],ci)=>{
      const p=egr>0?Math.round(amt/egr*100):0;
      const catId='cat'+ci;
      const catMovs=movs.filter(m=>m.tipo==='EGRESO'&&m.categoria===cat).sort((a,b)=>b.fecha.localeCompare(a.fecha));
      h+=`<div style="cursor:pointer;min-height:44px;display:flex;align-items:center" role="button" tabindex="0" aria-label="Ver detalle de ${esc(cat)}" onclick="toggleCatDetail('${catId}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}">
        <div class="hbar-row" style="margin-bottom:0;flex:1">
          <span class="hbar-ico">${ICO[cat]||''}</span>
          <span class="hbar-name">${esc(cat)}</span>
          <div class="hbar-track"><div class="hbar-fill" style="width:${p}%;background:${CAT_COL[cat]||'#9ca3af'}"></div></div>
          <span class="hbar-amt${HID}" style="width:72px"${REV}>${fU(amt)}</span>
          <span id="chev-${catId}" style="font-size:12px;color:var(--t3);flex-shrink:0;width:22px;text-align:right">▾</span>
        </div>
      </div>
      <div id="detail-${catId}" style="display:none;margin:2px 0 9px 24px;background:var(--bg);border-radius:8px;padding:4px 12px">
        ${catMovs.map(m=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--brd)">
          <span style="font-size:12px;color:var(--t2);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:8px">${esc(m.motivo||m.categoria)}</span>
          <span class="${S.hideBal?'amt-hidden':''}" style="font-size:12px;font-weight:600;color:var(--red);flex-shrink:0"${REV}>${fU(m.monto)}</span>
        </div>`).join('')}
      </div>`;
    });
    h+=`</div>`;
  }

  // (La card de Presupuestos se mudó al tab Mes actual, con semáforo por proyección)

  // 1b. Ingresos por categoría (espejo del de gastos; con el filtro de método puesto
  //     en un método muestra sólo lo que entra por ese método)
  const ingT={};movs.filter(m=>m.tipo==='INGRESO').forEach(m=>{ingT[m.categoria]=(ingT[m.categoria]||0)+parseFloat(m.monto||0)});
  const ingArr=Object.entries(ingT).sort((a,b)=>b[1]-a[1]);
  if(ingArr.length){
    h+=`<div class="chart-card" style="margin-top:12px"><div class="chart-title">Ingresos por categoría</div><div class="donut-wrap">${buildDonut(ingArr,ing)}<div class="donut-legend">`;
    ingArr.slice(0,5).forEach(([cat,amt])=>{const p=ing>0?Math.round(amt/ing*100):0;h+=`<div class="leg-item"><div class="leg-dot" style="background:${CAT_COL[cat]||'#9ca3af'}"></div><span class="leg-name">${esc(cat)}</span><span class="leg-pct">${p}%</span></div>`;});
    if(ingArr.length>5){
      const rest=ingArr.slice(5);
      const restP=ing>0?Math.round(rest.reduce((a,[,v])=>a+v,0)/ing*100):0;
      h+=`<div class="leg-item"><div class="leg-dot" style="background:var(--brd)"></div><span class="leg-name" style="color:var(--t3)">+${rest.length} más</span><span class="leg-pct" style="color:var(--t3)">${restP}%</span></div>`;
    }
    h+=`</div></div>`;
    ingArr.forEach(([cat,amt],ci)=>{
      const p=ing>0?Math.round(amt/ing*100):0;
      const catId='icat'+ci;
      const catMovs=movs.filter(m=>m.tipo==='INGRESO'&&m.categoria===cat).sort((a,b)=>b.fecha.localeCompare(a.fecha));
      h+=`<div style="cursor:pointer;min-height:44px;display:flex;align-items:center" role="button" tabindex="0" aria-label="Ver detalle de ${esc(cat)}" onclick="toggleCatDetail('${catId}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}">
        <div class="hbar-row" style="margin-bottom:0;flex:1">
          <span class="hbar-ico">${ICO[cat]||''}</span>
          <span class="hbar-name">${esc(cat)}</span>
          <div class="hbar-track"><div class="hbar-fill" style="width:${p}%;background:${CAT_COL[cat]||'#9ca3af'}"></div></div>
          <span class="hbar-amt${HID}" style="width:72px"${REV}>${fU(amt)}</span>
          <span id="chev-${catId}" style="font-size:12px;color:var(--t3);flex-shrink:0;width:22px;text-align:right">▾</span>
        </div>
      </div>
      <div id="detail-${catId}" style="display:none;margin:2px 0 9px 24px;background:var(--bg);border-radius:8px;padding:4px 12px">
        ${catMovs.map(m=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--brd)">
          <span style="font-size:12px;color:var(--t2);flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:8px">${esc(m.motivo||m.categoria)}</span>
          <span class="${S.hideBal?'amt-hidden':''}" style="font-size:12px;font-weight:600;color:var(--grnT);flex-shrink:0"${REV}>${fU(m.monto)}</span>
        </div>`).join('')}
      </div>`;
    });
    h+=`</div>`;
  }

  // 2. Resumen del mes
  const ingMovs=movs.filter(m=>m.tipo==='INGRESO').sort((a,b)=>b.fecha.localeCompare(a.fecha));
  h+=`<div class="chart-card" style="margin-top:12px"><div class="chart-title">Resumen · ${esc(pLabel)}${metfLbl()?' · '+esc(metfLbl()):''}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
    <div style="background:var(--grnl);border-radius:var(--rs);padding:10px 12px;cursor:pointer;min-height:44px" role="button" tabindex="0" aria-label="Ver detalle de ingresos" onclick="toggleIngDetalle()" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click()}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div><div style="font-size:11px;color:var(--grnT);font-weight:600;text-transform:uppercase;letter-spacing:.5px;margin-bottom:3px">Ingresos</div><div class="${S.hideBal?'amt-hidden':''}" style="font-size:16px;font-weight:700;color:var(--grnT)"${REV}>${fU(ing)}</div></div>
        <span id="ing-chev" style="color:var(--grnT);font-size:14px;margin-top:2px">▾</span>
      </div>
    </div>
    <div style="background:var(--redl);border-radius:var(--rs);padding:10px 12px;min-height:44px"><div style="font-size:11px;color:var(--redT);font-weight:600;text-transform:uppercase;letter-spacing:.5px;margin-bottom:3px">Gastos</div><div class="${S.hideBal?'amt-hidden':''}" style="font-size:16px;font-weight:700;color:var(--redT)"${REV}>${fU(egr)}</div></div>
  </div>
  ${ingMovs.length?`<div id="dash-ing-detail" style="display:none;margin-top:10px;border-top:1px solid var(--brd);padding-top:8px">
    ${ingMovs.map(m=>`<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--brd)">
      <div style="flex:1;min-width:0;padding-right:8px">
        <div style="font-size:12px;font-weight:500;color:var(--t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.motivo||m.categoria)}</div>
        <div style="font-size:11px;color:var(--t3)">${esc(m.categoria)} · ${m.fecha.slice(8)}/${m.fecha.slice(5,7)}</div>
      </div>
      <span class="${S.hideBal?'amt-hidden':''}" style="font-size:13px;font-weight:700;color:var(--grnT);flex-shrink:0"${REV}>${fU(m.monto)}</span>
    </div>`).join('')}
  </div>`:''}
  </div>`;

  // 3. Mini stats (Promedio diario + vs Mes anterior) — solo mes
  h+=buildMiniStats();

  // 4. Trend - barras dobles
  const trend=buildTrendData();
  const trendTitle={semana:hoy?'Últimas 4 semanas':'Últimas 4 semanas de '+mesV,mes:'Últimos 4 meses',trimestre:'Últimos 4 trimestres',anual:'Últimos 4 años'}[S.period];
  if(trend&&trend.length){
    h+=`<div class="chart-card" style="margin-top:12px">
      <div class="chart-title">${trendTitle}</div>
      ${buildBars(trend)}
      <div class="trend-labels">${trend.map(d=>`<span class="trend-lbl">${esc(d.label)}</span>`).join('')}</div>
      <div class="bar-legend"><span><i style="background:#16a34a"></i>Ingreso</span><span><i style="background:#dc2626"></i>Gasto</span></div>
    </div>`;
  }

  // 5. Heatmap (último, chico, solo mes)
  h+=buildHeatmap();

  h+='<div style="height:8px"></div>';
  document.getElementById('tc').innerHTML=h;

  // Prefetch missing months in background → re-render cuando llega data nueva
  schedulePrefetch();
}

// Prefetch de meses faltantes para que la tendencia, mini-stats y heatmap usen datos reales
async function prefetchPeriod(){
  if(!DB.on())return false;
  const needed=new Set();
  // vs Mes anterior (mini-stat) → prev month
  let pm=S.month-1,py=S.year;if(pm<1){pm=12;py--;}
  needed.add(py+'-'+pm);
  // Trend por periodo
  if(S.period==='mes'){
    for(let i=1;i<=3;i++){let mo=S.month-i,y=S.year;while(mo<1){mo+=12;y--;}needed.add(y+'-'+mo);}
  } else if(S.period==='trimestre'){
    for(let i=1;i<=11;i++){let mo=S.month-i,y=S.year;while(mo<1){mo+=12;y--;}needed.add(y+'-'+mo);}
  } else if(S.period==='anual'){
    for(let mo=1;mo<=12;mo++){if(mo!==S.month)needed.add(S.year+'-'+mo);}
    DB.meses().forEach(x=>{if(x.y<S.year&&x.y>S.year-4)needed.add(x.y+'-'+x.m)});  // las barras de los años anteriores
  } else if(S.period==='semana'){
    needed.add(py+'-'+pm);
    if(!esMesActual())needed.add(S.month===12?(S.year+1)+'-1':S.year+'-'+(S.month+1));  // la última semana puede cruzar al mes siguiente
  }
  const toFetch=[];
  needed.forEach(k=>{const[y,m]=k.split('-').map(Number);if(!lc(m,y))toFetch.push({m,y});});
  if(!toFetch.length)return{changed:false,failed:0};
  // En paralelo (antes era secuencial: hasta 11 requests encadenados en vista anual)
  const results=await Promise.all(toFetch.map(({m,y})=>
    af({action:'get',month:m,year:y}).then(r=>{
      if(r&&r.status==='ok'){sc(r.data||[],m,y);return'ok';}
      return'fail';
    }).catch(()=>'fail')
  ));
  return{changed:results.includes('ok'),failed:results.filter(x=>x==='fail').length};
}

function schedulePrefetch(){
  if(S._prefetching||!DB.on())return;
  const key=S.period+'-'+S.year+'-'+S.month;
  if(S._prefetchedKey===key)return;
  S._prefetching=true;
  prefetchPeriod().then(res=>{
    S._prefetching=false;
    S._prefetchedKey=key;
    const hadErr=S._prefetchErr;
    S._prefetchErr=res.failed>0;
    if((res.changed||S._prefetchErr!==hadErr)&&S.tab===1)renderTab1();
  });
}
function retryPrefetch(){S._prefetchedKey=null;S._prefetchErr=false;renderTab1();}

function buildMiniStats(){
  if(S.period!=='mes')return'';
  const today=new Date();
  const isCur=today.getFullYear()===S.year&&today.getMonth()+1===S.month;
  // En el mes en curso, hasta hoy: una cuota que cae el 20 todavía no salió, y el promedio y la comparación son por los días que pasaron.
  const{egr,bal}=sumIE(getMovsPeriod().filter(m=>!isCur||m.fecha<=todayS()));
  // Promedio diario de egresos
  const daysInMonth=new Date(S.year,S.month,0).getDate();
  const days=isCur?today.getDate():daysInMonth;
  const promDay=days>0?Math.round(egr/days):0;
  // vs Mes anterior (prorrateado: si el mes está en curso, compara contra el mes anterior hasta el mismo día)
  let pm=S.month-1,py=S.year;if(pm<1){pm=12;py--;}
  const prevAll=fMet(lc(pm,py)||[]);
  const prev=isCur?prevAll.filter(m=>parseInt(m.fecha.slice(8))<=days):prevAll;
  const prevR=sumIE(prev);
  let pctTxt='—',pctCls='';
  if(prev.length===0)pctTxt='Sin datos';
  else if(prevR.bal===0)pctTxt=bal>=0?'+∞':'−∞';
  else{
    const pct=Math.round(((bal-prevR.bal)/Math.abs(prevR.bal))*100);
    pctTxt=(pct>=0?'↑ +':'↓ ')+pct+'%';
    pctCls=pct>=0?'up':'dn';
  }
  const mh=S.hideBal?' amt-hidden':'';
  const mr=S.hideBal?' onclick="event.stopPropagation();toggleBal()"':'';
  return`<div class="stats-row">
    <div class="stat-card">
      <div class="stat-lbl">Promedio diario</div>
      <div class="stat-val${mh}"${mr}>${fU(promDay)}</div>
      <div class="stat-sub">${isCur?'Día '+days+' del mes':'Mes cerrado · '+daysInMonth+' días'}</div>
    </div>
    <div class="stat-card">
      <div class="stat-lbl">vs Mes anterior</div>
      <div class="stat-val ${pctCls}${mh}"${mr}>${pctTxt}</div>
      <div class="stat-sub${mh}"${mr}>${MESES[pm-1].slice(0,3)}${py!==S.year?" '"+String(py).slice(2):''}${isCur?' al día '+days:''}: ${fU(prevR.bal)}</div>
    </div>
  </div>`;
}

function buildHeatmap(){
  if(S.period!=='mes')return'';
  const year=S.year,month=S.month;
  const dayTotals={};
  getMovsPeriod().filter(m=>m.tipo==='EGRESO').forEach(m=>{
    const d=parseInt(m.fecha.split('-')[2]);
    dayTotals[d]=(dayTotals[d]||0)+parseFloat(m.monto||0);
  });
  const daysInMonth=new Date(year,month,0).getDate();
  const firstDay=new Date(year,month-1,1).getDay();
  const startOffset=firstDay===0?6:firstDay-1;
  const totals=Object.values(dayTotals);
  if(!totals.length)return'';
  const maxAmt=Math.max(...totals);
  const today=new Date();
  const isCur=today.getFullYear()===year&&today.getMonth()+1===month;
  const todayDay=isCur?today.getDate():-1;
  let cells='';
  ['L','M','M','J','V','S','D'].forEach(d=>cells+=`<div class="hm-hdr">${d}</div>`);
  for(let i=0;i<startOffset;i++)cells+=`<div class="hm-cell hm-empty"></div>`;
  for(let day=1;day<=daysInMonth;day++){
    const amt=dayTotals[day]||0;
    const intensity=amt>0?Math.min(1,amt/maxAmt):0;
    const alpha=amt>0?(0.18+intensity*0.55):0;
    const bg=amt>0?`background:rgba(220,38,38,${alpha.toFixed(2)})`:'';
    const todayCls=day===todayDay?' hm-today':'';
    cells+=`<div class="hm-cell${amt>0?' hm-spent':''}${todayCls}" style="${bg}">${day}</div>`;
  }
  return`<div class="chart-card" style="margin-top:12px">
    <div class="chart-title">Mapa diario de gastos</div>
    <div class="heatmap">${cells}</div>
    <div class="hm-legend"><span>Sin gasto</span><div class="hm-leg-grad"><i style="background:var(--bg)"></i><i style="background:rgba(220,38,38,.25)"></i><i style="background:rgba(220,38,38,.5)"></i><i style="background:rgba(220,38,38,.75)"></i></div><span>Más gasto</span></div>
  </div>`;
}

function sumIE(arr){
  let ing=0,egr=0;
  arr.forEach(mv=>{const m=parseFloat(mv.monto||0);if(mv.tipo==='INGRESO')ing+=m;else egr+=m;});
  return{ing,egr,bal:ing-egr};
}
function dataFor(mo,y){return(mo===S.month&&y===S.year)?S.movs:(lc(mo,y)||[]);}
function buildTrendData(){
  if(S.period==='semana'){
    // Semanas calendario (lun-dom), alineadas con el Resumen; pool cubre 2 meses hacia atrás
    const out=[],now=semanaRef(),day=now.getDay(),diff=now.getDate()-day+(day===0?-6:1);
    const curMon=new Date(now.getFullYear(),now.getMonth(),diff);
    let allMovs=[...S.movs];
    for(let j=1;j<=2;j++){let pm=S.month-j,py=S.year;while(pm<1){pm+=12;py--;}allMovs=allMovs.concat(lc(pm,py)||[]);}
    {const sg=new Date(S.year,S.month,1);allMovs=allMovs.concat(lc(sg.getMonth()+1,sg.getFullYear())||[]);}  // la semana que cruza al mes siguiente
    allMovs=fMet(allMovs);
    for(let i=3;i>=0;i--){
      const start=new Date(curMon);start.setDate(start.getDate()-i*7);
      const end=new Date(start);end.setDate(end.getDate()+6);
      const sS=start.getFullYear()+'-'+p2(start.getMonth()+1)+'-'+p2(start.getDate());
      const eS=end.getFullYear()+'-'+p2(end.getMonth()+1)+'-'+p2(end.getDate());
      const wMovs=allMovs.filter(m=>m.fecha>=sS&&m.fecha<=eS);
      const r=sumIE(wMovs);
      const lbl=start.getMonth()===end.getMonth()
        ?start.getDate()+'–'+end.getDate()+'/'+(start.getMonth()+1)
        :start.getDate()+'/'+(start.getMonth()+1)+'–'+end.getDate()+'/'+(end.getMonth()+1);
      out.push({label:lbl,ing:r.ing,egr:r.egr,bal:r.bal,nd:wMovs.length===0});
    }
    return out;
  }
  if(S.period==='mes'){
    const out=[];
    for(let i=3;i>=0;i--){
      let mo=S.month-i,y=S.year;if(mo<=0){mo+=12;y--;}
      const arr=tData(mo,y);
      const r=sumIE(arr);
      out.push({label:shortM(mo,y),ing:r.ing,egr:r.egr,bal:r.bal,nd:arr.length===0});
    }
    return out;
  }
  if(S.period==='trimestre'){
    const out=[];
    for(let t=3;t>=0;t--){
      let ing=0,egr=0,cnt=0,endMo=S.month-t*3,endY=S.year;
      while(endMo<=0){endMo+=12;endY--;}
      for(let m=0;m<3;m++){
        let mo=endMo-m,y=endY;
        while(mo<=0){mo+=12;y--;}
        const arr=tData(mo,y);
        cnt+=arr.length;
        const r=sumIE(arr);
        ing+=r.ing;egr+=r.egr;
      }
      const q=Math.ceil(endMo/3);
      out.push({label:'T'+q+" '"+String(endY).slice(2),ing,egr,bal:ing-egr,nd:cnt===0});
    }
    return out;
  }
  if(S.period==='anual'){
    const out=[];
    for(let i=3;i>=0;i--){
      const y=S.year-i;
      let ing=0,egr=0,cnt=0;
      for(let mo=1;mo<=12;mo++){const arr=tData(mo,y);cnt+=arr.length;const r=sumIE(arr);ing+=r.ing;egr+=r.egr;}
      out.push({label:String(y),ing,egr,bal:ing-egr,nd:cnt===0});
    }
    return out;
  }
  return[];
}
function buildDonut(entries,total){
  const r=50,cx=65,cy=65,sw=13,circ=2*Math.PI*r;let offset=0,paths='';
  entries.forEach(([cat,amt])=>{const frac=total>0?amt/total:0;const dash=frac*circ;paths+=`<circle r="${r}" cx="${cx}" cy="${cy}" fill="none" stroke="${CAT_COL[cat]||'#9ca3af'}" stroke-width="${sw}" stroke-dasharray="${dash} ${circ}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"/>`;offset+=dash;});
  return`<svg width="130" height="130" viewBox="0 0 130 130" style="flex-shrink:0"><circle r="${r}" cx="${cx}" cy="${cy}" fill="none" stroke="var(--bg)" stroke-width="${sw}"/>${paths}<text x="${cx}" y="${cy-7}" text-anchor="middle" font-size="10" fill="var(--t3)" font-family="Inter">Total</text><text x="${cx}" y="${cy+9}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--t1)" font-family="Inter" class="${S.hideBal?'amt-hidden':''}"${S.hideBal?' onclick="toggleBal()"':''}>${fU(total)}</text></svg>`;
}
function fmtK(n){const a=Math.abs(n);if(a>=1000)return(n>=0?'':'-')+Math.round(a/1000)+'k';return(n>=0?'':'-')+Math.round(a);}
function buildBars(data){
  const W=276,H=120,padT=24,padB=22,padX=10;
  const innerW=W-padX*2;
  const slotW=innerW/data.length;
  const barGroupW=slotW*0.62;
  const barW=(barGroupW-2)/2;
  const maxVal=Math.max(1,...data.flatMap(d=>[d.ing,d.egr]));
  const chartH=H-padT-padB;
  const yBase=padT+chartH;
  let svg=`<svg width="100%" viewBox="0 0 ${W} ${H}" style="overflow:visible">`;
  svg+=`<line x1="${padX}" y1="${yBase}" x2="${W-padX}" y2="${yBase}" stroke="var(--brd)" stroke-width="1"/>`;
  data.forEach((d,i)=>{
    const cx=padX+i*slotW+slotW/2;
    const x0=cx-barGroupW/2;
    const iH=Math.max((d.ing/maxVal)*chartH,d.ing>0?1.5:0);
    const eH=Math.max((d.egr/maxVal)*chartH,d.egr>0?1.5:0);
    svg+=`<rect x="${x0}" y="${yBase-iH}" width="${barW}" height="${iH}" fill="#16a34a" rx="2"/>`;
    svg+=`<rect x="${x0+barW+2}" y="${yBase-eH}" width="${barW}" height="${eH}" fill="#dc2626" rx="2"/>`;
    const balColor=d.nd?'#696971':(d.bal>=0?'#16a34a':'#dc2626');
    const balTxt=d.nd?'s/d':(d.bal>=0?'+':'')+fmtK(d.bal);
    const mask=(!d.nd&&S.hideBal)?` class="amt-hidden" onclick="toggleBal()"`:'';
    svg+=`<text x="${cx}" y="${padT-8}" text-anchor="middle" font-size="11" font-weight="700" fill="${balColor}" font-family="Inter"${mask}>${balTxt}</text>`;
  });
  svg+=`</svg>`;
  return svg;
}

// ── TAB 3: MES ACTUAL (semáforo de presupuesto) ───────────────────
// Siempre sobre el mes calendario en curso, sin navegación de meses.
// Semáforo sobre PROYECCIÓN a fin de mes, no sobre gastado:
//   variables: proy = gastado × (días del mes / día actual)
//   fijos (Es_gasto_fijo): sin registrar → "pendiente" y proy = tope; pago parcial → "parcial" y
//     proy = tope (falta plata por pagar); pago completo o de más → proy = gastado
//   días 1-2: proyección estadísticamente inútil → estado neutro
//   categorías con gastos fijos definidos: la proyección suma los pendientes reales
//     en vez del tope entero (ver proyCat)
// Arriba: margen real del mes, simulador de gasto y lista de fijos que faltan pagar.
function mesActualCtx(){const n=new Date(),cy=n.getFullYear(),cm=n.getMonth()+1;return{cy,cm,py:cm===1?cy-1:cy,pm:cm===1?12:cm-1,day:n.getDate(),dim:new Date(cy,cm,0).getDate(),first:cy+'-'+p2(cm)+'-01'};}
// Movs del mes anterior, para estimar los fijos pendientes. Se refrescan una vez por sesión.
function prevMovsActual(){
  const x=mesActualCtx(),c=lc(x.pm,x.py);
  if(DB.on()&&!S._pmf){
    S._pmf=true;
    af({action:'get',month:x.pm,year:x.py}).then(r=>{
      if(!r||r.status!=='ok')return;
      const ch=JSON.stringify(r.data||[])!==JSON.stringify(c||[]);
      sc(r.data||[],x.pm,x.py);
      if(ch&&(S.tab===0||S.tab===3))renderContent();
    });
  }
  return c||[];
}
// mg.cp = con cuánto termina el mes. Es el mismo número en Principal y en Mes actual.
function margenActual(){
  const x=mesActualCtx(),movs=dataFor(x.cm,x.cy),buds=vigenteBudgets(x.first),prev=prevMovsActual(),mg=calcMargen(movs,buds,S.fijos,prev);
  const r=movs.length?ritmoVar(movs,S.fijos,buds,prev.length>0,x.day,todayS()):null;
  if(r)mg.cp=calcCierre(mg,buds,x.day,x.dim,r);
  return mg;
}
const MG_COL={pag:'#94a3b8',fal:'#d97706',res:'#2563eb',sim:'#ea580c',mar:'#16a34a'};
function mgCardInner(mg,sim){
  const a=sim?sim.deTope+sim.deMargen:0,res=mg.reservado-(sim?sim.deTope:0),mar=sim?sim.margen:mg.margen;
  const tot=Math.max(mg.ing,mg.egr+mg.falta+res+a+Math.max(0,mar))||1;
  // Recién arranca y todavía no anotó lo que cobra: un número en rojo no dice nada.
  const sin=!mg.ing&&mar<=0;
  const HID=S.hideBal?' amt-hidden':'',REV=S.hideBal?' onclick="toggleBal()"':'';
  const x=mesActualCtx(),dia=x.day<x.dim?librePorDia(mar,x.day,x.dim):0;
  const seg=(v,c)=>v>0?`<div style="width:${(v/tot*100).toFixed(2)}%;background:${c}"></div>`:'';
  const leg=(c,l,v)=>`<i style="background:${c}"></i><span>${l}</span><b class="${HID.trim()}"${REV}>${v}</b>`;
  return `<div class="mg-lbl">Te queda libre este mes${ay('margen')}</div>
  ${sin?'<div class="mg-num mg-sin">Anotá lo que cobrás</div>\n  <div class="mg-sub">Así te digo cuánto te queda libre este mes.</div>\n  <button type="button" class="fs-link" onclick="openAddTipo(\'INGRESO\')">Anotar un ingreso ›</button>'
    :`<div class="mg-num${mar<0?' dn':''}${HID}"${REV}>${mar<0?'−':'+'}${fU(Math.abs(mar))}</div>
  <div class="mg-sub">Pagando lo que falta y tus topes${dia?` · <b class="${HID.trim()}"${REV}>${fU(dia)}</b> por día`:''}</div>`}
  <div class="mg-bar">${seg(mg.egr,MG_COL.pag)}${seg(mg.falta,MG_COL.fal)}${seg(res,MG_COL.res)}${seg(a,MG_COL.sim)}${seg(mar,MG_COL.mar)}</div>
  <div class="mg-leg">${leg(MG_COL.pag,'Ya pagado',fU(mg.egr))}${leg(MG_COL.fal,'Falta pagar',fU(mg.falta))}${leg(MG_COL.res,'Reservado en topes',fU(res))}${a>0?leg(MG_COL.sim,'Gasto simulado',fU(a)):''}${sin?'':leg(MG_COL.mar,'Libre',(mar<0?'−':'')+fU(Math.abs(mar)))}</div>${mg.cp&&!sin?cierreRow(mg.cp,a,HID,REV):''}`;
}
function cierreRow(cp,a,HID,REV){
  const v=cp.cierre-a;
  const dias=cp.resta===0?'último día del mes':cp.resta===1?'el día que queda':`los ${cp.resta} días que quedan`;
  const sub=cp.resta===0?'Fijos que faltan · '+dias:`Fijos que faltan + ~${fU(Math.round(cp.diario))}/día en variables ${dias}`;
  return `<div class="mg-cp"><div><div class="mg-cp-l">Proyectado a fin de mes${ay('cierre')}</div><div class="mg-cp-s${HID}"${REV}>${sub}</div></div><b class="${v<0?'dn':''}${HID}"${REV}>${v<0?'−':'+'}${fU(Math.abs(v))}</b></div>`;
}
function simRes(mg){
  const a=montoDe(S.simAmt);
  if(a<=0)return{cls:'',txt:'No guarda nada: sólo muestra con cuánto cerrás.'};
  const s=simGasto(mg,a,S.simCat);
  const de=s.deTope>0?`${fU(s.deTope)} salen del tope de ${S.simCat}${s.deMargen>0?' y '+fU(s.deMargen)+' de lo que te queda libre':''}. `:'Sale de lo que te queda libre. ';
  return s.margen>=0?{cls:'ok',txt:de+'Cerrás el mes con +'+fU(s.margen)+'.',s}:{cls:'bad',txt:de+'Te pasás por '+fU(-s.margen)+'.',s};
}
function buildSim(mg){
  const cats=Object.keys(mg.resto).filter(c=>mg.resto[c]>0).sort((a,b)=>mg.resto[b]-mg.resto[a]);
  if(S.simCat&&!cats.includes(S.simCat))S.simCat='';
  const r=simRes(mg);
  return `<div class="chart-card"><div class="chart-title">Simular un gasto</div>
  <div class="sim-row"><input class="sim-inp" type="text" inputmode="decimal" autocomplete="off" id="sim-amt" placeholder="Monto" value="${esc(S.simAmt)}" oninput="campoMonto(this);simUpd()" aria-label="Monto a simular">
  <select class="sim-sel" id="sim-cat" onchange="simUpd()" aria-label="Categoría del gasto"><option value="">Sin tope</option>${cats.map(c=>`<option value="${esc(c)}"${S.simCat===c?' selected':''}>${esc(c)}${S.hideBal?'':' · quedan '+fU(mg.resto[c])}</option>`).join('')}</select></div>
  <div class="sim-res ${r.cls}${S.hideBal&&r.s?' amt-hidden':''}" id="sim-res">${esc(r.txt)}</div></div>`;
}
// Actualiza sólo la tarjeta de margen y el resultado: un render completo le saca el foco al input.
function simUpd(){
  const mg=S._mg;if(!mg)return;
  S.simAmt=document.getElementById('sim-amt').value;S.simCat=document.getElementById('sim-cat').value;
  const r=simRes(mg),el=document.getElementById('sim-res');
  el.className='sim-res '+r.cls+(S.hideBal&&r.s?' amt-hidden':'');el.textContent=r.txt;
  document.getElementById('mg-card').innerHTML=mgCardInner(mg,r.s);
}
function buildFaltaPagar(mg){
  const HID=S.hideBal?' amt-hidden':'';
  let h=`<div class="chart-card">`;
  if(!mg.items.length)return h+`<div class="fp-hdr"><span>Falta pagar</span></div><div class="fp-note">Cargá alquiler, servicios y suscripciones una sola vez y acá vas a ver cuáles te falta pagar.</div><button type="button" class="fs-link" onclick="abrirMas('recs')">Cargar mis gastos fijos ›</button></div>`;
  const pen=mg.items.filter(x=>x.pend).sort((a,b)=>(a.f.dia||32)-(b.f.dia||32));
  const pag=mg.items.filter(x=>!x.pend);
  h+=`<div class="fp-hdr"><span>Falta pagar</span><span class="${HID.trim()}">${fU(mg.falta)}</span></div>`;
  if(!pen.length)h+=`<div class="fp-note">Todos los fijos del mes están pagos.</div>`;
  pen.forEach(x=>{
    // Sin monto (recién creado en el onboarding): tocarlo abre el fijo para completarlo, no lo da por pagado.
    h+=x.est?`<button class="fp-row" onclick="payFijo('${ja(x.f.id)}')"><span class="fp-dot"></span><span class="fp-inf"><span class="fp-name">${esc(x.f.nombre)}</span><span class="fp-when">${x.f.dia?'Día '+x.f.dia:'Fin de mes'}${x.parcial?` · ya pagaste <span class="${HID.trim()}">${fU(x.pagado)}</span>`:''}</span></span><span class="fp-amt${HID}">${!x.parcial&&x.est!==x.f.monto?'~':''}${fU(x.est)}</span><span class="fp-chev">›</span></button>`
      :`<button class="fp-row" onclick="openEditRec('${ja(x.f.id)}')"><span class="fp-dot"></span><span class="fp-inf"><span class="fp-name">${esc(x.f.nombre)}</span><span class="fp-when">${x.f.dia?'Día '+x.f.dia:'Fin de mes'}</span></span><span class="fp-amt sin-monto">Poné el monto</span><span class="fp-chev">›</span></button>`;
  });
  if(pag.length)h+=`<div class="fp-paid"><span class="fp-dot ok"></span><span class="fp-names">Pagado (${pag.length}): ${esc(pag.map(x=>x.f.nombre).join(', '))}</span><span class="${HID.trim()}">${fU(pag.reduce((a,x)=>a+x.pagado,0))}</span></div>`;
  return h+`</div>`;
}
// Abre el formulario de movimiento ya completo con el fijo pendiente
function payFijo(id){
  const x=S._mg&&S._mg.items.find(i=>i.f.id===id);if(!x)return;
  openAdd();S.cat=x.f.categoria;renderCatGrid();
  S.npStr=String(Math.round(x.est));renderAmtNum();setMet(x.f.metodo||metDef());
  document.getElementById('f-motivo').value=x.f.nombre;movDetalle(true);renderRecientes();
}
function renderTab3(){
  const now=new Date(),cy=now.getFullYear(),cm=now.getMonth()+1;
  const day=now.getDate(),dim=new Date(cy,cm,0).getDate();
  const first=cy+'-'+p2(cm)+'-01';
  const movs=dataFor(cm,cy);
  if(!movs.length&&!(cm===S.month&&cy===S.year)&&!lc(cm,cy)&&DB.on()&&!S._m3f){
    S._m3f=true;
    af({action:'get',month:cm,year:cy}).then(r=>{S._m3f=false;if(r&&r.status==='ok'){sc(r.data||[],cm,cy);if(S.tab===3)renderTab3();}});
  }
  const HID=S.hideBal?' amt-hidden':'';
  const REV=S.hideBal?' onclick="event.stopPropagation();toggleBal()"':'';
  const buds=vigenteBudgets(first);
  const mg=margenActual();
  S._mg=mg;
  let h=`<div class="sem-day">Día ${day} de ${dim}</div>
  <div class="chart-card" id="mg-card">${mgCardInner(mg,simRes(mg).s)}</div>
  ${buildSim(mg)}
  ${buildFaltaPagar(mg)}`;
  const cats=Object.keys(buds);
  if(!cats.length){
    const fut=S.budsheet.filter(b=>b.desde>first&&b.monto>0).map(b=>b.desde).sort()[0];
    const futLbl=fut?MESES[parseInt(fut.slice(5,7),10)-1].toLowerCase()+' de '+fut.slice(0,4):'';
    h+=`<div class="chart-card" style="margin-top:12px"><div class="chart-title">Tus topes${ay('tope')}</div><div class="fp-note">${fut?'Tus topes arrancan en '+esc(futLbl)+'.':'Elegí cuánto querés gastar como máximo en el súper, en salir o en lo que se te vaya la mano. Te mostramos si venís bien antes de que termine el mes.'}</div><button type="button" class="fs-link" onclick="abrirMas('bud')">${fut?'Ver mis topes':'Poner mi primer tope'} ›</button></div>`;
    document.getElementById('tc').innerHTML=h;
    return;
  }
  const catT={};movs.filter(m=>m.tipo==='EGRESO').forEach(m=>{catT[m.categoria]=(catT[m.categoria]||0)+parseFloat(m.monto||0)});
  const noData=!movs.length;
  const early=day<=2;
  const rows=cats.map(c=>{
    const b=buds[c],spent=catT[c]||0;
    const its=mg.items.filter(x=>x.f.categoria===c),pen=its.filter(x=>x.pend);
    let proy,estado='';
    if(noData){proy=0;estado='mut';}
    else if(its.length){
      if(b.fijo){proy=proyCat(b,spent,its,dim,day);if(pen.length)estado=spent>0?'parc':'pend';}
      else if(early){proy=spent+pen.reduce((a,x)=>a+x.est,0);estado='early';}
      else proy=proyCat(b,spent,its,dim,day);
    }
    else if(b.fijo){
      if(spent>0){proy=Math.max(spent,b.monto);if(spent<b.monto)estado='parc';}
      else{proy=b.monto;estado='pend';}
    }
    else if(early){proy=spent;estado='early';}
    else proy=spent*dim/day;
    const pp=b.monto>0?proy/b.monto*100:0;
    if(!estado){
      if(b.fijo)estado=pp<=100?'grn':pp<=110?'amb':'red';
      else estado=pp<90?'grn':pp<=110?'amb':'red';
    }
    return{c,b,spent,proy,pp,estado,pen};
  });
  const rank={red:0,amb:1,grn:2,early:3,pend:4,parc:5,mut:6};
  rows.sort((a,b)=>rank[a.estado]-rank[b.estado]||b.pp-a.pp);
  h+=`<div class="chart-card" style="margin-top:12px"><div class="chart-title">Tus topes: cómo venís${ay('tope')}</div>`;
  rows.forEach(r=>{
    const spentPct=r.b.monto>0?Math.min(100,r.spent/r.b.monto*100):0;
    const barCol=r.estado==='grn'?'var(--grn)':r.estado==='amb'?'var(--acc)':r.estado==='red'?'var(--red)':'#94a3b8';
    let badge,badgeCls,sub;
    if(noData){badge='sin datos';badgeCls='mut';sub='Sin datos aún · tope '+fU(r.b.monto);}
    else if(r.estado==='pend'){badge='pendiente';badgeCls='mut';sub=r.pen.length?`Gasto fijo · falta ${esc(r.pen.map(x=>x.f.nombre).join(', '))}`:`Gasto fijo · ${fU(r.b.monto)} aún sin registrar`;}
    else if(r.estado==='early'){badge='recién arranca';badgeCls='mut';sub=`Llevás ${fU(r.spent)} de ${fU(r.b.monto)} · proyección desde el día 3`;}
    else if(r.estado==='parc'){badge='parcial';badgeCls='mut';sub=r.pen.length?`Gasto fijo · ${fU(r.spent)} de ${fU(r.b.monto)} · falta ${esc(r.pen.map(x=>x.f.nombre).join(', '))}`:`Gasto fijo · ${fU(r.spent)} de ${fU(r.b.monto)} · falta ${fU(r.b.monto-r.spent)}`;}
    else if(r.b.fijo){badge='pagado · '+Math.round(r.pp)+'%';badgeCls=r.estado;sub=`Gasto fijo · ${fU(r.spent)} de ${fU(r.b.monto)}`;}
    else{badge='termina en '+Math.round(r.pp)+'%';badgeCls=r.estado;sub=`Llevás ${fU(r.spent)} de ${fU(r.b.monto)} · así terminás en ${fU(r.proy)}`;}
    h+=`<div class="sem-row">
      <div class="sem-top"><span class="sem-cat">${ICO[r.c]||''} ${esc(r.c)}${r.b.fijo?'<span class="fijo-tag">fijo</span>':''}</span><span class="sem-badge ${badgeCls}">${badge}</span></div>
      <div class="sem-track"><div class="sem-fill" style="width:${noData||r.estado==='pend'?0:spentPct}%;background:${barCol}"></div></div>
      <div class="sem-sub${HID}"${REV}>${sub}</div>
    </div>`;
  });
  // Gastos en categorías sin tope: fuera del semáforo pero dentro de Egresos
  const noBud=Object.keys(catT).filter(c=>!buds[c]&&catT[c]>0).sort((a,b)=>catT[b]-catT[a]);
  if(noBud.length){
    const nbSum=noBud.reduce((a,c)=>a+catT[c],0);
    h+=`<div class="sem-row"><div class="sem-top"><span class="sem-sub" style="min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Sin tope: ${esc(noBud.join(', '))}</span><span class="sem-sub${HID}" style="flex-shrink:0;font-weight:600"${REV}>${fU(nbSum)}</span></div></div>`;
  }
  const totT=rows.reduce((a,r)=>a+r.b.monto,0);
  const totS=rows.reduce((a,r)=>a+r.spent,0);
  const totP=rows.reduce((a,r)=>a+r.proy,0);
  const totPP=totT>0?totP/totT*100:0;
  let totBadge,totCls,totSub;
  if(noData){totBadge='sin datos';totCls='mut';totSub='Topes: '+fU(totT);}
  else if(early){totBadge='recién arranca';totCls='mut';totSub=`Llevás ${fU(totS)} de ${fU(totT)}`;}
  else{totCls=totPP<90?'grn':totPP<=110?'amb':'red';totBadge='termina en '+Math.round(totPP)+'%';totSub=`Llevás ${fU(totS)} de ${fU(totT)} · así terminás en ${fU(totP)}`;}
  h+=`<div class="sem-row" style="margin-top:2px">
    <div class="sem-top"><span class="sem-cat">Total</span><span class="sem-badge ${totCls}">${totBadge}</span></div>
    <div class="sem-sub${HID}" style="margin-top:5px"${REV}>${totSub}</div>
  </div>`;
  h+=`</div><div style="height:8px"></div>`;
  document.getElementById('tc').innerHTML=h;
}

// Lista de gastos fijos - usada dentro de Más (renderTabMas)
function buildFijosList(){
  let h='';
  h+=`<button class="add-rec-btn" onclick="openAddRec()">+ Nuevo gasto fijo</button>`;
  if(!S.fijos.length){
    h+=`<div class="empty" style="padding:24px 12px"><div class="empty-ico">📌</div><div class="empty-ttl">Sin gastos fijos</div><div class="empty-sub">Alquiler, servicios, suscripciones…</div></div>`;
    return h;
  }
  const est={};margenActual().items.forEach(x=>est[x.f.id]=x);
  S.fijos.forEach(f=>{
    const pago=est[f.id]&&!est[f.id].pend;
    h+=`<div class="rec-card" onclick="openEditRec('${ja(f.id)}')" style="cursor:pointer">
      <div class="rec-card-main">
        <div class="rec-card-ico">${ICO[f.categoria]||'📌'}</div>
        <div class="rec-card-info">
          <div class="rec-card-name">${esc(f.nombre)}</div>
          <div class="rec-card-sub">${esc(f.categoria)} · ${f.dia?'Día '+f.dia:'Fin de mes'}</div>
        </div>
        <div class="rec-card-right">
          <div class="rec-card-amt">${f.monto?fU(f.monto):'<span class="sin-monto">Poné el monto</span>'}</div>
          <div class="rec-card-day" style="color:${pago?'var(--grnT)':'var(--t3)'}">${pago?'✓ Pago este mes':est[f.id]&&est[f.id].parcial?'Pagado en parte':'Pendiente'}</div>
        </div>
      </div>
    </div>`;
  });
  return h;
}

// Formulario de gasto fijo
function openAddRec(){
  S.rfEditId=null;S.rfNpStr='';rfRenderAmt();S.rfCat=(CAT_E.find(c=>/vivienda|alquiler/i.test(c.k))||CAT_E[0]).k;rfRenderCatGrid();rfSetMet(metDef());
  document.getElementById('rf-name').value='';document.getElementById('rf-day').value='';document.getElementById('rf-clave').value='';
  document.getElementById('del-rec-btn').style.display='none';
  document.getElementById('rec-form-ttl').textContent='Nuevo gasto fijo';
  document.getElementById('ov-rec').classList.add('open');
}
function openEditRec(id){
  const r=S.fijos.find(x=>x.id===id);if(!r)return;
  S.rfEditId=id;S.rfNpStr=String(r.monto);rfRenderAmt();S.rfCat=r.categoria;rfRenderCatGrid();rfSetMet(r.metodo||metDef());
  document.getElementById('rf-name').value=r.nombre||'';
  document.getElementById('rf-day').value=r.dia||'';
  document.getElementById('rf-clave').value=r.clave||'';
  document.getElementById('del-rec-btn').style.display='block';
  document.getElementById('rec-form-ttl').textContent='Editar gasto fijo';
  document.getElementById('ov-rec').classList.add('open');
}
function saveRec(){
  const nombre=document.getElementById('rf-name').value.trim();
  const amt=parseFloat(S.rfNpStr)||0;
  if(!nombre){toast('Ingresá un nombre');return}
  if(!amt){toast('Ingresá un monto');return}
  if(!S.rfCat){toast('Elegí una categoría');return}
  const dia=parseInt(document.getElementById('rf-day').value,10);
  const f={id:S.rfEditId||(Date.now()+Math.random().toString(36).slice(2,5)),nombre,categoria:S.rfCat,monto:amt,dia:(dia>=1&&dia<=31)?dia:null,clave:document.getElementById('rf-clave').value.trim(),metodo:S.rfMet};
  closeOv(null,'ov-rec');apiSetFijo(f);toast('Guardado ✓');
}
function askDelRec(){S.pendDelRec=S.rfEditId;S.pendDel=null;S.pendFn=null;abrirConf('¿Eliminar este gasto fijo?','Los pagos que ya cargaste no se borran.');}
function rfRenderAmt(){const s=S.rfNpStr||'';if(!s){document.getElementById('rf-amt-num').textContent='0';return}const pts=s.split('.');document.getElementById('rf-amt-num').textContent=parseInt(pts[0]||'0').toLocaleString(CUR.loc)+(pts.length>1?','+(pts[1]||''):'');}
function rfNpP(v){S.rfNpStr=npMas(S.rfNpStr,v);rfRenderAmt();}
function rfNpDel(){S.rfNpStr=S.rfNpStr.slice(0,-1);rfRenderAmt()}
function rfRenderCatGrid(){
  const sc='se';
  document.getElementById('rf-catgrid').innerHTML=CAT_E.map(c=>`<button type="button" class="ccell${S.rfCat===c.k?' '+sc:''}" aria-pressed="${S.rfCat===c.k}" onclick="rfSetCat('${ja(c.k)}')"><span class="cico" aria-hidden="true">${c.i}</span><span class="cname">${esc(c.k).replace(/\//g,'/<wbr>')}</span></button>`).join('');
}
function rfSetCat(k){S.rfCat=k;rfRenderCatGrid()}

// ── TAB MÁS ────────────────────────────────────────────────────
function renderTabMas(){
  const opens=JSON.parse(localStorage.getItem('fin_opens')||'{}');
  if(opens.inv===undefined&&!S.invs.length)opens.inv=true;  // todavía no sumó ninguna: el formulario queda a la vista
  const col=(id,title,count,body,pad)=>`<div class="collapse${opens[id]?' open':''}" id="col-${id}">
    <button type="button" class="collapse-hdr" onclick="toggleCollapse('${id}')" aria-expanded="${opens[id]?'true':'false'}">
      <span class="collapse-title">${title}${count?` <span class="collapse-count">${count}</span>`:''}</span>
      <span class="collapse-chev" aria-hidden="true">▾</span>
    </button>
    <div class="collapse-body"${pad?` style="padding:${pad}"`:''}>${body}</div>
  </div>`;
  let h='';
  h+=`<div class="sec-div">Tu app</div>`;
  if(P.modulos&&P.modulos.inv)h+=col('inv','📈 Inversiones',S.invs.length,buildPortfolio(),'10px 10px 12px');
  h+=col('recs','📌 Gastos fijos',S.fijos.length,buildFijosList());
  h+=col('bud','💰 Topes por categoría',Object.keys(vigenteBudgets(curMonthFirst())).length,buildBudgetEditor(),'8px 14px 14px');
  h+=col('cats','🏷️ Categorías',CAT_E.length+CAT_I.length,buildCatEditor(),'10px 14px 14px');
  h+=col('met','💳 Métodos de pago',P.metodos.length,buildMetEditor(),'10px 14px 14px');
  h+=col('cfg','⚙️ Perfil y ajustes','',buildAjustes(),'12px 14px 14px');
  // Abajo de todo, y solo acá: Botón de arrepentimiento, Términos y Privacidad (legal.js).
  if(typeof legalPie==='function')h+=legalPie();
  document.getElementById('tc').innerHTML=h;
}

// ── Inversiones (módulo opcional) ──
// Cada posición está en dólares o en la moneda local (un plazo fijo en pesos, por ejemplo).
function ivEsLocal(iv){return CUR.code!=='USD'&&(iv.cur||'USD')===CUR.code}
function ivRate(iv){return ivEsLocal(iv)?1:S.usdRate}
function fIv(iv,n){return ivEsLocal(iv)?fU(n):fUSD(n)}
function ivCurLbl(iv){return ivEsLocal(iv)?CUR.code:'USD'}
function buildPortfolio(){
  let h='';
  if(!S.invs.length)return `<div class="chart-card inv-empty"><div class="inv-empty-ttl">Sumá tu primera inversión</div><div class="inv-empty-sub">Acciones, fondos, plazos fijos o cripto: cargás cuánto pusiste y ves cuánto vale hoy y cuánto ganaste.</div>${invAddForm()}</div>`;
  const tot=S.invs.reduce((a,iv)=>a+(parseFloat(iv.qty||0)*(invCur(iv)||parseFloat(iv.buyPrice||0)))*ivRate(iv),0);
  const cost=S.invs.reduce((a,iv)=>a+invCost(iv)*ivRate(iv),0);  // neto: incluye comisiones
  const pl=tot-cost,plP=cost>0?((pl/cost)*100).toFixed(1):0;
  const rate=CUR.code==='USD'?'':` · 1 USD = ${CUR.sym} ${fmtRate(S.usdRate)}`;
  h+=`<div class="port-wrap"><div class="pw-l">
  <div class="port-total"><div class="pt-lbl">Valor total · ${CUR.code}</div><div class="pt-val">${fU(tot)}</div><div class="pt-sub">${pl>=0?'▲ +':'▼ '}${fU(pl)} (${pl>=0?'+':''}${plP}%)${rate}</div></div>${buildInvChart()}`;
  // En la compu: lista compacta a la derecha; tocar una fila abre su tarjeta debajo. En el celular la lista no se muestra.
  h+=`</div><div class="pw-r"><div class="inv-list">${S.invs.map((iv,ix)=>{
    const col=INV_COL[ix%INV_COL.length],qty=parseFloat(iv.qty||0),cur=invCur(iv)||parseFloat(iv.buyPrice||0),val=qty*cur,c=invCost(iv),p=c>0?(val-c)/c*100:0;
    return `<div class="il-row${S.invSel===iv.id?' sel':''}" onclick="selInv('${ja(iv.id)}')" title="${esc(iv.name)}"><span class="il-tk"><span class="ic-sw" style="background:${col}"></span>${esc(invAbbr(iv))}</span><span class="il-sp">${invSparkSvg(iv,col,22)}</span><span class="il-v">${fU(val*ivRate(iv))}</span><span class="il-p ${p>=0?'up':'dn'}" title="Ganancia o pérdida neta, con comisiones">${p>=0?'+':'−'}${Math.abs(p).toFixed(1)}%</span></div>`;}).join('')}
    <div class="il-hint">${S.invSel?'Tocá de nuevo para cerrar':'Tocá una para ver el detalle y editarla'}</div></div>`;
  S.invs.forEach((iv,ix)=>{
    const qty=parseFloat(iv.qty||0),buy=parseFloat(iv.buyPrice||0),cur=invCur(iv),fee=parseFloat(iv.fee||0);
    const col=INV_COL[ix%INV_COL.length],auto=invLast(S.cots,iv.id),ccy=ivCurLbl(iv),id=ja(iv.id);
    const val=cur?qty*cur:Math.round(qty*buy*100)/100;  // sin precio actual cargado, vale lo que costó
    const gross=qty*buy,net=invCost(iv);                 // bruto = sin comisión, neto = costo total
    const plG=val-gross,plGP=gross>0?((plG/gross)*100).toFixed(1):0;
    const plN=val-net,plNP=net>0?((plN/net)*100).toFixed(1):0;
    const tipo=(TIPOS_INV.find(t=>t.id===iv.tipo)||{}).n||'';
    const sub=[tipo,iv.broker,fmtInvDate(iv.buyDate),(!cur&&qty>0)?'a precio de compra':''].filter(Boolean).join(' · ');
    const inp=(f,v,ph,lbl)=>`<div><label class="pcl" for="iv-${ix}-${f}">${lbl}</label><input id="iv-${ix}-${f}" type="text" inputmode="decimal" autocomplete="off" class="pos-inp" value="${v?montoTxt(v):''}" placeholder="${ph}" onchange="updInv('${id}','${f}',this.value)"></div>`;
    h+=`<div class="pos-card${S.invSel===iv.id?' sel':''}"><div class="pos-top"><div class="pos-ticker" style="color:${col};border-color:${col}40;background:${col}12">${esc(invAbbr(iv))}</div><div class="pos-inf"><div class="pos-name">${esc(iv.name)}</div><div class="pos-sub">${esc(sub)}</div></div><div class="pos-r"><div class="pos-uyu">${fU(val*ivRate(iv))}</div><div class="pos-pl ${plN>=0?'up':'dn'}" title="Ganancia neta: valor de hoy menos lo que pusiste, con comisión">${plN>=0?'▲':'▼'} ${fIv(iv,Math.abs(plN))} (${plN>=0?'+':''}${plNP}%)</div></div></div>${buildInvSpark(iv,col)}
    <div class="pos-grid">
      ${inp('qty',qty,'0','Cantidad'+ay('inv'))}
      ${inp('buyPrice',buy,'0,00','Compra '+ccy+' / u.')}
      ${inp('fee',fee,'0,00','Comisión '+ccy)}
      ${auto?`<div><div class="pcl">Último precio ${ccy}</div><div class="pos-auto">${precioTxt(cur)} <span>auto ${fDM(auto[0])}</span></div></div>`:inp('curPrice',cur,'0,00','Precio hoy '+ccy)}
      <div><label class="pcl" for="iv-${ix}-d">Fecha de compra</label><input id="iv-${ix}-d" type="date" class="pos-inp" value="${esc(iv.buyDate||'')}" onchange="updInvTxt('${id}','buyDate',this.value)"></div>
      <div><label class="pcl" for="iv-${ix}-b">Dónde</label><input id="iv-${ix}-b" type="text" class="pos-inp" value="${esc(iv.broker||'')}" placeholder="Banco o bróker" onchange="updInvTxt('${id}','broker',this.value)"></div>
    </div>
    <div class="pos-cb">
      <div><div class="pcl">Vale hoy</div><div class="pcv">${fIv(iv,val)}</div></div>
      <div><div class="pcl" title="${qty} × ${fIv(iv,buy)}${fee>0?' + '+fIv(iv,fee)+' de comisión':''}">Pusiste</div><div class="pcv">${fIv(iv,net)}</div></div>
      <div><div class="pcl" title="Sin descontar la comisión">Ganancia bruta</div><div class="pcv ${plG>=0?'up':'dn'}">${plG>=0?'+':'−'}${fIv(iv,Math.abs(plG))}<span class="pct"> (${plG>=0?'+':''}${plGP}%)</span></div></div>
    </div>${iv.tipo==='cripto'&&!iv.cl&&!ivEsLocal(iv)?`<div class="inv-seg"><button type="button" class="cu-link" onclick="invSeguir('${id}',${ix})">Actualizar el precio solo</button><div class="sug-chips" id="iv-sug-${ix}" aria-live="polite"></div></div>`:''}${iv.note?`<div class="pos-note">${esc(iv.note)}</div>`:''}
    <div class="pos-foot"><button type="button" class="pos-del" onclick="delInv('${id}')">Quitar esta inversión</button></div></div>`;
  });
  h+=`<div class="pos-card inv-add-card"><div class="pcl" style="margin-bottom:8px">Agregar otra</div>${invAddForm()}</div>`;
  if(S.invs.some(iv=>iv.cl))h+='<p class="inv-fuente">Precios de cripto: datos de <a href="https://www.coinlore.com/" target="_blank" rel="noopener">CoinLore</a>.</p>';
  return h+'</div></div>';
}
function invAddForm(){
  const curs=CUR.code==='USD'?['USD']:['USD',CUR.code];
  return `<div class="inv-add"><input id="inv-new" class="conf-inp" placeholder="Ej: NVIDIA, Plazo fijo, Bitcoin" aria-label="Nombre de la inversión" maxlength="40" autocomplete="off" oninput="invBuscar()" onkeydown="if(event.key==='Enter')addInv()">
  <div class="sug-chips inv-sug" id="inv-sug" aria-live="polite"></div>
  <div class="conf-row-i"><select id="inv-new-t" class="conf-inp-s" aria-label="Tipo de inversión" onchange="invBuscar()">${TIPOS_INV.map(t=>`<option value="${t.id}">${t.n}</option>`).join('')}</select><select id="inv-new-c" class="conf-inp-s inv-cur" aria-label="Moneda">${curs.map(c=>`<option>${c}</option>`).join('')}</select><button type="button" class="conf-btn" onclick="addInv()">Agregar</button></div>
  <p class="inv-fuente">El precio de las cripto se actualiza solo. En las demás, lo ponés vos cuando quieras.</p></div>`;
}
// Mientras escribe: las cripto comunes aparecen siempre; con "Cripto" elegido, también se buscan las demás.
let INV_T=0;
function invChips(lista,fn,manual){
  return lista.map(m=>`<button type="button" class="chip" onclick="${fn}('${ja(m.cl)}','${ja(m.ticker)}','${ja(m.name)}')">${esc(m.name)} · ${esc(m.ticker)}</button>`).join('')+(manual||'');
}
function invSug(lista,manual){
  const e=document.getElementById('inv-sug');if(!e)return;
  e.innerHTML=lista.length?`<span class="inv-sug-t">Con el precio al día:</span>`+invChips(lista,'addInvCripto',manual):'';
}
function invBuscar(){
  clearTimeout(INV_T);
  const q=document.getElementById('inv-new').value.trim(),com=Cotiza.comunes(q);
  invSug(com);
  if(document.getElementById('inv-new-t').value!=='cripto'||q.length<2)return;
  INV_T=setTimeout(async()=>{
    const r=await Cotiza.buscar(q),el=document.getElementById('inv-new');
    if(r&&el&&el.value.trim()===q)invSug(com.concat(r.filter(m=>!com.some(c=>c.cl===m.cl))).slice(0,6));
  },400);
}
function addInvCripto(cl,ticker,name){
  clearTimeout(INV_T);
  const iv={id:'inv'+Date.now().toString(36),name,ticker,cl,isin:'',tipo:'cripto',exch:'',cur:'USD',qty:0,buyPrice:0,fee:0,totalCost:0,curPrice:0,broker:'',buyDate:'',note:''};
  S.invs.push(iv);dejarAbierta('inv');saveInvs();apiSetInv(iv);renderTabMas();toast(name+' agregada: poné cuánto tenés');
  apiCots(true).then(()=>{const q=document.getElementById('iv-'+S.invs.findIndex(x=>x.id===iv.id)+'-qty');if(q&&S.tab===2){q.scrollIntoView({block:'center'});q.focus({preventScroll:true});}});
}
// Una cripto que ya estaba, cargada a mano: se elige cuál es y desde ahí se actualiza sola.
async function invSeguir(id,ix){
  const iv=S.invs.find(x=>x.id===id);if(!iv)return;
  const r=await Cotiza.buscar(iv.name),e=document.getElementById('iv-sug-'+ix);if(!e)return;
  if(!r){toast('Sin conexión. Probá de nuevo en un rato');return;}
  if(!r.length){toast('No encontramos «'+iv.name+'». Agregala con su nombre completo');return;}
  e.innerHTML=`<span class="inv-sug-t">¿Cuál es?</span>`+r.map(m=>`<button type="button" class="chip" onclick="invVincular('${ja(id)}','${ja(m.cl)}','${ja(m.ticker)}')">${esc(m.name)} · ${esc(m.ticker)}</button>`).join('');
}
function invVincular(id,cl,ticker){
  const iv=S.invs.find(x=>x.id===id);if(!iv)return;
  iv.cl=cl;iv.ticker=ticker;saveInvs();apiSetInv(iv);renderTabMas();toast('Listo: el precio se actualiza solo ✓');apiCots(true);
}
async function addInv(aMano){
  const el=document.getElementById('inv-new');const n=(el&&el.value||'').trim();
  if(!n){if(el)el.focus();toast('Poné un nombre');return;}
  if(!aMano&&document.getElementById('inv-new-t').value==='cripto'){
    clearTimeout(INV_T);
    const r=Cotiza.exacta(Cotiza.comunes(n),n)?Cotiza.comunes(n):await Cotiza.buscar(n),m=Cotiza.exacta(r,n);
    if(m){addInvCripto(m.cl,m.ticker,m.name);return;}
    if(r&&r.length){invSug(r,'<button type="button" class="chip" onclick="addInv(true)">Ninguna: cargarla a mano</button>');toast('Elegí cuál es');return;}
    if(!document.getElementById('inv-new'))return;  // cambió de pantalla mientras buscaba
  }
  const iv={id:'inv'+Date.now().toString(36),name:n,ticker:'',isin:'',tipo:document.getElementById('inv-new-t').value,exch:'',cur:document.getElementById('inv-new-c').value,qty:1,buyPrice:0,fee:0,totalCost:0,curPrice:0,broker:'',buyDate:'',note:''};
  S.invs.push(iv);dejarAbierta('inv');saveInvs();apiSetInv(iv);renderTabMas();toast('Inversión agregada ✓');
}
function delInv(id){
  const iv=S.invs.find(x=>x.id===id);if(!iv)return;
  confirmar('¿Quitar «'+iv.name+'»?','Se borra con sus montos. No se puede deshacer.','Quitar',()=>{
    S.invs=S.invs.filter(x=>x.id!==id);if(S.invSel===id)S.invSel=null;saveInvs();apiDelInv(id);renderTabMas();toast('Quitada');
  });
}

// ── Presupuesto ──
function buildBudgetEditor(){
  const buds=vigenteBudgets(curMonthFirst());
  let h=`<p class="ed-hint">Un tope por mes para cada categoría. Rige desde este mes; lo anterior queda como historial.${ay('tope')}</p>`;
  CAT_E.forEach((c,i)=>{
    const b=buds[c.k];
    h+=`<div class="bset-row"><span class="bset-ico" aria-hidden="true">${c.i}</span><label class="bset-name" for="bud-${i}">${esc(c.k)}${b&&b.fijo?'<span class="fijo-tag">fijo</span>':''}</label><input id="bud-${i}" type="text" class="bset-inp" value="${b?montoTxt(b.monto):''}" placeholder="0" inputmode="decimal" autocomplete="off" oninput="campoMonto(this)" onchange="setBudgetInp('${ja(c.k)}',this.value)"><span class="bset-cur">${esc(CUR.sym)}/mes</span></div>`;
  });
  return h;
}

// ── Categorías ──
function catArr(t){return t==='I'?P.catsI:P.catsE}
function buildCatEditor(){
  const t=S.catTab||'E',arr=catArr(t),act=arr.filter(c=>!c.arch),arch=arr.filter(c=>c.arch);
  const sug=(t==='I'?SUG_INGRESOS:SUG_GASTOS).filter(s=>!arr.some(c=>c.k.toLowerCase()===s.k.toLowerCase()));
  const tab=(k,n,c)=>`<button type="button" role="tab" aria-selected="${t===k}" class="seg-b${t===k?' on':''}" onclick="setCatTab('${k}')">${n} <span class="seg-n">${c}</span></button>`;
  let h=`<div class="seg" role="tablist" aria-label="Tipo de categoría">${tab('E','Gastos',CAT_E.length)}${tab('I','Ingresos',CAT_I.length)}</div>`;
  h+=`<p class="ed-hint">Tocá el ícono o el nombre para cambiarlo. Si la renombrás, se actualiza en todos tus movimientos. Con ↑ la subís y con ✕ la sacás de la lista: lo que ya anotaste queda.</p>`;
  act.forEach((c,i)=>{
    const k=ja(c.k);
    h+=`<div class="ed-row">
      <input class="conf-inp ed-ico" value="${esc(c.i)}" aria-label="Ícono de ${esc(c.k)}" onchange="catIcon('${t}','${k}',this.value)">
      <input class="conf-inp ed-name" value="${esc(c.k)}" maxlength="28" aria-label="Nombre de ${esc(c.k)}" onchange="catRename('${t}','${k}',this.value)">
      <button type="button" class="ed-btn" onclick="catMove('${t}','${k}',-1)" aria-label="Subir ${esc(c.k)}"${i?'':' disabled'}>↑</button>
      <button type="button" class="ed-btn ed-x" onclick="catArch('${t}','${k}')" aria-label="Archivar ${esc(c.k)}" title="Deja de aparecer al cargar. Tus movimientos con esta categoría quedan igual.">✕</button></div>`;
  });
  h+=`<div class="ed-row ed-new"><input id="cat-new-i" class="conf-inp ed-ico" placeholder="🏷️" aria-label="Ícono de la nueva categoría"><input id="cat-new-n" class="conf-inp ed-name" maxlength="28" placeholder="Nueva categoría" aria-label="Nombre de la nueva categoría" onkeydown="if(event.key==='Enter')catAdd('${t}')"><button type="button" class="conf-btn" onclick="catAdd('${t}')">Agregar</button></div>`;
  if(sug.length)h+=`<div class="ed-sub">Ideas</div><div class="sug-chips">${sug.map(s=>`<button type="button" class="chip" onclick="catAddSug('${t}','${ja(s.k)}')">+ ${s.i} ${esc(s.k)}</button>`).join('')}</div>`;
  if(arch.length)h+=`<div class="ed-sub">Archivadas</div><div class="sug-chips">${arch.map(c=>`<button type="button" class="chip" onclick="catUnarch('${t}','${ja(c.k)}')" title="Volver a usarla">↺ ${c.i} ${esc(c.k)}</button>`).join('')}</div>`;
  return h;
}
function setCatTab(t){S.catTab=t;renderTabMas();}
function catsCambiaron(){guardarPerfil();aplicarPerfil();renderTabMas();}
function catNameOk(t,n,skipK){
  if(!n){toast('Poné un nombre');return false;}
  const dup=catArr(t).find(c=>c.k!==skipK&&c.k.toLowerCase()===n.toLowerCase());
  if(dup){toast(dup.arch?'Ya la tenés, archivada: recuperala abajo':'Ya tenés una con ese nombre');return false;}
  return true;
}
function catAdd(t){
  const ni=document.getElementById('cat-new-n'),ii=document.getElementById('cat-new-i');
  const n=(ni.value||'').trim().slice(0,28),ic=unIcono(ii.value)||'🏷️';
  if(!catNameOk(t,n)){ni.focus();return;}
  catArr(t).push({k:n,i:ic,c:nuevoColor()});catsCambiaron();toast('Agregada ✓');
}
function catAddSug(t,k){
  const s=(t==='I'?SUG_INGRESOS:SUG_GASTOS).find(x=>x.k===k);if(!s||!catNameOk(t,s.k))return;
  catArr(t).push({k:s.k,i:s.i,c:nuevoColor()});catsCambiaron();toast('Agregada ✓');
}
function catIcon(t,k,v){const c=catArr(t).find(x=>x.k===k),ic=unIcono(v);if(!c||!ic){renderTabMas();return;}c.i=ic;catsCambiaron();}
async function catRename(t,k,v){
  const c=catArr(t).find(x=>x.k===k);if(!c)return;
  const n=(v||'').trim().slice(0,28);if(n===k)return;
  if(!catNameOk(t,n,k)){renderTabMas();return;}
  c.k=n;guardarPerfil();
  const tipo=t==='I'?'INGRESO':'EGRESO';
  await af({action:'renamecat',from:k,to:n,tipo});
  renombrarEnCache(k,n,tipo);
  if(S.cat===k)S.cat=n;if(S.rfCat===k)S.rfCat=n;
  aplicarPerfil();renderTabMas();toast('Renombrada en todos tus movimientos ✓');
}
// La caché de la app también se actualiza, así el dashboard no muestra el nombre viejo.
function renombrarEnCache(from,to,tipo){
  const fix=a=>{let ch=false;(a||[]).forEach(m=>{if(m.categoria===from&&m.tipo===tipo){m.categoria=to;ch=true}});return ch};
  Object.keys(localStorage).filter(k=>k.indexOf('fin_m_')===0).forEach(k=>{try{const a=JSON.parse(localStorage.getItem(k)||'[]');if(fix(a))localStorage.setItem(k,JSON.stringify(a))}catch(e){}});
  fix(S.movs);
  if(tipo==='EGRESO'){
    S.budsheet.forEach(b=>{if(b.categoria===from)b.categoria=to});saveBudSheet();
    S.fijos.forEach(f=>{if(f.categoria===from)f.categoria=to});saveFijos();
  }
}
function catArch(t,k){
  const arr=catArr(t);
  if(arr.filter(c=>!c.arch).length<=1){toast('Tiene que quedar al menos una');return;}
  const c=arr.find(x=>x.k===k);if(!c)return;
  c.arch=true;
  if(t==='E'){const b=vigenteBudgets(curMonthFirst())[k];if(b&&b.monto>0)apiSetBudget(k,0);}
  catsCambiaron();toast('Archivada · lo que ya cargaste queda igual');
}
function catUnarch(t,k){const c=catArr(t).find(x=>x.k===k);if(c){delete c.arch;catsCambiaron();toast('De vuelta ✓');}}
function catMove(t,k,d){
  const arr=catArr(t),act=arr.filter(c=>!c.arch),i=act.findIndex(c=>c.k===k),j=i+d;
  if(i<0||j<0||j>=act.length)return;
  const a=arr.indexOf(act[i]),b=arr.indexOf(act[j]);[arr[a],arr[b]]=[arr[b],arr[a]];catsCambiaron();
}

// ── Métodos de pago ──
function buildMetEditor(){
  const sug=SUG_METODOS.filter(s=>!P.metodos.some(m=>m.k.toLowerCase()===s.k.toLowerCase()));
  let h=`<p class="ed-hint">Con qué pagás o cobrás. Si dejás uno solo, la app no te lo pregunta al cargar.</p><div class="sug-chips">`;
  h+=P.metodos.map(m=>`<span class="chip s met-on">${m.i} ${esc(m.k)}<button type="button" class="chip-x" onclick="metDel('${ja(m.k)}')" aria-label="Quitar ${esc(m.k)}">✕</button></span>`).join('')+'</div>';
  if(sug.length)h+=`<div class="ed-sub">Ideas</div><div class="sug-chips">${sug.map(s=>`<button type="button" class="chip" onclick="metAdd('${ja(s.k)}','${ja(s.i)}')">+ ${s.i} ${esc(s.k)}</button>`).join('')}</div>`;
  h+=`<div class="ed-row ed-new"><input id="met-new" class="conf-inp ed-name" maxlength="24" placeholder="Otro (ej: tarjeta del banco)" aria-label="Nuevo método de pago" onkeydown="if(event.key==='Enter')metAddNew()"><button type="button" class="conf-btn" onclick="metAddNew()">Agregar</button></div>`;
  return h;
}
function metsCambiaron(){guardarPerfil();aplicarPerfil();renderTabMas();}
function metAdd(k,i){if(P.metodos.some(m=>m.k.toLowerCase()===k.toLowerCase())){toast('Ya lo tenés');return;}P.metodos.push({k,i:i||'💳'});metsCambiaron();toast('Agregado ✓');}
function metAddNew(){const el=document.getElementById('met-new'),k=(el.value||'').trim().slice(0,24);if(!k){toast('Poné un nombre');el.focus();return;}metAdd(k,'💳');}
function metDel(k){
  if(P.metodos.length<=1){toast('Tiene que quedar al menos uno');return;}
  P.metodos=P.metodos.filter(m=>m.k!==k);if(S.metf===k)S.metf='todos';
  metsCambiaron();toast('Quitado · lo que ya cargaste lo conserva');
}

// ── Perfil y ajustes ──
function sw(id,t,s,on,fn){return `<label class="sw-row" for="${id}"><span class="sw-txt"><span class="sw-t">${t}</span><span class="sw-s">${s}</span></span><input type="checkbox" role="switch" class="sw" id="${id}"${on?' checked':''} onchange="${fn}"></label>`}
function buildAjustes(){
  const goalCurs=[CUR.code,'USD'];
  return `
  <div class="conf-block"><label class="conf-lbl" for="c-nombre">Tu nombre</label><div class="conf-row-i"><input class="conf-inp-s" id="c-nombre" value="${esc(P.nombre)}" maxlength="30" placeholder="Cómo te llamamos" autocomplete="given-name" onkeydown="if(event.key==='Enter')saveNombre()"><button type="button" class="conf-btn" onclick="saveNombre()">OK</button></div></div>
  <div class="conf-block"><label class="conf-lbl" for="c-goal">Meta de ahorro mensual</label><div class="conf-row-i"><input class="conf-inp-s" type="text" inputmode="decimal" autocomplete="off" oninput="campoMonto(this)" id="c-goal" value="${S.goal.amt?montoTxt(S.goal.amt):''}" placeholder="0"><select class="conf-inp-s goal-cur" id="c-gcur" aria-label="Moneda de la meta">${goalCurs.map(c=>`<option${S.goal.cur===c?' selected':''}>${c}</option>`).join('')}</select><button type="button" class="conf-btn" onclick="saveGoal()">OK</button></div></div>
  <div class="conf-block"><label class="conf-lbl" for="c-usd">Precio del dólar (se actualiza solo)</label><div class="conf-row-i"><span class="conf-unit">1 USD =</span><input class="conf-inp-s" type="text" inputmode="decimal" autocomplete="off" id="c-usd" value="${montoTxt(S.usdRate)}"><span class="conf-unit">${CUR.code}</span><button type="button" class="conf-btn" onclick="saveRate()">OK</button></div></div>
  ${typeof planAjustesHTML==='function'?planAjustesHTML():''}
  <div class="conf-block"><div class="conf-lbl">Tu cuenta</div>
    ${Cuenta.sesion()?`<div class="conf-sub">Email</div><div class="conf-ro">${esc(Cuenta.sesion().user.email)}</div><div class="conf-note">Es con el que entrás a la app.</div>${DB.estado().activo?`<div class="conf-note sync-estado" id="sync-estado" aria-live="polite">${esc(syncTexto())}</div>`:''}`
    :`<label class="conf-sub" for="c-email">Email</label><input class="conf-inp" id="c-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" placeholder="nombre@gmail.com" value="${esc(P.contacto&&P.contacto.email||'')}">`}
    <label class="conf-sub" for="c-tel">Celular</label><div class="conf-row-i" style="margin-top:0"><input class="conf-inp-s" id="c-tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="099 123 456" value="${esc(telVivo(P.contacto&&P.contacto.tel||''))}" aria-describedby="c-tel-err" oninput="campoTel(this);document.getElementById('c-tel-err').textContent=''" onblur="document.getElementById('c-tel-err').textContent=this.value.trim()?telFalta(this.value):''"><button type="button" class="conf-btn" onclick="saveContacto()">OK</button></div><div class="ob-err" id="c-tel-err" role="alert"></div>
    ${sw('sw-promos','Promos y tips por email','Promos exclusivas y tips de finanzas. Te das de baja cuando quieras.',!!(P.contacto&&P.contacto.promos),'setPromos(this.checked)')}
    ${Cuenta.sesion()&&Cuenta.modo()==='real'?`<button type="button" class="conf-line" onclick="cambiarContrasena()"><span class="cl-t">Cambiar contraseña</span><span class="cl-s">Elegís una nueva, sin esperar ningún email.</span></button>`:''}
    ${Cuenta.sesion()?`<button type="button" class="conf-line" onclick="cerrarSesion()"><span class="cl-t">Cerrar sesión</span><span class="cl-s">${DB.estado().activo?'Tus datos quedan guardados en tu cuenta.':'Tus datos quedan en este celular.'}</span></button>`:''}
  </div>
  <div class="conf-block">
    ${sw('sw-inv','Seguir mis inversiones','Suma la sección de inversiones en Más.',P.modulos.inv,"setModulo('inv',this.checked)")}
    ${sw('sw-hide','Abrir con los montos ocultos','Para mirar la app en público sin que se vean tus números.',P.hideBal,'setHideDef(this.checked)')}
  </div>
  <div class="conf-block"><div class="conf-lbl">Tu app</div>
    ${instAjustesHTML()}
    <button type="button" class="conf-line" onclick="exportarDatos()"><span class="cl-t">⬇️ Exportar mis movimientos</span><span class="cl-s">Un archivo para abrir en Excel o Google Sheets.</span></button>
    <button type="button" class="conf-line" onclick="rehacerOnboarding()"><span class="cl-t">✨ Volver a armarla</span><span class="cl-s">Repasás las preguntas del inicio. Tus movimientos y gastos fijos no se tocan.</span></button>
    <button type="button" class="conf-line danger" onclick="empezarDeCero()"><span class="cl-t">Borrar todo y empezar de cero</span><span class="cl-s">${DB.estado().activo?'Movimientos, fijos, topes, inversiones y configuración, en tu cuenta y en este celular.':'Movimientos, fijos, topes, inversiones y configuración de este dispositivo.'}</span></button>
  </div>`;
}
function saveNombre(){P.nombre=(document.getElementById('c-nombre').value||'').trim().slice(0,30);guardarPerfil();aplicarPerfil();toast('Guardado ✓');}
// Contacto: se edita acá. Email y celular son obligatorios (para borrarlos está "Borrar todo").
function saveContacto(){
  const ce=document.getElementById('c-email');
  const e=ce?(ce.value||'').trim().toLowerCase():(P.contacto&&P.contacto.email||''),tr=(document.getElementById('c-tel').value||'').trim();
  if(!emailOk(e)){toast(e?'Revisá el email':'Falta tu email');document.getElementById('c-email').focus();return;}
  const t=telNorm(tr);
  if(!t){document.getElementById('c-tel-err').textContent=telFalta(tr);document.getElementById('c-tel').focus();return;}
  const a=P.contacto||{};
  P.contacto=Object.assign({},a,{email:e,tel:t,fecha:a.fecha||new Date().toISOString(),via:a.via||'ajustes'});
  if(!('promos' in P.contacto))Object.assign(P.contacto,{promos:false,promosTexto:OB_TXT_PROMOS,promosFecha:new Date().toISOString()});
  guardarPerfil();contactoEnCuenta();renderTabMas();toast('Guardado ✓');
}
// El celular y el permiso de promos también están en los datos de la cuenta (se guardan al crearla): si cambian acá, cambian allá.
// Se compara también al abrir la app, por si la vez anterior no había conexión.
function contactoEnCuenta(){
  const s=Cuenta.sesion(),c=P&&P.contacto;if(!s||s.modo!=='real'||!c||!c.email)return;
  const m=s.user.meta||{},d={};
  if(!!m.promos!==!!c.promos){d.promos=!!c.promos;d.promos_texto=c.promosTexto||'';}
  if(c.tel&&m.telefono!==c.tel)d.telefono=c.tel;
  if(Object.keys(d).length)Cuenta.guardarDatos(d);
}
function setPromos(v){
  if(!P.contacto||!P.contacto.email){toast('Primero guardá tu email');renderTabMas();return;}
  // Cada cambio queda registrado con el texto que se mostró y la fecha.
  Object.assign(P.contacto,{promos:!!v,promosTexto:OB_TXT_PROMOS,promosFecha:new Date().toISOString()});
  guardarPerfil();contactoEnCuenta();toast(v?'Te vamos a mandar promos y tips ✓':'Listo, no te mandamos más promos');
}
function saveGoal(){
  const a=montoDe(document.getElementById('c-goal').value),c=document.getElementById('c-gcur').value;
  P.goal={amt:a,cur:c};S.goal=P.goal;guardarPerfil();toast(a?'Meta guardada ✓':'Meta quitada');renderTabMas();
}
function saveRate(){
  let r=montoDe(document.getElementById('c-usd').value);
  if(r>PAIS.usd*100)r/=1000;  // 40.125 es 40 con 125 milésimos, no cuarenta mil
  if(!(r>0)){toast('Poné un número mayor a 0');return;}
  S.usdRate=r;try{localStorage.setItem(rateKey(),r)}catch(e){}
  const b=document.getElementById('rate-badge');if(b)b.textContent='Dólar '+fmtRate(r);
  toast('Tipo de cambio actualizado');renderTabMas();
}
function setModulo(k,v){P.modulos[k]=!!v;guardarPerfil();if(v)apiInvs();renderTabMas();toast(v?'Inversiones activadas':'Inversiones ocultas · no se borró nada');}
function setHideDef(v){P.hideBal=!!v;guardarPerfil();toast(v?'Va a abrir con los montos ocultos':'Va a abrir con los montos a la vista');}
function empezarDeCero(){
  const nube=DB.estado().activo;
  const sub=nube?'Se borran tus movimientos, gastos fijos, topes, inversiones, tu celular y la configuración, en tu cuenta y en este celular. Tu cuenta sigue: entrás con tu email y empezás de cero. Para borrar también la cuenta, escribinos: el email está en Privacidad. No se puede deshacer.'
    :'Se borran tus movimientos, gastos fijos, topes, inversiones, tu email y celular y la configuración de este dispositivo. No se puede deshacer.';
  const f=PLAN_EST&&PLAN_EST.fila,paga=nube&&f&&f.estado==='authorized'&&f.proximo_cobro;
  confirmar('¿Borrar todo?',sub+(paga?' Tu plan sigue activo y se sigue cobrando: si no lo querés, cancelalo antes.':''),'Borrar todo',async()=>{
    // Con cuenta, primero se borra en la cuenta: si no hay internet no se borra nada (si no, volvería a bajar).
    if(nube){const r=await DB.borrarCuenta();if(!r.ok){toast(r.motivo==='red'?'Sin conexión: para borrar todo necesitás internet':'No se pudo borrar. Probá de nuevo en un rato');return;}
      await Cuenta.guardarDatos({telefono:'',promos:false});}
    await Cuenta.salir();
    await af({action:'reset'});
    Object.keys(localStorage).filter(k=>k.indexOf('fin_')===0).forEach(k=>localStorage.removeItem(k));
    location.reload();
  });
}

function toggleIngDetalle(){
  const el=document.getElementById('dash-ing-detail');
  const chev=document.getElementById('ing-chev');
  if(!el)return;
  const show=el.style.display==='none';
  el.style.display=show?'block':'none';
  if(chev)chev.textContent=show?'▴':'▾';
}
function toggleCatDetail(id){
  const el=document.getElementById('detail-'+id);
  const chev=document.getElementById('chev-'+id);
  if(!el)return;
  const show=el.style.display==='none';
  el.style.display=show?'block':'none';
  if(chev)chev.textContent=show?'▴':'▾';
}
function toggleCollapse(id){
  const el=document.getElementById('col-'+id);if(!el)return;
  el.classList.toggle('open');
  const hb=el.querySelector('.collapse-hdr');if(hb)hb.setAttribute('aria-expanded',el.classList.contains('open'));
  const opens=JSON.parse(localStorage.getItem('fin_opens')||'{}');
  opens[id]=el.classList.contains('open');
  try{localStorage.setItem('fin_opens',JSON.stringify(opens));}catch(e){}
}

// Acá la coma siempre es decimal: hay cantidades como 1,234 (y así se muestran al volver a abrir).
function invNum(v){const s=String(v||'');return s.includes(',')&&!s.includes('.')?parseFloat(s.replace(/[^\d,]/g,'').replace(',','.'))||0:montoDe(s)}
function updInv(id,f,v){const iv=S.invs.find(x=>x.id===id);if(iv){const s=String(v||'').trim();iv[f]=iv.cl&&f==='qty'&&/^\d*\.\d+$/.test(s)?parseFloat(s):invNum(v);iv.totalCost=invCost(iv);saveInvs();apiSetInv(iv);renderTabMas();}}
function updInvTxt(id,f,v){const iv=S.invs.find(x=>x.id===id);if(iv){iv[f]=String(v||'').trim();saveInvs();apiSetInv(iv);renderTabMas();}}
function setBudgetInp(cat,v){const n=montoDe(v);apiSetBudget(cat,n);toast(n>0?'Tope guardado ✓':'Tope quitado');}

// ── NAV ───────────────────────────────────────────────────────────
function prevM(){S.month--;if(S.month<1){S.month=12;S.year--;}S._prefetchedKey=null;renderML();loadMovs();}
function nextM(){S.month++;if(S.month>12){S.month=1;S.year++;}S._prefetchedKey=null;renderML();loadMovs();}
function setTab(t){
  S.tab=t;[0,1,2,3].forEach(i=>{const el=document.getElementById('nav'+i);if(el)el.className='nav-item'+(t===i?' a':'')});
  document.getElementById('period-bar').className='period-bar'+(t===1?' vis':'');
  document.getElementById('met-bar').className='met-bar'+(t===1?' vis':'');
  // Mes actual está clavado al mes calendario: sin flechas. En Más el mes no cambia nada: no se muestra.
  document.querySelectorAll('.mn-btn').forEach(b=>b.style.visibility=t===3||t===2?'hidden':'visible');
  document.getElementById('mlbl').style.visibility=t===2?'hidden':'visible';
  renderML();
  if(t===3){apiBudgets();apiFijos();}
  if(t===1&&TOUR_I<0&&gastosAnotados()>=UMBRAL_AN)try{localStorage.setItem('fin_vio_an','1')}catch(e){}
  if(t===2){apiInvs();apiCots();}
  renderContent();
}

// ── FORM MOV ──────────────────────────────────────────────────────
function openAddTipo(tipo){openAdd();setTipo(tipo);}
function openAdd(){
  cambioDia();S.editId=null;S.editOM=null;S.editOY=null;S.npStr='';S.cuotas=1;S.cuotaOtra=false;renderAmtNum();
  setTipo('EGRESO');S.fmod='h';renderFechaChips();setMet(metUlt());
  document.getElementById('f-motivo').value='';document.getElementById('f-nota').value='';
  document.getElementById('del-btn').style.display='none';
  document.getElementById('form-ttl').textContent='Nuevo movimiento';document.getElementById('mov-ok').textContent='Guardar';
  movDetalle(false);S.recSel='';document.getElementById('mov-rec').classList.remove('ver');renderRecientes();document.getElementById('mov-body').scrollTop=0;
  document.getElementById('ov-form').classList.add('open');
}
// Fecha y nota: atrás de un toque al anotar; abiertos al editar.
function movDetalle(v){
  const d=document.getElementById('mov-det'),b=document.getElementById('mov-mas'),abre=v===undefined?d.hidden:v;
  d.hidden=!abre;b.setAttribute('aria-expanded',abre);b.classList.toggle('on',abre);movMasTxt();
  if(v===undefined&&abre)d.scrollIntoView({block:'start',behavior:'smooth'});
}
function movMasTxt(){
  const el=document.getElementById('mov-mas-t');if(!el)return;
  const f=S.fmod==='h'?'Hoy':S.fmod==='a'?'Ayer':S.fcust?new Date(S.fcust+'T12:00').toLocaleDateString(CUR.loc,{day:'numeric',month:'short'}):'Hoy';
  el.textContent='📅 '+f;
}
function openEdit(id){
  const m=S.movs.find(x=>x.id===id);if(!m)return;
  S.editId=id;const{m:mo,y}=mFrom(m.fecha);S.editOM=mo;S.editOY=y;
  S.npStr=String(m.monto);renderAmtNum();setTipo(m.tipo);S.cat=m.categoria;renderCatGrid();
  if(m.fecha===todayS())S.fmod='h';else if(m.fecha===yestS())S.fmod='a';else{S.fmod='o';S.fcust=m.fecha;}
  renderFechaChips();setMet(m.metodo||metDef());
  document.getElementById('f-motivo').value=m.motivo||'';document.getElementById('f-nota').value=m.nota||'';
  document.getElementById('del-btn').style.display='block';
  document.getElementById('form-ttl').textContent='Editar movimiento';document.getElementById('mov-ok').textContent='Guardar cambios';
  movDetalle(true);renderRecientes();document.getElementById('mov-body').scrollTop=0;
  document.getElementById('ov-form').classList.add('open');
}
function closeOv(e,id){if(e&&e.target.id!==id)return;document.getElementById(id).classList.remove('open')}
function setTipo(t){
  S.tipo=t;document.getElementById('tb-e').className='type-btn'+(t==='EGRESO'?' ae':'');document.getElementById('tb-i').className='type-btn'+(t==='INGRESO'?' ai':'');
  // En un gasto la categoría se elige: si viniera una marcada, quien no la mira guarda todo ahí y el análisis miente.
  const cats=t==='INGRESO'?CAT_I:CAT_E;S.catTodas=false;S.catUso=usoCats(t);
  if(!S.editId||!cats.some(c=>c.k===S.cat))S.cat=t==='INGRESO'||cats.length===1?cats[0].k:'';
  renderCatGrid();renderCuotas();renderRecientes();
}
// Lo que ya anotó ("Ta-Ta", "STM"), para tocarlo: pone la descripción, la categoría y la forma de pago de la última vez.
// Solo al anotar algo nuevo. Si escribe, quedan las que coinciden. En un celular bajo aparece al tocar la descripción (estilos.css).
function movs2Meses(){const x=mesActualCtx();return[...(lc(x.pm,x.py)||[]),...dataFor(x.cm,x.cy)]}
function renderRecientes(){
  const el=document.getElementById('mov-rec'),t=document.getElementById('f-motivo').value.trim(),q=normTxt(t),sel=!!t&&S.recSel===t;
  const todas=S.editId?[]:descRecientes(movs2Meses(),S.tipo,S.tipo==='INGRESO'?CAT_I:CAT_E,S.fijos,60);
  const ver=todas.filter(r=>sel||!t||normTxt(r.t).includes(q)).slice(0,8),x=el.scrollLeft;
  if(sel&&!ver.some(r=>r.t===t))ver.unshift(...todas.filter(r=>r.t===t));
  S.recientes=ver;el.hidden=!ver.length;
  el.innerHTML=ver.map((r,i)=>`<button type="button" class="rec-chip${sel&&r.t===t?' s':''}" aria-pressed="${sel&&r.t===t}" onclick="usarReciente(${i})"><span aria-hidden="true">${ICO[r.cat]||'📌'}</span><span class="rec-t">${esc(r.t)}</span></button>`).join('');
  el.scrollLeft=x;
}
function usarReciente(i){
  const r=S.recientes[i],inp=document.getElementById('f-motivo');if(!r)return;
  const saca=S.recSel===r.t&&inp.value.trim()===r.t;  // tocarla de nuevo la saca
  S.recSel=saca?'':r.t;inp.value=S.recSel;inp.blur();
  if(!saca){S.cat=r.cat;renderCatGrid();if(P.metodos.some(m=>m.k===r.met))setMet(r.met);}
  renderRecientes();
}
// Cuántas veces se usó cada categoría este mes y el anterior.
function usoCats(t){const n={};movs2Meses().forEach(m=>{if(m.tipo===t)n[m.categoria]=(n[m.categoria]||0)+1});return n}
function renderCatGrid(){
  const cats=S.tipo==='INGRESO'?CAT_I:CAT_E;const sc=S.tipo==='INGRESO'?'si':'se';
  const max=window.innerHeight>=740?12:8,ver=S.catTodas?cats:catsVista(cats,max,S.catUso,S.cat);  // dos filas, o tres en un celular alto
  const g=document.getElementById('catgrid');g.classList.remove('falta');
  g.innerHTML=ver.map(c=>`<button type="button" class="ccell${S.cat===c.k?' '+sc:''}" aria-pressed="${S.cat===c.k}" onclick="setCat('${ja(c.k)}')"><span class="cico" aria-hidden="true">${c.i}</span><span class="cname">${esc(c.k).replace(/\//g,'/<wbr>')}</span></button>`).join('')+
    (ver.length<cats.length?`<button type="button" class="ccell" onclick="verCats()" aria-label="Ver las otras ${cats.length-ver.length} categorías"><span class="cico" aria-hidden="true">⋯</span><span class="cname">Más</span></button>`:'');
}
function verCats(){S.catTodas=true;renderCatGrid()}
function setCat(k){S.cat=k;renderCatGrid()}
function setFecha(m){
  S.fmod=m;
  renderFechaChips();cuotaHint();
  if(m==='o'){
    const inp=document.getElementById('dhidden');
    if(inp){inp.value=S.fcust||todayS();setTimeout(()=>{try{inp.showPicker&&inp.showPicker();}catch(e){}},60);}
  }
}
function setFechaCustom(v){if(!v)return;S.fcust=v;S.fmod='o';renderFechaChips();cuotaHint()}
function renderFechaChips(){
  ['h','a','o'].forEach(d=>{const el=document.getElementById('dc-'+d);if(el){el.className='chip'+(S.fmod===d?' s':'');el.setAttribute('aria-pressed',S.fmod===d);}});
  const oTxt=document.getElementById('dc-o-text');
  const inp=document.getElementById('dhidden');
  if(S.fmod==='o'){
    if(inp)inp.style.display='block';
    if(S.fcust){const[y,m,dd]=S.fcust.split('-').map(Number);if(oTxt)oTxt.textContent='📅 '+new Date(y,m-1,dd).toLocaleDateString(CUR.loc,{day:'numeric',month:'short'});}
    else if(oTxt)oTxt.textContent='📅 Elegir';
  } else {
    if(inp)inp.style.display='none';
    if(oTxt)oTxt.textContent='📅 Elegir';
  }
  movMasTxt();
}
// Una tecla más: una sola coma, hasta dos centavos y diez caracteres.
function npMas(s,v){return(v==='.'&&s.includes('.'))||/\.\d\d$/.test(s)?s:(s==='0'&&v!=='.'?v:s+v).slice(0,10)}
function npP(v){S.npStr=npMas(S.npStr,v);renderAmtNum();}
function npDel(){S.npStr=S.npStr.slice(0,-1);renderAmtNum()}
function renderAmtNum(){cuotaHint();const s=S.npStr||'';if(!s){document.getElementById('amt-num').textContent='0';return}const pts=s.split('.');document.getElementById('amt-num').textContent=parseInt(pts[0]||'0').toLocaleString(CUR.loc)+(pts.length>1?','+(pts[1]||''):'');}

async function saveForm(){
  const amt=parseFloat(S.npStr)||0;
  if(!amt||amt<=0){toast('Ingresá un monto');return}
  if(!S.cat){toast('Elegí en qué gastaste');document.getElementById('mov-body').scrollTop=0;document.getElementById('catgrid').classList.add('falta');return}
  const fecha=getF();
  const m={id:S.editId||(Date.now()+Math.random().toString(36).slice(2,5)),fecha,tipo:S.tipo,categoria:S.cat,motivo:document.getElementById('f-motivo').value.trim()||S.cat,monto:amt,moneda:CUR.code,metodo:S.met,nota:document.getElementById('f-nota').value.trim()};
  const nCuotas=cuotasVisibles()?(S.cuotas||1):1;
  if(!S.editId&&S.tipo==='EGRESO')try{localStorage.setItem('fin_met',S.met)}catch(e){}
  closeOv(null,'ov-form');
  const dia=!S.editId&&cambioDia();if(dia)await dia;  // la ficha quedó abierta de un día para el otro
  if(!S.editId&&nCuotas>1){guardarCuotas(m,nCuotas);return;}
  if(S.editId){
    const{m:nm,y:ny}=mFrom(fecha);
    if(nm!==S.month||ny!==S.year){S.movs=S.movs.filter(x=>x.id!==S.editId);sc(S.movs);}
    apiUpd(m);toast('Actualizado ✓');
  } else {
    const{m:nm,y:ny}=mFrom(fecha);
    if(nm===S.month&&ny===S.year){apiAdd(m);toast(guardadoTxt());}
    else{const oc=lc(nm,ny);if(oc){oc.push(m);sc(oc,nm,ny);}af({action:'add',...m,month:nm,year:ny});renderContent();toast('Guardado en '+MESES[nm-1].toLowerCase()+' ✓');}
  }
}

// Al guardar, lo que cambió: cuánto tiene hoy. Con los montos ocultos, sin ingresos o en rojo, solo que se guardó.
function guardadoTxt(){
  const h=esMesActual()&&!S.hideBal?saldoHoy(S.movs,todayS()):null;
  return h&&h.ing&&h.hay>0?'✓ Hoy tenés '+fU(h.hay):'Guardado ✓';
}

// Botoncito "?" al lado de lo que confunde: una explicación corta en el mismo cartel de siempre, con un solo botón.
const AYUDAS={
  margen:['Te queda libre','Lo que te queda después de pagar tus fijos y separar tus topes. Si da negativo, fijate si anotaste tu sueldo.'],
  hoy:['Hoy tenés','Lo que te entró este mes menos lo que ya gastaste. Lo que te sobró de meses anteriores va aparte.'],
  cierre:['Proyectado a fin de mes','Con cuánto terminás el mes si pagás lo que falta y seguís gastando como hasta hoy. Los gastos grandes, como el alquiler, cuentan una sola vez.'],
  tope:['Qué es un tope','Lo máximo que querés gastar en algo por mes. Es opcional.'],
  cuotas:['Compras en cuotas','Anotá el total una sola vez. No anotes después el pago de la tarjeta: se contaría dos veces.'],
  clave:['Palabra clave','Si anotás un gasto de esa categoría con esta palabra, lo damos por pago. Ejemplo: luz.'],
  plan:['Pasar al anual','Cancelá el mensual y activá el anual: los días que ya tenés se suman.'],
  inv:['Cantidad y precio','¿Un plazo fijo? Dejá cantidad 1 y en Compra poné lo que invertiste.'],
};
function ay(k){return `<button type="button" class="ay" onclick="ayuda('${k}',event)" aria-label="Ayuda: ${AYUDAS[k][0]}">?</button>`}
function ayuda(k,e){
  if(e){e.preventDefault();e.stopPropagation();}
  confirmar(AYUDAS[k][0],AYUDAS[k][1],'Entendido',()=>{});
  document.getElementById('conf').classList.add('info');
  const b=document.getElementById('cc-ok');b.classList.add('neutro');setTimeout(()=>b.focus(),70);
}
// Diálogo de confirmación: el de siempre para borrar, o uno con texto propio (confirmar).
function abrirConf(t,sub,ok,no){document.getElementById('conf').classList.remove('info');document.getElementById('cc-cancel').textContent=no||'Cancelar';document.getElementById('cc-ok').classList.remove('neutro');document.getElementById('cc-ttl').textContent=t||'¿Eliminar?';document.getElementById('cc-sub').textContent=sub||'Esta acción no se puede deshacer.';document.getElementById('cc-ok').textContent=ok||'Eliminar';document.getElementById('conf').classList.add('open');setTimeout(()=>{const b=document.getElementById('cc-cancel');if(b)b.focus()},60);}
function confirmar(t,sub,ok,fn,no){S.pendDel=null;S.pendDelRec=null;S.pendFn=fn;abrirConf(t,sub,ok,no);}
function askDel(){
  const m=S.movs.find(x=>x.id===S.editId),q=m&&m.cuotas;
  S.pendDel=S.editId;S.pendDelRec=null;S.pendFn=null;
  if(q&&q.de>1)abrirConf('¿Eliminar la cuota '+q.n+' de '+q.de+'?','Se borra solo esta. Las otras quedan en sus meses: si querés sacarlas, borralas ahí.');
  else abrirConf();
}
function closeConf(){document.getElementById('conf').classList.remove('open');S.pendDel=null;S.pendDelRec=null;S.pendFn=null;}
function doDelete(){
  const delMov=S.pendDel,delRec=S.pendDelRec,fn=S.pendFn;
  document.getElementById('conf').classList.remove('open');
  S.pendDel=null;S.pendDelRec=null;S.pendFn=null;
  if(fn){fn();return;}
  if(delMov){closeOv(null,'ov-form');apiDel(delMov);toast('Eliminado');}
  else if(delRec){
    closeOv(null,'ov-rec');apiDelFijo(delRec);toast('Gasto fijo eliminado');
  }
}

let _tt;
function toast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('on');clearTimeout(_tt);_tt=setTimeout(()=>el.classList.remove('on'),2400);}

// ── SESIÓN ────────────────────────────────────────────────────────
// El onboarding corre una sola vez; después abre directo. Con Supabase se entra con email y contraseña
// (una vez por dispositivo) y la sesión queda guardada.
// chanchi.pages.dev/#gasto abre directo la ficha de anotar (también desde el ícono, dejándolo apretado en Android).
let GASTO_LINK=false;
function gastoLeer(){if(location.hash!=='#gasto')return false;try{history.replaceState(null,'',location.pathname+location.search)}catch(e){} return GASTO_LINK=true}
gastoLeer();
window.addEventListener('hashchange',()=>{if(gastoLeer()&&P&&P.onboarded&&!document.getElementById('app').hidden&&document.getElementById('ob').hidden)gastoLink()});
function gastoLink(){
  if(!GASTO_LINK||tourPendiente())return false;
  GASTO_LINK=false;setTab(0);openAddTipo('EGRESO');return true;
}
function entrarApp(){
  document.getElementById('app').hidden=false;
  S.hideBal=!!P.hideBal;
  aplicarPerfil();
  S.met=metDef();S.rfMet=metDef();
  diaNuevo();renderML();setTab(S.tab||0);
  loadMovs();fetchRate();apiBudgets();apiFijos();apiInvs();apiCots();
  nubeIniciar();DB.sincronizar();contactoEnCuenta();
  if(gastoLink())return;
  if(planLink())return;  // viene a ver o cancelar su plan: nada se le pone adelante
  // Recorrido de Chanchi que quedó sin terminar (por ejemplo, si recargó a mitad), o pedido con ?tour=1
  if(typeof tourPendiente==='function'&&tourPendiente()){S.tab=0;setTab(0);setTimeout(tourEmpezar,450);}
  // Cerró la app antes de responder el paso de la pantalla de inicio: se lo muestra una vez más.
  else if(instPendiente())instOfrecer();
}

// ── OTRO DÍA ──────────────────────────────────────────────────────
// La app del ícono queda abierta días. Al volver en otro día se dibuja de nuevo (Hoy, Ayer, lo que falta pagar) y, si cambió el mes y estabas
// en el que era el actual, se pasa al nuevo. Si estabas mirando otro mes, te quedás ahí.
let DIA_VISTO=todayS();
function diaNuevo(){
  const h=todayS(),[y,m]=DIA_VISTO.split('-').map(Number),[hy,hm]=h.split('-').map(Number);
  if(h===DIA_VISTO)return'';
  DIA_VISTO=h;S._pmf=false;S._prefetchedKey=null;
  if((hy===y&&hm===m)||S.month!==m||S.year!==y)return'dia';
  S.month=hm;S.year=hy;S.movs=lc(hm,hy)||[];return'mes';
}
function cambioDia(){
  if(!P||document.getElementById('app').hidden||(S.editId&&document.querySelector('#ov-form.open')))return;  // está en otra pantalla o editando uno: espera
  const c=diaNuevo();if(!c)return;
  renderML();
  if(c==='mes')return loadMovs();
  if(S.tab!==2)renderContent();
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')cambioDia()});
['focus','pageshow'].forEach(e=>window.addEventListener(e,()=>cambioDia()));

// ── CUENTA EN LA NUBE ─────────────────────────────────────────────
// Con proyecto de Supabase, lo que anotás se sube solo a tu cuenta (datos.js) y lo que cambiaste
// en otro celular aparece acá: al abrir la app, al volver a ella y cuando vuelve internet.
let _nube=false;
function nubeIniciar(){
  if(_nube||!DB.estado().activo)return;
  _nube=true;
  DB.alCambiar(nubeCambios);
  DB.alTerminar(syncPintar);
  window.addEventListener('online',()=>nubeVolver());
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')nubeVolver();});
}
// Vuelve a la app (la del ícono queda abierta días): se sincroniza y se revisan la sesión y el plan.
async function nubeVolver(){
  const r=await DB.sincronizar();
  if(document.getElementById('app').hidden||document.querySelector('.ov.open,.conf-dial.open'))return;  // está en otra pantalla o cargando algo
  if(r&&r.motivo==='sesion'){pwSinSesion();return;}
  const e=await planReleer();
  if(Plan.atrasado(e.fila))planRevisar();
}
function syncPintar(){const el=document.getElementById('sync-estado');if(el)el.textContent=syncTexto();}
function nubeCambios(c){
  // "Borrar todo" desde otro celular: acá también se arranca de cero. La sesión y lo que ya bajó de la cuenta (findb_) quedan.
  if(c.borrado&&!c.perfil&&P){
    Object.keys(localStorage).filter(k=>k.indexOf('fin_')===0&&k!=='fin_sesion'&&k!=='fin_plan_cache').forEach(k=>localStorage.removeItem(k));
    location.reload();return;
  }
  if(c.perfil&&c.perfil.onboarded&&P){const id=P.cuentaId;P=c.perfil;if(id&&!P.cuentaId)P.cuentaId=id;try{localStorage.setItem('fin_perfil',JSON.stringify(P))}catch(e){}aplicarPerfil();}
  // El mes que estás viendo se lee ya, y los otros que tenías a mano también: la racha y lo que falta pagar salen de ahí. El resto, cuando los abras.
  const actual=c.meses.some(x=>x.m===S.month&&x.y===S.year);
  const otros=c.meses.filter(x=>!(x.m===S.month&&x.y===S.year)&&lc(x.m,x.y)).map(x=>af({action:'get',month:x.m,year:x.y}).catch(()=>null)
    .then(r=>{if(r&&r.status==='ok')sc(r.data||[],x.m,x.y);else try{localStorage.removeItem(ck(x.m,x.y))}catch(e){}}));
  if(c.budgets)apiBudgets();if(c.fijos)apiFijos();if(c.invs)apiInvs();
  const pintar=()=>{if(S.tab!==1)renderContent();};
  const m=S.month,y=S.year;
  Promise.all(otros).then(()=>actual?af({action:'get',month:m,year:y}):null).then(r=>{if(r&&r.status==='ok'){sc(r.data||[],m,y);if(m===S.month&&y===S.year)S.movs=r.data||[];}pintar();});
}
// Más → Tu cuenta: dónde están tus datos.
function syncTexto(){
  const e=DB.estado(),n=e.pendientes===1?'1 cambio':e.pendientes+' cambios';
  if(e.problema==='sin_plan')return'Tus datos están en este celular. Se guardan en tu cuenta cuando se active tu plan.';
  if(e.pendientes&&e.problema)return'Hay '+n+' sin guardar en tu cuenta. '+(e.pendientes===1?'Está':'Están')+' en este celular: no borres los datos del navegador. '+(e.problema==='sesion'?'Para '+(e.pendientes===1?'guardarlo':'guardarlos')+', volvé a entrar a tu cuenta.'
    :'Probamos de nuevo '+(e.problema==='red'?'cuando vuelva la conexión.':'en un rato.'));
  if(e.pendientes)return'Guardando '+n+' en tu cuenta…';
  if(e.ultimo)return'✓ Todo guardado en tu cuenta. Lo ves igual desde otro celular.';
  return'Tus datos se guardan en tu cuenta: los ves igual desde otro celular.';
}

// ── INICIO ────────────────────────────────────────────────────────
// Se llama desde index.html cuando ya cargaron todos los scripts.
async function inicio(){
  document.addEventListener('touchstart',()=>{},{passive:true});  // sin esto, en el iPhone los botones no muestran que los tocaste
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){
      document.querySelectorAll('.ov.open').forEach(x=>x.classList.remove('open'));
      closeConf();motivosCerrar();
    }
  });
  P=leerPerfil();
  if(!P){const r=await af({action:'perfil'});if(r&&r.status==='ok'&&r.perfil&&r.perfil.onboarded){P=r.perfil;try{localStorage.setItem('fin_perfil',JSON.stringify(P))}catch(e){}}}
  await accesoInicio();
}
