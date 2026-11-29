// Imprimibles (2026-11-28, pedido del docente): sopa de letras, emparejar y crucigrama en UNA hoja carta, en blanco y negro.
// Ruta #/t/imprimir/:id. La hoja se ve en pantalla al tamaño real; "Imprimir" copia las hojas a #impresion (hijo de body)
// y llama a window.print(); en impresión solo se ve eso (css/app.css, "Imprimibles").
// La cuadrícula sale de las mismas funciones que usa el estudiante (armarSopa, armarCrucigrama).
import { activities } from '../storage.js';
import { esc, $, shuffle } from '../ui.js';
import { templates } from '../templates/index.js';
import { armarSopa, letras } from '../templates/wordsearch.js';
import { armarCrucigrama } from '../templates/crossword.js';
import { consignaDe, TIPO_TITULO_EN } from '../traducciones.js';
import { safeSrc } from '../imagenes.js';

export const IMPRIMIBLES = ['wordsearch', 'matching', 'crossword'];

// Área útil de la hoja (carta 8.5×11 in con márgenes de 0.5 in; un poco menos de alto para no pasar a otra hoja).
const ANCHO = 7.5 * 96, ALTO = 9.9 * 96;
const ABC = 'abcdefghijklmnopqrstuvwxyz';

// "U6 · Crucigrama: jobs" → "U6 · Crossword: jobs" (la hoja va en inglés).
const tituloEn = t => Object.entries(TIPO_TITULO_EN).reduce((s, [es, en]) => s.replace(new RegExp(`(^|· )${es}:`), `$1${en}:`), t || '');

const cabecera = act => `<header class="imp-cab">
    <div class="imp-datos"><span>Name<i></i></span><span class="corto">Class<i></i></span><span class="corto">Date<i></i></span></div>
    <h1>${esc(tituloEn(act.title))}</h1>
    ${consignaDe(act, 'en') ? `<p class="imp-instr">${esc(consignaDe(act, 'en'))}</p>` : ''}
  </header>`;
const hoja = (act, cuerpo, clase, respuestas) => `<section class="hoja ${clase}${respuestas ? ' respuestas' : ''}">
    ${respuestas ? `<header class="imp-cab"><h1>${esc(tituloEn(act.title))}</h1><p class="imp-instr">Answer key</p></header>` : cabecera(act)}
    <div class="imp-cuerpo">${cuerpo}</div></section>`;

// ---------- Sopa de letras: cuadrícula a la izquierda, palabras a la derecha ----------
function sopa(act, L, respuestas) {
  const N = L.size;
  const marcas = respuestas ? L.places.map(p => {
    const x2 = p.c + p.dc * (p.len - 1), y2 = p.r + p.dr * (p.len - 1);
    return `<line x1="${p.c + .5}" y1="${p.r + .5}" x2="${x2 + .5}" y2="${y2 + .5}"/>`;
  }).join('') : '';
  const letrasSvg = L.grid.map((fila, r) => [...fila].map((ch, c) => `<text x="${c + .5}" y="${r + .5}">${ch}</text>`).join('')).join('');
  const palabras = act.content.items.map(x => `<li><span class="caja"></span>${esc(x.word)}</li>`).join('');
  return hoja(act, `<div class="imp-sopa">
      <svg class="sopa-svg" viewBox="-.15 -.15 ${N + .3} ${N + .3}" aria-label="Sopa de letras">
        <rect x="-.1" y="-.1" width="${N + .2}" height="${N + .2}" rx=".25" class="marco"/>
        <g class="marcas">${marcas}</g><g class="letras">${letrasSvg}</g></svg>
      <div class="imp-lista"><h2>Words</h2><ul>${palabras}</ul></div>
    </div>`, 'h-sopa', respuestas);
}
function ajustarSopa(h, N) {
  const cuerpo = $('.imp-cuerpo', h), lista = $('.imp-lista', h), svg = $('.sopa-svg', h);
  const libre = Math.min(cuerpo.clientWidth - lista.offsetWidth - 24, cuerpo.clientHeight);
  const lado = Math.min(libre, (N + .3) * 0.62 * 96); // casillas de hasta 0.62 in
  svg.style.width = svg.style.height = Math.floor(lado) + 'px';
  // Lista larga que no cabe: se achica la letra.
  for (let f = 18; f >= 9 && lista.scrollHeight > cuerpo.clientHeight; f -= .5) lista.style.fontSize = f + 'px';
}

// ---------- Emparejar: números a la izquierda, letras (en desorden) a la derecha ----------
function emparejar(act, orden, respuestas) {
  const pairs = act.content.pairs;
  const filas = pairs.map((p, i) => {
    const img = safeSrc(p.image);
    const letra = ABC[orden.indexOf(i)];
    const d = pairs[orden[i]];
    return `<div class="m-izq"><span class="m-blanco">${respuestas ? letra : ''}</span><b>${i + 1}.</b>
        ${img ? `<img src="${img}" alt="">` : ''}<span class="m-txt">${esc(p.left || '')}</span><i class="m-punto"></i></div>
      <div class="m-der"><i class="m-punto"></i><b>${ABC[i]}.</b><span class="m-txt">${esc(d.right)}</span></div>`;
  }).join('');
  return hoja(act, `<div class="imp-match" style="--n:${pairs.length}">${filas}</div>`, 'h-match', respuestas);
}
function ajustarMatch(h, n) {
  const cuerpo = $('.imp-cuerpo', h), g = $('.imp-match', h);
  const fila = Math.min(cuerpo.clientHeight / n, 1.15 * 96);
  g.style.gridAutoRows = Math.floor(fila) + 'px';
  g.style.setProperty('--img', Math.floor(Math.min(fila * .82, 1.1 * 96)) + 'px');
  for (let f = 20; f >= 10; f -= .5) { g.style.fontSize = f + 'px'; if (g.scrollWidth <= cuerpo.clientWidth && ![...g.children].some(x => x.scrollHeight > fila + 1)) break; }
}

// ---------- Crucigrama: tablero grande arriba, pistas Across / Down abajo ----------
function crucigrama(act, L, respuestas) {
  const its = act.content.items;
  const rects = [], nums = new Map(), sol = {};
  L.words.forEach(p => {
    const w = letras(its[p.i].answer);
    for (let k = 0; k < p.len; k++) {
      const r = p.dir === 'h' ? p.r : p.r + k, c = p.dir === 'h' ? p.c + k : p.c;
      sol[r + ',' + c] = w[k];
    }
    nums.set(p.r + ',' + p.c, p.n);
  });
  for (const [k, ch] of Object.entries(sol)) {
    const [r, c] = k.split(',').map(Number);
    rects.push(`<rect x="${c}" y="${r}" width="1" height="1"/>`);
    if (nums.has(k)) rects.push(`<text class="n" x="${c + .07}" y="${r + .07}">${nums.get(k)}</text>`);
    if (respuestas) rects.push(`<text class="l" x="${c + .5}" y="${r + .56}">${ch}</text>`);
  }
  const bloque = (d, nombre) => {
    const ws = L.words.filter(p => p.dir === d).sort((a, b) => a.n - b.n);
    return ws.length ? `<div class="pistas"><h2>${nombre}</h2><ol>${ws.map(p =>
      `<li><b>${p.n}</b><span>${esc(its[p.i].clue)}${respuestas ? ` <em>${esc(its[p.i].answer)}</em>` : ''}</span></li>`).join('')}</ol></div>` : '';
  };
  return hoja(act, `<div class="imp-cw">
      <div class="cw-tablero"><svg class="cw-svg" viewBox="-.05 -.05 ${L.w + .1} ${L.h + .1}" aria-label="Crucigrama">${rects.join('')}</svg></div>
      <div class="imp-pistas">${bloque('h', 'Across')}${bloque('v', 'Down')}</div>
    </div>`, 'h-cw', respuestas);
}
function ajustarCw(h, L) {
  const cuerpo = $('.imp-cuerpo', h), pistas = $('.imp-pistas', h), svg = $('.cw-svg', h);
  const W = cuerpo.clientWidth, H = cuerpo.clientHeight;
  const medir = f => {
    pistas.style.fontSize = f + 'px';
    const libre = H - pistas.offsetHeight - 18;
    return Math.min(W / (L.w + .1), libre / (L.h + .1), 0.7 * 96); // casillas de hasta 0.7 in
  };
  // Primero el tablero grande: se achica la letra de las pistas (hasta 11 px) para que las casillas lleguen a 0.42 in
  // (o a su tope). Más chica que 11 px solo si las casillas quedarían de menos de 0.3 in.
  const meta = Math.min(W / (L.w + .1), 0.42 * 96);
  let f = 16, cel = medir(f);
  while (f > 11 && cel < meta) cel = medir(f -= .5);
  while (f > 8 && cel < 0.3 * 96) cel = medir(f -= .5);
  cel = Math.max(cel, 10);
  svg.style.width = Math.floor(cel * (L.w + .1)) + 'px';
  svg.style.height = Math.floor(cel * (L.h + .1)) + 'px';
}

// ---------- Vista ----------
export async function imprimir(root, { params }) {
  const act = await activities.get(params.id);
  if (!act || !IMPRIMIBLES.includes(act.type)) { location.hash = act ? `#/t/preview/${act.id}` : '#/t/activities'; return; }
  const tpl = templates[act.type];
  let conRespuestas = false, armado;
  const armar = () => {
    if (act.type === 'wordsearch') armado = armarSopa(act.content.items.map(x => x.word), act.content);
    else if (act.type === 'crossword') armado = armarCrucigrama(act.content.items.map(x => x.answer));
    else armado = shuffle([...act.content.pairs.keys()]); // orden de la columna derecha
  };
  armar();
  root.innerHTML = `<a href="#/t/preview/${act.id}" class="back-link">← ${esc(act.title)}</a>
    <div class="imp-barra">
      <div class="grow"><h1>Imprimir</h1><p class="muted small">${tpl.label} · una hoja carta en blanco y negro.</p></div>
      <label class="imp-op"><input type="checkbox" id="resp"> Hoja de respuestas</label>
      ${act.type !== 'matching' ? '<button class="btn ghost" type="button" id="otra">Otra versión</button>' : '<button class="btn ghost" type="button" id="otra">Otro orden</button>'}
      <button class="btn" type="button" id="print">Imprimir</button>
    </div>
    <div class="hojas-scroll"><div class="hojas" id="hojas"></div></div>`;
  const cont = $('#hojas', root);
  const dibujar = () => {
    const una = r => act.type === 'wordsearch' ? sopa(act, armado, r) : act.type === 'crossword' ? crucigrama(act, armado, r) : emparejar(act, armado, r);
    cont.innerHTML = una(false) + (conRespuestas ? una(true) : '');
    cont.querySelectorAll('.hoja').forEach(h => {
      if (act.type === 'wordsearch') ajustarSopa(h, armado.size);
      else if (act.type === 'crossword') ajustarCw(h, armado);
      else ajustarMatch(h, act.content.pairs.length);
    });
  };
  dibujar();
  document.fonts?.ready.then(() => { if (root.isConnected) dibujar(); }); // con Lexend ya cargada cambian las medidas
  $('#resp', root).onchange = e => { conRespuestas = e.target.checked; dibujar(); };
  $('#otra', root).onclick = () => { armar(); dibujar(); };

  // Copia las hojas a un contenedor hijo de body: en impresión se oculta todo lo demás.
  const preparar = () => {
    let dest = document.getElementById('impresion');
    if (!dest) { dest = document.createElement('div'); dest.id = 'impresion'; document.body.append(dest); }
    dest.replaceChildren(cont.cloneNode(true));
    document.body.classList.add('imprimiendo');
  };
  const limpiar = () => { document.body.classList.remove('imprimiendo'); document.getElementById('impresion')?.remove(); };
  $('#print', root).onclick = () => { preparar(); window.print(); };
  addEventListener('beforeprint', preparar); // también con Ctrl+P
  addEventListener('afterprint', limpiar);
  return () => { removeEventListener('beforeprint', preparar); removeEventListener('afterprint', limpiar); limpiar(); };
}

export const botonImprimir = act => IMPRIMIBLES.includes(act.type)
  ? `<a class="btn ghost sm" href="#/t/imprimir/${act.id}">Imprimir</a>` : '';
