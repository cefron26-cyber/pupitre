// Docente: Inicio (menú principal, 2026-11-29). En línea y quién ha entrado, unidades vencidas por revisar (al tocar
// "Revisar" salen del panel), quiénes llevan días sin entrar y qué salones necesitan reforzar un tema.
// Se actualiza solo sin volver arriba ni cerrar lo que el docente tenga abierto. Solo lee y escribe por storage.js:
// al conectar la base de datos compartida no cambia nada aquí.
import { activities, assignments, attempts, courses, users, periodos } from '../storage.js';
import { esc, el, $, fmtDate, icons } from '../ui.js';
import { progressOf, bestAttempt, estaEnLinea, diasDesde, REFUERZO, temaDe } from '../logic.js';
import { describe, missedQuestions, courseColor } from './teacher.js';

const BASE = '#/t/inicio';
const CADA_MS = 20_000;
const DIAS = [3, 7, 15];
const CORTO = 6, REF_CORTO = 3;
// Lo que el docente deja puesto se recuerda mientras no recargue la página.
const ver = { dias: 7, todosSin: false, revisadas: false, todosRef: false };

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const hace = n => n === 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`;
const porNombre = (a, b) => a.name.localeCompare(b.name);

// ---------- Datos ----------
async function datos(user, cursoId) {
  const ahora = Date.now();
  const todos = (await courses.list()).sort((a, b) => (a.grade || 99) - (b.grade || 99) || a.name.localeCompare(b.name));
  const alumnos = new Map();
  for (const c of todos) alumnos.set(c.id, (await users.studentsOf(c.id)).sort(porNombre));
  const conGente = todos.filter(c => alumnos.get(c.id).length);
  const curso = conGente.find(c => c.id === cursoId) || null;
  const salones = curso ? [curso] : conGente;
  const gente = salones.flatMap(c => alumnos.get(c.id).map(s => ({ ...s, salon: c.name, dias: diasDesde(s.lastSeenAt, ahora) })));

  const asgs = await assignments.listAll(user.id);
  const vencidas = [], revisadas = [], temas = [];
  for (const c of salones) {
    const porActividad = new Map(); // actividad → { unidad, intentos del salón }
    for (const a of asgs.filter(x => x.courseId === c.id)) {
      const d = await describe(a);
      const intentos = await attempts.listFor(a.id);
      for (const id of d.ids) {
        const m = porActividad.get(id) || { unidad: '', intentos: [] };
        if (d.isUnit) m.unidad = d.title;
        m.intentos.push(...intentos.filter(t => t.activityId === id));
        porActividad.set(id, m);
      }
      if (d.isUnit && d.unit && d.ids.length && a.dueAt && new Date(a.dueAt) < ahora) {
        const filas = alumnos.get(c.id).map(s => ({ s, p: progressOf(a, d.ids, intentos.filter(t => t.userId === s.id)) }));
        (a.revisadaAt ? revisadas : vencidas).push({ a, c, titulo: d.title, filas, n: filas.filter(r => r.p.status === 'done').length });
      }
    }
    for (const [actId, m] of porActividad) {
      const mejores = alumnos.get(c.id).map(s => bestAttempt(m.intentos.filter(t => t.userId === s.id))).filter(t => t?.maxScore);
      if (mejores.length < REFUERZO.min || !m.intentos.some(t => ahora - new Date(t.finishedAt || 0) < REFUERZO.dias * 864e5)) continue;
      const pct = Math.round(mejores.reduce((s, t) => s + t.score, 0) / mejores.reduce((s, t) => s + t.maxScore, 0) * 100);
      if (pct >= REFUERZO.pct) continue;
      const act = await activities.get(actId);
      if (!act) continue;
      temas.push({ c, actId, tema: temaDe(act.title), unidad: m.unidad || 'Actividad suelta', pct, total: mejores.length,
        mal: mejores.filter(t => t.score / t.maxScore < 0.6).length, fallada: missedQuestions(mejores, 1).find(q => q.wrong > 0) });
    }
  }
  vencidas.sort((x, y) => y.a.dueAt.localeCompare(x.a.dueAt));
  revisadas.sort((x, y) => y.a.revisadaAt.localeCompare(x.a.revisadaAt));
  temas.sort((x, y) => x.pct - y.pct);
  return { ahora, hayCursos: todos.length > 0, conGente, curso, salones, alumnos, gente, vencidas, revisadas, temas, periodo: (await periodos.actual()).periodo };
}

// ---------- Pintado ----------
const fila = (nombre, sub = '', der = '') => `<li><div class="ini-g">${esc(nombre)}${sub ? `<span>${esc(sub)}</span>` : ''}</div>${der}</li>`;
const vacio = texto => `<p class="ini-vacio">${texto}</p>`;

function cifra(clave, num, etiqueta, contenido) {
  return `<details class="more ini-cifra" data-k="${clave}"><summary><span class="ini-num">${num}</span><span class="ini-et">${etiqueta}</span></summary>
    <div class="ini-desp">${contenido}</div></details>`;
}
// "Entraron…": con todos los salones, cuántos de cada uno; con un salón elegido, los nombres.
function quienes(x, entro) {
  const si = x.gente.filter(entro);
  if (x.curso) return si.length ? `<ul class="ini-lista">${si.map(s => fila(s.name)).join('')}</ul>` : vacio('Nadie todavía.');
  return `<ul class="ini-lista">${x.salones.map(c => fila(c.name, '', `<span class="ini-dias">${si.filter(s => s.courseIds.includes(c.id)).length} de ${x.alumnos.get(c.id).length}</span>`)).join('')}</ul>`;
}

const cuandoVencio = (v, ahora) => `venció ${hace(diasDesde(v.a.dueAt, ahora))}`;

function html(x) {
  const fecha = new Date(x.ahora).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '').replace(/^./, l => l.toUpperCase());
  const cabeza = `<div class="page-head ini-head"><div><h1>Inicio</h1><p class="muted">${fecha} · Periodo ${x.periodo}</p></div>
    ${x.conGente.length > 1 ? `<select id="iniCurso" aria-label="Salón"><option value="">Todos los salones</option>${x.conGente.map(c => `<option value="${c.id}" ${c.id === x.curso?.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}</div>`;
  if (!x.gente.length) return `${cabeza}<div class="card empty">${x.hayCursos ? 'Tus cursos todavía no tienen estudiantes.' : 'Aún no tienes cursos.'} <a href="#/t/home">Ir a Mis cursos</a></div>`;

  const total = x.gente.length;
  const enLinea = x.gente.filter(s => estaEnLinea(s, x.ahora));
  const hoy = s => s.dias === 0, semana = s => s.dias !== null && s.dias < 7;
  const sin = x.gente.filter(s => s.dias === null || s.dias >= ver.dias)
    .sort((a, b) => (b.dias ?? 1e9) - (a.dias ?? 1e9) || porNombre(a, b));
  const sinVista = ver.todosSin ? sin : sin.slice(0, CORTO);
  const temas = ver.todosRef ? x.temas : x.temas.slice(0, REF_CORTO);

  return `${cabeza}
  <div class="ini-cifras">
    ${cifra('linea', `<i class="ini-punto ${enLinea.length ? '' : 'off'}"></i>${enLinea.length}`, 'En línea ahora',
      enLinea.length ? `<ul class="ini-lista">${enLinea.map(s => fila(s.name, '', `<span class="ini-et">${esc(s.salon)}</span>`)).join('')}</ul>` : vacio('Nadie en línea.'))}
    ${cifra('hoy', `${x.gente.filter(hoy).length}<small>de ${total}</small>`, 'Entraron hoy', quienes(x, hoy))}
    ${cifra('semana', `${x.gente.filter(semana).length}<small>de ${total}</small>`, 'Entraron en los últimos 7 días', quienes(x, semana))}
  </div>
  <div class="ini-cols">
    <section class="ini-caja" aria-labelledby="iniVen"><div class="ini-tit"><h2 id="iniVen">Unidades vencidas<b>${x.vencidas.length}</b></h2></div>
      ${x.vencidas.map(v => `<div class="ini-ven"><div class="ini-t"><b>${esc(v.titulo)}</b><span>${esc(v.c.name)} · ${cuandoVencio(v, x.ahora)}</span></div>
        <div class="ini-h"><span><b>${v.n} de ${v.filas.length}</b> la hicieron</span><div class="progress"><i style="width:${v.filas.length ? v.n / v.filas.length * 100 : 0}%"></i></div></div>
        <button class="btn sm" type="button" data-revisar="${v.a.id}" aria-label="Revisar ${esc(v.titulo)} de ${esc(v.c.name)}">Revisar</button></div>`).join('')
        || vacio('Nada por revisar.')}
      ${x.revisadas.length ? `<div class="ini-pie"><button class="ini-link" type="button" data-ver="revisadas" aria-expanded="${ver.revisadas}">${ver.revisadas ? 'Ocultar revisadas' : `Ver revisadas (${x.revisadas.length})`}</button></div>
        ${ver.revisadas ? `<ul class="ini-lista">${x.revisadas.map(v => fila(v.titulo, `${v.c.name} · ${cuandoVencio(v, x.ahora)}`,
          `<button class="btn ghost sm" type="button" data-abrir="${v.a.id}" aria-label="Ver ${esc(v.titulo)} de ${esc(v.c.name)}">Ver</button>`)).join('')}</ul>` : ''}` : ''}
    </section>
    <section class="ini-caja" aria-labelledby="iniSin"><div class="ini-tit"><h2 id="iniSin">Sin entrar<b>${sin.length}</b></h2>
        <select id="iniDias" aria-label="Sin entrar hace">${DIAS.map(n => `<option value="${n}" ${n === ver.dias ? 'selected' : ''}>${n} días o más</option>`).join('')}</select></div>
      ${sin.length ? `<ul class="ini-lista linea">${sinVista.map(s => fila(s.name, s.salon,
        `<span class="ini-dias ${s.dias === null ? 'nunca' : ''}">${s.dias === null ? 'Nunca ha entrado' : `hace ${s.dias} días`}</span>`)).join('')}</ul>` : vacio('Todos han entrado.')}
      ${sin.length > CORTO ? `<div class="ini-pie"><button class="ini-link" type="button" data-ver="todosSin">${ver.todosSin ? 'Ver menos' : `Ver los ${sin.length}`}</button></div>` : ''}
    </section>
  </div>
  <section class="ini-caja" aria-labelledby="iniRef"><div class="ini-tit"><h2 id="iniRef">Salones para reforzar<b>${x.temas.length}</b></h2>
      <p class="ini-regla">Menos de ${REFUERZO.pct} % de aciertos, con ${REFUERZO.min} entregas o más (últimos ${REFUERZO.dias} días)</p></div>
    ${temas.map(t => `<div class="ini-ref"><a class="ini-salon" style="--cc:${courseColor(t.c)}" href="#/t/course/${t.c.id}">${esc(t.c.name)}</a>
      <div class="ini-t"><b>${esc(t.tema)}</b><span>${esc(t.unidad)}</span></div>
      <div class="ini-dato"><p><b>${t.pct} %</b> de aciertos · ${t.mal} de ${t.total} sacaron menos de 6</p><div class="progress mal"><i style="width:${t.pct}%"></i></div>
        ${t.fallada ? `<span>Lo más fallado: “${esc(t.fallada.q)}” (${t.fallada.wrong === 1 ? '1 falló' : `${t.fallada.wrong} fallaron`})</span>` : ''}</div>
      <div class="ini-acc"><a class="btn sm" href="#/t/assign?course=${t.c.id}&act=${t.actId}">Asignar refuerzo</a><a class="btn ghost sm" href="#/t/present/${t.actId}">Presentar</a></div></div>`).join('')
      || vacio('Ningún salón por ahora.')}
    ${x.temas.length > REF_CORTO ? `<div class="ini-pie"><button class="ini-link" type="button" data-ver="todosRef">${ver.todosRef ? 'Ver menos' : `Ver los ${x.temas.length}`}</button></div>` : ''}
  </section>`;
}

// ---------- Revisar una unidad ----------
function dialogoRevisar(v, ahora) {
  const hechas = v.filas.filter(r => r.p.status === 'done').sort((a, b) => porNombre(a.s, b.s));
  const faltan = v.filas.filter(r => r.p.status !== 'done').sort((a, b) => porNombre(a.s, b.s));
  const prom = hechas.length ? (hechas.reduce((s, r) => s + r.p.unitPoints / 10, 0) / hechas.length).toFixed(1) : null;
  const porque = ({ s, p }) => {
    if (p.done) return `Va en ${p.done} de ${p.total}`;
    if (p.status === 'doing') return 'La empezó';
    const dias = diasDesde(s.lastSeenAt, ahora);
    return dias === null ? 'Nunca ha entrado' : dias >= 3 ? `Sin entrar hace ${dias} días` : 'No la ha empezado';
  };
  const d = el(`<dialog class="ini-rev" aria-labelledby="iniRevT">
    <header><h2 id="iniRevT" tabindex="-1">${esc(v.titulo)}</h2>
      <p>${esc(v.c.name)} · venció el ${fmtDate(v.a.dueAt, false)}${prom ? ` · promedio ${prom}` : ''}</p>
      <span class="ini-ok">Revisada: ya no sale en Inicio</span></header>
    <div class="ini-tabs"><button type="button" aria-pressed="true" data-lado="si">La hicieron · ${hechas.length}</button><button type="button" aria-pressed="false" data-lado="no">No la hicieron · ${faltan.length}</button></div>
    <div class="ini-dos" data-viendo="si">
      <div class="si"><h3>La hicieron · ${hechas.length}</h3>${hechas.length ? `<ul class="ini-lista">${hechas.map(({ s, p }) => fila(s.name, '',
        `${p.lateDone ? '<span class="ini-tarde">Tarde</span>' : ''}<span class="ini-nota ${p.unitPoints < 60 ? 'mal' : ''}">${(p.unitPoints / 10).toFixed(1)}</span>`)).join('')}</ul>` : vacio('Nadie todavía.')}</div>
      <div class="no"><h3>No la hicieron · ${faltan.length}</h3>${faltan.length ? `<ul class="ini-lista">${faltan.map(r => fila(r.s.name, porque(r))).join('')}</ul>` : vacio('Todos la hicieron.')}</div>
    </div>
    <footer><button class="ini-link" type="button" value="devolver">Volver a dejarla en Inicio</button>
      <button class="btn ghost" type="button" value="resultados">Ver resultados</button><button class="btn" type="button" value="listo">Listo</button></footer></dialog>`);
  d.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.value) return d.close(b.value);
    if (!b.dataset.lado) return;
    d.querySelector('.ini-dos').dataset.viendo = b.dataset.lado;
    d.querySelectorAll('[data-lado]').forEach(t => t.setAttribute('aria-pressed', t === b));
  });
  document.body.append(d);
  d.showModal();
  d.querySelector('h2').focus();
  return d;
}

export async function inicio(root, { user, query }) {
  let x, pintado = '', activo = true, dialogo = null, aviso = null, avisoT = null;
  const caja = el('<div class="ini"></div>');
  root.replaceChildren(caja);

  const pintar = async () => {
    const nuevos = await datos(user, query.curso);
    if (!activo) return;
    x = nuevos;
    const nuevo = html(x);
    if (nuevo === pintado) return;
    // Lo que está desplegado o con el cursor encima se conserva al redibujar.
    const abierto = caja.querySelector('.ini-cifra[open]')?.dataset.k;
    const foco = document.activeElement, marca = caja.contains(foco) && ['id', 'data-revisar', 'data-abrir', 'data-ver'].find(a => foco.hasAttribute(a));
    const selector = marca && `[${marca}="${CSS.escape(foco.getAttribute(marca))}"]`;
    caja.innerHTML = pintado = nuevo;
    if (abierto) caja.querySelector(`.ini-cifra[data-k="${abierto}"]`)?.setAttribute('open', '');
    if (selector) caja.querySelector(selector)?.focus({ preventScroll: true });
  };

  const quitarAviso = () => { clearTimeout(avisoT); aviso?.remove(); aviso = null; };
  const avisar = id => {
    quitarAviso();
    aviso = el(`<div class="ini-aviso" role="status">Unidad revisada<button type="button">Deshacer</button></div>`);
    aviso.querySelector('button').onclick = async () => { quitarAviso(); await assignments.setRevisada(id, false); pintar(); };
    document.body.append(aviso);
    avisoT = setTimeout(quitarAviso, 7000);
  };
  // Al revisar, la unidad sale del panel en ese mismo clic. En el diálogo (o con Deshacer) se puede devolver.
  const abrir = async (id, esNueva) => {
    const v = [...x.vencidas, ...x.revisadas].find(y => y.a.id === id);
    if (!v) return;
    quitarAviso();
    if (esNueva) { await assignments.setRevisada(id, true); await pintar(); }
    dialogo = dialogoRevisar(v, x.ahora);
    dialogo.addEventListener('close', async () => {
      const r = dialogo.returnValue;
      dialogo.remove(); dialogo = null;
      if (!activo) return;
      if (r === 'resultados') { location.hash = `#/t/results?a=${id}`; return; }
      if (r === 'devolver') await assignments.setRevisada(id, false);
      else if (esNueva) avisar(id);
      pintar();
    }, { once: true });
  };

  caja.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.revisar) return abrir(b.dataset.revisar, true);
    if (b.dataset.abrir) return abrir(b.dataset.abrir, false);
    if (b.dataset.ver) { ver[b.dataset.ver] = !ver[b.dataset.ver]; pintar(); }
  });
  caja.addEventListener('change', e => {
    if (e.target.id === 'iniCurso') location.hash = e.target.value ? `${BASE}?curso=${e.target.value}` : BASE;
    if (e.target.id === 'iniDias') { ver.dias = Number(e.target.value); ver.todosSin = false; pintar(); }
  });
  // Solo una cifra desplegada a la vez.
  caja.addEventListener('toggle', e => {
    if (e.target.matches?.('.ini-cifra') && e.target.open) caja.querySelectorAll('.ini-cifra[open]').forEach(d => { if (d !== e.target) d.open = false; });
  }, true);

  await pintar();
  // Presencia y entregas cambian solas. Con un diálogo o un menú de selección en uso no se toca nada.
  const refrescar = () => {
    if (!dialogo && document.visibilityState === 'visible' && !(caja.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) pintar();
  };
  const reloj = setInterval(refrescar, CADA_MS);
  addEventListener('plat-external', refrescar);
  document.addEventListener('visibilitychange', refrescar);
  return () => {
    activo = false;
    clearInterval(reloj);
    removeEventListener('plat-external', refrescar);
    document.removeEventListener('visibilitychange', refrescar);
    quitarAviso();
    dialogo?.close();
    dialogo?.remove();
  };
}
