// Docente: Nueva asignación. ¿A quién? (un menú "Grado" con todos los cursos; varios del mismo grado), ¿Qué?
// (tarjetas como las de la Biblioteca) y a la derecha cuándo y cómo. Se llega con lo que ya se sabe:
// ?course= (desde un curso), ?activity= / ?unit= (Biblioteca, Unidades, "Asignar a otro curso" con &otro=1) y
// ?course=&act= (refuerzo). No se asigna una de 5° a sexto. El reloj lo decide solo el docente.
import { activities, units, assignments, courses, periodos, PERIODOS } from '../storage.js';
import { esc, el, $, toast, icons } from '../ui.js';
import { templates, templateList } from '../templates/index.js';
import { gradeLabel, UNIT_MAX_TRIES, MODOS } from '../logic.js';
import { actThumb } from './teacher.js';
import { sinTildes } from './biblioteca.js';
import { porGrado, ordenarCursos } from './assign-lista.js';
import { fechaNueva, fechaHTML, conectarFecha, fechaISO, textoFecha, relojDe, relojHTML, conectarReloj, relojValor, relojError, textoReloj,
  intentosHTML, ordenarHTML, respuestasHTML, modoHTML } from './assign-form.js';

const TANDA = 6;
const lista = nombres => nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0] || '';

export async function nuevaAsignacion(root, { user, query }) {
  const acts = await activities.list(user.id);
  const uns = (await units.list(user.id)).filter(u => u.activityIds.length);
  const crs = ordenarCursos(await courses.list());
  const asgs = await assignments.listAll(user.id);
  const { periodo: actual } = await periodos.actual();

  const actQ = query.activity || query.act;
  const pre = query.unit ? uns.find(u => u.id === query.unit) : actQ ? acts.find(a => a.id === actQ) : null;
  const preCurso = crs.find(c => c.id === query.course);
  const sinGrado = pre && !pre.grade;
  const refuerzo = !!query.act;

  const S = {
    cursos: new Set(), kind: query.unit ? 'unit' : 'activity', picked: pre?.grade ? pre.id : null,
    per: pre?.grade ? pre.periodo || actual : actual, type: null, q: '', mas: TANDA,
    modo: 'practica', ...MODOS.practica, reloj: relojDe(null), fecha: fechaNueva(), revisar: null,
    masAbierto: false, repetir: refuerzo, aviso: null,
  };
  const tiene = (cursoId, id = S.picked) => asgs.some(a => a.courseId === cursoId && (a.unitId || a.activityId) === id);
  // Con qué curso se llega: el del enlace; si no, el único del grado (o, en "otro curso", el único que no la tiene).
  if (preCurso) {
    S.cursos.add(preCurso.id);
    if (S.picked && pre.grade !== preCurso.grade) S.picked = null;
  } else if (S.picked) {
    const delGrado = crs.filter(c => c.grade === pre.grade);
    const faltan = delGrado.filter(c => !tiene(c.id));
    if (query.otro && faltan.length === 1) S.cursos.add(faltan[0].id);
    else if (!query.otro && delGrado.length === 1) S.cursos.add(delGrado[0].id);
  } else if (crs.length === 1) S.cursos.add(crs[0].id);

  const pool = () => S.kind === 'unit' ? uns : acts;
  const elegido = () => S.picked ? pool().find(x => x.id === S.picked) : null;
  const marcados = () => crs.filter(c => S.cursos.has(c.id));
  const grado = () => marcados()[0]?.grade || elegido()?.grade || null;
  const repetidos = () => S.picked ? marcados().filter(c => tiene(c.id)) : [];
  const destinos = () => marcados().filter(c => S.repetir || !tiene(c.id));
  const tieneOrdenar = x => !!x && (S.kind === 'unit' ? x.activityIds.some(id => acts.find(a => a.id === id)?.type === 'reorder') : x.type === 'reorder');
  const revisarSel = () => S.revisar || (S.kind === 'activity' && elegido()?.content?.alFinal ? 'final' : 'auto');

  root.innerHTML = `<a href="#/t/assign" class="back-link">← Asignaciones</a>
    <div class="page-head"><h1>Nueva asignación</h1></div>
    ${sinGrado ? `<div class="feedback bad"><span>"${esc(pre.title)}" aún no tiene grado. Elígelo en ${query.unit ? '<a href="#/t/units">Unidades</a>' : '<a href="#/t/activities?grade=none">la Biblioteca</a>'} para poder asignarla.</span></div>` : ''}
    <div class="nv">
      <div class="nv-izq">
        <section class="nv-paso"><h2>¿A quién?</h2>
          <div id="anAviso" role="status"></div>
          <div class="nv-grado"><span id="anGradoT">Grado</span>
            <details class="more nv-cursos"><summary aria-labelledby="anGradoT anResumen"><b id="anResumen"></b></summary>
              <div class="nv-opciones">${porGrado(crs.filter(c => c.grade)).map(({ g, cursos }) => `<fieldset><legend>${gradeLabel(g)}</legend>
                ${cursos.map(c => `<label><input type="checkbox" value="${c.id}"> ${esc(c.name)}</label>`).join('')}</fieldset>`).join('')
                || '<p class="small muted">Aún no tienes cursos. <a href="#/t/home">Crea uno</a>.</p>'}</div></details></div>
        </section>
        <section class="nv-paso lib nv-que" id="anQue"></section>
      </div>
      <aside class="nv-res lib" id="anPanel" aria-label="Fecha y opciones"></aside>
    </div>
    <div class="nv-fijo" id="anFijo"></div>`;

  // ---------- ¿A quién? ----------
  const pintarQuien = () => {
    root.querySelectorAll('.nv-opciones input').forEach(i => { i.checked = S.cursos.has(i.value); i.closest('label').classList.toggle('on', i.checked); });
    $('#anResumen', root).textContent = marcados().map(c => c.name).join(', ') || 'Elige uno o varios cursos';
    const box = $('#anAviso', root);
    box.innerHTML = S.aviso ? `<div class="nv-cambio"><span>${esc(S.aviso.texto)}</span><button type="button" class="linklike">Deshacer</button></div>` : '';
    if (S.aviso) box.querySelector('button').onclick = () => { Object.assign(S, S.aviso.antes, { aviso: null }); pintar(); root.querySelector('.nv-cursos summary').focus(); };
  };
  root.querySelectorAll('.nv-opciones input').forEach(i => { i.onchange = () => {
    const c = crs.find(x => x.id === i.value);
    const antes = { cursos: new Set(S.cursos), kind: S.kind, picked: S.picked, per: S.per, type: S.type, q: S.q, revisar: S.revisar, repetir: S.repetir };
    S.aviso = null;
    if (i.checked) {
      const g = grado();
      if (g && c.grade !== g) {
        // Un curso de otro grado cambia la selección (la actividad es de un solo grado): se avisa y se puede deshacer.
        const fuera = [...marcados().map(x => x.name), ...(elegido() ? [`la ${S.kind === 'unit' ? 'unidad' : 'actividad'} de ${gradeLabel(g)} que habías elegido`] : [])];
        S.cursos = new Set(); S.picked = null; S.type = null; S.q = ''; S.revisar = null; S.mas = TANDA; S.per = actual;
        S.aviso = { texto: `Cambiaste a ${gradeLabel(c.grade)}. Se ${fuera.length > 1 ? 'quitaron' : 'quitó'} ${lista(fuera)}.`, antes };
      }
      S.cursos.add(c.id);
    } else S.cursos.delete(c.id);
    S.repetir = refuerzo;
    pintar();
  }; });

  // ---------- ¿Qué? ----------
  const pintarQue = () => {
    const g = grado(), box = $('#anQue', root), unidad = S.kind === 'unit';
    const delGrado = pool().filter(x => x.grade === g);
    const sin = pool().filter(x => !x.grade).length;
    const tipos = unidad ? [] : templateList.filter(t => delGrado.some(a => a.type === t.type));
    const buscar = unidad ? 'Buscar unidad…' : 'Buscar actividad…';
    box.innerHTML = `<h2>¿Qué?</h2>
      <div class="af-ops" role="group" aria-label="Qué asignar">${[['activity', 'Actividad'], ['unit', 'Unidad']].map(([k, t]) => `<button type="button" class="af-op" data-k="${k}" aria-pressed="${S.kind === k}">${t}</button>`).join('')}</div>
      ${!g ? '<p class="nv-vacio">Elige un curso y verás lo que hay para su grado.</p>'
      : !delGrado.length ? `<p class="nv-vacio">No tienes ${unidad ? 'unidades' : 'actividades'} de ${gradeLabel(g)}. Clasifícalas en <a href="${unidad ? '#/t/units' : '#/t/activities'}">${unidad ? 'Unidades' : 'la Biblioteca'}</a> eligiendo su grado.</p>`
      : `<div class="lib-barra">
          <label class="grade-search">${icons.search}<input id="anq" type="search" placeholder="${buscar}" aria-label="${buscar}" autocomplete="off" value="${esc(S.q)}"></label>
          <select id="anPer" aria-label="Periodo"><option value="">Todos los periodos</option>${PERIODOS.map(p => `<option value="${p}" ${S.per === p ? 'selected' : ''}>Periodo ${p}${p === actual ? ' · actual' : ''}</option>`).join('')}</select>
          ${unidad ? '' : `<select id="anTipo" aria-label="Tipo de actividad"><option value="">Todos los tipos</option>${tipos.map(t => `<option value="${t.type}" ${S.type === t.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select>`}
        </div>
        <div id="anCartas"></div>`}
      ${sin ? `<p class="af-nota">${sin} ${unidad ? 'unidad(es)' : 'actividad(es)'} sin grado no aparecen aquí: elige su grado en ${unidad ? 'Unidades' : 'la Biblioteca'}.</p>` : ''}`;
    box.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => {
      if (S.kind === b.dataset.k) return;
      S.kind = b.dataset.k; S.picked = null; S.q = ''; S.type = null; S.mas = TANDA; S.per = actual; S.revisar = null; S.aviso = null;
      pintar(); $(`[data-k="${S.kind}"]`, root).focus();
    }; });
    if (!$('#anCartas', root)) return;
    $('#anq', root).oninput = e => { S.q = e.target.value; S.mas = TANDA; pintarCartas(); };
    $('#anPer', root).onchange = e => { S.per = Number(e.target.value) || null; S.mas = TANDA; pintarCartas(); };
    if ($('#anTipo', root)) $('#anTipo', root).onchange = e => { S.type = e.target.value || null; S.mas = TANDA; pintarCartas(); };
    pintarCartas();
  };
  const carta = x => {
    const unidad = S.kind === 'unit';
    const b = el(`<button type="button" class="nv-carta" data-id="${x.id}" ${unidad ? '' : `data-tipo="${x.type}"`} aria-pressed="${x.id === S.picked}">
      ${unidad ? `<span class="nv-unidad">${icons.unit}<small>${x.activityIds.length} actividades</small></span>` : actThumb(x)}
      <span class="nv-nombre">${esc(x.title)}</span></button>`);
    b.onclick = () => {
      if (S.picked !== x.id) { S.picked = x.id; S.revisar = null; S.repetir = refuerzo; S.aviso = null; }
      // Solo se repinta lo que cambia: las tarjetas se quedan donde están.
      root.querySelectorAll('.nv-carta').forEach(c => c.setAttribute('aria-pressed', c.dataset.id === S.picked));
      pintarQuien(); pintarPanel();
    };
    return b;
  };
  const pintarCartas = () => {
    const box = $('#anCartas', root), term = sinTildes(S.q.trim());
    const delGrado = pool().filter(x => x.grade === grado());
    // El buscador mira todo lo del grado, sin periodo ni tipo.
    const ver = term ? delGrado.filter(x => sinTildes(x.title).includes(term))
      : delGrado.filter(x => (!S.per || (x.periodo || actual) === S.per) && (!S.type || x.type === S.type));
    const sel = ver.find(x => x.id === S.picked) || (!term && delGrado.find(x => x.id === S.picked));
    // Lo elegido siempre se ve: si no cae en la primera tanda, pasa al principio.
    const orden = sel && !ver.slice(0, S.mas).includes(sel) ? [sel, ...ver.filter(x => x !== sel)] : ver;
    if (!orden.length) {
      box.innerHTML = term ? '<p class="nv-vacio">Nada coincide con la búsqueda.</p>'
        : '<p class="nv-vacio">No hay con estos filtros. <button type="button" class="linklike" id="anTodo">Ver todo</button></p>';
      if ($('#anTodo', root)) $('#anTodo', root).onclick = () => { S.per = null; S.type = null; pintarQue(); };
      return;
    }
    const grid = el('<div class="nv-cartas"></div>');
    grid.append(...orden.slice(0, S.mas).map(carta));
    box.replaceChildren(grid);
    if (orden.length > S.mas) {
      const mas = el(`<button type="button" class="linklike nv-mas">Ver más (${orden.length - S.mas})</button>`);
      mas.onclick = () => { const i = S.mas; S.mas += TANDA * 2; pintarCartas(); $('#anCartas', root).querySelectorAll('.nv-carta')[i]?.focus(); };
      box.append(mas);
    }
  };

  // ---------- Cuándo, cómo y asignar ----------
  const resumen = () => {
    const unidad = S.kind === 'unit', base = MODOS[S.modo];
    const intentos = unidad ? `${UNIT_MAX_TRIES} intentos por actividad` : S.maxTries ? `${S.maxTries} intento${S.maxTries === 1 ? '' : 's'}` : 'intentos sin límite';
    const cambiado = (!unidad && S.maxTries !== base.maxTries) || S.showAnswers !== base.showAnswers || S.reloj.mode !== 'none';
    const partes = [intentos, textoReloj(S.reloj), S.showAnswers ? 'ven las respuestas' : 'sin ver respuestas', S.forceSerious ? 'modo serio' : ''].filter(Boolean);
    // Lo normal de práctica se lee como una frase: "… y ven las respuestas".
    const texto = partes.join(!cambiado && !S.forceSerious ? ' y ' : ', ') + '.';
    return cambiado ? `<b>${S.modo === 'evaluacion' ? 'Evaluación' : 'Práctica'} con cambios:</b> ${texto}` : texto.replace(/^./, l => l.toUpperCase());
  };
  const textoBoton = () => {
    if (!marcados().length) return 'Elige un curso';
    if (!elegido()) return 'Elige qué asignar';
    const d = destinos();
    return !d.length ? 'Nada nuevo por asignar' : d.length === 1 ? `Asignar a ${d[0].name}` : `Asignar a ${d.length} cursos`;
  };
  const listo = () => !!elegido() && destinos().length > 0;

  const pintarFijo = () => {
    const x = elegido(), rep = repetidos();
    const nota = rep.length ? ` · ${lista(rep.map(c => c.name))} ya la tiene${rep.length > 1 ? 'n' : ''}` : '';
    $('#anFijo', root).innerHTML = `<div><b>${x ? esc(x.title) : 'Sin elegir'}</b>${esc(marcados().map(c => c.name).join(', ') || 'Sin curso')} · ${textoFecha(S.fecha)}${esc(nota)}</div>
      <button type="button" class="btn" ${listo() ? '' : 'disabled'}>${listo() ? 'Asignar' : textoBoton()}</button>`;
    $('#anFijo button', root).onclick = asignar;
  };
  const pintarPanel = () => {
    const box = $('#anPanel', root), x = elegido(), unidad = S.kind === 'unit', rep = repetidos();
    const foco = box.contains(document.activeElement) ? document.activeElement.dataset.f : null;
    const quienes = lista(marcados().map(c => c.name)) || 'Sin curso todavía';
    const clase = x && (unidad ? `Unidad · ${x.activityIds.length} actividades` : templates[x.type].label);
    box.innerHTML = `${x ? `<div class="nv-elegida" ${unidad ? '' : `data-tipo="${x.type}"`}><span class="al-ico ${unidad ? 'unidad' : ''}" aria-hidden="true">${unidad ? icons.unit : templates[x.type].icon}</span>
        <div><b>${esc(x.title)}</b><span>${clase} · ${esc(quienes)}</span></div></div>` : '<p class="nv-sin">Elige una actividad o unidad</p>'}
      <p class="af-q">¿Para cuándo?</p><div id="anFecha">${fechaHTML(S.fecha)}</div>
      <p class="af-q">¿Cómo la hacen?</p>${modoHTML(S.modo === 'evaluacion')}
      <p class="af-nota" id="anResumenModo">${resumen()}</p>
      <details class="nv-masop" ${S.masAbierto ? 'open' : ''}><summary data-f="mas">Más opciones<small>${unidad ? 'Reloj y respuestas' : 'Reloj, intentos y respuestas'}${tieneOrdenar(x) ? ' · Ordenar palabras' : ''}</small></summary>
        ${relojHTML(S.reloj)}${intentosHTML(S.maxTries, { unidad })}${respuestasHTML(S.showAnswers)}${tieneOrdenar(x) ? ordenarHTML(revisarSel(), unidad) : ''}</details>
      ${rep.length ? `<fieldset class="nv-repetida"><legend>${esc(lista(rep.map(c => c.name)))} ya la tiene${rep.length > 1 ? 'n' : ''}.</legend>
        <label><input type="radio" name="anRep" value="" data-f="rep-no" ${S.repetir ? '' : 'checked'}> Omitir ${esc(lista(rep.map(c => c.name)))}</label>
        <label><input type="radio" name="anRep" value="1" data-f="rep-si" ${S.repetir ? 'checked' : ''}> Asignar${rep.length > 1 ? 'les' : 'le'} otra vez</label></fieldset>` : ''}
      <button type="button" class="btn nv-ok" data-f="ok" ${listo() ? '' : 'disabled'}>${icons.send} ${esc(textoBoton())}</button>`;
    const alEscribir = () => { $('#anResumenModo', root).innerHTML = resumen(); pintarFijo(); };
    conectarFecha($('#anFecha', root), S.fecha, () => pintarPanel(), alEscribir);
    box.querySelectorAll('[data-modo-asg]').forEach(b => { b.onclick = () => { S.modo = b.dataset.modoAsg; Object.assign(S, MODOS[S.modo]); pintarPanel(); }; });
    const det = box.querySelector('.nv-masop');
    det.addEventListener('toggle', () => { S.masAbierto = det.open; });
    conectarReloj(det, S.reloj, () => pintarPanel(), alEscribir);
    const sel = det.querySelector('[data-f="intentos"]');
    if (sel) sel.onchange = () => { S.maxTries = Number(sel.value) || null; pintarPanel(); };
    det.querySelector('[data-f="respuestas"]').onchange = e => { S.showAnswers = e.target.checked; pintarPanel(); };
    const rv = det.querySelector('[data-f="revisar"]');
    if (rv) rv.onchange = () => { S.revisar = rv.value; };
    box.querySelectorAll('[name="anRep"]').forEach(r => { r.onchange = () => { S.repetir = !!r.value; pintarPanel(); }; });
    box.querySelector('.nv-ok').onclick = asignar;
    if (foco) box.querySelector(`[data-f="${foco}"]`)?.focus({ preventScroll: true });
    pintarFijo();
  };

  let enviando = false;
  async function asignar() {
    if (enviando || !listo()) return;
    const x = elegido(), unidad = S.kind === 'unit';
    const fecha = fechaISO(S.fecha);
    const error = fecha.error || (fecha.iso && new Date(fecha.iso) <= new Date() ? 'La fecha límite ya pasó. Elige una fecha futura.' : '');
    if (error) { toast(error, 'err'); $('#anFecha', root).scrollIntoView({ block: 'center' }); $('#anFecha input, #anFecha [aria-pressed="true"]', root)?.focus({ preventScroll: true }); return; }
    const mal = relojError(S.reloj);
    if (mal) { toast(mal, 'err'); S.masAbierto = true; pintarPanel(); $('#anPanel [data-f="min"]', root)?.focus(); return; }
    enviando = true;
    const hechas = [], cursos = destinos();
    try {
      for (const c of cursos) hechas.push(await assignments.create({ [unidad ? 'unitId' : 'activityId']: x.id, courseId: c.id, dueAt: fecha.iso, timer: relojValor(S.reloj),
        forceSerious: S.forceSerious, ownerId: user.id, maxTries: unidad ? null : S.maxTries, showAnswers: S.showAnswers,
        revisar: tieneOrdenar(x) ? revisarSel() : null }));
    } catch (err) { enviando = false; toast(err.message, 'err'); return; }
    toast(`${unidad ? 'Unidad asignada' : 'Actividad asignada'} a ${lista(cursos.map(c => c.name))}`);
    location.hash = `#/t/assign?nuevo=${hechas.map(a => a.id).join(',')}`;
  }

  const pintar = () => { pintarQuien(); pintarQue(); pintarPanel(); };
  pintar();
}
