// Notas en la nube (Supabase), lo más liviano posible: sin librerías, solo fetch a la API REST de Supabase.
// Todo lo demás (progreso, racha, cofres, avatar) se queda en el teléfono del estudiante. A la nube va solo una fila
// por actividad terminada de una asignación (no repasos ni retos): quién, qué, puntaje y cuándo.
//
// Para activarlo: crear un proyecto gratis en supabase.com, correr supabase/notas.sql en su "SQL Editor" y pegar aquí
// la URL del proyecto y la clave "anon public" (Project Settings → API). Esa clave es pública a propósito: con las
// reglas de notas.sql solo sirve para AGREGAR notas, no para leerlas ni cambiarlas. Vacío = desactivado (como antes).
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

// ---------- Docente: descargar todas las notas ----------
// El docente entra con el correo y la contraseña que creó en Supabase (Authentication → Users). Solo esa cuenta puede leer.
export async function descargarNotas(correo, clave) {
  const t = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: cabeceras(), body: JSON.stringify({ email: correo, password: clave }),
  });
  if (!t.ok) throw new Error('Correo o contraseña incorrectos.');
  const { access_token } = await t.json();
  // De a 1000 filas (el tope por defecto de Supabase).
  const todas = [];
  for (let desde = 0; ; desde += 1000) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/notas?select=*&order=terminada_at.asc`, {
      headers: { ...cabeceras(access_token), Range: `${desde}-${desde + 999}` },
    });
    if (!r.ok) throw new Error('No se pudieron leer las notas.');
    const filas = await r.json();
    todas.push(...filas);
    if (filas.length < 1000) break;
  }
  return todas;
}
