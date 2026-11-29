// Biblioteca del docente (2026-11-29): panel lateral con Actividades | Unidades y los filtros de grado, periodo y tipo
// (se combinan), la fila "Viendo" y el diálogo "Reutilizar". Lo usan activitiesList (teacher.js) y unitsList (units.js).
import { activities, units, PERIODOS } from '../storage.js';
import { gradeLabel } from '../logic.js';
import { esc, el, icons } from '../ui.js';
import { templateList } from '../templates/index.js';

// Para buscar sin importar mayúsculas ni tildes.
export const sinTildes = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Filtros que vienen en la dirección: per (1-4 o all; sin él, el periodo actual), grade (número o none) y type.
export function leerFiltros(query, actual, items, conTipo) {
  const per = query.per === 'all' ? null : PERIODOS.includes(Number(query.per)) ? Number(query.per) : actual;
  const grado = query.grade === 'none' ? (items.some(x => !x.grade) ? 'none' : null) : Number(query.grade) || null;
  const type = conTipo && templateList.some(t => t.type === query.type) ? query.type : null;
  return { per, grado, type, sort: query.sort === 'name' ? 'name' : 'recent', actual };
}
export const periodoDe = (x, f) => x.periodo || f.actual;
const deGrado = (x, g) => !g || (g === 'none' ? !x.grade : x.grade === g);
const dePeriodo = (x, f) => !f.per || periodoDe(x, f) === f.per;
export const filtrar = (items, f) => items.filter(x => deGrado(x, f.grado) && dePeriodo(x, f) && (!f.type || x.type === f.type));

// Los mismos filtros como objeto de consulta (para repintar) y como dirección.
export function consulta(f) {
  return { ...(f.per !== f.actual ? { per: f.per ?? 'all' } : {}), ...(f.grado ? { grade: f.grado } : {}),
    ...(f.type ? { type: f.type } : {}), ...(f.sort === 'name' ? { sort: 'name' } : {}) };
}
export function enlace(base, f, cambios = {}) {
  const q = new URLSearchParams(consulta({ ...f, ...cambios })).toString();
  return base + (q ? '?' + q : '');
}

// Estructura: título, panel de filtros y, a la derecha, buscador + "Viendo" + la lista (#list).
// items = lo que se está viendo (actividades o unidades); el botón para crear es el "+ Crear" del encabezado.
export async function armarBiblioteca(root, { user, seccion, items, f, grades, buscar, extra = '' }) {
  const esActividades = seccion === 'activities';
  const base = esActividades ? '#/t/activities' : '#/t/units';
  const totales = { activities: (await activities.list(user.id)).length, units: (await units.list(user.id)).length };
  const nodo = ({ href, texto, n, on, antes = '', cls = '', tipo = '' }) => `<a class="lib-nodo ${cls} ${on ? 'on' : ''}" href="${href}"
    ${on ? 'aria-current="true"' : ''} ${tipo ? `data-tipo="${tipo}"` : ''}>${antes}<span>${texto}</span><span class="n">${n}</span></a>`;
  // Cada conteo respeta los filtros de arriba: el periodo cuenta dentro del grado; el tipo, dentro de grado y periodo.
  const enGrado = items.filter(x => deGrado(x, f.grado));
  const enPeriodo = enGrado.filter(x => dePeriodo(x, f));
  const sinGrado = items.filter(x => !x.grade).length;
  const tipos = esActividades ? templateList.map(t => ({ t, n: enPeriodo.filter(a => a.type === t.type).length }))
    .filter(o => o.n || o.t.type === f.type).sort((a, b) => b.n - a.n) : [];
  // En "Unidades" el tipo no existe: al cambiar de sección se conservan grado y periodo.
  const otra = { ...f, type: null, sort: 'recent' };

  const panel = `<aside class="lib-panel">
    <nav class="lib-secciones" aria-label="Biblioteca">
      ${nodo({ href: enlace('#/t/activities', otra), texto: 'Actividades', n: totales.activities, on: esActividades, antes: icons.folder, cls: 'seccion' })}
      ${nodo({ href: enlace('#/t/units', otra), texto: 'Unidades', n: totales.units, on: !esActividades, antes: icons.unit, cls: 'seccion' })}
    </nav>
    <button type="button" class="lib-filtros-btn btn ghost sm" aria-expanded="false" aria-controls="libFiltros">Filtros</button>
    <div class="lib-filtros" id="libFiltros">
      <label class="lib-grado">Grado<select id="libGrado">
        <option value="">Todos los grados</option>
        ${grades.map(g => `<option value="${g}" ${g === f.grado ? 'selected' : ''}>${gradeLabel(g)} (${items.filter(x => x.grade === g).length})</option>`).join('')}
        ${sinGrado ? `<option value="none" ${f.grado === 'none' ? 'selected' : ''}>Sin grado (${sinGrado})</option>` : ''}</select></label>
      ${sinGrado && f.grado !== 'none' ? `<a class="grade-warn" href="${enlace(base, f, { grado: 'none', per: null, type: null })}" title="Sin grado no se pueden asignar">⚠ ${sinGrado} sin grado</a>` : ''}
      <h2>Periodo</h2>
      <nav aria-label="Periodo">
        ${nodo({ href: enlace(base, f, { per: null }), texto: 'Todos los periodos', n: enGrado.length, on: !f.per })}
        ${PERIODOS.map(p => nodo({ href: enlace(base, f, { per: p }), texto: `Periodo ${p}${p === f.actual ? ' · actual' : ''}`,
          n: enGrado.filter(x => periodoDe(x, f) === p).length, on: f.per === p })).join('')}
      </nav>
      ${esActividades ? `<h2>Tipo de actividad</h2>
      <nav aria-label="Tipo de actividad">
        ${nodo({ href: enlace(base, f, { type: null }), texto: 'Todos los tipos', n: enPeriodo.length, on: !f.type })}
        ${tipos.map(({ t, n }) => nodo({ href: enlace(base, f, { type: t.type }), texto: t.plural, n, on: f.type === t.type, antes: '<i class="lib-punto" aria-hidden="true"></i>', tipo: t.type })).join('')}
      </nav>` : ''}
    </div>
  </aside>`;

  const chips = [
    f.per && { texto: `Periodo ${f.per}`, cambios: { per: null } },
    f.grado && { texto: f.grado === 'none' ? 'Sin grado' : gradeLabel(f.grado), cambios: { grado: null } },
    f.type && { texto: templateList.find(t => t.type === f.type).plural, cambios: { type: null } },
  ].filter(Boolean);

  root.innerHTML = `<div class="page-head"><div><h1>Biblioteca</h1></div></div>
    <div class="lib">${panel}
      <section class="lib-main">
        <div class="lib-barra">
          <label class="grade-search">${icons.search}<input id="libq" type="search" placeholder="${buscar}" aria-label="${buscar}" autocomplete="off"></label>
          ${extra}
        </div>
        <div class="lib-viendo" id="libViendo">${chips.length ? `<span>Viendo:</span>
          ${chips.map(c => `<a class="lib-chip" href="${enlace(base, f, c.cambios)}" aria-label="Quitar el filtro ${c.texto}">${esc(c.texto)} <b aria-hidden="true">✕</b></a>`).join('')}
          <a class="lib-quitar" href="${enlace(base, f, { per: null, grado: null, type: null })}">Quitar todo</a>` : ''}
          <span class="lib-cuenta" id="libCuenta" role="status"></span></div>
        <div id="list"></div>
      </section>
    </div>`;

  root.querySelector('#libGrado').onchange = e => {
    location.hash = enlace(base, f, { grado: e.target.value === 'none' ? 'none' : Number(e.target.value) || null });
  };
  // En celular los filtros se abren con el botón.
  const btn = root.querySelector('.lib-filtros-btn');
  if (chips.length) btn.textContent = `Filtros (${chips.length})`;
  btn.onclick = () => btn.setAttribute('aria-expanded', root.querySelector('.lib-panel').classList.toggle('abierto'));
}

// El buscador mira toda la sección (sin los filtros) y lo avisa; al borrar vuelven los filtros.
export function conectarBuscador(root, { todo, filtrados, nombre, pintar }) {
  const viendo = root.querySelector('#libViendo'), cuenta = root.querySelector('#libCuenta');
  const draw = () => {
    const term = sinTildes(root.querySelector('#libq').value.trim());
    const lista = term ? todo.filter(x => sinTildes(x.title).includes(term)) : filtrados;
    viendo.classList.toggle('buscando', !!term);
    cuenta.textContent = term ? `${lista.length} resultado${lista.length === 1 ? '' : 's'} en ${nombre.todas}, sin filtros`
      : `${viendo.querySelector('.lib-chip') ? '· ' : ''}${lista.length} ${lista.length === 1 ? nombre.una : nombre.varias}`;
    return pintar(lista, term);
  };
  root.querySelector('#libq').oninput = draw;
  return draw;
}

// "Reutilizar": elegir grado y periodo de destino. Devuelve { grade, periodo, luego: 'edit' | 'assign' } o undefined.
export function reutilizarDialog(a, grades, actual) {
  return new Promise(resolve => {
    let grade = a.grade || grades[0] || null, periodo = actual;
    const ops = (name, list, sel, label) => `<div class="rz-ops" role="group" aria-label="${name}">${list.map(v =>
      `<button type="button" data-${name}="${v}" aria-pressed="${v === sel}">${label(v)}</button>`).join('')}</div>`;
    const d = el(`<dialog class="rz-dlg" aria-label="Reutilizar actividad">
      <h2>Reutilizar actividad</h2>
      <p class="small muted">${esc(a.title)} · ahora en ${a.grade ? gradeLabel(a.grade) : 'sin grado'}, Periodo ${a.periodo || actual}</p>
      <p class="rz-q">¿Para qué grado?</p>${ops('grado', grades, grade, gradeLabel)}
      <p class="rz-q">¿Para qué periodo?</p>${ops('periodo', PERIODOS, periodo, p => `P${p}`)}
      <p class="small muted" id="rzNota" aria-live="polite"></p>
      <div class="row end"><button class="btn ghost" type="button" value="cancel">Cancelar</button>
        <button class="btn ghost" type="button" value="edit">Copiar y editar</button>
        <button class="btn" type="button" value="assign">Copiar y asignar</button></div></dialog>`);
    const nota = () => { d.querySelector('#rzNota').textContent = `Se crea una copia en ${gradeLabel(grade)}, Periodo ${periodo}. La original y sus resultados no cambian.`; };
    document.body.append(d);
    nota();
    let out;
    d.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.value) { out = b.value === 'cancel' ? undefined : { grade, periodo, luego: b.value }; d.close(); return; }
      if (b.dataset.grado) grade = Number(b.dataset.grado); else periodo = Number(b.dataset.periodo);
      b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      nota();
    });
    d.addEventListener('close', () => { d.remove(); resolve(out); }, { once: true });
    d.showModal();
    d.querySelector('.rz-ops button[aria-pressed="true"]')?.focus();
  });
}
