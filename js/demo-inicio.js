// DATOS FICTICIOS, solo para probar el Inicio del docente (2026-11-29, pedido del docente). Ningún estudiante de aquí
// existe: llevan `ficticio: true` e ids "usr-fic-…". Llena Sexto A y Quinto A y crea Sexto B, con tres unidades vencidas,
// una ya revisada y un tema flojo por salón. Lo agrega load() en storage.js una sola vez (marca inicioFicV1).
// Al conectar la base de datos real, se borra este archivo y esa marca.

export const CURSO_FIC_6B = { id: 'crs-fic-6b', name: 'Sexto B', grade: 6, section: 'B', code: 'FICT6B', ficticio: true };

// Última conexión: [nombre, visto]. visto: 'linea' | 'hoy' | días sin entrar (número) | null (nunca).
const SEXTO_A = [['Valentina Ríos', 'linea'], ['Samuel Ortiz', 'linea'], ['Mariana López', 'linea'], ['Emmanuel Gil', null], ['Dana Salazar', 16],
  ...['Simón Arias', 'Antonia Vélez', 'Martín Cárdenas', 'Luciana Pineda', 'Joaquín Ossa', 'Emiliana Toro', 'Maximiliano Gómez', 'Renata Marín'].map(n => [n, 'hoy']),
  ...[['Felipe Zapata', 1], ['Violeta Bernal', 1], ['Agustín Ramos', 1], ['Catalina Mesa', 2], ['Thiago Londoño', 2], ['Abril Giraldo', 2],
    ['Dylan Moreno', 3], ['Celeste Aguirre', 3], ['Pablo Restrepo', 4], ['Ainhoa Vargas', 5], ['Iker Naranjo', 6]]];
const QUINTO_A = [['Juan José Mejía', 'linea'], ['Sara Villa', 'linea'], ['Tomás Herrera', 'linea'], ['Miguel Ángel Roa', 12], ['Helena Duque', 8],
  ...['Jacobo Palacio', 'Amelia Cuartas', 'Lucas Echeverri', 'Guadalupe Sierra', 'Benjamín Osorio', 'Alma Quiceno', 'Nicolás Parra', 'Manuela Jaramillo', 'Gael Montoya', 'María José Ruda'].map(n => [n, 'hoy']),
  ...[['Santino Mora', 1], ['Regina Flórez', 1], ['Andrés Felipe Gil', 2], ['Julieta Barrera', 2], ['Emilio Cadavid', 3], ['Zoe Hincapié', 3],
    ['Matías Orrego', 4], ['Victoria Peláez', 5], ['Samuel David Ríos', 6]]];
// Sexto B: [nombre, visto, nota en la Unit 4] (sin nota = no la terminó).
const SEXTO_B = [['Alejandro Peña', 2, 8.5], ['Camila Duarte', 'hoy', 9.5], ['Daniel Quintero', 1, 6], ['Gabriela Soto', 'hoy', 10], ['Isabella Cano', 'linea', 9],
  ['Jerónimo Ruiz', 1, 4.5], ['Laura Castaño', 'hoy', 8], ['Manuela Ortega', 3, 7.5], ['Matías Franco', 2, 5.5], ['Nicolás Vera', 'hoy', 7], ['Paula Henao', 4, 9],
  ['Rafael Mora', 1, 6.5], ['Salomé Díaz', 'hoy', 8.5], ['Santiago Lara', 5, 3.5], ['Sofía Beltrán', 'hoy', 9.5], ['Valeria Niño', 2, 7], ['Yeison Prado', 3, 6],
  ['Andrea Molina', 10], ['Brayan Cortés', 21], ['Cristian Páez', 9], ['Esteban Cruz', 'hoy'], ['Julieta Rojas', 8], ['Kevin Arango', null], ['Luisa Pardo', null],
  ['Natalia Ibáñez', 6], ['Óscar Becerra', 4]];
const TARDE = ['Jerónimo Ruiz', 'Rafael Mora', 'Valeria Niño'];
const A_MEDIAS = { 'Esteban Cruz': 6, 'Natalia Ibáñez': 3 }; // cuántas actividades de la unidad alcanzó a hacer

// Los ficticios no envejecen: su última conexión se calcula respecto a "ahora" cada vez que se lee. Cuando alguien entra
// de verdad con esa cuenta, users.touch borra `demoVisto` y manda la hora real.
export function vistoFicticio(visto, ahora = new Date()) {
  if (visto === 'linea') return new Date(ahora - 20_000).toISOString();
  if (visto === 'hoy') {
    const inicio = new Date(ahora); inicio.setHours(0, 0, 0, 0);
    return new Date(Math.max(inicio.getTime(), ahora - 3 * 36e5)).toISOString();
  }
  const d = new Date(ahora); d.setDate(d.getDate() - visto); d.setHours(10, 0, 0, 0);
  return d.toISOString();
}

// Preguntas de una actividad en la forma en que las guardan las plantillas.
function preguntas(act) {
  const c = act.content || {};
  if (c.questions) return c.questions.map(q => ({ question: q.q, expected: q.options[q.correct], wrong: q.options.find((_, i) => i !== q.correct) }));
  if (act.type === 'reorder') return c.items.map(i => ({ question: i.sentence, expected: i.sentence }));
  if (act.type === 'fill') return c.items.map(i => ({ question: i.text.replace(/\{\{[^}]*\}\}/g, '___'), expected: (i.text.match(/\{\{([^}|]*)/) || [])[1] || '' }));
  return [];
}

export function agregarDemoInicio(db, { schoolId, ownerId, daysAgo }) {
  if (!db.courses.some(c => c.id === 'crs-6a')) return;
  const crear = (courseId, nombre, visto) => {
    const base = nombre.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(' ');
    let username = `${base[0]}.${base.at(-1)}`, n = 1;
    while (db.users.some(u => u.username === username)) username = `${base[0]}.${base.at(-1)}${++n}`;
    const u = { id: `usr-fic-${courseId}-${username}`, schoolId, role: 'student', name: nombre, username, password: '1234', courseIds: [courseId],
      lastSeenAt: null, ficticio: true, ...(visto === null ? {} : { demoVisto: visto }) };
    db.users.push(u);
    return u;
  };
  // Intentos de un estudiante en una unidad. nota: sobre 10 (cada punto que falta son 2 respuestas malas de 20).
  // flojo: actividad en la que se concentran los errores, para que aparezca en "Salones para reforzar".
  const hacer = (asg, u, i, { nota, cuando, cuantas = Infinity, flojo = null, malasFlojo = [2, 1, 1, 0, 2, 1, 0, 1] }) => {
    const unit = db.units.find(x => x.id === asg.unitId);
    const acts = (unit?.activityIds || []).map(id => db.activities.find(a => a.id === id)).filter(Boolean);
    const lotes = acts.map(a => ({ a, qs: preguntas(a), malas: 0 }));
    let faltan = Math.round((10 - nota) * lotes.reduce((s, l) => s + l.qs.length, 0) / 10);
    const f = lotes.find(l => l.a.id === flojo);
    if (f) { f.malas = Math.min(f.qs.length, malasFlojo[i % malasFlojo.length]); faltan -= f.malas; }
    const otros = lotes.filter(l => l !== f && l.qs.length);
    for (let k = i * 3, vueltas = 0; faltan > 0 && vueltas < 200; k++, vueltas++) {
      const l = otros[k % otros.length];
      if (l.malas < l.qs.length) { l.malas++; faltan--; }
    }
    lotes.slice(0, cuantas).forEach(({ a, qs, malas }, k) => {
      if (!qs.length) return;
      // Casi todos fallan primero la misma pregunta: así hay una "más fallada".
      const answers = qs.map((q, j) => {
        const mal = (j + (i % 5 === 4 ? 1 : 0)) % qs.length < malas;
        return { item: j, question: q.question, expected: q.expected, given: mal ? q.wrong || '' : q.expected, correct: !mal };
      });
      const fin = new Date(new Date(cuando).getTime() + k * 60_000).toISOString();
      db.attempts.push({ id: `att-fic-${asg.id}-${u.id}-${k}`, assignmentId: asg.id, activityId: a.id, userId: u.id, state: 'done', progress: null,
        score: qs.length - malas, maxScore: qs.length, durationSec: 60 + (i * 7 + k * 11) % 90, answers, startedAt: fin, finishedAt: fin, contentVersion: null });
    });
  };
  // Pone (o crea) la asignación de una unidad a un curso con su fecha límite. No toca una que ya tenga resultados.
  const unidad = (id, courseId, unitId, dueAt, extra = {}) => {
    if (!db.units.some(u => u.id === unitId)) return null;
    let a = db.assignments.find(x => x.id === id);
    if (a && db.attempts.some(t => t.assignmentId === id)) return null;
    if (a) Object.assign(a, { dueAt, ...extra });
    else db.assignments.push(a = { id, schoolId, ownerId, activityId: null, unitId, courseId, dueAt, forceSerious: false, timer: null, maxTries: null,
      showAnswers: true, createdAt: daysAgo(20), ...extra });
    return a;
  };
  const notas = [8.5, 9, 7, 6.5, 9.5, 5.5, 8, 7.5, 10, 6, 8, 4.5];

  // Sexto A: Unit 4 venció ayer; la hicieron 21.
  const a6 = SEXTO_A.map(([n, v]) => crear('crs-6a', n, v));
  const u4a = unidad('asg-gn-u4', 'crs-6a', 'unit-gn-u4', daysAgo(1));
  if (u4a) a6.filter(u => !['Emmanuel Gil', 'Dana Salazar', 'Iker Naranjo'].includes(u.name))
    .forEach((u, i) => hacer(u4a, u, i, { nota: notas[i % notas.length], cuando: daysAgo(2 + i % 4), flojo: 'act-gn-u4-09' }));

  // Quinto A (solo si sigue vacío): Unit 7 venció hace 6 días; la hicieron 22.
  const q5 = db.courses.find(c => c.id === 'crs-5a');
  if (q5 && !db.users.some(u => u.role === 'student' && u.courseIds.includes(q5.id))) {
    const lista = QUINTO_A.map(([n, v]) => crear(q5.id, n, v));
    const u7 = unidad('asg-q5a-unit', q5.id, 'unit-q5-u7', daysAgo(6));
    if (u7) lista.filter(u => !['Miguel Ángel Roa', 'Helena Duque'].includes(u.name))
      .forEach((u, i) => hacer(u7, u, i, { nota: notas[(i + 3) % notas.length], cuando: daysAgo(7 + i % 4), flojo: 'act-q5-u7b-06', malasFlojo: [1, 1, 2, 0, 1, 0, 1, 1] }));
  }

  // Sexto B (solo si el docente no tiene ya uno): Unit 4 venció hace 3 días (17 de 26) y la Unit 3 ya está revisada.
  if (!db.courses.some(c => c.name.toLowerCase() === 'sexto b')) {
    db.courses.push({ ...CURSO_FIC_6B, schoolId });
    const doc = db.users.find(u => u.id === ownerId);
    if (doc && !doc.courseIds.includes(CURSO_FIC_6B.id)) doc.courseIds.push(CURSO_FIC_6B.id);
    const lista = SEXTO_B.map(([n, v, nota]) => ({ u: crear(CURSO_FIC_6B.id, n, v), nota }));
    const u4 = unidad('asg-fic-6b-u4', CURSO_FIC_6B.id, 'unit-gn-u4', daysAgo(3));
    const u3 = unidad('asg-fic-6b-u3', CURSO_FIC_6B.id, 'unit-gn-u3', daysAgo(12), { revisadaAt: daysAgo(10) });
    lista.forEach(({ u, nota }, i) => {
      if (u4 && nota) hacer(u4, u, i, { nota, cuando: TARDE.includes(u.name) ? daysAgo(1, i % 5) : daysAgo(4 + i % 3) });
      else if (u4 && A_MEDIAS[u.name]) hacer(u4, u, i, { nota: 7, cuando: daysAgo(4), cuantas: A_MEDIAS[u.name] });
      if (u3 && i < 22) hacer(u3, u, i, { nota: notas[(i + 5) % notas.length], cuando: daysAgo(13 + i % 3), flojo: 'act-gn-u3-03', malasFlojo: [2, 1, 2, 0, 1, 2, 1, 1] });
    });
  }
}
