// Catálogo de sugerencias: lo que el onboarding y Ajustes ofrecen para elegir.
// Nada de esto es obligatorio: cada persona elige, renombra, agrega y archiva lo suyo.

// País → moneda, símbolo, formato de números y un tipo de cambio de arranque
// (se actualiza solo al abrir la app; esto es sólo para la primera vez sin conexión).
const PAISES=[
  {id:'UY',n:'Uruguay',f:'🇺🇾',cur:'UYU',sym:'$U',loc:'es-UY',usd:40,tel:'598'},
  {id:'AR',n:'Argentina',f:'🇦🇷',cur:'ARS',sym:'$',loc:'es-AR',usd:1400,tel:'54'},
  {id:'MX',n:'México',f:'🇲🇽',cur:'MXN',sym:'$',loc:'es-MX',usd:18,tel:'52'},
  {id:'CL',n:'Chile',f:'🇨🇱',cur:'CLP',sym:'$',loc:'es-CL',usd:950,tel:'56'},
  {id:'CO',n:'Colombia',f:'🇨🇴',cur:'COP',sym:'$',loc:'es-CO',usd:4000,tel:'57'},
  {id:'PE',n:'Perú',f:'🇵🇪',cur:'PEN',sym:'S/',loc:'es-PE',usd:3.7,tel:'51'},
  {id:'PY',n:'Paraguay',f:'🇵🇾',cur:'PYG',sym:'₲',loc:'es-PY',usd:7500,tel:'595'},
  {id:'ES',n:'España',f:'🇪🇸',cur:'EUR',sym:'€',loc:'es-ES',usd:0.92,tel:'34'},
  {id:'XX',n:'Otro país',f:'🌎',cur:'USD',sym:'US$',loc:'es-US',usd:1,tel:''},
];
function paisDe(id){return PAISES.find(p=>p.id===id)||PAISES[0]}

// Colores de categoría: se asignan al crearla y no cambian al reordenar.
const CAT_PAL=['#16a34a','#ea580c','#9333ea','#2563eb','#0891b2','#d97706','#e11d48','#7c3aed','#475569','#db2777','#1d4ed8','#059669','#c2410c','#0d9488','#65a30d','#be123c'];

// d:1 = viene marcada en el onboarding (lo más común).
const SUG_GASTOS=[
  // Ordenadas por cuánto pesan en el gasto del hogar uruguayo (IPC base oct-2022 del INE, ENGIH 2016-17).
  // d = viene marcada en el onboarding.
  {k:'Súper y almacén',i:'🛒',d:1},{k:'Comida afuera',i:'🍽️',d:1},{k:'Vivienda',i:'🏠',d:1},{k:'Servicios',i:'💡',d:1},
  {k:'Transporte',i:'🚌',d:1},{k:'Auto/Moto',i:'🚗'},{k:'Salud',i:'🏥',d:1},{k:'Cuidado personal',i:'✂️',d:1},
  {k:'Suscripciones',i:'📱',d:1},{k:'Salidas',i:'🍷'},{k:'Delivery',i:'🛵'},{k:'Ropa',i:'👕'},
  {k:'Hogar y limpieza',i:'🧽'},{k:'Educación',i:'📚'},{k:'Tarjeta/Deudas',i:'💳'},{k:'Impuestos',i:'🧾'},
  {k:'Mascotas',i:'🐾'},{k:'Deporte',i:'🏋️'},{k:'Hijos',i:'🧸'},{k:'Servicio doméstico',i:'🧹'},
  {k:'Viajes',i:'✈️'},{k:'Tecnología',i:'💻'},{k:'Regalos',i:'🎁'},{k:'Quiniela y juegos',i:'🎲'},
  {k:'Varios',i:'📦',d:1},
];
// t: con qué tipo de ingreso viene marcada (f = fijo, v = variable).
const SUG_INGRESOS=[
  {k:'Sueldo',i:'💼',t:'f'},{k:'Freelance/changas',i:'🖥️',t:'v'},{k:'Ventas',i:'🛍️',t:'v'},{k:'Aguinaldo',i:'🎄',t:'f'},
  {k:'Jubilación',i:'🧓'},{k:'Alquileres',i:'🏘️'},{k:'Inversiones',i:'📈'},{k:'Reintegros',i:'↩️'},{k:'Otros',i:'💰',t:'fv'},
];
const TIPOS_INGRESO=[
  {id:'f',i:'📅',n:'Fijos',s:'Cobro lo mismo todos los meses'},
  {id:'v',i:'🎢',n:'Variables',s:'Depende del mes'},
  {id:'fv',i:'🔀',n:'Un poco de los dos',s:'Sueldo y algo más'},
];
function ingresosSugeridos(tipo){return SUG_INGRESOS.filter(c=>c.t&&c.t.split('').some(x=>(tipo||'f').includes(x))).map(c=>c.k)}

// p: países donde existe (vacío = todos).
const SUG_METODOS=[
  // En Uruguay el débito es el medio del día a día y el crédito un tercio de lo que se compra con tarjeta (BCU, 1er sem. 2026).
  {k:'Débito',i:'💳',d:1},{k:'Crédito',i:'🧾',d:1},{k:'Efectivo',i:'💵',d:1},{k:'Transferencia',i:'🏦'},
  {k:'Mercado Pago',i:'🤝',p:'AR UY MX CL CO PE'},{k:'Prex',i:'📲',p:'UY'},{k:'Tarjeta de alimentación',i:'🥗',p:'UY'},{k:'PayPal',i:'🅿️'},
];
function metodosDe(pais){return SUG_METODOS.filter(m=>!m.p||m.p.split(' ').includes(pais))}
// Tarjeta de crédito (la del catálogo o una propia, como "Crédito OCA"): con ella se puede comprar en cuotas.
function esCredito(k){return /cr[eé]dito/i.test(String(k||''))}

// Gastos fijos sugeridos por país. cat = categoría donde se anota; clave = cómo suele aparecer en el motivo.
const FIJOS_BASE=[
  {n:'Alquiler',cat:'Vivienda',clave:'alquiler'},
  {n:'Luz',cat:'Servicios',clave:'luz'},
  {n:'Agua',cat:'Servicios',clave:'agua'},
  {n:'Gas',cat:'Servicios',clave:'gas'},
  {n:'Internet',cat:'Servicios',clave:'internet, fibra, wifi'},
  {n:'Celular',cat:'Servicios',clave:'celular, plan'},
  {n:'Seguro médico',cat:'Salud',clave:'seguro, medico'},
  {n:'Gimnasio',cat:'Deporte',clave:'gimnasio, gym'},
  {n:'Streaming',cat:'Suscripciones',clave:'netflix, spotify, disney, hbo, max, prime, youtube'},
];
const FIJOS_PAIS={
  UY:[
    {n:'Alquiler',cat:'Vivienda',clave:'alquiler'},
    {n:'Gastos comunes',cat:'Vivienda',clave:'gastos comunes'},
    {n:'UTE',cat:'Servicios',clave:'ute, luz'},
    {n:'OSE',cat:'Servicios',clave:'ose, agua'},
    {n:'Antel / Internet',cat:'Servicios',clave:'antel, internet, fibra'},
    {n:'Celular',cat:'Servicios',clave:'celular, movistar, claro'},
    {n:'TV cable',cat:'Servicios',clave:'cable, tcc, nuevo siglo, montecable, directv'},
    {n:'Mutualista',cat:'Salud',clave:'mutualista, casmu, medica uruguaya, circulo, espanola, smi'},
    {n:'Emergencia móvil',cat:'Salud',clave:'emergencia, semm, ucm, sem'},
    {n:'Streaming',cat:'Suscripciones',clave:'netflix, spotify, disney, hbo, max, prime, youtube'},
    {n:'Gimnasio',cat:'Deporte',clave:'gimnasio, gym'},
    {n:'Colegio / guardería',cat:'Educación',clave:'colegio, guarderia, jardin'},
    {n:'Patente',cat:'Auto/Moto',clave:'patente, sucive'},
    {n:'Seguro del auto',cat:'Auto/Moto',clave:'seguro, bse, sura, mapfre, porto'},
    {n:'Cuota de préstamo',cat:'Tarjeta/Deudas',clave:'prestamo, creditel, oca'},
    {n:'Tributos domiciliarios',cat:'Impuestos',clave:'tributo, tasa'},
    {n:'Contribución inmobiliaria',cat:'Impuestos',clave:'contribucion'},
    {n:'Servicio doméstico',cat:'Servicio doméstico',clave:'domestica, bps'},
  ],
  AR:[
    {n:'Alquiler',cat:'Vivienda',clave:'alquiler'},
    {n:'Expensas',cat:'Vivienda',clave:'expensas'},
    {n:'Luz',cat:'Servicios',clave:'luz, edenor, edesur'},
    {n:'Gas',cat:'Servicios',clave:'gas, metrogas'},
    {n:'Agua',cat:'Servicios',clave:'agua, aysa'},
    {n:'Internet',cat:'Servicios',clave:'internet, fibra, wifi'},
    {n:'Celular',cat:'Servicios',clave:'celular, personal, movistar, claro'},
    {n:'Prepaga / Obra social',cat:'Salud',clave:'prepaga, osde, swiss, galeno, obra social'},
    {n:'Gimnasio',cat:'Deporte',clave:'gimnasio, gym'},
    {n:'Streaming',cat:'Suscripciones',clave:'netflix, spotify, disney, hbo, max, prime, youtube'},
  ],
};
function fijosDe(pais){return FIJOS_PAIS[pais]||FIJOS_BASE}

const TIPOS_INV=[
  {id:'accion',n:'Acción / ETF'},{id:'fondo',n:'Fondo'},{id:'plazo',n:'Plazo fijo'},
  {id:'cuenta',n:'Cuenta remunerada'},{id:'bono',n:'Bono / Letra'},{id:'cripto',n:'Cripto'},{id:'otro',n:'Otro'},
];

// Perfil por defecto: es lo que queda si alguien saltea el onboarding.
function perfilBase(pais){
  const p=paisDe(pais||'UY');
  let ci=0;
  const cat=c=>({k:c.k,i:c.i,c:CAT_PAL[(ci++)%CAT_PAL.length]});
  return {
    v:1,nombre:'',pais:p.id,ingresoTipo:'f',
    catsE:SUG_GASTOS.filter(c=>c.d).map(cat),
    catsI:SUG_INGRESOS.filter(c=>ingresosSugeridos('f').includes(c.k)).map(cat),
    metodos:metodosDe(p.id).filter(m=>m.d).map(m=>({k:m.k,i:m.i})),
    modulos:{inv:false},
    goal:{amt:0,cur:p.cur},
    hideBal:false,
    onboarded:false,
  };
}

// Qué quiere lograr: cambia lo que dice la guía en el resto del onboarding.
const OBJETIVOS=[
  {id:'donde',i:'🔍',n:'Saber en qué se me va la plata'},
  {id:'finmes',i:'🗓️',n:'Llegar mejor a fin de mes'},
  {id:'ahorro',i:'🎯',n:'Ahorrar para algo'},
  {id:'deudas',i:'💳',n:'Salir de deudas'},
  {id:'orden',i:'🧭',n:'Ordenarme en general'},
];
function objetivoDe(id){return OBJETIVOS.find(o=>o.id===id)||null}

// Cómo nos conoció (para saber qué canal trae gente).
const ORIGENES=[
  {id:'instagram',n:'Instagram'},{id:'tiktok',n:'TikTok'},{id:'facebook',n:'Facebook'},{id:'youtube',n:'YouTube'},
  {id:'google',n:'Buscando en Google'},{id:'amigo',n:'Un amigo o familiar'},{id:'otro',n:'Otro'},
];

// Montos de meta sugeridos: 25, 50, 100 y 200 dólares en la moneda de cada país, redondeados a números "lindos".
function redondoLindo(n){if(n<=0)return 0;const e=Math.pow(10,Math.floor(Math.log10(n))),f=n/e;const r=[1,1.5,2,2.5,3,4,5,6,8,10].reduce((a,x)=>Math.abs(x-f)<Math.abs(a-f)?x:a);return Math.round(r*e)}
function metasDe(pais){const p=paisDe(pais);return [25,50,100,200].map(u=>redondoLindo(u*p.usd))}

// Contacto: validaciones simples (cualquier dominio de email, no sólo Gmail).
function emailOk(s){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s||'').trim())}
// Devuelve el teléfono como +<prefijo><número>, o '' si no parece un teléfono.
function telNorm(s,pais){
  const t=String(s||'').trim();if(!t)return'';
  const mas=t.startsWith('+'),d=t.replace(/\D/g,'');
  if(mas)return d.length>=8&&d.length<=15?'+'+d:'';
  const pre=paisDe(pais).tel||'',loc=d.replace(/^0+/,'');
  if(loc.length<6||loc.length>12)return'';
  return pre?'+'+pre+loc:'+'+loc;
}
