// La app guardada en el celular: abre sin internet y no se queda en blanco con mala señal.
//
// Guarda SOLO los archivos de la app (index.html y lo que index.html pide con ?v=…). Nunca datos, sesión, ni nada de
// Supabase, Mercado Pago u otro sitio: eso pasa derecho.
//  · Al abrir manda internet: si contesta en 1,5 s se usa lo nuevo. Si tarda o no hay señal, lo guardado.
//  · Cada vez que baja un index.html, guarda también sus archivos. Recién con todos guardados reemplaza al anterior,
//    así nunca queda la página de una versión con los archivos de otra.
// No hay lista que mantener: sale de index.html. Lo registra instalar.js, solo en chanchi.pages.dev.
// Para sacarlo: publicar un sw.js con self.registration.unregister() en 'activate'.
const CAJA='chanchi',INICIO=new URL('./',self.location.href).href,RAIZ=new URL(INICIO).pathname,ESPERA=1500;

const tipo=r=>r.headers.get('content-type')||'';
// index.html recién bajado → se guarda con todos sus archivos y se borran los de la versión anterior.
async function guardar(pagina){
  if(!/text\/html/.test(tipo(pagina)))return;
  const html=await pagina.clone().text(),c=await caches.open(CAJA);
  const usa=[...html.matchAll(/(?:src|href)="([^"]+\?v=\w+)"/g)].map(m=>new URL(m[1],INICIO).href).filter(u=>u.startsWith(INICIO));
  if(!usa.length)return;
  const hay=new Set((await c.keys()).map(r=>r.url));
  await Promise.all(usa.filter(u=>!hay.has(u)).map(async u=>{
    const r=await fetch(u,{cache:'no-cache'});
    // Si un archivo falta, Cloudflare contesta la portada con un 200: eso no es el archivo.
    if(!r.ok||/text\/html/.test(tipo(r)))throw new Error('no bajó '+u);
    await c.put(u,r);
  }));
  await c.put(INICIO,pagina);
  await Promise.all((await c.keys()).filter(r=>r.url!==INICIO&&!usa.includes(r.url)).map(r=>c.delete(r)));
  // Al publicar, durante unos segundos algún servidor todavía contesta el archivo anterior con el ?v nuevo, y quedaría
  // guardado hasta la próxima versión. Por eso los que ya estaban se vuelven a preguntar (casi siempre, "sin cambios").
  await Promise.all(usa.filter(u=>hay.has(u)).map(async u=>{
    try{const r=await fetch(u,{cache:'no-cache'});if(r.ok&&!/text\/html/.test(tipo(r)))await c.put(u,r);}catch(e){}
  }));
}
const guardado=async u=>(await caches.open(CAJA)).match(u,{ignoreVary:true});

self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(fetch(INICIO,{cache:'no-store'}).then(guardar));});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const p=e.request,u=new URL(p.url);
  if(p.method!=='GET'||!u.href.startsWith(INICIO))return;
  if(p.mode==='navigate'){
    if(u.pathname!==RAIZ&&u.pathname!==RAIZ+'index.html')return;
    const red=fetch(p).then(r=>({r,copia:r.ok&&!r.redirected?r.clone():null}));
    e.waitUntil(red.then(x=>x.copia&&guardar(x.copia)).catch(()=>{}));
    e.respondWith((async()=>{
      const g=await guardado(INICIO);
      if(!g)return(await red).r;
      return Promise.race([red.then(x=>x.r.ok?x.r:g,()=>g),new Promise(s=>setTimeout(()=>s(g),ESPERA))]);
    })());
    return;
  }
  if(u.searchParams.has('v'))e.respondWith(guardado(u.href).then(g=>g||fetch(p)));
});
