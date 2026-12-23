// Catálogo de sugerencias: lo que el onboarding y Ajustes ofrecen para elegir.
// Nada de esto es obligatorio: cada persona elige, renombra, agrega y archiva lo suyo.

// Por ahora la app es solo para Uruguay: todo en pesos uruguayos (y dólares para la meta y las inversiones).
// usd: tipo de cambio de arranque, para la primera vez sin conexión; después se actualiza solo.
const PAIS={id:'UY',cur:'UYU',sym:'$U',loc:'es-UY',usd:40,tel:'598'};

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
// d:1 = viene marcada. "Otros" queda siempre en la app, para lo que no entra en ninguna.
const SUG_INGRESOS=[
  {k:'Sueldo',i:'💼',d:1},{k:'Freelance/changas',i:'🖥️'},{k:'Ventas',i:'🛍️'},{k:'Aguinaldo',i:'🎄'},
  {k:'Jubilación',i:'🧓'},{k:'Alquileres',i:'🏘️'},{k:'Inversiones',i:'📈'},{k:'Reintegros',i:'↩️'},{k:'Otros',i:'💰'},
];
const SUG_METODOS=[
  // En Uruguay el débito es el medio del día a día y el crédito un tercio de lo que se compra con tarjeta (BCU, 1er sem. 2026).
  {k:'Débito',i:'💳',d:1},{k:'Crédito',i:'🧾',d:1},{k:'Efectivo',i:'💵',d:1},{k:'Transferencia',i:'🏦'},
  {k:'Mercado Pago',i:'🤝'},{k:'Prex',i:'📲'},{k:'Tarjeta de alimentación',i:'🥗'},{k:'PayPal',i:'🅿️'},
];
// Tarjeta de crédito (la del catálogo o una propia, como "Crédito OCA"): con ella se puede comprar en cuotas.
function esCredito(k){return /cr[eé]dito/i.test(String(k||''))}

// Gastos fijos sugeridos. cat = categoría donde se anota; clave = cómo suele aparecer en el motivo.
const SUG_FIJOS=[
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
];

const TIPOS_INV=[
  {id:'accion',n:'Acción / ETF'},{id:'fondo',n:'Fondo'},{id:'plazo',n:'Plazo fijo'},
  {id:'cuenta',n:'Cuenta remunerada'},{id:'bono',n:'Bono / Letra'},{id:'cripto',n:'Cripto'},{id:'otro',n:'Otro'},
];

// Perfil por defecto: es lo que queda si alguien saltea el onboarding.
function perfilBase(){
  let ci=0;
  const cat=c=>({k:c.k,i:c.i,c:CAT_PAL[(ci++)%CAT_PAL.length]});
  return {
    v:1,nombre:'',pais:PAIS.id,
    catsE:SUG_GASTOS.filter(c=>c.d).map(cat),
    catsI:SUG_INGRESOS.filter(c=>c.d||c.k==='Otros').map(cat),
    metodos:SUG_METODOS.filter(m=>m.d).map(m=>({k:m.k,i:m.i})),
    modulos:{inv:false},
    goal:{amt:0,cur:PAIS.cur},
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
  {id:'inv',i:'📈',n:'Seguir mis inversiones'},  // prende la sección de inversiones
];
function objetivoDe(id){return OBJETIVOS.find(o=>o.id===id)||null}

// Cómo nos conoció (para saber qué canal trae gente).
const ORIGENES=[
  {id:'instagram',n:'Instagram'},{id:'tiktok',n:'TikTok'},{id:'facebook',n:'Facebook'},{id:'youtube',n:'YouTube'},
  {id:'google',n:'Buscando en Google'},{id:'amigo',n:'Un amigo o familiar'},{id:'otro',n:'Otro'},
];

// Montos de meta sugeridos: 25, 50, 100 y 200 dólares en pesos, redondeados a números "lindos".
function redondoLindo(n){if(n<=0)return 0;const e=Math.pow(10,Math.floor(Math.log10(n))),f=n/e;const r=[1,1.5,2,2.5,3,4,5,6,8,10].reduce((a,x)=>Math.abs(x-f)<Math.abs(a-f)?x:a);return Math.round(r*e)}
function metasSug(){return [25,50,100,200].map(u=>redondoLindo(u*PAIS.usd))}

// Contacto: validaciones simples (cualquier dominio de email, no sólo Gmail).
function emailOk(s){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s||'').trim())}
// Un error de tipeo en los proveedores de siempre: devuelve el email corregido, o '' si está bien. Solo se sugiere.
const EMAIL_DOM={gmail:'gmail.com',gmial:'gmail.com',gmai:'gmail.com',gmal:'gmail.com',gamil:'gmail.com',gnail:'gmail.com',gmaill:'gmail.com',
  hotmail:'hotmail.com',hotmial:'hotmail.com',hotmai:'hotmail.com',hotmal:'hotmail.com',hormail:'hotmail.com',
  outlook:'outlook.com',outlok:'outlook.com',outloo:'outlook.com',icloud:'icloud.com',iclod:'icloud.com',yahoo:'yahoo.com',yaho:'yahoo.com'};
function emailSugerido(s){
  const [u,d]=String(s||'').trim().toLowerCase().split('@');if(!u||!d)return'';
  const [n,...r]=d.split('.'),fin=r.join('.'),bien=EMAIL_DOM[n];
  if(!bien||d===bien)return'';
  // Con el nombre bien escrito solo se corrige un ".com" mal puesto: hotmail.es o yahoo.com.ar existen.
  if(bien.split('.')[0]===n&&!/^(con|cm|co|om|comm|cim|vom|xom|cmo|ocm|coom)$/.test(fin))return'';
  return u+'@'+bien;
}
// Lo que la persona escribe como monto: 1500 · 1.500 · 1500,50 · 12.50 · 1.234,56 · 1,234.56. Sin sentido o negativo: 0.
// Con un solo separador y tres números atrás es de miles (12.000); si no, es la coma de los centavos.
function montoDe(v){
  let s=String(v==null?'':v).replace(/[^\d.,]/g,'');
  const p=s.lastIndexOf('.'),c=s.lastIndexOf(',');
  if(p>=0&&c>=0){const dec=p>c?'.':',';s=s.split(dec==='.'?',':'.').join('').replace(dec,'.');}
  else if(p>=0||c>=0){
    const sep=p>=0?'.':',',t=s.split(sep);
    s=t.length>2||(t[1].length===3&&t[0]!==''&&!/^0+$/.test(t[0]))?t.join(''):t.join('.');
  }
  const n=parseFloat(s);return isFinite(n)&&n>0?n:0;
}
// Celular de Uruguay sin el 598 ni el 0 de adelante: 9, después del 1 al 9, y 6 números más (091 a 099).
const TEL_UY=/^9[1-9]\d{6}$/;
// Separa lo escrito: si empieza con +, y los números. Los pegados desde Contactos o WhatsApp pueden traer
// caracteres invisibles. Con letras no es un teléfono.
function telPartes(s){
  const t=String(s||'').trim();
  if(/[a-záéíóúñ]/i.test(t))return{mas:false,d:''};
  const l=t.replace(/[^\d+]/g,'');
  return{mas:l.startsWith('+'),d:l.replace(/\+/g,'')};
}
// Le saca el código de Uruguay (598, 00598) y el 0: 099 123 456, 99123456 y +598 99 123 456 son el mismo.
const telUyLocal=d=>d.replace(/^(00)?598/,'').replace(/^0/,'');
// Devuelve el celular como +598 y 8 números, o '' si no sirve.
// Mira que esté bien escrito: que exista y sea de esa persona solo se sabe mandándole un código.
function telNorm(s){
  const{mas,d}=telPartes(s);
  if(!d||(mas&&!d.startsWith('598')))return'';
  const l=telUyLocal(d);return TEL_UY.test(l)?'+598'+l:'';
}
// Qué le falta o le sobra al celular, para decirlo debajo del campo. '' si está bien.
function telFalta(s){
  if(!String(s||'').trim())return'Falta tu celular.';
  if(telNorm(s))return'';
  const{mas,d}=telPartes(s),l=telUyLocal(d);
  if(mas&&d&&!d.startsWith('598'))return'Por ahora tiene que ser un celular de Uruguay, como 099 123 456.';
  if(/^[24]\d{7}$/.test(l))return'Ese parece un teléfono fijo. Poné tu celular, como 099 123 456.';
  if(/^9[1-9]/.test(l))return(l.length<8?'Le faltan':'Le sobran')+' números: son 9 en total, como 099 123 456.';
  if(/^90/.test(l))return'Revisá el número: los celulares van de 091 a 099.';
  return'Revisá el número: empieza con 09 y tiene 9 en total, como 099 123 456.';
}
