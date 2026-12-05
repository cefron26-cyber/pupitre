// Docente: entrada de Asignaciones y la vista Resultados.
import { activities, assignments, attempts, courses } from '../storage.js';
import { esc, el, $, toast, fmtDate, fmtAgo, fmtDuration } from '../ui.js';
import { templates } from '../templates/index.js';
import { statusLabel, UNIT_MAX_TRIES, bestAttempt, points, FASES, faseDe } from '../logic.js';
// Íconos de datos con significado fijo en toda la plataforma (como Cambridge One): completado, promedio, meta, fecha.
export const DATO = {
  hecho: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#1b6e3a"/><path d="M7 12.5l3.2 3.2L17 9" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  promedio: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" fill="#1f3a68"/><text x="12" y="16" text-anchor="middle" font-size="9" font-weight="700" fill="#fff" font-family="Lexend,sans-serif">AVG</text></svg>',
  meta: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#fff0eb" stroke="#ff6b4a" stroke-width="2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#ff6b4a" stroke-width="2"/><circle cx="12" cy="12" r="1.8" fill="#ff6b4a"/></svg>',
  fecha: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="#5a6478" stroke-width="2"/><path d="M12 7v5l3.5 2" stroke="#5a6478" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
};
import { describe, courseProgress, missedQuestions } from './teacher.js';
import { listaAsignaciones } from './assign-lista.js';
import { nuevaAsignacion } from './assign-nueva.js';
import { nubeActiva, descargarNotas } from '../nube.js';

// ---------- Notas de la nube (js/nube.js) ----------
// Botón "Notas de la nube": pide el correo y la contraseña del docente en Supabase y descarga todas las notas en JSON.
const botonNube = () => nubeActiva() ? '<button class="btn ghost sm" type="button" id="nube">Notas de la nube (JSON)</button>' : '';
function conectarNube(root) {
  const b = $('#nube', root); if (!b) return;
  b.onclick = () => {
    const d = el(`<dialog class="ia-dialog"><form method="dialog" novalidate>
      <h2 class="ia-h">Notas de la nube</h2>
      <p>Entra con tu cuenta de docente de Supabase para descargar las notas de todos tus estudiantes, con su última conexión, XP y código de progreso.</p>
      <div class="field"><label for="nbCorreo">Correo</label><input id="nbCorreo" type="email" autocomplete="username" required></div>
      <div class="field"><label for="nbClave">Contraseña</label><input id="nbClave" type="password" autocomplete="current-password" required></div>
      <p class="errors" role="alert" id="nbErr" style="list-style:none;padding:0"></p>
      <div class="row" style="justify-content:flex-end;gap:8px"><button class="btn ghost" value="no" formnovalidate>Cancelar</button><button class="btn" id="nbOk" value="ok">Descargar</button></div>
    </form></dialog>`);
    document.body.append(d);
    d.addEventListener('close', () => d.remove());
    $('#nbOk', d).onclick = async e => {
      e.preventDefault();
      const ok = $('#nbOk', d), err = $('#nbErr', d);
      ok.disabled = true; ok.textContent = 'Descargando…'; err.textContent = '';
      try {
        const datos = await descargarNotas($('#nbCorreo', d).value.trim(), $('#nbClave', d).value);
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' }));
        link.download = `pupitre-notas-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        d.close(); toast(`${datos.notas.length} notas y ${datos.progreso.length} estudiantes descargados`);
      } catch (x) { err.textContent = x.message || 'No se pudo descargar.'; ok.disabled = false; ok.textContent = 'Descargar'; }
    };
    d.showModal();
  };
}

// ---------- Asignar ----------
// La lista (assign-lista.js) o, si el enlace trae algo que asignar, "Nueva asignación" (assign-nueva.js).
export function assign(root, ctx) {
  const q = ctx.query;
  return ['nueva', 'course', 'activity', 'act', 'unit'].some(k => q[k]) ? nuevaAsignacion(root, ctx) : listaAsignaciones(root, ctx);
}

// ---------- Resultados ----------
export async function results(root, { user, query }) {
  const asgs = await assignments.listAll(user.id);
  const crs = await courses.list();
  if (!asgs.length) {
    root.innerHTML = `<div class="page-head"><h1>Resultados</h1>${botonNube()}</div><div class="card empty">Aún no hay asignaciones. <a href="#/t/assign?nueva=1">Asignar una actividad o unidad</a></div>`;
    conectarNube(root);
    return;
  }
  const opts = [];
  for (const a of asgs) opts.push({ a, d: await describe(a), course: crs.find(c => c.id === a.courseId) });
  const sel = opts.find(o => o.a.id === query.a) || opts[0];
  const { a, d } = sel;
  const acts = [];
  for (const id of d.ids) { const x = await activities.get(id); if (x) acts.push(x); }
  const rows = (await courseProgress(a, acts.map(x => x.id))).sort((x, y) => x.s.name.localeCompare(y.s.name));
  const tries = await attempts.listFor(a.id);
  const hiddenOf = sid => tries.filter(t => t.userId === sid).reduce((s, t) => s + (t.hiddenCount || 0), 0);
  // Análisis por pregunta: el mejor intento de cada estudiante en cada actividad.
  const bests = rows.flatMap(({ s }) => acts.map(x => bestAttempt(tries.filter(t => t.userId === s.id && t.activityId === x.id)))).filter(Boolean);
  const qa = missedQuestions(bests, 1);
  const actName = Object.fromEntries(acts.map(x => [x.id, x.title]));
  const finished = rows.filter(r => r.p.status === 'done');
  // Nota sobre 10: actividad suelta = mejor intento; unidad = promedio de puntajes 0-100 / 10.
  const noteOf = p => p.ratio === null ? null : d.isUnit ? p.unitPoints / 10 : p.ratio * 10;
  const avg = finished.length ? finished.reduce((s, r) => s + noteOf(r.p), 0) / finished.length : null;
  const late = rows.filter(r => r.p.lateDone).length;
  const short = t => t.length > 16 ? t.slice(0, 15) + '…' : t;
  // Meta de nota (como el "Target Score" de Cambridge One): colorea el mapa de calor. Preferencia de este navegador.
  let meta = 6; try { meta = Number(localStorage.getItem('plat.meta')) || 6; } catch {}
  const heat = n => n === null || n === undefined ? 'h-none' : n >= meta + 2 ? 'h-top' : n >= meta ? 'h-ok' : n >= meta - 2 ? 'h-low' : 'h-bad';
  const bajo = finished.filter(r => noteOf(r.p) < meta).length;

  root.innerHTML = `<div class="page-head"><div><h1>Resultados</h1></div>
      <details class="info-tip dark"><summary aria-label="Cómo se calcula la nota">i</summary><p>Nota sobre 10 con el mejor intento${d.isUnit ? `. En la unidad cada actividad vale de 0 a 100 (${UNIT_MAX_TRIES} intentos) y la nota es el promedio` : ''}. El tiempo es informativo. Los colores comparan con tu meta.</p></details>
      <button class="btn ghost sm" type="button" id="csv">Exportar CSV</button>${botonNube()}</div>
    <div class="card">
      <div class="field" style="max-width:620px"><label for="sel">Asignación</label>
        <select id="sel">${opts.map(o => `<option value="${o.a.id}" ${o === sel ? 'selected' : ''}>${o.d.isUnit ? 'Unidad: ' : ''}${esc(o.d.title)} · ${esc(o.course?.name)}${o.a.dueAt ? ' · ' + fmtDate(o.a.dueAt, false) : ''}</option>`).join('')}</select></div>
      <div class="stats" style="margin-bottom:8px">
        <div class="stat flat dato"><span class="dato-ico">${DATO.hecho}</span><div><div class="n">${finished.length}/${rows.length}</div><div class="l">${d.isUnit ? 'Completaron' : 'Terminaron'}</div></div></div>
        <div class="stat flat dato"><span class="dato-ico">${DATO.promedio}</span><div><div class="n">${avg === null ? '—' : avg.toFixed(1)}</div><div class="l">Promedio</div></div></div>
        <div class="stat flat dato"><span class="dato-ico">${DATO.meta}</span><div><div class="n ${bajo ? 'bad-txt' : ''}">${bajo}</div><div class="l">Bajo la meta de <select id="meta" aria-label="Meta de nota">${[5, 6, 7, 8].map(m => `<option ${m === meta ? 'selected' : ''}>${m}</option>`).join('')}</select></div></div></div>
        <div class="stat flat dato"><span class="dato-ico">${DATO.fecha}</span><div><div class="n" style="font-size:16px;padding-top:4px">${a.dueAt ? fmtDate(a.dueAt, false) : 'Sin fecha'}</div><div class="l">Entrega${late ? ` · ${late} tarde` : ''}</div></div></div>
      </div>
      <div class="tabs" role="tablist" aria-label="Ver resultados por">
        <button type="button" role="tab" aria-selected="true" data-tab="st">Por estudiante</button>
        <button type="button" role="tab" aria-selected="false" data-tab="qa">Por pregunta</button>
        ${d.isUnit ? '<button type="button" role="tab" aria-selected="false" data-tab="hab">Por habilidad</button>' : ''}</div>
      <div data-panel="st">
      <div class="table-wrap heat"><table>
        <thead><tr><th>Estudiante</th><th>Estado</th><th>${d.isUnit ? 'Nota unidad' : 'Nota'}</th>${d.isUnit ? '<th>Puntaje</th>' : ''}
          ${d.isUnit ? `<th>Progreso</th>${acts.map((x, i) => `<th class="num" title="${esc(x.title)}">${i + 1}</th>`).join('')}` : '<th>Aciertos</th><th>Intentos</th>'}
          <th>Tiempo</th><th>Última conexión</th></tr></thead>
        <tbody>${rows.map(({ s, p }, ri) => {
          const one = p.items[0];
          const hid = hiddenOf(s.id);
          return `<tr class="clickable" data-row="${ri}">
          <td class="name"><button type="button" class="linklike" aria-expanded="false" data-open="${ri}">${esc(s.name)}</button>${hid ? ` <span class="badge hid" title="Veces que salió de la pestaña durante la actividad">salió ${hid}×</span>` : ''}</td>
          <td><span class="badge ${statusLabel(p).cls}">${statusLabel(p).label}</span></td>
          <td class="nota ${heat(p.ratio === null ? null : noteOf(p))}"><b>${p.ratio === null ? '—' : noteOf(p).toFixed(1)}</b></td>${d.isUnit ? `<td>${p.unitPoints === null ? '—' : p.unitPoints + '/100'}</td>` : ''}
          ${d.isUnit
            ? `<td>${p.done}/${p.total}</td>${p.items.map((i, k) => `<td class="cell ${heat(i.best ? i.points / 10 : null)}" title="${esc(acts[k].title)} · ${i.tries} intento${i.tries === 1 ? '' : 's'}">${i.best ? i.points : i.status === 'doing' ? '…' : '—'}</td>`).join('')}`
            : `<td>${one?.best ? `${one.best.score}/${one.best.maxScore}` : '—'}</td><td>${one?.tries || 0}</td>`}
          <td>${p.time ? fmtDuration(p.time) : '—'}</td>
          <td title="${s.lastSeenAt ? fmtDate(s.lastSeenAt) : ''}">${fmtAgo(s.lastSeenAt)}</td></tr>`;
        }).join('')}
        </tbody></table></div>
      ${rows.length ? '' : '<p class="muted">Este curso aún no tiene estudiantes.</p>'}
      </div>
      <div data-panel="qa" hidden>
        ${qa.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Pregunta</th>${d.isUnit ? '<th>Actividad</th>' : ''}<th>Acertaron</th><th>Respuesta correcta</th><th>Error más común</th><th></th></tr></thead>
          <tbody>${qa.map(m => `<tr><td style="white-space:normal;min-width:220px">${esc(m.q)}</td>${d.isUnit ? `<td>${esc(short(actName[m.actId] || ''))}</td>` : ''}
            <td><div class="row" style="gap:8px;flex-wrap:nowrap"><div class="qa-bar grow"><i style="width:${Math.round((1 - m.rate) * 100)}%"></i></div><span class="small">${m.total - m.wrong}/${m.total}</span></div></td>
            <td>${esc(String(m.expected ?? ''))}</td><td>${m.topWrong ? esc(m.topWrong) : '—'}</td>
            <td>${m.rate >= .4 ? `<a class="btn ghost sm" href="#/t/assign?course=${a.courseId}&act=${m.actId}">Asignar refuerzo</a>` : ''}</td></tr>`).join('')}</tbody></table></div>
          <p class="small muted" style="margin:10px 0 0">Ordenadas de la más fallada a la menos (mejor intento de cada estudiante). Las más falladas son buenas para repasar con "Presentar".</p>`
          : '<p class="muted">Aún no hay respuestas para analizar.</p>'}
      </div>
      ${d.isUnit ? (() => {
        const fases = FASES.filter(f => acts.some(x => faseDe(d.unit, x) === f));
        const prom = (p, f) => { const v = p.items.filter((it, k) => faseDe(d.unit, acts[k]) === f && it.best).map(it => it.points / 10); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
        return `<div data-panel="hab" hidden><div class="table-wrap heat"><table><thead><tr><th>Estudiante</th>${fases.map(f => `<th class="num">${esc(f)}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(({ s, p }) => `<tr><td class="name">${esc(s.name)}</td>${fases.map(f => { const v = prom(p, f); return `<td class="cell ${heat(v)}">${v === null ? '—' : v.toFixed(1)}</td>`; }).join('')}</tr>`).join('')}
          <tr class="hab-total"><td class="name"><b>Curso</b></td>${fases.map(f => { const v = rows.map(r => prom(r.p, f)).filter(x => x !== null); const m = v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; return `<td class="cell ${heat(m)}"><b>${m === null ? '—' : m.toFixed(1)}</b></td>`; }).join('')}</tr></tbody></table></div>
          <p class="small muted" style="margin:10px 0 0">Promedio sobre 10 en cada sección de la unidad (mejor intento).</p></div>`;
      })() : ''}
      ${d.isUnit ? `<ol class="heat-legend">${acts.map(x => `<li>${esc(x.title)} <span class="muted">(${templates[x.type].label})</span></li>`).join('')}</ol>` : ''}
    </div>`;

  $('#sel', root).onchange = e => { location.hash = `#/t/results?a=${e.target.value}`; };
  $('#meta', root).onchange = e => { try { localStorage.setItem('plat.meta', e.target.value); } catch {} results(root, { user, query: { a: a.id } }); };
  root.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => {
    root.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === b));
    root.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== b.dataset.tab; });
  }; });
  // Detalle de un estudiante: intentos, salidas de pestaña y respuestas falladas del mejor intento.
  const cols = root.querySelector('[data-panel="st"] thead tr').children.length;
  root.querySelectorAll('[data-panel="st"] tr.clickable').forEach(tr => {
    tr.onclick = () => {
      const btn = tr.querySelector('[data-open]');
      const nxt = tr.nextElementSibling;
      if (nxt?.classList.contains('detail')) { nxt.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
      const { s, p } = rows[+tr.dataset.row];
      const parts = acts.map((x, i) => {
        const it = p.items[i];
        const mine = tries.filter(t => t.userId === s.id && t.activityId === x.id);
        const hid = mine.reduce((n, t) => n + (t.hiddenCount || 0), 0);
        const wrong = (it.best?.answers || []).filter(q => q && q.correct === false);
        return `<div style="margin:6px 0 10px"><b>${d.isUnit ? `${i + 1}. ` : ''}${esc(x.title)}</b>
          <span class="small muted"> · ${it.best ? `mejor: ${points(it.best.score, it.best.maxScore)}/100 (${it.best.score}/${it.best.maxScore})` : 'sin terminar'} · ${it.tries} intento${it.tries === 1 ? '' : 's'}${hid ? ` · salió de la pestaña ${hid} ${hid === 1 ? 'vez' : 'veces'}` : ''}</span>
          ${it.best ? (wrong.length ? `<ul class="ans-list">${wrong.map(q => `<li>${esc(String(q.question ?? ''))} <span class="bad">${q.given !== undefined && q.given !== '' ? esc(String(q.given)) : '(sin respuesta)'}</span> → <b>${esc(String(Array.isArray(q.expected) ? q.expected[0] : q.expected ?? ''))}</b></li>`).join('')}</ul>` : '<div class="small" style="color:var(--success)">Todo correcto.</div>') : ''}</div>`;
      }).join('');
      tr.after(el(`<tr class="detail"><td colspan="${cols}">${parts}</td></tr>`));
      btn.setAttribute('aria-expanded', 'true');
    };
  });
  $('#csv', root).onclick = () => {
    const comma = s => String(s).replace('.', ','); // Excel en español: coma decimal
    const head = ['Estudiante', 'Usuario', 'Curso', d.isUnit ? 'Unidad' : 'Actividad', 'Estado', 'Nota (0-10)',
      ...(d.isUnit ? ['Puntaje (0-100)', 'Actividades terminadas', ...acts.map((x, i) => `${i + 1}. ${x.title} (0-100)`)] : ['Aciertos', 'Puntaje máximo', 'Intentos']),
      'Tiempo total (min:seg)', 'Última conexión'];
    const lines = rows.map(({ s, p }) => {
      const one = p.items[0];
      return [s.name, s.username, sel.course?.name, d.title, statusLabel(p).label, p.ratio === null ? '' : comma(noteOf(p).toFixed(1)),
        ...(d.isUnit ? [p.unitPoints ?? '', `${p.done}/${p.total}`, ...p.items.map(i => i.best ? i.points : '')]
          : [one?.best?.score ?? '', one?.best?.maxScore ?? '', one?.tries || 0]),
        p.time ? fmtDuration(p.time) : '', s.lastSeenAt ? fmtDate(s.lastSeenAt) : 'Nunca'];
    });
    // Un texto que empiece con = + - @ se volvería fórmula en Excel: se antepone un apóstrofo.
    const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const csv = [head, ...lines].map(l => l.map(cell).join(';')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `resultados-${d.title.replace(/[^\w\d-]+/g, '_')}-${(sel.course?.name || '').replace(/\s+/g, '_')}.csv`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    toast('CSV descargado');
  };
  conectarNube(root);
}
