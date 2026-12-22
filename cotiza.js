// Precio de las cripto, solo: buscador, precio de hoy y un año de historia para los gráficos.
// Fuente: CoinLore (coinlore.com/cryptocurrency-data-api). Gratis y sin clave; permite el uso comercial y pide un link visible.
// Se manda solo el código de la moneda o lo que se busca: nunca montos, ni quién es la persona.
// Si no responde, queda el último precio que se vio. No toca la pantalla: eso está en app.js.
const Cotiza=(()=>{
  const API='https://api.coinlore.net/api/v2/',DIA=864e5;
  let red=(u,o)=>fetch(u,o),limite=8000;
  // Las más comunes, para ofrecerlas mientras escribe aunque no haya elegido "Cripto": [código de CoinLore, sigla, nombre].
  const COMUNES=[['90','BTC','Bitcoin'],['80','ETH','Ethereum'],['518','USDT','Tether'],['33285','USDC','USD Coin'],['48543','SOL','Solana'],
    ['2710','BNB','Binance Coin'],['58','XRP','XRP'],['2','DOGE','Dogecoin'],['257','ADA','Cardano'],['2713','TRX','TRON'],['44883','AVAX','Avalanche'],['1','LTC','Litecoin'],['45219','DOT','Polkadot']]
    .map(([cl,ticker,name])=>({cl,ticker,name}));
  const norm=s=>String(s||'').trim().toLowerCase();
  const num=p=>{const n=parseFloat(p);return isFinite(n)&&n>0?+n.toPrecision(8):0};
  async function pedir(ruta){
    const c=new AbortController(),t=setTimeout(()=>c.abort(),limite);
    try{
      const r=await red(API+ruta,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      return r.ok?await r.json():null;
    }catch(e){return null}finally{clearTimeout(t)}
  }
  function comunes(txt){const q=norm(txt);return q.length<2?[]:COMUNES.filter(m=>norm(m.name).startsWith(q)||norm(m.ticker)===q)}
  // null = no se pudo buscar; [] = no hay ninguna con ese nombre.
  async function buscar(txt){
    const q=String(txt||'').trim().slice(0,40);if(q.length<2)return[];
    const r=await pedir('search/?q='+encodeURIComponent(q));
    if(!r||!Array.isArray(r.data))return null;
    return r.data.filter(m=>m&&/^\d+$/.test(m.id)&&m.name).slice(0,4).map(m=>({cl:String(m.id),ticker:String(m.symbol||'').slice(0,10).toUpperCase(),name:String(m.name).slice(0,40)}));
  }
  // La que se llama exactamente así, si hay una sola duda razonable: "bitcoin", "BTC".
  function exacta(lista,txt){const q=norm(txt);return(lista||[]).find(m=>norm(m.name)===q)||(lista||[]).find(m=>norm(m.ticker)===q)||null}
  // Devuelve {ok, historia, cots}: cots = {idInversion:[[AAAA-MM-DD, precio en dólares], …]} por fecha.
  // La historia se pide una vez por día (conHistoria); el precio, cada vez.
  async function traer(invs,cots,hoy,conHistoria){
    const con=(invs||[]).filter(iv=>iv&&iv.cl),ids=[...new Set(con.map(iv=>String(iv.cl)))],hist={},precio={};
    let historia=!!conHistoria;
    const anotar=(r)=>{
      const desde=r&&r.start_at*1000,paso=r&&r.interval_seconds*1000;
      if(!desde||paso!==DIA||!r.data)return false;
      Object.values(r.data).forEach(m=>{hist[m.id]=(m.prices||[]).map((p,i)=>[new Date(desde+i*DIA).toISOString().slice(0,10),num(p)]).filter(x=>x[1]&&x[0]<=hoy)});
      return true;
    };
    for(let i=0;conHistoria&&i<ids.length;i+=20){
      const g=ids.slice(i,i+20);
      if(anotar(await pedir('sparklines/?ids='+g.join()+'&period=1y')))continue;
      // Una moneda que ya no existe hace fallar a todas: se piden de a una.
      if(g.length>1)for(const id of g)anotar(await pedir('sparklines/?ids='+id+'&period=1y'));
      if(!g.some(id=>hist[id]))historia=false;
    }
    for(let i=0;i<ids.length;i+=100){
      const r=await pedir('price/?ids='+ids.slice(i,i+100).join()+'&vs=usd');
      Object.values(r&&r.data||{}).forEach(m=>{const p=num(m.prices&&m.prices.USD);if(p)precio[m.id]=p});
    }
    const salen={};
    con.forEach(iv=>{
      const id=String(iv.cl),s=(hist[id]||(cots&&cots[iv.id])||[]).slice();
      if(precio[id]){while(s.length&&s[s.length-1][0]>=hoy)s.pop();s.push([hoy,precio[id]]);}
      if(s.length)salen[iv.id]=s;
    });
    return{ok:Object.keys(precio).length>0,historia,cots:salen};
  }
  return{comunes,buscar,exacta,traer,_deps:d=>{if(d.red)red=d.red;if(d.limite)limite=d.limite}};
})();
