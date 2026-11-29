// Piezas comunes de "Nueva asignación" y "Editar asignación": fecha límite con atajos, reloj con casillas,
// intentos, y los diálogos Editar y Quitar.
import { assignments, attempts } from '../storage.js';
import { esc, el, toast } from '../ui.js';
import { UNIT_MAX_TRIES, MODOS } from '../logic.js';
import { courseProgress } from './teacher.js';

const dos = n => String(n).padStart(2, '0');
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
export const diaDe = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const sumar = n => { const d = new Date(); d.setDate(d.getDate() + n); return diaDe(d); };
export const diaCorto = d => `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`;

// ---------- Fecha límite ----------
export const ATAJOS = [['sin', 'Sin fecha'], ['manana', 'Mañana'], ['viernes', 'Viernes'], ['semana', 'En 1 semana'], ['otra', 'Otra']];
// "Viernes" es el próximo: si hoy es viernes, el de la otra semana.
const diaDeAtajo = a => a === 'manana' ? sumar(1) : a === 'viernes' ? sumar(((5 - new Date().getDay() + 7) % 7) || 7) : a === 'semana' ? sumar(7) : '';
export const fechaNueva = () => ({ atajo: 'sin', dia: '', hora: '23:59' });
export function fechaDe(iso) {
  if (!iso) return fechaNueva();
  const d = new Date(iso);
  return { atajo: 'otra', dia: diaDe(d), hora: `${dos(d.getHours())}:${dos(d.getMinutes())}` };
}
// { iso } o { error }. "Otra" sin día completo es un error (antes se asignaba sin fecha sin avisar).
export function fechaISO(f) {
  if (f.atajo === 'sin') return { iso: null };
  if (!f.dia || !f.hora) return { error: 'Completa el día y la hora de la fecha límite, o elige «Sin fecha».' };
  return { iso: new Date(`${f.dia}T${f.hora}`).toISOString() };
}
export function textoFecha(f) {
  if (f.atajo === 'sin') return 'sin fecha';
  return f.dia ? diaCorto(new Date(`${f.dia}T12:00`)) : 'falta el día';
}
export function fechaHTML(f) {
  return `<div class="af-ops" role="group" aria-label="Fecha límite">${ATAJOS.map(([v, t]) => `<button type="button" class="af-op" data-atajo="${v}" data-f="atajo-${v}" aria-pressed="${f.atajo === v}">${t}</button>`).join('')}</div>
    ${f.atajo === 'sin' ? '' : `<div class="af-fecha"><input type="date" data-f="dia" aria-label="Día límite" min="${sumar(0)}" value="${esc(f.dia)}">
      <input type="time" data-f="hora" aria-label="Hora límite" value="${esc(f.hora)}"></div>`}`;
}
// alElegir() vuelve a pintar; escribir en los campos solo guarda (alEscribir), para no perder el foco.
export function conectarFecha(box, f, alElegir, alEscribir = () => {}) {
  box.querySelectorAll('[data-atajo]').forEach(b => { b.onclick = () => {
    f.atajo = b.dataset.atajo;
    // "Otra" parte del día que ya estaba puesto.
    if (f.atajo !== 'otra') f.dia = diaDeAtajo(f.atajo);
    alElegir();
  }; });
  const dia = box.querySelector('[data-f="dia"]'), hora = box.querySelector('[data-f="hora"]');
  if (dia) dia.oninput = () => { f.dia = dia.value; if (f.atajo !== 'otra' && dia.value !== diaDeAtajo(f.atajo)) { f.atajo = 'otra'; box.querySelectorAll('[data-atajo]').forEach(b => b.setAttribute('aria-pressed', b.dataset.atajo === 'otra')); } alEscribir(); };
  if (hora) hora.oninput = () => { f.hora = hora.value; alEscribir(); };
}

// ---------- Reloj: dos casillas (solo una activa; ninguna = sin reloj) ----------
export const relojDe = t => ({ mode: t?.mode || 'none', min: t?.minutes || 10 });
export const relojValor = r => r.mode === 'none' ? null : { mode: r.mode, minutes: r.mode === 'down' ? Math.round(Number(r.min)) : null };
export const relojError = r => r.mode === 'down' && !(Math.round(Number(r.min)) >= 1 && Math.round(Number(r.min)) <= 120) ? 'Escribe los minutos (de 1 a 120).' : '';
export const textoReloj = r => r.mode === 'down' ? `${r.min} minutos` : r.mode === 'up' ? 'cronómetro' : '';
export function relojHTML(r, titulo = 'Reloj') {
  return `<fieldset class="af-campo"><legend>${titulo}</legend>
    <label class="af-check"><input type="checkbox" data-reloj="up" data-f="reloj-up" ${r.mode === 'up' ? 'checked' : ''}> Cronómetro</label>
    <label class="af-check"><input type="checkbox" data-reloj="down" data-f="reloj-down" ${r.mode === 'down' ? 'checked' : ''}> Cuenta regresiva</label>
    ${r.mode === 'down' ? `<label class="af-min">Tiempo límite <input type="number" min="1" max="120" step="1" data-f="min" value="${esc(r.min)}"> minutos</label>` : ''}</fieldset>`;
}
export function conectarReloj(box, r, alElegir, alEscribir = () => {}) {
  box.querySelectorAll('[data-reloj]').forEach(c => { c.onchange = () => { r.mode = c.checked ? c.dataset.reloj : 'none'; alElegir(); }; });
  const min = box.querySelector('[data-f="min"]');
  if (min) min.oninput = () => { r.min = min.value; alEscribir(); };
}

// ---------- Intentos y Ordenar ----------
const rango = n => n || Infinity;
const textoUno = v => v === null ? 'Ilimitados' : `${v} intento${v === 1 ? '' : 's'}`;
export function intentosHTML(valor, { unidad = false, minimo = null, titulo = 'Intentos' } = {}) {
  if (unidad) return `<div class="af-campo"><span class="af-tit">Intentos</span><p class="af-fijo-txt">${UNIT_MAX_TRIES} por actividad (en las unidades no cambia)</p></div>`;
  const ops = [1, 2, 3, null].filter(v => minimo === null || rango(v) >= minimo);
  if (valor !== null && !ops.includes(valor)) ops.unshift(valor);
  return `<label class="af-campo"><span class="af-tit">${titulo}</span><select data-f="intentos">${ops.map(v => `<option value="${v ?? ''}" ${v === valor ? 'selected' : ''}>${textoUno(v)}</option>`).join('')}</select></label>`;
}
export function ordenarHTML(valor, unidad) {
  return `<label class="af-campo"><span class="af-tit">Ordenar palabras${unidad ? ' (en esta unidad)' : ''}</span><select data-f="revisar">
    <option value="auto" ${valor === 'auto' ? 'selected' : ''}>Verdes al quedar en su lugar</option>
    <option value="final" ${valor === 'final' ? 'selected' : ''}>Revisar con «Comprobar»</option></select></label>`;
}
export const respuestasHTML = on => `<label class="af-check"><input type="checkbox" data-f="respuestas" ${on ? 'checked' : ''}> Mostrar si acertó y la respuesta correcta</label>`;
export const modoHTML = (evaluacion, bloqueado = false) => `<div class="af-dos" role="group" aria-label="Cómo la hacen">${[['practica', 'Práctica'], ['evaluacion', 'Evaluación']]
  .map(([v, t]) => `<button type="button" class="af-op" data-modo-asg="${v}" data-f="modo-${v}" aria-pressed="${(v === 'evaluacion') === evaluacion}" ${bloqueado ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;

// ---------- Cuántos van ----------
export async function conteo(a, ids) {
  const rows = await courseProgress(a, ids);
  const tries = await attempts.listFor(a.id);
  const del = new Set(rows.map(r => r.s.id));
  return { total: rows.length, entregaron: rows.filter(r => r.p.status === 'done').length,
    empezaron: new Set(tries.map(t => t.userId).filter(id => del.has(id))).size, hayIntentos: tries.length > 0 };
}
const frase = c => c.empezaron ? `${c.empezaron} de ${c.total} ya empez${c.empezaron === 1 ? 'ó' : 'aron'} (${c.entregaron} entreg${c.entregaron === 1 ? 'ó' : 'aron'}).` : 'Ya hay intentos guardados.';

function abrirDialogo(d, alCerrar) {
  document.body.append(d);
  // Si se cambia de pantalla con el diálogo abierto, se cierra.
  const fuera = () => d.close();
  addEventListener('hashchange', fuera, { once: true });
  d.addEventListener('close', () => { removeEventListener('hashchange', fuera); d.remove(); alCerrar(); }, { once: true });
  d.showModal();
}

// ---------- Editar ----------
// Devuelve true si se guardaron cambios. info: { titulo, curso, esUnidad, conOrdenar, revisarBase }.
export function editarDialog(a, info, c) {
  return new Promise(resolve => {
    const bloqueado = c.hayIntentos;
    const fecha = fechaDe(a.dueAt), reloj = relojDe(a.timer);
    let evaluacion = !!a.forceSerious, tries = a.maxTries || null, resp = a.showAnswers !== false, revisar = a.revisar || info.revisarBase;
    let fechaTocada = false, guardado = false;
    const d = el(`<dialog class="af-dlg" aria-label="Editar asignación"><h2>Editar asignación</h2>
      <p class="af-sub">${esc(info.titulo)} · ${esc(info.curso)}</p>
      ${bloqueado ? `<p class="af-aviso">${frase(c)} Sus resultados se conservan.</p>` : ''}
      <div id="afCuerpo"></div>
      <p class="af-error" role="alert" hidden></p>
      <div class="row end"><button class="btn ghost" type="button" data-x>Cancelar</button><button class="btn" type="button" data-ok>Guardar cambios</button></div></dialog>`);
    const cuerpo = d.querySelector('#afCuerpo'), error = d.querySelector('.af-error');
    const pintar = () => {
      const foco = document.activeElement?.dataset?.f;
      cuerpo.innerHTML = `<p class="af-q">Fecha límite</p>${fechaHTML(fecha)}
        ${respuestasHTML(resp)}
        ${relojHTML(reloj, bloqueado ? 'Reloj (solo para quienes no han empezado)' : 'Reloj')}
        ${intentosHTML(tries, { unidad: info.esUnidad, minimo: bloqueado ? rango(a.maxTries) : null, titulo: bloqueado ? 'Intentos (solo se pueden aumentar)' : 'Intentos' })}
        ${info.conOrdenar && !bloqueado ? ordenarHTML(revisar, info.esUnidad) : ''}
        <p class="af-q">Práctica o evaluación</p>${modoHTML(evaluacion, bloqueado)}
        ${bloqueado ? '<p class="af-nota">Bloqueado porque ya hay estudiantes que empezaron.</p>' : ''}`;
      conectarFecha(cuerpo, fecha, () => { fechaTocada = true; pintar(); }, () => { fechaTocada = true; });
      conectarReloj(cuerpo, reloj, pintar);
      cuerpo.querySelector('[data-f="respuestas"]').onchange = e => { resp = e.target.checked; };
      const sel = cuerpo.querySelector('[data-f="intentos"]');
      if (sel) sel.onchange = () => { tries = Number(sel.value) || null; };
      const rv = cuerpo.querySelector('[data-f="revisar"]');
      if (rv) rv.onchange = () => { revisar = rv.value; };
      cuerpo.querySelectorAll('[data-modo-asg]').forEach(b => { b.onclick = () => {
        const m = MODOS[b.dataset.modoAsg];
        evaluacion = m.forceSerious; resp = m.showAnswers; if (!info.esUnidad) tries = m.maxTries;
        pintar();
      }; });
      if (foco) cuerpo.querySelector(`[data-f="${foco}"]`)?.focus();
    };
    const fallo = t => { error.textContent = t; error.hidden = false; };
    d.querySelector('[data-x]').onclick = () => d.close();
    d.querySelector('[data-ok]').onclick = async () => {
      const cambios = { showAnswers: resp, forceSerious: evaluacion };
      if (!info.esUnidad) cambios.maxTries = tries;
      if (fechaTocada) { const f = fechaISO(fecha); if (f.error) return fallo(f.error); cambios.dueAt = f.iso; }
      const mal = relojError(reloj); if (mal) return fallo(mal);
      cambios.timer = relojValor(reloj);
      if (info.conOrdenar && !bloqueado) cambios.revisar = revisar;
      try { await assignments.update(a.id, cambios); } catch (err) { return fallo(err.message); }
      guardado = true; toast('Cambios guardados'); d.close();
    };
    pintar();
    abrirDialogo(d, () => resolve(guardado));
  });
}

// ---------- Quitar ----------
// Devuelve 'quitar', 'fecha' (mejor cambiar la fecha) o undefined.
export function quitarDialog(info, c) {
  return new Promise(resolve => {
    const aviso = c.entregaron ? `${c.entregaron} de ${c.total} ya entreg${c.entregaron === 1 ? 'ó' : 'aron'}. Sus resultados se borran y no se pueden recuperar.`
      : c.hayIntentos ? `${frase(c)} Su avance se borra y no se puede recuperar.` : '';
    const d = el(`<dialog class="af-dlg" aria-label="Quitar asignación"><h2>¿Quitar esta asignación?</h2>
      <p class="af-sub">${esc(info.titulo)} · ${esc(info.curso)}</p>
      ${aviso ? `<p class="af-aviso peligro">${aviso}</p><p class="af-nota">Si solo quieres dar más tiempo, cambia la fecha.</p>`
        : '<p class="af-nota">Nadie la ha empezado: no se pierde ningún resultado.</p>'}
      <div class="row end"><button class="btn ghost" type="button" value="no">Cancelar</button>
        ${aviso ? '<button class="btn ghost" type="button" value="fecha">Cambiar fecha</button>' : ''}
        <button class="btn danger" type="button" value="quitar">${aviso ? 'Quitar y borrar' : 'Quitar'}</button></div></dialog>`);
    let out;
    d.addEventListener('click', e => { const v = e.target.closest('button')?.value; if (v) { out = v === 'no' ? undefined : v; d.close(); } });
    abrirDialogo(d, () => resolve(out));
  });
}
