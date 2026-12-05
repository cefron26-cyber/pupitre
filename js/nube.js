// Nube (Supabase), lo más liviana posible: sin librerías, solo fetch a la API REST de Supabase. Todo vive en el
// teléfono del estudiante; a la nube va una fila de NOTA por actividad terminada de una asignación (no repasos ni
// retos): quién, qué, puntaje y cuándo.
//
// Además, una fila de PROGRESO por estudiante (cosméticos, monedas, racha, XP y día de la última conexión) que se
// reemplaza: copia de respaldo del teléfono y fuente de la Clasificación. Se envía agrupada (máximo cada 3 minutos).
//
// Para activarlo: crear un proyecto gratis en supabase.com, correr supabase/pupitre.sql en su "SQL Editor" y pegar aquí
// la URL del proyecto y la clave "anon public" (Project Settings → API). Esa clave es pública a propósito: con las
// reglas de pupitre.sql solo sirve para agregar notas y para el progreso con su código secreto; no lee notas. Vacío = desactivado (como antes).
export const SUPABASE_URL = '';
export const SUPABASE_ANON = '';

export const nubeActiva = () => !!(SUPABASE_URL && SUPABASE_ANON);

// Cola en el teléfono: si no hay internet al terminar, la nota espera aquí y se envía después (al abrir la app o al
// volver la conexión). Se guarda aparte de la base local para no depender de ella.
const COLA = 'plat.notas.cola';
const leerCola = () => { try { return JSON.parse(localStorage.getItem(COLA)) || []; } catch { return []; } };
const guardarCola = c => { try { c.length ? localStorage.setItem(COLA, JSON.stringify(c.slice(-500))) : localStorage.removeItem(COLA); } catch {} };
export const pendientes = () => leerCola().length;

const cabeceras = (token = SUPABASE_ANON) => ({ apikey: SUPABASE_ANON, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

// nota = { intento_id, curso, codigo_curso, estudiante_id, estudiante, asignacion_id, actividad_id, actividad, unidad,
//          puntaje, maximo, porcentaje, duracion_seg, terminada_at }
export function enviarNota(nota) {
  if (!nubeActiva()) return;
  const cola = leerCola().filter(n => n.intento_id !== nota.intento_id);
  cola.push(nota);
  guardarCola(cola);
  vaciarCola();
}

let enviando = false;
export async function vaciarCola() {
  if (!nubeActiva() || enviando || !navigator.onLine) return;
  const cola = leerCola();
  if (!cola.length) return;
  enviando = true;
  try {
    // Todas juntas en una sola petición. on_conflict + ignore-duplicates: si una ya llegó antes, no se repite.
    const r = await fetch(`${SUPABASE_URL}/rest/v1/notas?on_conflict=intento_id`, {
      method: 'POST', keepalive: true,
      headers: { ...cabeceras(), Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify(cola),
    });
    if (r.ok) {
      const enviadas = new Set(cola.map(n => n.intento_id));
      guardarCola(leerCola().filter(n => !enviadas.has(n.intento_id)));
    } else console.warn('Notas: Supabase respondió', r.status, await r.text().catch(() => ''));
  } catch (e) {
    console.warn('Notas: sin conexión, se envían después', e);
  } finally { enviando = false; }
}
addEventListener('online', vaciarCola);
setTimeout(vaciarCola, 3000);

// ---------- Progreso (una fila por estudiante) ----------
// Solo se guarda la última versión de cada estudiante; se envía como mucho cada ESPERA_MS, o enseguida al cerrar u
// ocultar la app (keepalive: llega aunque el teléfono cierre la pestaña).
const PROG = 'plat.progreso.pendiente';
const ESPERA_MS = 3 * 60_000;
let ultimoEnvio = 0, timerProg = null;
const leerProg = () => { try { return JSON.parse(localStorage.getItem(PROG)) || {}; } catch { return {}; } };
const guardarProg = m => { try { Object.keys(m).length ? localStorage.setItem(PROG, JSON.stringify(m)) : localStorage.removeItem(PROG); } catch {} };

const rpc = (fn, args, extra = {}) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
  method: 'POST', headers: cabeceras(), body: JSON.stringify(args), ...extra,
});

// fila = { p_id, p_secreto, p_curso, p_nombre, p_xp, p_xp_semana, p_semana, p_conexion, p_datos }
export function programarProgreso(fila) {
  if (!nubeActiva()) return;
  const m = leerProg(); m[fila.p_id] = fila; guardarProg(m);
  if (timerProg) return;
  timerProg = setTimeout(enviarProgreso, Math.max(0, ultimoEnvio + ESPERA_MS - Date.now()));
}

export async function enviarProgreso() {
  clearTimeout(timerProg); timerProg = null;
  if (!nubeActiva() || !navigator.onLine) return;
  const m = leerProg();
  for (const [id, fila] of Object.entries(m)) {
    ultimoEnvio = Date.now();
    try {
      const r = await rpc('guardar_progreso', fila, { keepalive: true });
      // Enviado, o rechazado por datos inválidos (400: reintentar daría lo mismo): se quita si no cambió mientras tanto.
      if (r.ok || r.status === 400) { const ahora = leerProg(); if (JSON.stringify(ahora[id]) === JSON.stringify(fila)) { delete ahora[id]; guardarProg(ahora); } }
      if (r.ok && (await r.json()) === false) console.warn('Progreso: la nube no aceptó el código secreto de', id);
    } catch (e) { console.warn('Progreso: sin conexión, se envía después', e); }
  }
}
const alOcultar = () => { if (Object.keys(leerProg()).length) enviarProgreso(); };
addEventListener('pagehide', alOcultar);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') alOcultar(); });
addEventListener('online', alOcultar);
setTimeout(alOcultar, 4000);

// Otro celular: trae la fila con el código secreto. → fila | null
export async function recuperarProgreso(codigo) {
  const r = await rpc('recuperar_progreso', { p_secreto: String(codigo || '') });
  if (!r.ok) throw new Error('No se pudo conectar. Revisa tu internet.');
  return r.json();
}

// Clasificación del curso desde la nube. → [{ estudiante_id, nombre, xp, xp_semana, semana, ropa }]
export async function clasificacionNube(codigoCurso) {
  const r = await rpc('clasificacion', { p_curso: String(codigoCurso || '') });
  if (!r.ok) throw new Error('Sin clasificación');
  return r.json();
}

// ---------- Docente: descargar todas las notas ----------
// El docente entra con el correo y la contraseña que creó en Supabase (Authentication → Users). Solo esa cuenta puede leer.
export async function descargarNotas(correo, clave) {
  const t = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: cabeceras(), body: JSON.stringify({ email: correo, password: clave }),
  });
  if (!t.ok) throw new Error('Correo o contraseña incorrectos.');
  const { access_token } = await t.json();
  // De a 1000 filas (el tope por defecto de Supabase).
  const leer = async consulta => {
    const todas = [];
    for (let desde = 0; ; desde += 1000) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${consulta}`, { headers: { ...cabeceras(access_token), Range: `${desde}-${desde + 999}` } });
      if (!r.ok) throw new Error('No se pudieron leer los datos.');
      const filas = await r.json();
      todas.push(...filas);
      if (filas.length < 1000) break;
    }
    return todas;
  };
  // Del progreso no se baja "datos" (ropa, cuarto…): no hace falta para las notas y ahorra tráfico.
  const [notas, progreso] = await Promise.all([
    leer('notas?select=*&order=terminada_at.asc'),
    leer('progreso?select=estudiante_id,nombre,codigo_curso,secreto,xp,xp_semana,semana,conexion,actualizado_at&order=codigo_curso.asc,nombre.asc'),
  ]);
  return { descargado: new Date().toISOString(), notas, progreso };
}
