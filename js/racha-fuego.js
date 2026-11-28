// Celebración de la racha (2026-11-28, pedido del docente): al terminar la primera actividad del día, una llama
// apagada se enciende, el número de días salta al nuevo y se marca el día en la semana. Una vez al día.
// Dibujo y animación propios (SVG + CSS), sonido sintetizado y una vibración corta.
import { el } from './ui.js';
import { getLang } from './i18n.js';
import { audio, tone, noise, vary } from './sfx.js';

const silencio = () => { try { return localStorage.getItem('plat.sonido') === 'off'; } catch { return false; } };
const vibrar = p => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } };

// Llama propia: lengua exterior naranja y una interior amarilla.
const LLAMA = `<svg class="rf-llama" viewBox="0 0 120 150" aria-hidden="true">
  <defs>
    <linearGradient id="rf-g1" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff4d1a"/><stop offset=".55" stop-color="#ff8a1f"/><stop offset="1" stop-color="#ffc23a"/></linearGradient>
    <linearGradient id="rf-g2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffb21f"/><stop offset="1" stop-color="#fff3a6"/></linearGradient>
  </defs>
  <g class="rf-ext"><path d="M60 6c8 28 44 46 44 88a44 44 0 0 1-88 0c0-22 12-36 22-44 0 16 8 26 18 28-6-24-6-48 4-72z" fill="url(#rf-g1)"/></g>
  <g class="rf-int"><path d="M60 62c4 16 24 26 24 46a24 24 0 0 1-48 0c0-14 10-22 16-28 2 10 6 14 10 15-4-11-4-21-2-33z" fill="url(#rf-g2)"/></g>
</svg>`;

const DIAS = { es: ['L', 'M', 'M', 'J', 'V', 'S', 'D'], en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'] };
const TXT = {
  es: { titulo: n => n === 1 ? '¡Empezaste tu racha!' : `¡Racha de ${n} días!`, sub: 'Vuelve mañana para mantenerla encendida.', dia: n => n === 1 ? 'día' : 'días', btn: 'Continuar' },
  en: { titulo: n => n === 1 ? 'You started a streak!' : `${n}-day streak!`, sub: 'Come back tomorrow to keep it burning.', dia: n => n === 1 ? 'day' : 'days', btn: 'Continue' },
};

function sonar() {
  if (silencio()) return;
  try {
    if (!audio()) return;
    // Encendido: soplido que sube + chisporroteo, y luego tres notas que suben cuando salta el número.
    noise(.55, { filter: 'lowpass', freq: 300, to: 2600, q: .8, vol: .22, a: .08, at: .35 });
    for (let i = 0; i < 6; i++) noise(.04, { filter: 'bandpass', freq: vary(3200, .25), q: 3, vol: .08, at: .55 + i * .07 + Math.random() * .04 });
    [523.25, 659.25, 783.99].forEach((f, i) => tone(f, .35, { type: 'triangle', vol: .13, at: .95 + i * .09 }));
    tone(1046.5, .6, { type: 'sine', vol: .09, at: 1.25 });
  } catch { /* sin sonido */ }
}

/**
 * Muestra la celebración. dias = racha nueva; activos = Set de 'AAAA-MM-DD' con actividad; dayKey = cómo se arma esa clave.
 * Devuelve una promesa que se cumple al cerrar.
 */
export function mostrarRacha({ dias, activos, dayKey }) {
  const lang = getLang() === 'en' ? 'en' : 'es', T = TXT[lang];
  const hoy = new Date();
  const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
  const semana = DIAS[lang].map((letra, i) => {
    const d = new Date(lunes); d.setDate(lunes.getDate() + i);
    const k = dayKey(d), esHoy = k === dayKey(hoy);
    return `<li class="${esHoy ? 'hoy' : activos.has(k) ? 'si' : d > hoy ? 'futuro' : ''}"><span class="rf-bola">${esHoy || activos.has(k) ? '✓' : ''}</span><span>${letra}</span></li>`;
  }).join('');
  const chispas = Array.from({ length: 14 }, (_, i) =>
    `<i style="--x:${Math.round((Math.random() * 2 - 1) * 90)}px; --y:${-90 - Math.round(Math.random() * 90)}px; --t:${(.7 + Math.random() * .6).toFixed(2)}s; --d:${(.5 + i * .025).toFixed(3)}s"></i>`).join('');
  const d = el(`<dialog class="racha-fuego" data-no-i18n aria-label="${T.titulo(dias)}">
    <div class="rf-escena"><div class="rf-fuego"><div class="rf-brillo"></div>${LLAMA}<div class="rf-chispas" aria-hidden="true">${chispas}</div></div></div>
    <div class="rf-num" aria-hidden="true"><span class="rf-viejo">${Math.max(0, dias - 1)}</span><span class="rf-nuevo">${dias}</span></div>
    <p class="rf-dias">${T.dia(dias)}</p>
    <h2>${T.titulo(dias)}</h2>
    <ol class="rf-semana" aria-hidden="true">${semana}</ol>
    <p class="rf-sub">${T.sub}</p>
    <button class="btn rf-ok" type="button">${T.btn}</button>
  </dialog>`);
  document.body.append(d);
  return new Promise(resolve => {
    d.querySelector('.rf-ok').onclick = () => d.close();
    d.addEventListener('close', () => { d.classList.add('sale'); setTimeout(() => { d.remove(); resolve(); }, 180); }, { once: true });
    d.showModal();
    requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('encender')));
    sonar();
    setTimeout(() => vibrar([18, 60, 28]), 450);
    setTimeout(() => vibrar(24), 950);
  });
}

// La racha de la portada (junto a Cebollo) se enciende en su sitio: queda apagada con el número de ayer y, al llamar a la
// función que devuelve, la llama prende con chispas y el número salta al de hoy. Una vez al día.
export function prepararChip(chip, dias) {
  if (!chip) return null;
  const b = chip.querySelector('b');
  chip.classList.remove('on'); chip.classList.add('apagada');
  if (b) b.textContent = Math.max(0, dias - 1);
  return () => {
    const chispas = el(`<span class="rc-chispas" aria-hidden="true">${Array.from({ length: 8 }, () =>
      `<i style="--x:${Math.round((Math.random() * 2 - 1) * 26)}px; --y:${-22 - Math.round(Math.random() * 22)}px; --t:${(.5 + Math.random() * .4).toFixed(2)}s"></i>`).join('')}</span>`);
    chip.append(chispas);
    chip.classList.remove('apagada'); chip.classList.add('on', 'prende');
    if (b) { b.classList.add('rc-salta'); setTimeout(() => { b.textContent = dias; }, 160); }
    if (!silencio()) try {
      if (audio()) {
        noise(.35, { filter: 'lowpass', freq: 400, to: 2400, q: .8, vol: .16, a: .05 });
        tone(659.25, .25, { type: 'triangle', vol: .1, at: .18 }); tone(987.77, .35, { type: 'triangle', vol: .09, at: .27 });
      }
    } catch { /* sin sonido */ }
    vibrar([14, 40, 20]);
    setTimeout(() => { chispas.remove(); chip.classList.remove('prende'); b?.classList.remove('rc-salta'); }, 1300);
  };
}
