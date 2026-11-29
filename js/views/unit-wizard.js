// Crear unidad: el docente elige entre "Crear con IA" (asistente paso a paso) y "Hacerla a mano" (editor de siempre).
// Asistente: una sola pantalla (tema y grado; ejercicios y lo opcional en desplegables) → generar.
// La IA genera una actividad a la vez (plan gratis); nada se guarda hasta que el docente pulsa "Guardar unidad".
import { activities, units, courses } from '../storage.js';
import { gradeLabel } from '../logic.js';
import { esc, $, $$, toast, confirmDialog, icons } from '../ui.js';
import { templates } from '../templates/index.js';
import { UNIT_THEME } from '../temas.js';
import { templateArt } from '../iconos.js';
import { estadoIA, generar, TIPOS_IA, asegurarClave } from '../ia.js';
import { vigilarCambios } from '../salir.js';

// Como Cambridge One: la unidad tiene 10 ejercicios cortos (máx. 20 preguntas). El docente elige los tipos
// y se mezclan al azar (completar, quiz, lectura, quiz, completar…) hasta llegar a 10, sin dos iguales seguidos.
const TOTAL = 10;
const ORDEN = ['reorder', 'quiz', 'fill', 'listening', 'reading', 'matching', 'classify', 'dictation', 'crossword', 'wordsearch', 'hangman'];
// Nombre y descripción del ejercicio en el asistente (más cercanos a Cambridge que los de la plantilla).
const NOMBRE = {
  quiz: ['Opción múltiple (ABCD)', 'Preguntas con 4 opciones; una es la correcta.'],
  fill: ['Completar escribiendo', 'Frases con un espacio; el estudiante escribe la palabra.'],
  reorder: ['Ordenar la oración', 'Palabras desordenadas para armar la frase.'],
  listening: ['Audio', 'Escucha un diálogo y responde preguntas.'],
  reading: ['Lectura', 'Un texto corto con preguntas de comprensión.'],
  matching: ['Emparejar', 'Une cada palabra con su traducción.'],
  classify: ['Clasificar', 'Ordena palabras en dos o tres grupos.'],
  dictation: ['Dictado', 'Escucha y escribe palabras o frases.'],
  crossword: ['Crucigrama', 'Palabras del vocabulario con pistas.'],
  wordsearch: ['Sopa de letras', 'Encuentra las palabras escondidas.'],
  hangman: ['Ahorcado', 'Adivina la palabra con una pista.'],
};
// Toda la unidad suma como máximo 20 preguntas (≈ 2 por ejercicio), repartidas en `repartir()`.
const PREGUNTAS = 20;
// Mínimo de preguntas que necesita cada tipo para funcionar (Emparejar: 3 parejas; Clasificar: 4 palabras).
const MINIMO = { matching: 3, classify: 4, crossword: 4, wordsearch: 4 };
// Opciones fijas por tipo para no hacer más preguntas al docente.
const PEDIDO = {
  quiz: { formato: 'multiple' },
  matching: { relacion: 'traduccion' },
  fill: { banco: false },
  listening: { formato: 'dialogo' },
};
// La regla de Clasificar pide cantidad × 2 palabras.
const cantidadPara = (tipo, preguntas) => (tipo === 'classify' ? Math.ceil(preguntas / 2) : preguntas);
const SUGERIDA = ['reorder', 'quiz', 'fill', 'listening', 'reading'];
const GRAMATICA = ['Present simple', 'Present continuous', 'Past simple', 'Can / can\'t', 'There is / there are', 'Comparatives', 'Going to', 'Countable / uncountable', 'Possessive adjectives', 'Prepositions of place'];

// ---------- Elegir cómo crear ----------
// Dos botones grandes (pedido del docente, 2026-11-29): con IA (asistente) o a mano (editor de siempre).
export async function unitStart(root) {
  root.innerHTML = `<a href="#/t/units" class="back-link">← Biblioteca</a>
    <div class="nu"><h1>Nueva unidad</h1>
      <div class="nu-opciones">
        <a class="nu-op ia" href="#/t/units/ayuda"><span class="nu-ico">${icons.bulb}</span>
          <b>Crear con IA</b><span class="nu-txt">Dices el tema y la IA arma los ${TOTAL} ejercicios. Tú los revisas.</span></a>
        <a class="nu-op" href="#/t/units/manual"><span class="nu-ico">${icons.pencil}</span>
          <b>Hacerla a mano</b><span class="nu-txt">Tú eliges tus actividades o creas nuevas.</span></a>
      </div></div>`;
}

// ---------- Asistente ----------
export async function unitWizard(root, { user }) {
  if (!(await estadoIA()).activa) { location.hash = '#/t/units/new'; return; }
  const grades = await courses.grades();
  let last = null; try { last = Number(localStorage.getItem('plat.lastGrade')) || null; } catch {}
  // La mezcla recomendada ya viene marcada: con escribir el tema basta (pocos clics, pedido del docente 2026-11-29).
  const s = { tipos: [...SUGERIDA], grado: grades.includes(last) ? last : null, tema: '', titulo: '', vocabulario: '', gramatica: '' };
  const tipos = ORDEN.filter(t => TIPOS_IA.includes(t) && templates[t]);
  let ctl = null; // la generación en curso; se detiene solo al salir de verdad de esta pantalla

  root.innerHTML = `<div class="ia1"><a href="#/t/units" class="back-link">← Biblioteca</a>
    <h1>Unidad con IA</h1>
    <form class="card uw-card" id="form" novalidate>
      <div class="ia1-fila">
        <div class="field"><label for="wTema">Tema</label>
          <input id="wTema" maxlength="200" placeholder="Ej. Food and drinks · la comida y las bebidas"></div>
        <div class="field"><label for="wGrado">Grado</label>
          <select id="wGrado"><option value="">Elige…</option>${grades.map(g => `<option value="${g}" ${g === s.grado ? 'selected' : ''}>${gradeLabel(g)}</option>`).join('')}</select></div>
      </div>
      <details class="ia1-des" id="desEj"><summary><b>Ejercicios</b><span id="resEj"></span></summary>
        <div class="ia1-dentro">
          <div class="ia1-checks" role="group" aria-label="Tipos de ejercicio">${tipos.map(t =>
            `<label title="${esc(NOMBRE[t][1])}"><input type="checkbox" value="${t}" ${s.tipos.includes(t) ? 'checked' : ''}>${esc(NOMBRE[t][0])}</label>`).join('')}</div>
          <div id="planBox" aria-live="polite"></div>
        </div></details>
      <details class="ia1-des"><summary><b>Opcional</b><span>Nombre, vocabulario y gramática</span></summary>
        <div class="ia1-dentro">
          <div class="field"><label for="wTitulo">Nombre de la unidad</label>
            <input id="wTitulo" maxlength="80" placeholder="Si lo dejas vacío, se usa el tema"></div>
          <div class="field"><label for="wVoc">Vocabulario</label>
            <textarea id="wVoc" rows="3" maxlength="600" placeholder="apple, bread, cheese, milk… Si lo dejas vacío, lo elige la IA."></textarea>
            <p class="hint" id="wVocN"></p></div>
          <div class="field" style="margin:0"><label for="wGram">Gramática</label>
            <select id="wSug" aria-label="Sugerencias de gramática"><option value="">Elige una sugerencia o escribe abajo</option>${GRAMATICA.map(g => `<option>${esc(g)}</option>`).join('')}</select>
            <input id="wGram" maxlength="400" placeholder="Ej. countable / uncountable with some and any" style="margin-top:8px"></div>
        </div></details>
      <p class="errors" id="err" hidden role="alert"></p>
      <button class="btn ia1-crear" type="submit">Crear unidad con IA</button>
    </form></div>`;
  const form = $('#form', root);
  const tema = $('#wTema', form), grado = $('#wGrado', form), voc = $('#wVoc', form), gram = $('#wGram', form);

  const avisoMezcla = () => (!s.tipos.length ? 'Elige al menos un tipo de ejercicio.'
    : totalPreguntas(plan()) > PREGUNTAS ? `Emparejar y Clasificar necesitan más preguntas: combínalos con otros tipos para no pasar de ${PREGUNTAS}.` : '');
  const pintarPlan = () => {
    const lista = plan();
    const recomendada = s.tipos.length === SUGERIDA.length && SUGERIDA.every(t => s.tipos.includes(t));
    $('#resEj', form).textContent = !s.tipos.length ? 'Elige al menos un tipo'
      : `${recomendada ? 'Mezcla recomendada' : `Tu mezcla (${s.tipos.length} tipo${s.tipos.length === 1 ? '' : 's'})`} · ${TOTAL} ejercicios`;
    $('#planBox', form).innerHTML = lista.length ? `<ol class="uw-plan">${lista.map(x => `<li><span class="mini-art">${templateArt(x.tipo)}</span>${esc(NOMBRE[x.tipo][0])} <span class="muted">· ${x.preguntas}</span></li>`).join('')}</ol>
      <div class="ia1-pie"><span><b>${TOTAL} ejercicios · ${totalPreguntas(lista)} preguntas</b> (máximo ${PREGUNTAS})</span>
        <button class="btn ghost sm" type="button" data-mix>Mezclar otra vez</button></div>` : '';
    $('[data-mix]', form)?.addEventListener('click', () => { s.mezcla = mezclar(s.tipos); pintarPlan(); $('[data-mix]', form)?.focus(); });
  };
  $$('.ia1-checks input', form).forEach(x => x.onchange = () => {
    if (x.checked) s.tipos.push(x.value); else s.tipos = s.tipos.filter(t => t !== x.value);
    s.mezcla = mezclar(s.tipos); pintarPlan();
  });
  const contar = () => { const k = palabrasDe(voc.value).length; $('#wVocN', form).textContent = k ? `${k} palabra${k === 1 ? '' : 's'}` : ''; };
  voc.oninput = contar;
  $('#wSug', form).onchange = e => {
    const g = e.target.value, ya = gram.value.trim();
    if (g && !ya.toLowerCase().includes(g.toLowerCase())) gram.value = ya ? `${ya}, ${g}` : g;
    e.target.value = '';
    gram.dispatchEvent(new Event('input', { bubbles: true }));
  };
  pintarPlan();

  const faltantes = () => [tema.value.trim().length < 3 && 'Escribe el tema.', !grado.value && 'Elige el grado.', avisoMezcla()].filter(Boolean);
  const error = lista => { const e = $('#err', form); e.hidden = !lista.length; e.textContent = lista.join(' '); };
  let senalados = new Set();
  // Mientras corrige: el rojo se quita y queda solo lo que aún falta.
  const repasar = () => {
    if (tema.value.trim().length >= 3) tema.classList.remove('invalid');
    if (grado.value) grado.classList.remove('invalid');
    if (!$('#err', form).hidden) error(faltantes().filter(x => senalados.has(x)));
  };
  form.addEventListener('input', repasar);
  form.addEventListener('change', repasar);
  form.onsubmit = e => {
    e.preventDefault();
    if (ctl) return; // ya se está creando
    const lista = faltantes();
    senalados = new Set(lista);
    tema.classList.toggle('invalid', tema.value.trim().length < 3);
    grado.classList.toggle('invalid', !grado.value);
    error(lista);
    if (lista.length) {
      if (avisoMezcla()) $('#desEj', form).open = true;
      (tema.classList.contains('invalid') ? tema : grado.classList.contains('invalid') ? grado : $('#desEj summary', form)).focus();
      return;
    }
    Object.assign(s, { tema: tema.value.trim(), grado: Number(grado.value), titulo: $('#wTitulo', form).value.trim(),
      vocabulario: palabrasDe(voc.value).join(', '), gramatica: gram.value.trim() });
    generarUnidad();
  };

  const foto = () => JSON.stringify([...[...form.querySelectorAll('input:not([type=checkbox]), textarea, select')].map(x => x.value), [...s.tipos].sort()]);
  const limpia = foto();
  vigilarCambios(() => foto() !== limpia);
  tema.focus();

  // Los 10 ejercicios: los tipos elegidos, en su orden, repetidos hasta llegar a TOTAL.
  function plan() {
    if (!s.tipos.length) return [];
    if (s.mezcla?.length !== TOTAL) s.mezcla = mezclar(s.tipos);
    const lista = s.mezcla.map(tipo => ({ tipo }));
    const vistos = {};
    for (const x of lista) x.n = vistos[x.tipo] = (vistos[x.tipo] || 0) + 1;
    for (const x of lista) x.de = vistos[x.tipo];
    repartir(lista);
    return lista;
  }

  async function generarUnidad() {
    try { localStorage.setItem('plat.lastGrade', s.grado); } catch {}
    const lista = plan().map(x => ({ ...x, estado: 'pendiente', res: null, error: '' }));
    // Vocabulario repartido: cada ejercicio se centra en unas pocas palabras distintas (así no sale todo con las mismas dos).
    const voc = palabrasDe(s.vocabulario);
    if (voc.length) {
      const porEj = Math.max(2, Math.ceil(voc.length / lista.length) + 1);
      lista.forEach((x, i) => { x.foco = Array.from({ length: Math.min(porEj, voc.length) }, (_, k) => voc[(i * (porEj - 1) + k) % voc.length]); });
    }
    // Verdadero/falso: se alterna cuál debe ser la respuesta, porque la IA casi siempre escribe afirmaciones verdaderas.
    lista.forEach((x, i) => { x.vf = (i + Math.floor(Math.random() * 2)) % 2 ? 'FALSE' : 'TRUE'; });
    ctl = new AbortController();
    let guardada = false;
    vigilarCambios(() => !guardada); // mientras se crea o sin guardar, salir pregunta primero
    window.scrollTo(0, 0);
    form.innerHTML = `<h2 id="gTit">Creando la unidad…</h2>
      <p class="muted" id="gSub">No cierres esta página. Puedes cancelar en cualquier momento.</p>
      <div class="list uw-gen" id="gList"></div>
      <div class="row between uw-foot">
        <button class="btn ghost" type="button" data-cancel>Cancelar</button>
        <button class="btn" type="button" data-save disabled>Guardar unidad</button></div>`;
    const caja = $('#gList', form), btnSave = $('[data-save]', form);
    const ESTADO = { pendiente: 'En espera', generando: 'Creando…', listo: 'Lista', error: 'No se pudo' };
    const dibujar = () => {
      caja.innerHTML = lista.map((x, i) => {
        const tpl = templates[x.tipo];
        const det = x.estado === 'listo' ? `${esc(x.res.instruccion || x.res.titulo || tpl.label)} · ${tpl.summary(x.res.contenido)}` : x.estado === 'error' ? esc(x.error) : esc(NOMBRE[x.tipo][1]);
        return `<div class="item uw-gen-row" data-estado="${x.estado}">
          <span class="step-n">${i + 1}</span>
          <div class="type-icon art">${templateArt(x.tipo)}</div>
          <div class="info"><p class="title">Ejercicio ${i + 1} · ${esc(NOMBRE[x.tipo][0])}</p><div class="meta">${det}</div></div>
          <span class="uw-state">${x.estado === 'generando' ? '<span class="ia-spin" aria-hidden="true"></span>' : ''}${x.reintento ? 'Reintentando…' : ESTADO[x.estado]}</span>
          ${x.estado === 'error' ? `<div class="row" style="gap:6px"><button class="btn ghost sm" type="button" data-retry="${i}">Reintentar</button>
            <button class="icon-btn" type="button" data-drop="${i}" aria-label="Quitar ${esc(tpl.label)} de la unidad">×</button></div>` : ''}
        </div>`;
      }).join('');
      $$('[data-retry]', caja).forEach(b => b.onclick = () => { lista[b.dataset.retry].estado = 'pendiente'; correr(); });
      $$('[data-drop]', caja).forEach(b => b.onclick = () => { lista.splice(Number(b.dataset.drop), 1); dibujar(); terminar(); });
    };
    const terminar = () => {
      const ok = lista.filter(x => x.estado === 'listo').length, mal = lista.filter(x => x.estado === 'error').length;
      const ocupado = lista.some(x => x.estado === 'generando' || x.estado === 'pendiente');
      btnSave.disabled = ocupado || !ok;
      if (ocupado) return;
      $('#gTit', form).textContent = mal ? `${ok} de ${lista.length} actividades listas` : '¡Unidad lista!';
      $('#gSub', form).textContent = mal ? 'Reintenta las que fallaron o quítalas. Puedes guardar con las que ya están listas.'
        : 'Guárdala para revisar y editar cada actividad antes de asignarla.';
      if (!mal) btnSave.focus();
    };
    let corriendo = false;
    async function correr() {
      if (corriendo) return;
      corriendo = true;
      if (!(await asegurarClave())) {
        corriendo = false;
        lista.forEach(x => { if (x.estado === 'pendiente') { x.estado = 'error'; x.error = 'Falta tu clave de Gemini.'; } });
        dibujar(); terminar(); return;
      }
      $('#gTit', form).textContent = 'Creando la unidad…';
      for (const x of lista) {
        if (x.estado !== 'pendiente') continue;
        if (ctl.signal.aborted) break;
        x.estado = 'generando'; dibujar(); terminar();
        const pedido = { tipo: x.tipo, tema: s.tema, grado: s.grado, vocabulario: s.vocabulario, gramatica: s.gramatica,
          notas: notasDe(x, lista), cantidad: cantidadPara(x.tipo, x.preguntas), ...PEDIDO[x.tipo] };
        // Hasta 3 intentos solos: un corte de red o la cuota por minuto del plan gratis no deben dañar la unidad.
        for (let intento = 1; intento <= 3; intento++) {
          try {
            x.res = await generar(pedido, { signal: ctl.signal });
            x.estado = 'listo';
            break;
          } catch (e) {
            if (e.name === 'AbortError') { x.estado = 'pendiente'; break; }
            x.estado = 'error'; x.error = e.message;
            if (intento === 3) break;
            x.estado = 'generando'; x.error = ''; x.reintento = true; dibujar();
            const espera = /cuota/i.test(e.message) ? 20_000 : 4_000;
            await new Promise(r => setTimeout(r, espera));
            if (ctl.signal.aborted) { x.estado = 'pendiente'; break; }
          }
        }
        x.reintento = false;
        if (ctl.signal.aborted) break;
        dibujar();
      }
      corriendo = false;
      dibujar(); terminar();
    }
    $('[data-cancel]', form).onclick = async () => {
      if (lista.some(x => x.res) && !(await confirmDialog('¿Cancelar? Se perderán las actividades ya creadas.', 'Sí, cancelar', true))) return;
      ctl.abort();
      vigilarCambios(null);
      location.hash = '#/t/units';
    };
    btnSave.onclick = async () => {
      if (guardada) return;
      guardada = true; btnSave.disabled = true;
      const ids = [], listos = lista.filter(y => y.estado === 'listo');
      equilibrarRespuestas(listos);
      for (const x of listos) {
        const tpl = templates[x.tipo];
        const a = await activities.save({ type: x.tipo, title: (x.res.titulo || `${tpl.label} · ${s.tema}`).slice(0, 80), content: x.res.contenido,
          instruction: x.res.instruccion || '', ownerId: user.id, grade: s.grado, theme: UNIT_THEME });
        ids.push(a.id);
      }
      const desc = [s.gramatica, s.vocabulario && `Vocabulario: ${s.vocabulario}`].filter(Boolean).join(' · ').slice(0, 140);
      const u = await units.save({ title: (s.titulo || s.tema).slice(0, 80), description: desc, grade: s.grado, activityIds: ids, ownerId: user.id });
      vigilarCambios(null);
      toast('Unidad creada. Revisa cada actividad antes de asignarla.');
      location.hash = `#/t/units/edit/${u.id}`;
    };
    dibujar();
    correr();
  }

  return () => ctl?.abort();
}

// Los TOTAL ejercicios: cada tipo elegido aparece casi las mismas veces, en orden al azar y sin dos iguales seguidos.
function mezclar(tipos) {
  if (!tipos.length) return [];
  const bolsa = Array.from({ length: TOTAL }, (_, i) => tipos[i % tipos.length]);
  let mejor = bolsa;
  for (let intento = 0; intento < 200; intento++) {
    const a = [...bolsa];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    mejor = a;
    if (tipos.length === 1 || a.every((t, i) => i === 0 || t !== a[i - 1])) break;
  }
  return mejor;
}

// Indicaciones para la IA de un ejercicio dentro de la unidad (máx. 400 caracteres, límite del servidor).
function notasDe(x, lista) {
  const partes = [];
  if (x.foco?.length) partes.push(`Focus mainly on these words: ${x.foco.join(', ')}.`);
  if (['quiz', 'reading', 'listening'].includes(x.tipo)) partes.push(`If you write a True/False statement, its answer must be ${x.vf}.`);
  // Lo que ya salió en otros ejercicios (primero los del mismo tipo), para no repetirlo.
  const otros = lista.filter(y => y !== x && y.res).sort((a, b) => (b.tipo === x.tipo) - (a.tipo === x.tipo));
  const ya = otros.flatMap(y => muestras(y.tipo, y.res.contenido).slice(0, y.tipo === x.tipo ? 4 : 1));
  if (ya.length) partes.push(`Other exercises of this unit already use these; write NEW sentences, people and situations: ${ya.join(' | ')}`);
  return partes.join(' ').slice(0, 400);
}

// Reparte la posición de la respuesta correcta (A, B, C, D) en toda la unidad para que no se repita un patrón.
function equilibrarRespuestas(lista) {
  const preguntas = lista.flatMap(x => x.res.contenido.questions || []).filter(q => !q.tf && q.options?.length > 1);
  let bolsa = [];
  for (const q of preguntas) {
    const n = q.options.length;
    if (!bolsa.length) { bolsa = [0, 1, 2, 3]; for (let i = 3; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]]; } }
    let k = bolsa.findIndex(p => p < n); if (k < 0) k = 0;
    const destino = Math.min(bolsa.splice(k, 1)[0], n - 1);
    const correcta = q.options[q.correct], resto = q.options.filter((_, i) => i !== q.correct);
    q.options = [...resto.slice(0, destino), correcta, ...resto.slice(destino)];
    q.correct = destino;
  }
}

// Reparte PREGUNTAS entre los ejercicios: cada uno arranca con su mínimo y se suma de a una, en orden, hasta llegar al total.
function repartir(lista) {
  for (const x of lista) x.preguntas = MINIMO[x.tipo] || 1;
  let resto = PREGUNTAS - lista.reduce((a, x) => a + x.preguntas, 0);
  while (resto > 0) {
    let dio = false;
    for (const x of lista) {
      if (resto <= 0) break;
      if (x.preguntas >= (MINIMO[x.tipo] || 1) + 2) continue; // nadie se agranda mucho más que su mínimo
      x.preguntas++; resto--; dio = true;
    }
    if (!dio) break;
  }
}
const totalPreguntas = lista => lista.reduce((a, x) => a + x.preguntas, 0);

// Frases cortas de un ejercicio ya generado (para decirle a la IA qué no repetir).
function muestras(tipo, c) {
  const corta = s => String(s || '').replace(/\{\{(.+?)(\|.*?)?\}\}/g, '$1').slice(0, 50);
  const lista = {
    reorder: () => c.items.map(i => i.sentence),
    fill: () => c.items.map(i => i.text),
    quiz: () => c.questions.map(q => q.q),
    matching: () => c.pairs.map(p => p.left),
    classify: () => c.groups.flatMap(g => g.items),
    dictation: () => c.items.map(i => i.text),
    wordsearch: () => c.items.map(i => i.word),
    hangman: () => c.items.map(i => i.word),
    crossword: () => c.items.map(i => i.answer),
    reading: () => [c.title, c.text.split('\n')[0]],
    listening: () => c.audio.script.split('\n').slice(0, 2),
  }[tipo];
  try { return lista().filter(Boolean).slice(0, 6).map(corta); } catch { return []; }
}

const palabrasDe = t => [...new Set(t.split(/[,;\n]+/).map(x => x.trim()).filter(Boolean))];
