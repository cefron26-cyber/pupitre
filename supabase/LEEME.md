# Pupitre en la nube (Supabase)

Pupitre guarda todo en el teléfono de cada estudiante. A Supabase solo van dos cosas pequeñas:

- **Notas:** una fila por cada actividad asignada que el estudiante termina (curso, nombre, actividad o unidad,
  puntaje, porcentaje, tiempo y fecha). Repasos y retos no se envían.
- **Progreso:** UNA fila por estudiante que se reemplaza cada vez (no crece): XP total y de la semana, monedas, ropa,
  cuarto, premios, días de racha y el **día** de su última conexión. Sirve de copia de respaldo y para la Clasificación.

Mientras `js/nube.js` no tenga los datos del proyecto, no se envía nada y Pupitre funciona como antes.

## Configurar (una sola vez, unos 10 minutos)

1. Crea una cuenta y un proyecto gratis en [supabase.com](https://supabase.com).
2. **Tu cuenta de docente:** en *Authentication → Users → Add user → Create new user*, escribe tu correo y una
   contraseña (marca *Auto Confirm User*).
3. **Cierra el registro a otros:** en la configuración de *Authentication*, desactiva *Allow new users to sign up*.
4. **Las tablas:** abre `supabase/pupitre.sql`, cambia `tu-correo@ejemplo.com` (aparece dos veces) por el correo del
   paso 2, copia todo, pégalo en *SQL Editor* y pulsa *Run*.
5. **Conectar Pupitre:** en *Project Settings → API* copia la *Project URL* y la clave *anon public*, y pégalas en
   `js/nube.js` (`SUPABASE_URL` y `SUPABASE_ANON`). La clave *anon* es pública a propósito. Nunca pegues la clave
   *service_role*.

## Cómo funciona

- **Notas:** se envían al terminar la actividad. Sin internet, esperan en el teléfono y salen cuando vuelve la conexión.
- **Progreso:** se envía agrupado, como mucho cada 3 minutos, o al cerrar u ocultar la app. La conexión se marca una
  vez al día (no hay "en línea ahora": es lo que más gastaría).
- **Código de progreso:** cada teléfono crea un código secreto de 10 letras. Sin él nadie puede cambiar ese progreso.
  El estudiante lo ve en *Configuración → Mi código de progreso* y ahí mismo, en un celular nuevo, recupera su
  Cebollo, ropa, monedas, racha y puntos. Tú también ves los códigos en la descarga, por si alguien lo pierde.
- **Clasificación:** cada teléfono pide a la nube nombre, XP y ropa de los compañeros de su curso (con el código del curso).
- **Descargar:** *Resultados → Notas de la nube (JSON)* con el correo y la contraseña del paso 2. El archivo trae
  `notas` y `progreso` (sin la ropa ni el cuarto, para que pese poco).

## Ojo

- El plan gratuito **se pausa tras una semana sin uso** (por ejemplo, en vacaciones). No se pierde nada; se reactiva
  desde el panel de Supabase. Mientras tanto, los teléfonos guardan lo pendiente y lo envían después.
- Las notas y el progreso se calculan en el teléfono del estudiante: sirven para tareas y práctica, no para exámenes
  de alto valor.
