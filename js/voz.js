// Reproductor de voces (Audio, Dictado y ejemplos de la explicación). Orden (2026-11-28):
//   1. Frases ya grabadas en audio/ (voces de Microsoft, servidas como archivos: funciona en GitHub Pages).
//      Las graba herramientas/audio/pregrabar.mjs; audio/indice.json lista cuáles hay.
//   2. Servidor propio: voces de Microsoft al momento (MP3 de /api/voz).
//   3. Voces del navegador: la mejor que tenga el equipo, una distinta por personaje (mujer, hombre, niña, acento
//      británico, abuelos…), con tono y velocidad propios para que los diálogos se distingan.
import { stopSpeaking, ttsAvailable, toast } from './ui.js';
import { VOCES, VOZ_DEFECTO, esVoz, fraseVoz, velocidadValida } from './voces.mjs';

export { VOCES, VOZ_DEFECTO };

let estado;
export function vozMicrosoft() {
  estado ??= fetch('/api/ia/estado', { cache: 'no-store' }).then(r => (r.ok ? r.json() : {})).then(j => {
    // En el PC del docente el servidor genera con su catálogo (Qwen): los selectores muestran esos nombres.
    for (const [id, nombre] of Object.entries(j.vozQwen?.nombres || {})) if (VOCES[id]) VOCES[id].nombre = nombre;
    return !!j.voz;
  }).catch(() => false);
  return estado;
}
vozMicrosoft();

// Voz del servidor. Con Qwen responde 202 mientras genera (unos 15 s por frase): se vuelve a preguntar.
async function delServidor(segmentos, velocidad) {
  const limite = Date.now() + 20 * 60_000;
  for (let vuelta = 0; ; vuelta++) {
    const r = await fetch('/api/voz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ segmentos, velocidad }) });
    if (r.status === 202) {
      if (!vuelta) toast('Generando la voz en tu PC. La primera vez puede tardar unos minutos.');
      if (Date.now() > limite) throw new Error('La voz tardó demasiado.');
      await new Promise(ok => setTimeout(ok, 2500));
      continue;
    }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'No se pudo preparar la voz.');
    return URL.createObjectURL(await r.blob());
  }
}

// ---------- Frases grabadas (audio/) ----------
const CARPETA = new URL('../audio/', import.meta.url);
let indice;
const grabadas = () => (indice ??= fetch(new URL('indice.json', CARPETA)).then(r => (r.ok ? r.json() : [])).then(a => new Set(a)).catch(() => new Set()));
// Mismo nombre que le da el servidor (sha1 de la clave, 20 letras). crypto.subtle solo existe en https y localhost.
async function idFrase(seg, velocidad) {
  const h = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(fraseVoz(seg, velocidad).clave));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
// Silencio MP3 en el mismo formato de las grabaciones (MPEG-2 Layer III 24 kHz 48 kbps mono, 24 ms por trama),
// igual que lo une el servidor: 500 ms entre frases de la misma voz, 700 ms al cambiar de voz.
const TRAMA = new Uint8Array(144); TRAMA.set([0xff, 0xf3, 0x64, 0xc4]);
const silencio = ms => Array(Math.max(1, Math.round(ms / 24))).fill(TRAMA);
async function desdeGrabadas(segs, velocidad) {
  if (!globalThis.crypto?.subtle) return null;
  const hay = await grabadas();
  if (!hay.size) return null;
  const ids = await Promise.all(segs.map(s => idFrase(s, velocidad)));
  if (!ids.every(id => hay.has(id))) return null;
  const mp3 = await Promise.all(ids.map(id => fetch(new URL(id + '.mp3', CARPETA)).then(r => { if (!r.ok) throw new Error('falta ' + id); return r.blob(); })));
  const partes = [];
  mp3.forEach((b, i) => { if (i) partes.push(...silencio(segs[i].voz === segs[i - 1].voz ? 500 : 700)); partes.push(b); });
  return URL.createObjectURL(new Blob(partes, { type: 'audio/mpeg' }));
}

const audios = new Map(); // clave → Promise<objectURL>
const claveDe = (segs, vel) => JSON.stringify([vel, segs.map(s => [s.voz, s.texto])]);

// segmentos [{ texto, voz }] → Promise<url> (lanza Error si no se pudo)
export function prepararVoz(segmentos, velocidad = 1) {
  const segs = segmentos.filter(s => s.texto?.trim()).map(s => ({ texto: s.texto.trim(), voz: esVoz(s.voz) ? s.voz : VOZ_DEFECTO }));
  velocidad = velocidadValida(velocidad);
  const k = claveDe(segs, velocidad);
  if (!audios.has(k)) {
    const p = (async () => {
      if (!segs.length) throw new Error('No hay texto para leer.');
      const url = await desdeGrabadas(segs, velocidad).catch(() => null);
      if (url) return url;
      if (!(await vozMicrosoft())) throw new Error('sin-voz');
      return delServidor(segs, velocidad);
    })();
    p.catch(() => audios.delete(k)); // si falla, se puede volver a intentar
    audios.set(k, p);
  }
  return audios.get(k);
}

let actual = null; // { audio, fin }
export function detenerVoz() {
  turno++;
  stopSpeaking();
  if (actual) { actual.audio.pause(); actual.fin(false); actual = null; }
}

// Reproduce de principio a fin. → Promise<{ ok, microsoft }>. onInicio se llama cuando suena de verdad;
// onAvance(0..1) mientras suena (solo con voz de Microsoft).
export async function reproducirVoz(segmentos, { velocidad = 1, onInicio, onAvance } = {}) {
  detenerVoz();
  const pedido = turno;
  let url = null;
  try { url = await prepararVoz(segmentos, velocidad); } catch (e) {
    if (e.message !== 'sin-voz') console.warn('[Voz]', e.message);
  }
  // Si mientras se preparaba se detuvo, se salió de la actividad o se pidió otra frase, ya no suena.
  if (pedido !== turno) return { ok: true, microsoft: false };
  if (!url) {
    if (!ttsAvailable()) return { ok: false, microsoft: false };
    const ok = await hablarNavegador(segmentos, velocidad, { onInicio, onAvance });
    return { ok, microsoft: false };
  }
  return new Promise(resolve => {
    const audio = new Audio(url);
    const yo = { audio, fin: ok => { onAvance?.(0); resolve({ ok, microsoft: true }); } };
    detenerVoz();
    actual = yo;
    audio.ontimeupdate = () => { if (audio.duration) onAvance?.(audio.currentTime / audio.duration); };
    audio.onended = () => { if (actual === yo) actual = null; yo.fin(true); };
    audio.onerror = () => { if (actual === yo) actual = null; yo.fin(false); };
    audio.play().then(() => onInicio?.()).catch(() => { if (actual === yo) actual = null; yo.fin(false); });
  });
}

// ---------- Voces del navegador ----------
// Para cada voz del catálogo: género de la voz base, acento, tono (pitch 0-2) y ajuste de velocidad.
const PERFIL = {
  nina: ['f', 'US', 1.5, 0.95, 0], nina_uk: ['f', 'GB', 1.5, 0.95, 0],
  nino: ['m', 'US', 1.55, 0.97, 0], nino_uk: ['m', 'GB', 1.55, 0.97, 0],
  mujer: ['f', 'US', 1, 1, 0], mujer2: ['f', 'US', 1.08, 1, 1], mujer3: ['f', 'US', 0.94, 1, 2], mujer_uk: ['f', 'GB', 1, 1, 0],
  hombre: ['m', 'US', 1, 1, 0], hombre2: ['m', 'US', 0.92, 1, 1], hombre3: ['m', 'US', 1.06, 1, 2], hombre_uk: ['m', 'GB', 1, 1, 0],
  abuela: ['f', 'GB', 0.85, 0.85, 1], abuelo: ['m', 'US', 0.7, 0.85, 1],
  narradora: ['f', 'US', 1, 0.97, 1], narrador: ['m', 'US', 0.95, 0.97, 1],
};
// Nombres de voces conocidas (Windows, macOS, iOS, Android, Chrome, Edge) para adivinar el género.
const FEM = /female|woman|jenny|aria|ava|emma|michelle|ana\b|libby|sonia|maisie|samantha|zira|susan|hazel|karen|moira|tessa|victoria|allison|serena|kate|fiona|catherine|nicky|joanna|salli|kimberly|ivy|amy|emily|natasha|clara|jane|nancy|sara|google us english$/i;
const MAS = /\bmale|\bman\b|guy|andrew|brian|ryan|christopher|eric|thomas|david|mark|daniel|alex|fred|george|james|aaron|arthur|gordon|oliver|rishi|tom\b|matthew|joey|justin|roger|steffan|william|liam/i;
const generoDe = v => (MAS.test(v.name) && !/female/i.test(v.name) ? 'm' : FEM.test(v.name) ? 'f' : '?');

// Calidad de una voz del navegador (2026-11-28): las neuronales en línea de Edge ("… Online (Natural)") suenan casi
// como las grabadas; luego las de Google (Chrome) y las mejoradas de Apple; al final las locales (robóticas).
// Las de novedad de macOS (Bells, Zarvox…) nunca.
const RARAS = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley/i;
const calidad = v => (/natural|neural/i.test(v.name) ? 4 : /online/i.test(v.name) ? 3 : /google/i.test(v.name) ? 3 : /premium|enhanced|mejorad/i.test(v.name) ? 2 : !v.localService ? 1 : 0);

function vocesIngles() {
  return speechSynthesis.getVoices().filter(x => (/^en[-_]/i.test(x.lang) || x.lang === 'en') && !RARAS.test(x.name));
}

// Elige la voz del navegador y su tono para una voz del catálogo. Puntaje: mismo género (lo que más se nota) >
// calidad > acento. Entre las empatadas, n reparte voces distintas (mujer, mujer2, mujer3). Si el equipo no tiene
// una voz de ese género, el tono hace la diferencia (más grave para hombres). Las voces neuronales casi no
// aceptan cambios de tono: ahí solo se ajusta un poco, para que no suenen raras.
export function vozNavegador(id) {
  const [gen, acento, tono, vel, n] = PERFIL[id] || PERFIL.mujer;
  const todas = vocesIngles();
  // Niña y niño: si el equipo tiene una voz infantil (Ana, Maisie de Microsoft), esa (como en las grabadas).
  const nene = id.startsWith('nin') ? x => (/\b(ana|maisie)\b/i.test(x.name) ? 12 : 0) : () => 0;
  const puntos = x => (generoDe(x) === gen ? 10 : generoDe(x) === '?' ? 3 : 0) + calidad(x) * 2 + (new RegExp(`en[-_]${acento}`, 'i').test(x.lang) ? 1 : 0) + nene(x);
  const orden = todas.map(x => [x, puntos(x)]).sort((a, b) => b[1] - a[1]);
  const mejor = orden[0]?.[1];
  const empatadas = orden.filter(([, p]) => p >= mejor - 1).map(([x]) => x);
  const voice = empatadas.length ? empatadas[n % empatadas.length] : null;
  const delGenero = voice && generoDe(voice) === gen;
  const ajusteTono = !delGenero && gen === 'm' ? -0.35 : 0; // sin voz masculina: más grave
  const neuronal = voice && calidad(voice) >= 3;
  const t = neuronal ? 1 + (tono - 1) * 0.5 : tono;
  return { voice, pitch: Math.max(0.1, Math.min(2, t + ajusteTono)), rate: vel, lang: voice?.lang || (acento === 'GB' ? 'en-GB' : 'en-US') };
}

let turno = 0;
function decir(texto, perfil, velocidad) {
  return new Promise(resolve => {
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = perfil.lang; u.pitch = perfil.pitch; u.rate = Math.max(0.5, Math.min(2, velocidad * perfil.rate));
    if (perfil.voice) u.voice = perfil.voice;
    // Chrome a veces no dispara onend: tope de tiempo estimado para no quedarse esperando.
    const cap = setTimeout(() => resolve(true), (texto.split(/\s+/).length * 550) / u.rate + 4000);
    u.onend = () => { clearTimeout(cap); resolve(true); };
    u.onerror = e => { clearTimeout(cap); resolve(e.error === 'interrupted' || e.error === 'canceled' ? null : false); };
    speechSynthesis.speak(u);
  });
}

// Las voces del navegador cargan después de abrir la página (Chrome): esperar un momento la lista.
const listas = () => (speechSynthesis.getVoices().length ? Promise.resolve()
  : new Promise(r => { const t = setTimeout(r, 1200); speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); r(); }, { once: true }); }));

async function hablarNavegador(segmentos, velocidad, { onInicio, onAvance } = {}) {
  const yo = ++turno;
  stopSpeaking();
  await listas();
  const segs = segmentos.filter(s => s.texto?.trim());
  if (!segs.length) return false;
  onInicio?.();
  for (let i = 0; i < segs.length; i++) {
    if (yo !== turno) return false;
    onAvance?.(i / segs.length);
    const r = await decir(segs[i].texto.trim(), vozNavegador(esVoz(segs[i].voz) ? segs[i].voz : VOZ_DEFECTO), velocidad);
    if (r === null || yo !== turno) return false; // detenido
    if (r === false) { onAvance?.(0); return false; }
  }
  onAvance?.(0);
  return true;
}
