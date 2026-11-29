// Panel de «+ Crear» (docente): los dos botones de unidad (con IA / a mano) y todas las plantillas a la vista.
// Va aparte de ui.js porque las plantillas ya importan ui.js.
import { templates } from './templates/index.js';
import { templateArt } from './iconos.js';
import { icons } from './ui.js';

// Cuatro columnas, agrupadas por propósito (Vocabulario ocupa dos). Una plantilla que no esté publicada no se muestra.
const COLUMNAS = [
  [['Vocabulario', ['matching', 'memory', 'anagram', 'diagram']]],
  [['', ['wordsearch', 'crossword', 'hangman', 'classify']]],
  [['Gramática', ['quiz', 'fill', 'reorder']], ['Para la clase', ['random']]],
  [['Comprensión', ['reading', 'listening', 'dictation']]],
];

const item = tipo => templates[tipo]
  ? `<a class="cp-item" href="#/t/new/${tipo}"><span class="cp-art">${templateArt(tipo)}</span><span>${templates[tipo].label}</span></a>` : '';

export const panelCrearHTML = () => `<div class="more-menu crear-panel">
  <div class="cp-unidades">
    <a class="cp-op ia" href="#/t/units/ayuda"><span class="cp-ico">${icons.bulb}</span><span><b>Unidad con IA</b><small>Dices el tema y la IA la arma</small></span></a>
    <a class="cp-op" href="#/t/units/manual"><span class="cp-ico">${icons.pencil}</span><span><b>Unidad a mano</b><small>Tú eliges las actividades</small></span></a>
  </div>
  <div class="cp-cols">${COLUMNAS.map(grupos => `<div>${grupos.map(([nombre, tipos]) =>
    `<p class="cp-tit${nombre ? '' : ' cp-vacio'}" ${nombre ? '' : 'aria-hidden="true"'}>${nombre || '&nbsp;'}</p>${tipos.map(item).join('')}`).join('')}</div>`).join('')}</div></div>`;

// repetir(): se llama si el docente elige la pantalla en la que ya está (el hash no cambia y no se volvería a pintar).
export function conectarMenuCrear(menu, repetir) {
  const panel = menu.querySelector('.crear-panel');
  // El panel es ancho: se acomoda para no salirse de la pantalla ni tapar la barra de abajo del celular.
  // (Este aviso llega después de los acomodos generales de los menús, que escuchan en el documento.)
  menu.addEventListener('toggle', () => {
    if (!menu.open) return;
    const r = menu.getBoundingClientRect(), ancho = panel.offsetWidth, pantalla = document.documentElement.clientWidth;
    const izquierda = Math.max(8, Math.min(r.right - ancho, pantalla - ancho - 8));
    panel.style.right = 'auto';
    panel.style.left = `${izquierda - r.left}px`;
    const barra = document.querySelector('.nav.bottom');
    const abajo = barra && getComputedStyle(barra).position === 'fixed' ? barra.offsetHeight : 0;
    panel.style.maxHeight = `calc(100dvh - ${Math.ceil(r.bottom) + 14 + abajo}px)`;
  });
  panel.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a) return;
    menu.open = false;
    if (a.getAttribute('href') === location.hash) { e.preventDefault(); repetir(); }
  });
}
