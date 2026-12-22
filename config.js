// Datos del proyecto de Supabase "finanzas" (São Paulo). Project Settings → API.
// La clave "publishable" es pública por diseño: los datos se protegen con RLS en la base, no con esta clave.
// Se entra con email y contraseña (en Supabase "Confirm email" está apagado: no hace falta mandar emails).
// Con url y anon vacíos la app funciona en MODO PRUEBA: no hay cuentas de verdad ni se guarda nada afuera.
window.FIN_SUPABASE = {
  url: 'https://baemrmicvewhktzxyast.supabase.co',
  anon: 'sb_publishable_bzSgKgusbnJ08uTq_KONZQ_up93S-3W',
};
// Para mirar pantallas sin cuenta aunque haya proyecto: agregá ?prueba a la dirección. Sólo funciona
// en la compu o en el wifi de casa (localhost, 127.0.0.1, 192.168.x.x…), nunca en la app publicada, y
// sólo en un navegador que todavía no guarda datos en una cuenta.
(function(){
  try{
    const local=/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
    const conCuenta=!!localStorage.getItem('findb_sync');  // este navegador ya guarda en una cuenta
    if(local&&!conCuenta&&/[?&]prueba\b/.test(location.search))window.FIN_SUPABASE={url:'',anon:''};
  }catch(e){}
})();

// Precios que muestra el paywall. Tienen que ser los mismos que PRECIO_MENSUAL_UYU, PRECIO_ANUAL_UYU y
// DIAS_PRUEBA en los secretos de Supabase. Si no coinciden, la app no abre el pago y muestra el precio real.
window.FIN_PLANES = {
  mensual: 199,   // $U por mes, con los días gratis
  anual: 1390,    // $U por un año, en un solo pago y sin días gratis
  diasPrueba: 7,
};

// Textos legales. version: la de terminos.html y privacidad.html (data-version); queda guardada en la cuenta de quien los acepta.
// email: el de contacto. Tiene que ser el mismo que figura en los textos.
window.FIN_LEGAL = {
  version: '2026-12-22',
  email: 'app.chanchi.uy@gmail.com',
};
