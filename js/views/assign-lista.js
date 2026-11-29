// Docente: Asignaciones (la lista). Panel de filtros como el de la Biblioteca; vencidas con pendientes arriba,
// luego las que vencen pronto; "Sin fecha" y "Cerradas" plegadas. Los filtros viajan en la dirección.
import { activities, units, assignments, courses, periodos, PERIODOS } from '../storage.js';
import { esc, el, $, toast, icons } from '../ui.js';
import { templates } from '../templates/index.js';
import { gradeLabel } from '../logic.js';
import { describe } from './teacher.js';
import { sinTildes } from './biblioteca.js';
import { conteo, editarDialog, quitarDialog, diaCorto } from './assign-form.js';

const BASE = '#/t/assign';
const PRONTO_DIAS = 7;
const GRUPOS = [
  ['vencidas', 'Vencidas con pendientes'], ['pronto', 'Vencen pronto'], ['despues', 'Más adelante'],
  ['sin', 'Sin fecha', 'Mostrar'], ['cerradas', 'Cerradas', 'Vencidas y entregadas por todos'],
];

// Cursos ordenados por grado y nombre, y agrupados por grado (para los menús "Grado").
export const ordenarCursos = crs => [...crs].sort((a, b) => (a.grade || 99) - (b.grade || 99) || a.name.localeCompare(b.name));
export const porGrado = crs => [...new Set(ordenarCursos(crs).map(c => c.grade || null))].map(g => ({ g, cursos: ordenarCursos(crs).filter(c => (c.grade || null) === g) }));

// Días del calendario entre hoy y esa fecha (negativo si ya pasó).
const diasHasta = (fecha, ahora) => {
  const dia = t => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  return Math.round((dia(fecha) - dia(ahora)) / 864e5);
};
function grupoDe(x, ahora) {
  if (!x.due) return 'sin';
  if (x.due < ahora) return x.c.entregaron < x.c.total ? 'vencidas' : 'cerradas';
  return diasHasta(x.due, ahora) <= PRONTO_DIAS ? 'pronto' : 'despues';
}
function vence(x, grupo, ahora) {
  if (!x.due) return ['Sin fecha', '', ''];
  const d = new Date(x.due), dias = diasHasta(x.due, ahora);
  const hora = d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const corto = diaCorto(d).replace(/^./, l => l.toUpperCase());
  const cls = grupo === 'vencidas' ? 'vencida' : grupo === 'pronto' ? 'pronto' : '';
  if (dias === 0) return ['Hoy', hora, cls];
  if (dias === 1) return ['Mañana', hora, cls];
  return [corto, dias < 0 ? `hace ${-dias} día${dias === -1 ? '' : 's'}` : `en ${dias} días`, cls];
}
const etiquetas = a => a.forceSerious ? ['Evaluación'] : [
  a.maxTries ? `${a.maxTries} intento${a.maxTries === 1 ? '' : 's'}` : '',
  a.showAnswers === false ? 'Sin respuestas' : '',
  a.timer?.mode === 'down' ? `${a.timer.minutes} min` : a.timer?.mode === 'up' ? 'Cronómetro' : '',
].filter(Boolean);

export async function listaAsignaciones(root, { user, query }) {
  const crs = await courses.list();
  const { periodo: actual } = await periodos.actual();
  const asgs = await assignments.listAll(user.id);
  const acts = await activities.list(user.id), uns = await units.list(user.id);
  const todo = [];
  for (const a of asgs) {
    const d = await describe(a);
    const item = a.unitId ? d.unit : d.act;
    const curso = crs.find(c => c.id === a.courseId);
    todo.push({ a, d, curso, periodo: item?.periodo || actual, due: a.dueAt ? new Date(a.dueAt).getTime() : null, c: await conteo(a, d.ids) });
  }
  const ahora = Date.now();
  const f = {
    estado: ['abiertas', 'vencidas'].includes(query.estado) ? query.estado : null,
    curso: crs.some(c => c.id === query.curso) ? query.curso : null,
    per: PERIODOS.includes(Number(query.per)) ? Number(query.per) : null,
    que: ['unidad', 'actividad'].includes(query.que) ? query.que : null,
    orden: query.orden === 'recientes' ? 'recientes' : null,
  };
  const nuevas = new Set(String(query.nuevo || '').split(',').filter(Boolean));
  const enlace = cambios => {
    const q = new URLSearchParams(Object.entries({ ...f, ...cambios }).filter(([, v]) => v)).toString();
    return BASE + (q ? '?' + q : '');
  };
  const PRUEBAS = {
    estado: (x, v) => !v || (v === 'abiertas' ? !x.due || x.due >= ahora : !!x.due && x.due < ahora),
    curso: (x, v) => !v || x.a.courseId === v,
    per: (x, v) => !v || x.periodo === v,
    que: (x, v) => !v || (v === 'unidad') === x.d.isUnit,
  };
  const filtrar = (g = f) => todo.filter(x => Object.entries(PRUEBAS).every(([k, ok]) => ok(x, g[k])));
  const nodo = (texto, clave, valor) => `<a class="lib-nodo ${f[clave] === valor ? 'on' : ''}" href="${enlace({ [clave]: valor })}" ${f[clave] === valor ? 'aria-current="true"' : ''}>
    <span>${texto}</span><span class="n">${filtrar({ ...f, [clave]: valor }).length}</span></a>`;
  const chips = [
    f.estado && { texto: f.estado === 'abiertas' ? 'Abiertas' : 'Vencidas', cambios: { estado: null } },
    f.curso && { texto: crs.find(c => c.id === f.curso).name, cambios: { curso: null } },
    f.per && { texto: `Periodo ${f.per}`, cambios: { per: null } },
    f.que && { texto: f.que === 'unidad' ? 'Unidades' : 'Actividades', cambios: { que: null } },
  ].filter(Boolean);
  const buscar = 'Buscar en todas las asignaciones…';

  root.innerHTML = `<div class="page-head al-cabeza"><h1>Asignaciones</h1><a class="btn" href="${BASE}?nueva=1">${icons.plus} Nueva asignación</a></div>
    <div class="lib al">
      <aside class="lib-panel">
        <button type="button" class="lib-filtros-btn btn ghost sm" aria-expanded="false" aria-controls="alFiltros">Filtros${chips.length ? ` (${chips.length})` : ''}</button>
        <div class="lib-filtros" id="alFiltros">
          <h2>Estado</h2><nav aria-label="Estado">${nodo('Todas', 'estado', null)}${nodo('Abiertas', 'estado', 'abiertas')}${nodo('Vencidas', 'estado', 'vencidas')}</nav>
          <label class="lib-grado">Grado<select id="alCurso"><option value="">Todos los cursos</option>
            ${porGrado(crs).map(({ g, cursos }) => `<optgroup label="${gradeLabel(g)}">${cursos.map(c => `<option value="${c.id}" ${c.id === f.curso ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <label class="lib-grado">Periodo<select id="alPer"><option value="">Todos los periodos</option>
            ${PERIODOS.map(p => `<option value="${p}" ${p === f.per ? 'selected' : ''}>Periodo ${p}${p === actual ? ' · actual' : ''}</option>`).join('')}</select></label>
          <h2>Qué es</h2><nav aria-label="Qué es">${nodo('Todo', 'que', null)}${nodo('Unidades', 'que', 'unidad')}${nodo('Actividades', 'que', 'actividad')}</nav>
        </div>
      </aside>
      <section class="lib-main">
        <div class="lib-barra">
          <label class="grade-search">${icons.search}<input id="alq" type="search" placeholder="${buscar}" aria-label="${buscar}" autocomplete="off"></label>
          <select id="alOrden" aria-label="Ordenar"><option value="">Por fecha de entrega</option><option value="recientes" ${f.orden ? 'selected' : ''}>Recientes</option></select>
        </div>
        <div class="lib-viendo" id="alViendo">${chips.length ? `<span>Viendo:</span>${chips.map(c => `<a class="lib-chip" href="${enlace(c.cambios)}" aria-label="Quitar el filtro ${esc(c.texto)}">${esc(c.texto)} <b aria-hidden="true">✕</b></a>`).join('')}
          <a class="lib-quitar" href="${enlace({ estado: null, curso: null, per: null, que: null })}">Quitar todo</a>` : ''}<span class="lib-cuenta" id="alCuenta" role="status"></span></div>
        <div id="list"></div>
      </section>
    </div>`;

  $('#alCurso', root).onchange = e => { location.hash = enlace({ curso: e.target.value || null }); };
  $('#alPer', root).onchange = e => { location.hash = enlace({ per: Number(e.target.value) || null }); };
  $('#alOrden', root).onchange = e => { location.hash = enlace({ orden: e.target.value || null }); };
  const btn = root.querySelector('.lib-filtros-btn');
  btn.onclick = () => btn.setAttribute('aria-expanded', root.querySelector('.lib-panel').classList.toggle('abierto'));

  const redibujar = () => listaAsignaciones(root, { user, query });
  // Lo que el docente abre o cierra se recuerda mientras está en esta pantalla.
  const abiertos = {};

  const fila = (x, grupo) => {
    const { a, d, c, curso } = x;
    const [dia, sub, cls] = vence(x, grupo, ahora);
    const tipo = d.isUnit ? '' : d.act?.type || '';
    const otros = crs.filter(o => o.id !== a.courseId && o.grade && o.grade === curso?.grade);
    const itemId = a.unitId || a.activityId;
    const presentar = !d.isUnit ? (d.act ? `#/t/present/${a.activityId}` : '') : d.ids.length ? `#/t/present/1?unit=${a.unitId}` : '';
    const info = () => ({ titulo: d.title, curso: curso?.name || '', esUnidad: d.isUnit,
      conOrdenar: d.ids.some(id => acts.find(y => y.id === id)?.type === 'reorder'),
      revisarBase: !d.isUnit && d.act?.content?.alFinal ? 'final' : 'auto' });
    const row = el(`<li class="al-fila ${nuevas.has(a.id) ? 'nueva' : ''}" ${tipo ? `data-tipo="${tipo}"` : ''}>
      <span class="al-ico ${d.isUnit ? 'unidad' : ''}" aria-hidden="true">${d.icon}</span>
      <div class="al-t"><a href="#/t/results?a=${a.id}" title="${esc(d.title)}">${esc(d.title)}</a>
        <span>${esc(d.kind)} · ${esc(curso?.name || '')}${etiquetas(a).map(t => ` <em class="al-tag">${t}</em>`).join('')}</span></div>
      <div class="al-v ${cls}">${dia}${sub ? `<small>${sub}</small>` : ''}</div>
      <div class="al-ent"><b>${c.entregaron} de ${c.total}</b> entregaron<div class="progress"><i style="width:${c.total ? c.entregaron / c.total * 100 : 0}%"></i></div></div>
      <a class="btn ghost sm al-res" href="#/t/results?a=${a.id}">Resultados</a>
      <details class="more"><summary class="icon-btn" aria-label="Más acciones para ${esc(d.title)} en ${esc(curso?.name || '')}">⋮</summary>
        <div class="more-menu">
          <a href="#/t/results?a=${a.id}">Ver resultados</a>
          <button type="button" data-editar>Editar fecha y opciones</button>
          ${otros.length && itemId ? `<a href="${BASE}?${d.isUnit ? 'unit' : 'activity'}=${itemId}&otro=1">Asignar a otro curso</a>` : ''}
          ${presentar ? `<a href="${presentar}">Presentar en clase</a>` : ''}
          <button type="button" data-quitar class="danger-txt">Quitar…</button>
        </div></details></li>`);
    const cerrar = () => row.querySelector('details.more').removeAttribute('open');
    const editar = async () => { if (await editarDialog(a, info(), await conteo(a, d.ids))) redibujar(); };
    row.querySelector('[data-editar]').onclick = () => { cerrar(); editar(); };
    row.querySelector('[data-quitar]').onclick = async () => {
      cerrar();
      const r = await quitarDialog(info(), await conteo(a, d.ids));
      if (r === 'fecha') return editar();
      if (r !== 'quitar') return;
      await assignments.remove(a.id); toast('Asignación quitada'); redibujar();
    };
    return row;
  };

  const box = $('#list', root), cuenta = $('#alCuenta', root), viendo = $('#alViendo', root);
  const pintar = () => {
    const term = sinTildes($('#alq', root).value.trim());
    const lista = term ? todo.filter(x => sinTildes(`${x.d.title} ${x.curso?.name || ''}`).includes(term)) : filtrar();
    viendo.classList.toggle('buscando', !!term);
    cuenta.textContent = term ? `${lista.length} resultado${lista.length === 1 ? '' : 's'} en todas las asignaciones, sin filtros`
      : `${chips.length ? '· ' : ''}${lista.length} ${lista.length === 1 ? 'asignación' : 'asignaciones'}`;
    box.className = '';
    if (!lista.length) {
      box.className = 'card empty';
      box.innerHTML = term ? 'Ninguna asignación coincide con la búsqueda.'
        : todo.length ? `No hay asignaciones con estos filtros. <a href="${BASE}">Ver todas</a>.`
        : `Aún no has asignado nada. <a href="${BASE}?nueva=1">Haz la primera asignación</a>.`;
      return;
    }
    if (f.orden) {
      const ul = el('<ul class="al-lista"></ul>');
      ul.append(...lista.map(x => fila(x, grupoDe(x, ahora))));
      box.replaceChildren(ul);
      return;
    }
    const grupos = GRUPOS.map(([k, titulo, nota]) => ({ k, titulo, nota, items: lista.filter(x => grupoDe(x, ahora) === k) })).filter(g => g.items.length);
    // "Sin fecha" y "Cerradas" van plegadas, salvo que no haya nada más, se esté buscando o ahí esté lo recién asignado.
    const hayPrincipal = grupos.some(g => !g.nota);
    box.replaceChildren(...grupos.map(g => {
      g.items.sort((x, y) => g.k === 'sin' ? y.a.createdAt.localeCompare(x.a.createdAt) : g.k === 'pronto' || g.k === 'despues' ? x.due - y.due : y.due - x.due);
      const pie = () => { const ul = el('<ul class="al-lista"></ul>'); ul.append(...g.items.map(x => fila(x, g.k))); return ul; };
      if (!g.nota) {
        const s = el(`<section><h2 class="al-grupo ${g.k}">${g.titulo} · ${g.items.length}</h2></section>`);
        s.append(pie());
        return s;
      }
      const abierto = !!term || (abiertos[g.k] ?? (g.items.some(x => nuevas.has(x.a.id)) || (!hayPrincipal && grupos[0] === g) || !!f.estado));
      const d = el(`<details class="al-plegado" ${abierto ? 'open' : ''}><summary><b>${g.titulo} · ${g.items.length}</b><span>${g.nota === 'Mostrar' ? '' : g.nota}</span></summary></details>`);
      d.append(pie());
      d.addEventListener('toggle', () => { if (!$('#alq', root)?.value) abiertos[g.k] = d.open; });
      return d;
    }));
  };
  $('#alq', root).oninput = pintar;
  pintar();
  box.querySelector('.al-fila.nueva')?.scrollIntoView({ block: 'center' });
}
