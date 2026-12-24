// Lógica pura (sin S ni DOM). Testeada en tests/margen.test.js.
// ── COTIZACIONES (lógica pura) — testeada en tests/cotizaciones.test.js, sin S ni DOM ──
// cots = {id:[[AAAA-MM-DD, precio], …]} ordenado por fecha (viene de la capa de datos).
const INV_COL=['#2a78d6','#eb6834','#1baf7a','#eda100','#e87ba4','#6250d6'];  // un color fijo por posición, en orden
function isoAdd(iso,n){const p=String(iso).split('-');return new Date(Date.UTC(+p[0],+p[1]-1,+p[2])+n*864e5).toISOString().slice(0,10)}
function invLast(cots,id){const s=cots&&cots[id];return s&&s.length?s[s.length-1]:null}
// Línea de cada tarjeta: desde la compra, y al menos los últimos 90 días (para ver de dónde venía).
function invSerie(cots,iv,hoy){
  const s=(cots&&cots[iv.id])||[];
  const desde=[iv.buyDate||hoy,isoAdd(hoy,-90)].sort()[0];
  return s.filter(r=>r[0]>=desde);
}
// Gráfico conjunto: % contra el precio de compra, cada posición desde su fecha de compra
// (arranca en 0 % ese día) y recortado a `desde` (1M / 3M / desde compra).
function invPctSeries(cots,invs,desde){
  return invs.filter(iv=>iv.buyPrice>0&&iv.buyDate&&cots&&cots[iv.id]).map(iv=>{
    const from=[iv.buyDate,desde].sort()[1];
    const pct=p=>(p/iv.buyPrice-1)*100;
    const pts=cots[iv.id].filter(r=>r[0]>=from).map(r=>[r[0],pct(r[1])]);
    if(iv.buyDate>=desde)pts.unshift([iv.buyDate,0]);  // el día de compra: 0 % y, si hay, el cierre de ese día
    else{const prev=cots[iv.id].filter(r=>r[0]<desde).pop();if(prev)pts.unshift([desde,pct(prev[1])]);}
    return {id:iv.id,pts};
  }).filter(s=>s.pts.length);
}
// Líneas de la grilla del eje Y (en %): un paso redondo según el rango, siempre con el 0.
function pctTicks(mn,mx){
  const span=Math.max(mx-mn,1),step=[1,2,5,10,20,25,50,100].find(s=>span/s<=4)||200;
  const out=[];for(let v=Math.floor(mn/step)*step;v<=Math.ceil(mx/step)*step;v+=step)out.push(v+0);
  if(!out.includes(0))out.push(0);
  return out.sort((a,b)=>a-b);
}
// ── /COTIZACIONES

// ── ANOTAR Y PRINCIPAL (lógica pura) — testeada en tests/anotar.test.js ──
// Categorías que entran en la ficha sin bajar. Si no entran todas, quedan las que más se usan (y la elegida), en el orden de siempre:
// así cada una está en su lugar. Las demás, atrás de "Más".
function catsVista(cats,max,uso,sel){
  if(cats.length<=max)return cats;
  const pts=c=>c.k===sel?Infinity:(uso&&uso[c.k])||0;
  const ok=new Set(cats.map((c,i)=>({k:c.k,i,p:pts(c)})).sort((a,b)=>a.p===b.p?a.i-b.i:b.p-a.p).slice(0,max-1).map(x=>x.k));
  return cats.filter(c=>ok.has(c.k));
}
// Las descripciones que ya usó, para tocarlas en vez de escribirlas de nuevo. Cada una una sola vez, con la categoría y la forma de pago
// de la última vez. Primero las que más se repiten; si empatan, la más nueva. Afuera: las que son solo el nombre de la categoría, las cuotas,
// los gastos fijos (se pagan desde Mes actual) y las de una categoría que ya no está.
function descRecientes(movs,tipo,cats,fijos,max){
  const n=s=>normTxt(s).trim(),hay=new Set((cats||[]).map(c=>c.k)),fijo=new Set((fijos||[]).map(f=>n(f.nombre))),x={};
  (movs||[]).map((m,i)=>({m,i})).sort((a,b)=>String(b.m.fecha||'').localeCompare(String(a.m.fecha||''))||b.i-a.i).forEach(({m},o)=>{
    const t=String(m.motivo==null?'':m.motivo).trim(),k=n(t);
    if(m.tipo!==tipo||!k||k===n(m.categoria)||m.cuotas||!hay.has(m.categoria)||fijo.has(k))return;
    if(x[k])x[k].v++;else x[k]={v:1,o,t,cat:m.categoria,met:m.metodo||''};
  });
  return Object.values(x).sort((a,b)=>b.v-a.v||a.o-b.o).slice(0,max).map(({t,cat,met})=>({t,cat,met}));
}
// Lo que queda libre repartido en los días que faltan, contando hoy. Redondea para abajo: nunca dice de más.
function librePorDia(libre,day,dim){
  if(!(libre>0))return 0;
  const n=libre/Math.max(1,dim-day+1);
  return n>=100?Math.floor(n/10)*10:Math.floor(n);
}
// Lo que hay hoy: lo que entró menos lo que se gastó hasta hoy. Lo anotado con fecha de más adelante todavía no cuenta.
function saldoHoy(movs,hoy){
  let ing=0,egr=0;
  (movs||[]).forEach(m=>{if(String(m.fecha)>hoy)return;const v=parseFloat(m.monto)||0;if(m.tipo==='INGRESO')ing+=v;else if(m.tipo==='EGRESO')egr+=v;});
  return{ing,egr,hay:ing-egr};
}
// Lo que sobró (o faltó) en cada mes anterior al (y,m) que se mira, del más nuevo al más viejo, y la suma.
// Un mes con gastos y sin ningún ingreso no suma: no es que gastó de más, es que no anotó lo que cobró.
function mesesAnteriores(meses,y,m){
  const filas=(meses||[]).filter(x=>x.movs&&x.movs.length&&x.y*12+x.m<y*12+m).sort((a,b)=>b.y*12+b.m-a.y*12-a.m)
    .map(x=>{const s=saldoHoy(x.movs,'9999');return{y:x.y,m:x.m,hay:s.hay,sinIng:!s.ing}});
  return{filas,total:filas.reduce((a,f)=>a+(f.sinIng?0:f.hay),0),hay:filas.some(f=>!f.sinIng)};
}
// Días seguidos con algo anotado (o marcado "No gasté"). Si hoy todavía no anotó, la racha sigue viva: se cuenta hasta ayer.
function racha(dias,hoy){
  const[y,m,d]=hoy.split('-').map(Number),p=n=>String(n).padStart(2,'0');
  const hace=k=>{const x=new Date(y,m-1,d-k);return x.getFullYear()+'-'+p(x.getMonth()+1)+'-'+p(x.getDate())};
  const on=dias.has(hoy),dow=(new Date(y,m-1,d).getDay()+6)%7;
  let n=0;for(let k=on?0:1;dias.has(hace(k));k++)n++;
  return{n,hoy:on,semana:[...'LMMJVSD'].map((l,i)=>({l,on:i<=dow&&dias.has(hace(dow-i)),fut:i>dow}))};
}
// ── /ANOTAR Y PRINCIPAL

// ── FIJOS + MARGEN (lógica pura) — testeada en tests/margen.test.js, sin S ni DOM ──
function normTxt(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')}
// La clave tiene que arrancar una palabra; las de menos de 4 letras, ser la palabra entera
// ("ute" no tiene que matchear "utensilios"). Varias claves separadas por coma.
function claveMatch(motivo,clave){
  const t=normTxt(motivo);
  return normTxt(clave).split(',').map(k=>k.trim()).filter(Boolean).some(k=>{
    const ek=k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return new RegExp('(^|[^a-z0-9])'+ek+(k.length<4?'([^a-z0-9]|$)':'')).test(t);
  });
}
// Matchea por la clave y también por el nombre: pagar desde la lista anota el nombre como motivo.
function fijoPagado(f,movs){
  const clave=(f.clave||'')+','+(f.nombre||'');
  return (movs||[]).filter(m=>m.tipo==='EGRESO'&&m.categoria===f.categoria&&claveMatch(m.motivo,clave)).reduce((a,m)=>a+(parseFloat(m.monto)||0),0);
}
// Por fijo: lo pagado este mes, si sigue pendiente, y el estimado (lo pagado; si falta, lo más alto entre
// lo del mes anterior y el monto de la lista).
// Pagó la mitad o menos (500 de 2.000): es un pago parcial y sigue pendiente por la diferencia. Si pagó más de la mitad se toma
// como pago entero: las cuentas que cambian todos los meses (UTE, OSE) vienen por menos que lo anotado y no por eso falta plata.
function fijosEstado(fijos,movs,prevMovs){
  return (fijos||[]).map(f=>{
    const pagado=fijoPagado(f,movs),monto=parseFloat(f.monto)||0,parcial=pagado>0&&pagado<=monto/2,pend=pagado<=0||parcial;
    return{f,pagado,pend,parcial,est:parcial?monto-pagado:pend?Math.max(fijoPagado(f,prevMovs),monto):pagado};
  });
}
// margen = ingresos − egresos − fijos pendientes − lo que queda de cada tope variable.
// Las categorías marcadas fijas no reservan nada más allá de sus fijos.
function calcMargen(movs,buds,fijos,prevMovs){
  let ing=0,egr=0;const catT={};
  (movs||[]).forEach(m=>{const v=parseFloat(m.monto)||0;if(m.tipo==='INGRESO')ing+=v;else if(m.tipo==='EGRESO'){egr+=v;catT[m.categoria]=(catT[m.categoria]||0)+v;}});
  const items=fijosEstado(fijos,movs,prevMovs);
  const pendCat={};let falta=0,nPend=0;
  items.forEach(x=>{if(x.pend){falta+=x.est;nPend++;pendCat[x.f.categoria]=(pendCat[x.f.categoria]||0)+x.est;}});
  const resto={};let reservado=0;
  Object.keys(buds||{}).forEach(c=>{
    if(buds[c].fijo)return;
    resto[c]=Math.max(0,buds[c].monto-(catT[c]||0)-(pendCat[c]||0));
    reservado+=resto[c];
  });
  return{ing,egr,falta,reservado,margen:ing-egr-falta-reservado,nPend,items,resto,catT};
}
function simGasto(mg,monto,cat){
  const a=Math.max(0,parseFloat(monto)||0),deTope=Math.min(a,mg.resto[cat]||0);
  return{deTope,deMargen:a-deTope,margen:mg.margen-(a-deTope)};
}
// Proyección de una categoría que tiene fijos; null = sin fijos, vale la regla de siempre.
function proyCat(b,spent,its,dim,day){
  if(!its.length)return null;
  const pag=its.reduce((a,x)=>a+x.pagado,0),pen=its.reduce((a,x)=>a+(x.pend?x.est:0),0);
  return b.fijo?spent+pen:Math.max(0,spent-pag)*dim/day+pag+pen;
}
// Cierre probable = ingresos − egresos − fijos pendientes − variables al ritmo del mes.
// El ritmo sale de lo gastado en categorías no fijas (con o sin tope), sin contar los fijos ya pagados.
// r (de ritmoVar): lo variable y desde qué día se cuenta; sin r, todo lo que no es fijo, desde el 1.
function calcCierre(mg,buds,day,dim,r){
  const pagCat={};(mg.items||[]).forEach(x=>{pagCat[x.f.categoria]=(pagCat[x.f.categoria]||0)+x.pagado});
  let varT=0;
  Object.keys(mg.catT||{}).forEach(c=>{if(buds&&buds[c]&&buds[c].fijo)return;varT+=Math.max(0,mg.catT[c]-(pagCat[c]||0));});
  if(r)varT=r.total;
  const dias=r?day-r.desde+1:day,diario=dias>0?varT/dias:0,resta=Math.max(0,dim-day),resto=diario*resta;
  return{diario,resta,resto,cierre:mg.ing-mg.egr-mg.falta-resto};
}
// Lo que gasta día a día hasta hoy, para proyectar el resto del mes. Afuera quedan los fijos y las cuotas (se pagan una vez
// por mes), lo anotado con fecha de más adelante y los gastos grandes, de más del 15% de lo que entró (el alquiler que no se
// cargó como fijo, una heladera): pasan una vez, no todos los días. Si es su primer mes, se cuenta desde el primer gasto y no desde el 1:
// el que arrancó el 20 no gastó cero hasta ahí. null = menos de 3 días, todavía no dice nada.
function ritmoVar(movs,fijos,buds,conPrevio,day,hoy){
  const ing=(movs||[]).reduce((a,m)=>a+(m.tipo==='INGRESO'?parseFloat(m.monto)||0:0),0),grande=ing>0?ing*.15:Infinity;
  const v=(movs||[]).filter(m=>m.tipo==='EGRESO'&&String(m.fecha)<=hoy&&(parseFloat(m.monto)||0)<=grande&&!m.cuotas&&!(buds&&buds[m.categoria]&&buds[m.categoria].fijo)
    &&!(fijos||[]).some(f=>f.categoria===m.categoria&&claveMatch(m.motivo,(f.clave||'')+','+(f.nombre||''))));
  const desde=conPrevio?1:v.reduce((a,m)=>Math.min(a,parseInt(String(m.fecha).slice(8,10),10)||a),day);
  return day-desde<2?null:{desde,total:v.reduce((a,m)=>a+(parseFloat(m.monto)||0),0)};
}
// ── /FIJOS + MARGEN ──
