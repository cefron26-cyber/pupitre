# Notas en la nube (Supabase)

Pupitre guarda todo en el teléfono de cada estudiante. Solo las **notas** de las actividades asignadas se envían
solas a Supabase, para que el docente las descargue en un JSON. Mientras `js/nube.js` no tenga los datos del proyecto,
no se envía nada y Pupitre funciona como antes.

## Configurar (una sola vez, unos 10 minutos)

1. Crea una cuenta y un proyecto gratis en [supabase.com](https://supabase.com).
2. **Tu cuenta de docente:** en *Authentication → Users → Add user → Create new user*, escribe tu correo y una
   contraseña (marca *Auto Confirm User*).
3. **Cierra el registro a otros:** en *Authentication → Sign In / Providers*, desactiva *Allow new users to sign up*.
4. **La tabla:** abre `supabase/notas.sql`, cambia `tu-correo@ejemplo.com` por el correo del paso 2, copia todo,
   pégalo en *SQL Editor* y pulsa *Run*.
5. **Conectar Pupitre:** en *Project Settings → API* copia la *Project URL* y la clave *anon public*, y pégalas en
   `js/nube.js` (`SUPABASE_URL` y `SUPABASE_ANON`). La clave *anon* es pública a propósito: solo permite agregar notas.
   Nunca pegues la clave *service_role*.

## Usar

- Cada vez que un estudiante termina una actividad de una asignación, su teléfono envía la nota. Si no tiene internet,
  la guarda y la envía cuando vuelva la conexión.
- Repasos y retos no se envían.
- Para descargar: *Resultados → Notas de la nube (JSON)*, con el correo y la contraseña del paso 2.
- También puedes verlas en Supabase, en *Table Editor → notas*.

## Ojo

- El plan gratuito **se pausa tras una semana sin uso** (por ejemplo, en vacaciones). Las notas no se pierden; se
  reactiva desde el panel de Supabase. Mientras esté pausado, los teléfonos guardan las notas y las envían después.
- La nota se calcula en el teléfono del estudiante: sirve para tareas y práctica, no para exámenes de alto valor.
