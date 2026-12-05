// Tabla clasificatoria del estudiante (2026-11-21): compañeros de su curso ordenados por XP, de esta semana o de siempre.
// Solo nombre corto, avatar, rango y XP: nunca notas.
import { users, xp, courses } from '../storage.js';
import { nubeActiva, clasificacionNube } from '../nube.js';
import { DEFAULT_PREFS } from '../rewards.js';
import { cebolloMini } from '../cebollo.js';
import { esc, insignia } from '../ui.js';
import { levelOf } from './student.js';
import { rangoDe, RANGOS } from '../logic.js';

// Lunes de esta semana a las 00:00 (hora local).
function lunes() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString();
}
// "Laura Gómez" → "Laura G."
const corto = n => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : p[0]; };

export async function ranking(root, { user, query }) {
  const periodo = query.p === 'total' ? 'total' : 'semana';
  const vistos = new Map();
  for (const c of user.courseIds) for (const s of await users.studentsOf(c)) vistos.set(s.id, s);
  if (!vistos.has(user.id)) vistos.set(user.id, user);
  let ids = [...vistos.keys()];
  const [total, semana] = await Promise.all([xp.totals(ids), xp.totals(ids, lunes())]);
  // Con la nube: los compañeros vienen de Supabase (cada teléfono solo conoce a su dueño). Si falla, queda lo local.
  if (nubeActiva()) {
    const miNube = user.nubeId || user.id, lunesDia = lunes().slice(0, 10), lunesLocal = (() => { const d = new Date(lunes()); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    for (const c of user.courseIds) {
      const code = (await courses.get(c))?.code; if (!code) continue;
      try {
        for (const f of await clasificacionNube(code)) {
          if (f.estudiante_id === miNube || vistos.has(f.estudiante_id)) continue;
          vistos.set(f.estudiante_id, { id: f.estudiante_id, name: f.nombre || '—', prefs: f.ropa ? { ropa: f.ropa } : {} });
          total[f.estudiante_id] = f.xp || 0;
          semana[f.estudiante_id] = f.semana === lunesLocal || f.semana === lunesDia ? f.xp_semana || 0 : 0;
        }
      } catch {}
    }
    ids = [...vistos.keys()];
  }
  const puntos = periodo === 'total' ? total : semana;
  const filas = ids.map(id => {
    const u = vistos.get(id), lv = levelOf(total[id]).level;
    return { id, nombre: id === user.id ? 'Tú' : corto(u.name), ropa: { ...DEFAULT_PREFS, ...(u.prefs || {}) }.ropa, xp: puntos[id], nivel: lv, rango: rangoDe(lv) };
  }).sort((a, b) => b.xp - a.xp || b.nivel - a.nivel || a.nombre.localeCompare(b.nombre));
  // Empates comparten puesto.
  filas.forEach((f, i) => { f.pos = i && f.xp === filas[i - 1].xp ? filas[i - 1].pos : i + 1; });
  const yo = filas.find(f => f.id === user.id);
  const arriba = filas.filter(f => f.xp > yo.xp).at(-1);

  // Medalla SVG de color para los tres primeros puestos (antes emojis).
  // Todos en 0 XP (inicio de semana): no hay puestos que mostrar; se invita a ser el primero (revisión UX 2026-11-28).
  const nadie = filas.every(f => !f.xp);
  const medalla = p => p <= 3 ? `<span class="rk-medalla">${insignia(['oro', 'plata', 'bronce'][p - 1], 34)}</span>` : p;
  const podio = filas.slice(0, 3);
  podio.forEach((f, i) => { f.i = i; });
  const orden = podio.length === 3 ? [podio[1], podio[0], podio[2]] : podio;
  root.innerHTML = `<div class="page-head"><div><h1>Clasificación</h1>
      <p class="muted">${periodo === 'semana' ? 'Puntos de esta semana' : 'Puntos de siempre'}</p></div>
      <div class="seg rk-seg" role="tablist" aria-label="Periodo">
        <a role="tab" href="#/s/ranking" class="seg-btn ${periodo === 'semana' ? 'active' : ''}" aria-selected="${periodo === 'semana'}">Semana</a>
        <a role="tab" href="#/s/ranking?p=total" class="seg-btn ${periodo === 'total' ? 'active' : ''}" aria-selected="${periodo === 'total'}">Siempre</a></div></div>
    <div class="rk-yo card">
      <span class="rk-yo-pos">${nadie ? '<span class="rk-bandera" aria-hidden="true">🏁</span>' : medalla(yo.pos)}</span>
      <div class="grow"><b>${nadie ? '¡Nadie tiene puntos todavía!' : filas.some(f => f !== yo && f.pos === yo.pos) ? `Empatado en el puesto ${yo.pos}` : `Vas de ${yo.pos}.° de ${filas.length}`}</b>
        <div class="small muted">${nadie ? 'Sé el primero en ganar puntos' : arriba ? `${arriba.xp - yo.xp + 1} puntos más y pasas a ${esc(arriba.nombre)}` : yo.xp ? 'Sigue así' : 'Haz una actividad y arranca de primero'}</div></div>
      <a class="btn sm" href="#/s/tasks">Practicar</a></div>
    ${filas.filter(f => f.xp > 0).length < 3 ? '' : `<ol class="rk-podio" aria-label="Primeros puestos">${orden.map(f => `<li class="rk-i${f.i} ${f.id === user.id ? 'yo' : ''}">
      <span class="rk-ava">${cebolloMini(f.ropa, 64)}</span><b>${esc(f.nombre)}</b>
      <span class="rk-xp">${f.xp} XP</span><span class="rk-base"><span>${medalla(f.pos)}</span></span></li>`).join('')}</ol>`}
    <ol class="rk-lista card">${filas.map(f => `<li class="${f.id === user.id ? 'yo' : ''}">
      <span class="rk-pos">${nadie ? '–' : f.pos}</span><span class="rk-ava">${cebolloMini(f.ropa, 40)}</span>
      <span class="grow"><b>${esc(f.nombre)}</b><span class="small muted">Nivel ${f.nivel}</span></span>
      <span class="rk-insignia" title="Rango ${f.rango.name}">${insignia(f.rango.id, 32)}<span class="sr-only">Rango ${f.rango.name}</span></span>
      <b class="rk-xp">${f.xp} XP</b></li>`).join('')}</ol>
    <div class="card rk-rangos"><h2>Rangos</h2><p class="small muted" style="margin-top:-6px">Subes de rango al subir de nivel.</p>
      <ul>${RANGOS.map((r, i) => `<li class="rr-${i + 1} ${yo.rango.id === r.id ? 'yo' : ''}" style="--rc:${r.color}">${insignia(r.id, 40 + i * 6)}<b>${r.name}</b><span class="small muted">Nivel ${r.desde}+</span>${yo.rango.id === r.id ? '<span class="rr-tu">Tú</span>' : ''}</li>`).join('')}</ul></div>`;
  // Las casillas de rango se ven más vistosas a medida que el rango sube (rr-1 … rr-6, modo-juego.css).
}
