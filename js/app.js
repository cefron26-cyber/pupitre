// Arranque, sesión, enrutador por hash y seguimiento de conexión.
import { juegosList, juegoPlay } from './views/juegos.js';
import { session, users, schools, events, assignments, resetDemo, periodos } from './storage.js';
import { headerHTML, toast, confirmDialog, icons, FEATURES, $ } from './ui.js';
import { initLang } from './i18n.js';
import { coursesView } from './views/courses.js';
import { retosList, retoPlay } from './views/retos.js';
import { cuarto } from './views/cuarto.js';
import { ranking } from './views/ranking.js';
import { renderLogin } from './views/login.js';
import * as teacher from './views/teacher.js';
import * as student from './views/student.js';
import { assign, results } from './views/assign.js';
import { unitsList, unitEditor } from './views/units.js';
import { unitStart, unitWizard } from './views/unit-wizard.js';
import { present } from './views/present.js';
import { inicio } from './views/inicio.js';
import { imprimir } from './views/imprimir.js';
import { DEFAULT_PREFS, backgroundVars, fijarDesbloqueo } from './rewards.js';
import { mundoHTML } from './mundo.js';
import { fijarRopaEmotes, cebolloMini } from './cebollo.js';
import { configurarClave, claveIA } from './ia.js';
import { panelCrearHTML, conectarMenuCrear } from './menu-crear.js';
import { vigilarCambios, hayCambios, puedeSalir } from './salir.js';
import { recuperarProgreso } from './nube.js';

const app = document.getElementById('app');

// Docente: 6 secciones. "Crear" está en el encabezado; Actividades y Unidades viven en el panel de la Biblioteca.
const TEACHER_NAV = [
  { key: 'inicio', label: 'Inicio', href: '#/t/inicio', icon: icons.home },
  { key: 'home', label: 'Mis cursos', href: '#/t/home', icon: icons.book },
  { key: 'library', label: 'Biblioteca', href: '#/t/activities', icon: icons.folder },
  { key: 'games', label: 'Juegos', href: '#/t/juegos', icon: icons.game },
  { key: 'assign', label: 'Asignaciones', href: '#/t/assign', icon: icons.send },
  { key: 'results', label: 'Resultados', href: '#/t/results', icon: icons.chart },
];
// Gamificación (2026-11-21): Misiones (antes "Mis tareas") y Clasificación. Colección como pestaña (2026-11-27, pedido del
// docente: ahí se cambian los fondos y la ropa); solo en modo juego. Desde 2026-11-28 Colección y Cuarto son una sola
// sección "Cebollo" (dentro, botones Cuarto | Colección). Se entra solo por el Cebollo animado del encabezado (sin
// pestaña: pedido del docente, se ve mejor).
const STUDENT_NAV = [
  { key: 'tasks', label: 'Misiones', href: '#/s/tasks' },
  { key: 'retos', label: 'Retos', href: '#/s/retos' },
  { key: 'juegos', label: 'Juegos', href: '#/s/juegos' },
  { key: 'ranking', label: 'Clasificación', href: '#/s/ranking' },
];

// Rutas: patrón → [rol, sección activa, vista]
const routes = [
  ['/t/inicio', 'teacher', 'inicio', inicio],
  ['/t/home', 'teacher', 'home', teacher.home],
  ['/t/course/:id', 'teacher', 'home', teacher.course],
  ['/t/create', 'teacher', 'library', teacher.chooseType],
  ['/t/new/:type', 'teacher', 'library', teacher.editor],
  ['/t/edit/:id', 'teacher', 'library', teacher.editor],
  ['/t/preview/:id', 'teacher', 'library', teacher.preview],
  ['/t/activities', 'teacher', 'library', teacher.activitiesList],
  ['/t/present/:id', 'teacher', 'library', present],
  ['/t/imprimir/:id', 'teacher', 'library', imprimir],
  ['/t/units', 'teacher', 'library', unitsList],
  ['/t/units/new', 'teacher', 'library', unitStart],
  ['/t/units/manual', 'teacher', 'library', unitEditor],
  ['/t/units/ayuda', 'teacher', 'library', unitWizard],
  ['/t/units/edit/:id', 'teacher', 'library', unitEditor],
  ...(FEATURES.codeLogin ? [['/t/courses', 'teacher', 'courses', coursesView]] : []),
  ['/t/assign', 'teacher', 'assign', assign],
  ['/t/results', 'teacher', 'results', results],
  ['/s/tasks', 'student', 'tasks', student.tasks],
  ['/s/unit/:id', 'student', 'tasks', student.unit],
  ['/s/leccion/:id', 'student', 'tasks', student.leccion],
  ['/s/play/:id', 'student', 'tasks', student.play],
  ['/s/play/:id/:act', 'student', 'tasks', student.play],
  ['/s/result/:id', 'student', 'tasks', student.result],
  ['/s/collection', 'student', 'cebollo', student.collection],
  ['/s/ranking', 'student', 'ranking', ranking],
  ['/s/cuarto', 'student', 'cebollo', cuarto],
  ['/s/practice', 'student', 'tasks', student.practice],
  ['/s/retos', 'student', 'retos', retosList],
  ['/s/juegos', 'student', 'juegos', juegosList],
  ['/s/juego/:id', 'student', 'juegos', juegoPlay],
  ['/t/juegos', 'teacher', 'games', juegosList],
  ['/t/juego/:id', 'teacher', 'games', juegoPlay],
  ['/s/reto/:id', 'student', 'retos', retoPlay],
];

function match(path) {
  for (const [pattern, role, section, view] of routes) {
    const pp = pattern.split('/'), xp = path.split('/');
    if (pp.length !== xp.length) continue;
    const params = {};
    if (pp.every((p, i) => p.startsWith(':') ? (params[p.slice(1)] = decodeURIComponent(xp[i]), true) : p === xp[i]))
      return { role, section, view, params };
  }
  return null;
}

export const go = hash => { location.hash = hash; };

// Skin del estudiante: modo juego (estética del portal) o modo serio (institucional). El docente siempre ve el institucional.
function applySkin(info) {
  const r = document.documentElement;
  if (!info) { delete r.dataset.modo; r.removeAttribute('style'); return; }
  r.dataset.modo = info.modo;
  r.setAttribute('style', info.modo === 'juego' ? backgroundVars(info.fondo) : '');
}
// Las vistas piden volver a pintar (p. ej. al equipar un fondo) sin importar app.js.
addEventListener('plat-refresh', () => router());
// Otra pestaña cambió los datos: repintar, salvo en pantallas donde se está trabajando (actividad, editor, presentar).
addEventListener('plat-external', e => {
  if (e.detail === 'session') return router();
  const path = location.hash.slice(1).split('?')[0];
  if (/^\/(s\/play|t\/inicio|t\/present|t\/new|t\/edit|t\/units\/(new|manual|ayuda|edit))/.test(path)) return;
  router();
});

let currentUser = null;

// Código de progreso (js/nube.js): el estudiante ve su código y, en un celular nuevo, trae su progreso con él.
async function dialogoProgreso(user) {
  const codigo = await users.codigoProgreso(user.id);
  const d = document.createElement('dialog');
  d.className = 'ia-dialog';
  d.innerHTML = `<form method="dialog" novalidate>
    <h2 class="ia-h">Mi código de progreso</h2>
    <p>Con este código recuperas tu Cebollo, tu ropa, tus monedas, tu racha y tus puntos en otro celular. Guárdalo bien.</p>
    <p class="codigo-progreso" style="font:700 26px/1.2 monospace;letter-spacing:3px;text-align:center;margin:8px 0 16px">${codigo}</p>
    <div class="field"><label for="cpOtro">¿Vienes de otro celular? Escribe el código de allá</label>
      <input id="cpOtro" type="text" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Ej. K7M4QAPX2R"></div>
    <p class="errors" role="alert" id="cpErr" style="list-style:none;padding:0"></p>
    <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost" value="no" formnovalidate>Cerrar</button><button class="btn" id="cpOk" value="ok">Recuperar</button></div>
  </form>`;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  $('#cpOk', d).onclick = async e => {
    e.preventDefault();
    const otro = $('#cpOtro', d).value.trim().toUpperCase(), err = $('#cpErr', d), ok = $('#cpOk', d);
    if (!otro) return void (err.textContent = 'Escribe el código de tu otro celular.');
    if (otro === codigo) return void (err.textContent = 'Ese es el código de este celular.');
    ok.disabled = true; err.textContent = '';
    try {
      const fila = await recuperarProgreso(otro);
      if (!fila) throw new Error('No encontramos ese código. Revísalo letra por letra.');
      d.close();
      if (!(await confirmDialog(`Se reemplazará lo de este celular por el progreso de ${fila.nombre || 'ese código'} (${fila.xp || 0} XP).`, 'Recuperar'))) return;
      await users.restaurarProgreso(user.id, fila);
      toast('¡Listo! Recuperaste tu progreso.'); router();
    } catch (x) { err.textContent = x.message || 'No se pudo recuperar.'; ok.disabled = false; }
  };
  d.showModal();
}
let cleanup = null;

async function router() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  vigilarCambios(null);
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  const s = await session.get();
  const school = await schools.current();

  if (!s) { currentUser = null; applySkin(null); return renderLogin(app, school, onLogin); }
  currentUser = await users.get(s.userId);
  fijarDesbloqueo(currentUser);
  fijarRopaEmotes(currentUser.role === 'student' ? { ...DEFAULT_PREFS, ...(currentUser.prefs || {}) }.ropa : {});
  const home = currentUser.role === 'teacher' ? '#/t/inicio' : '#/s/tasks';
  const m = match(path);
  if (!m || m.role !== currentUser.role) return go(home);

  const isStudent = currentUser.role === 'student';
  const xp = isStudent ? await student.xpTotal(currentUser.id) : null;
  let info = null;
  if (isStudent) {
    const prefs = { ...DEFAULT_PREFS, ...(currentUser.prefs || {}) };
    // El docente puede forzar el modo serio en una evaluación: solo mientras se hace esa actividad.
    const forced = path.startsWith('/s/play/') && !!(await assignments.get(m.params.id))?.forceSerious;
    // (El Cebollo pequeño del encabezado se quitó el 2026-11-22: no aportaba; queda "Visitar a Cebollo".)
    // Cebollo vivo del botón del encabezado (2026-11-28): parpadea y cambia de cara, con su ropa puesta.
    info = { ...prefs, modo: forced ? 'serio' : prefs.modo, forced, ceb: cebolloMini(prefs.ropa, 36, { vivo: true }) };
    currentUser.prefs = prefs;
  }
  applySkin(info);
  // Jugar (tarea, repaso o reto) es a pantalla completa: sin encabezado ni pestañas de la plataforma.
  const inmersivo = isStudent && /^\/s\/(play|practice|reto|juego|leccion)\//.test(path + '/');
  document.body.classList.toggle('inmersivo', inmersivo);
  if (inmersivo) app.innerHTML = '<main class="main juego-main" id="main"></main>';
  else app.innerHTML = headerHTML({
    school, user: currentUser, active: m.section, xp, student: info,
    crear: currentUser.role === 'teacher' ? panelCrearHTML() : '',
    nav: currentUser.role === 'teacher' ? TEACHER_NAV : STUDENT_NAV.filter(n => !n.soloJuego || info?.modo === 'juego'),
  }) + '<main class="main" id="main"></main>' + (info?.modo === 'juego' ? mundoHTML() : '');
  document.body.classList.toggle('has-bottom-nav', currentUser.role === 'teacher');
  const cm = $('.create-menu');
  if (cm) conectarMenuCrear(cm, async () => { if (await puedeSalir()) router(); });
  const mt = $('#mode-toggle');
  const lo = $('#logout'), sk = $('#skip');
  if (mt) mt.onclick = async () => {
    if (info.forced) return toast('Tu docente pidió modo serio para esta evaluación.');
    await users.setPrefs(currentUser.id, { modo: info.modo === 'juego' ? 'serio' : 'juego' });
    router();
  };
  if (lo) lo.onclick = async () => { if (!(await puedeSalir())) return; await session.logout(); currentUser = null; navigate('#/login'); };
  if (sk) sk.onclick = () => { const h = $('#main h1') || $('#main'); h.tabIndex = -1; h.focus(); };
  const rp = $('#reset-progress');
  if (rp) rp.onclick = async () => {
    rp.closest('details')?.removeAttribute('open');
    if (await confirmDialog('Se borrarán tus resultados, XP, cofres y colección para que puedas hacer todas las actividades otra vez.', 'Reiniciar', true)) {
      await users.resetProgress(currentUser.id); toast('Listo: puedes hacer las actividades de nuevo.'); router();
    }
  };
  const cp = $('#codigo-progreso');
  if (cp) cp.onclick = async () => {
    cp.closest('details')?.removeAttribute('open');
    if (!(await puedeSalir())) return;
    await dialogoProgreso(currentUser);
  };
  const ik = $('#ia-clave');
  if (ik) ik.onclick = async () => {
    ik.closest('details').open = false;
    const antes = claveIA(), ahora = await configurarClave();
    if (ahora !== antes) toast(ahora ? 'Clave guardada en este navegador.' : 'Clave quitada.');
  };
  // Periodo actual del colegio (2026-11-26): lo que se crea queda en ese periodo, las misiones de los estudiantes se
  // separan por periodo y la ropa de la racha cambia (la racha de esos premios cuenta desde el día del cambio).
  const pa = $('#periodo-actual');
  if (pa) pa.onclick = async () => {
    pa.closest('details').open = false;
    const { periodo } = await periodos.actual();
    const n = await teacher.periodoDialog('', periodo, { titulo: 'Periodo actual',
      nota: 'Lo que crees queda en este periodo. Los estudiantes ven primero sus misiones de este periodo y ganan la ropa de la racha del periodo (la racha para esos premios cuenta desde hoy).' });
    if (n === undefined || n === periodo) return;
    // Con un editor a medio llenar no se vuelve a pintar: se perdería lo escrito.
    await periodos.setActual(n); toast(`Periodo actual: ${n}`); if (!hayCambios()) router();
  };
  const rd = $('#reset-demo');
  if (rd) rd.onclick = async () => {
    if (await confirmDialog('Prototipo: los datos viven en este navegador. Se borrarán todas las actividades, asignaciones y resultados.', 'Reiniciar', true)) {
      vigilarCambios(null); await resetDemo(); location.hash = '#/login'; location.reload();
    }
  };
  // Modo serio (2026-11-27, pedido del docente): sin Cebollo, cofres ni ropa; el cuarto y la colección no se abren.
  if (document.documentElement.dataset.modo === 'serio' && /^\/s\/(cuarto|collection)/.test(path)) { navigate('#/s/tasks'); return; }
  events.log(currentUser.id, 'open_section', { path });
  window.scrollTo(0, 0);
  try {
    cleanup = await m.view($('#main'), { user: currentUser, school, params: m.params, query }) || null;
    // Lectores de pantalla: el foco va al título de la nueva vista (en actividades lo maneja la plantilla).
    const h = !/^\/(s\/play|t\/present)/.test(path) && $('#main h1');
    // Si la pantalla ya dejó el cursor en un campo (p. ej. el tema de la unidad con IA), no se le quita.
    if (h && !$('#main').contains(document.activeElement)) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    // Modo juego: la letra pixel solo en títulos cortos; los largos usan la letra normal para leerse bien.
    document.querySelectorAll('#main .page-head h1, #main .hero-hi').forEach(t => t.classList.toggle('long', t.textContent.trim().length > 20));
  } catch (e) {
    console.error(e);
    events.log(currentUser.id, 'error', { path, message: String(e?.message || e).slice(0, 200) });
    $('#main').innerHTML = `<div class="card empty">Algo salió mal al abrir esta sección.
      <div class="row" style="justify-content:center;margin-top:12px"><button class="btn" type="button" id="retry">Reintentar</button>
      <a class="btn ghost" href="${home}">Ir al inicio</a></div></div>`;
    $('#retry').onclick = () => router();
  }
}

// Si el hash no cambia, hashchange no se dispara: renderizar a mano.
function navigate(hash) {
  if (location.hash === hash) router(); else go(hash);
}

function onLogin(user) {
  navigate(user.role === 'teacher' ? '#/t/inicio' : '#/s/tasks');
}

// Presencia: actualizar "última conexión" cada 30 s si la pestaña está visible y hubo interacción reciente.
let lastAct = Date.now();
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true }));
setInterval(() => {
  if (currentUser && document.visibilityState === 'visible' && Date.now() - lastAct < 120_000) users.touch(currentUser.id);
}, 30_000);
addEventListener('pagehide', () => { if (currentUser) users.salir(currentUser.id); });
// Al abrir o recargar con la sesión puesta (o volver con Atrás), vuelve a contar como conectado.
const volver = () => session.get().then(s => { if (s) users.touch(s.userId); });
addEventListener('pageshow', volver);
volver();

// Cerrar los menús desplegables (Crear, usuario, "Más") al tocar fuera o con Escape.
document.addEventListener('click', e => { document.querySelectorAll('details.more[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('details.more[open]').forEach(d => { d.open = false; d.querySelector('summary')?.focus(); }); });
// Un menú desplegable abierto nunca debe salirse de la pantalla (en celular el botón puede quedar a la izquierda).
document.addEventListener('toggle', e => {
  const d = e.target;
  if (!(d instanceof HTMLDetailsElement) || !d.open) return;
  const m = d.querySelector(':scope > .more-menu');
  if (!m) return;
  m.style.left = m.style.right = '';
  const r = m.getBoundingClientRect(), W = document.documentElement.clientWidth;
  if (r.left < 8) { m.style.left = '0'; m.style.right = 'auto'; }
  else if (r.right > W - 8) { m.style.right = '0'; m.style.left = 'auto'; }
}, true);
addEventListener('storage-error', () => toast('No se pudo guardar en este navegador (¿espacio lleno?). Tu avance sigue en pantalla.', 'err'));
// Cada pantalla del historial lleva su número: así, si hay cambios sin guardar, se vuelve al editor (sin repintarlo),
// se pregunta y solo entonces se va a donde el docente quería (con un enlace o con Atrás / Adelante del navegador).
let paso = history.state?.i ?? 0, pendiente = 0;
history.replaceState({ ...history.state, i: paso }, '');
async function alCambiarRuta() {
  let i = history.state?.i;
  if (i == null) { i = paso + 1; history.replaceState({ ...history.state, i }, ''); }
  if (pendiente) { // ya estamos de vuelta en el editor
    const salto = pendiente; pendiente = 0;
    if (await puedeSalir()) history.go(salto);
    return;
  }
  if (hayCambios() && i !== paso) { pendiente = i - paso; history.go(-pendiente); return; }
  paso = i; router();
}
addEventListener('hashchange', alCambiarRuta);
router();

// Idioma de la interfaz del estudiante (ES / EN).
initLang();
