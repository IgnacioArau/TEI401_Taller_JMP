// Aviso por WhatsApp de cada reserva nueva, usando el servicio gratuito CallMeBot.
// Instrucciones de activación: ver README.md, sección «Avisos por WhatsApp».
//
// Se configura en el archivo .env (nunca en el código):
//   CALLMEBOT_PHONE   número del dueño que recibirá los avisos, con código de país. Ej: +56912345678
//   CALLMEBOT_APIKEY  clave que entrega el bot de CallMeBot al activar ese número
// Si falta alguno de los dos, los avisos quedan desactivados y la página funciona igual.
//
// Prueba por terminal (envía un mensaje de ejemplo):   npm run probar-whatsapp
//
// IMPORTANTE: el aviso nunca debe afectar la reserva del cliente. Por eso se envía "en segundo plano":
// si CallMeBot está caído, tarda o responde con error, solo queda un mensaje en la consola/registro del servidor.

const URL_API = process.env.CALLMEBOT_URL || 'https://api.callmebot.com/whatsapp.php';
const TIMEOUT_MS = 15000;          // si CallMeBot no responde en 15 s, se abandona ese envío
const MAX_AVISOS_POR_HORA = 30;    // freno ante abusos: más de 30 reservas en una hora no generan más avisos

// ---------- Configuración ----------
// Devuelve { telefono, apikey }, o { error } si está mal escrita, o null si no está configurado.
function configuracion() {
  const crudo = (process.env.CALLMEBOT_PHONE || '').trim();
  const apikey = (process.env.CALLMEBOT_APIKEY || '').trim();
  if (!crudo && !apikey) return null;
  if (!crudo || !apikey) return { error: 'Falta CALLMEBOT_PHONE o CALLMEBOT_APIKEY en el archivo .env.' };

  const telefono = crudo.replace(/[\s\-()]/g, '');
  if (!/^\+\d{8,15}$/.test(telefono))
    return { error: 'CALLMEBOT_PHONE debe llevar el signo + y el código de país, por ejemplo +56912345678.' };
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(apikey))
    return { error: 'CALLMEBOT_APIKEY no parece válida (solo letras y números, sin espacios).' };
  return { telefono, apikey };
}

// Texto para mostrar al arrancar el servidor (el número va parcialmente oculto).
function estado() {
  const cfg = configuracion();
  if (!cfg) return 'desactivados (no hay CALLMEBOT_PHONE / CALLMEBOT_APIKEY en .env)';
  if (cfg.error) return `DESACTIVADOS por error de configuración: ${cfg.error}`;
  return `activados para ${cfg.telefono.slice(0, 4)}****${cfg.telefono.slice(-3)}`;
}

// ---------- Envío ----------
// Envía un texto. Devuelve la respuesta del servicio; lanza un Error si algo falla.
async function enviarTexto(texto) {
  const cfg = configuracion();
  if (!cfg) throw new Error('Los avisos por WhatsApp no están configurados.');
  if (cfg.error) throw new Error(cfg.error);

  const url = new URL(URL_API);
  url.search = new URLSearchParams({ phone: cfg.telefono, text: texto, apikey: cfg.apikey }).toString();

  let resp;
  try {
    resp = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    // (el mensaje no incluye la URL, para no escribir la apikey en los registros)
    const motivo = e.name === 'TimeoutError' ? `sin respuesta en ${TIMEOUT_MS / 1000} s` : (e.cause?.code || e.message);
    throw new Error(`no se pudo contactar a CallMeBot (${motivo})`);
  }
  const cuerpo = (await resp.text()).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!resp.ok || /\bERROR\b/i.test(cuerpo)) throw new Error(`CallMeBot respondió ${resp.status}: ${cuerpo || '(sin texto)'}`);
  return cuerpo;
}

// Cola: los avisos salen de a uno, en orden, para no saturar el servicio gratuito.
let cola = Promise.resolve();
const enviados = [];   // marcas de tiempo de los avisos de la última hora

function dentroDelLimite() {
  const hace1h = Date.now() - 60 * 60 * 1000;
  while (enviados.length && enviados[0] < hace1h) enviados.shift();
  if (enviados.length >= MAX_AVISOS_POR_HORA) return false;
  enviados.push(Date.now());
  return true;
}

function encolar(texto, etiqueta) {
  if (!dentroDelLimite()) {
    console.warn(`WhatsApp: se alcanzó el límite de ${MAX_AVISOS_POR_HORA} avisos por hora; no se avisó de ${etiqueta}.`);
    return;
  }
  cola = cola
    .then(() => enviarTexto(texto))
    .then(() => console.log(`WhatsApp: aviso enviado (${etiqueta}).`))
    .catch((e) => console.error(`WhatsApp: no se pudo avisar de ${etiqueta}: ${e.message}`));
}

// ---------- Aviso de reserva ----------
const limpiar = (valor, max) => String(valor ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function textoReserva(r) {
  let dia = new Date(`${r.fecha}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  dia = dia.charAt(0).toUpperCase() + dia.slice(1);
  const km = Number.isFinite(Number(r.kilometraje)) ? `${Number(r.kilometraje).toLocaleString('es-CL')} km` : '';

  const lineas = [
    `Nueva reserva N° ${r.id}`,
    `Día: ${dia}`,
    `Servicio: ${limpiar(r.tipo, 60)}${r.detalle ? ` (${limpiar(r.detalle, 120)})` : ''}`,
    `Vehículo: ${limpiar(r.marcaModelo, 60)}${km ? `, ${km}` : ''} · Patente ${limpiar(r.patente, 8)}`,
    `Cliente: ${limpiar(r.nombre, 60)}`
  ];
  return lineas.join('\n');
}

// Se llama justo después de guardar una reserva hecha por un cliente. No espera la respuesta y nunca lanza errores.
function notificarReserva(reserva) {
  try {
    const cfg = configuracion();
    if (!cfg || cfg.error) return;           // desactivado: no hace nada
    encolar(textoReserva(reserva), `la reserva N° ${reserva.id}`);
  } catch (e) {
    console.error(`WhatsApp: error preparando el aviso: ${e.message}`);
  }
}

module.exports = { notificarReserva, enviarTexto, estado, configuracion, textoReserva };

// ---------- Prueba por terminal: npm run probar-whatsapp ----------
if (require.main === module) {
  const fs = require('fs');
  const path = require('path');
  const ruta = path.join(__dirname, '.env');
  if (fs.existsSync(ruta)) process.loadEnvFile(ruta);

  console.log(`Avisos por WhatsApp: ${estado()}`);
  const cfg = configuracion();
  if (!cfg || cfg.error) {
    console.log('\nPara activarlos, escribe en el archivo .env:');
    console.log('  CALLMEBOT_PHONE=+56912345678');
    console.log('  CALLMEBOT_APIKEY=la-clave-que-te-dio-el-bot');
    console.log('(ver README.md, sección «Avisos por WhatsApp»)');
    process.exit(1);
  }
  enviarTexto('Prueba del sistema de reservas.\nSi lees este mensaje, los avisos por WhatsApp funcionan.')
    .then((respuesta) => {
      console.log(`Respuesta de CallMeBot: ${respuesta}`);
      console.log('Revisa tu WhatsApp: el mensaje puede tardar unos segundos en llegar.');
    })
    .catch((e) => {
      console.error(`ERROR: ${e.message}`);
      process.exit(1);
    });
}
