-- Pupitre: tablas de la nube en Supabase (notas y progreso). Correr una vez en el "SQL Editor" del proyecto.
-- ANTES de correrlo: cambia tu-correo@ejemplo.com (aparece DOS veces más abajo) por el correo de tu cuenta de docente.
-- Los estudiantes (con la clave pública "anon") solo pueden AGREGAR notas. Solo el docente, con su cuenta
-- (Authentication → Users → Add user), puede leerlas. Nadie puede cambiarlas ni borrarlas desde la app.

create table if not exists public.notas (
  id            bigint generated always as identity primary key,
  intento_id    text not null unique check (length(intento_id) <= 60),
  curso         text check (length(curso) <= 60),
  codigo_curso  text check (length(codigo_curso) <= 12),
  estudiante_id text not null check (length(estudiante_id) <= 60),
  estudiante    text check (length(estudiante) <= 100),
  asignacion_id text check (length(asignacion_id) <= 60),
  actividad_id  text check (length(actividad_id) <= 60),
  actividad     text check (length(actividad) <= 120),
  unidad        text check (length(unidad) <= 120),
  puntaje       numeric check (puntaje >= 0),
  maximo        numeric check (maximo >= 0),
  porcentaje    numeric check (porcentaje between 0 and 100),
  duracion_seg  integer check (duracion_seg >= 0),
  terminada_at  timestamptz,
  recibida_at   timestamptz not null default now()
);

alter table public.notas enable row level security;

drop policy if exists "estudiantes agregan notas" on public.notas;
create policy "estudiantes agregan notas" on public.notas
  for insert to anon with check (true);

drop policy if exists "docente lee notas" on public.notas;
create policy "docente lee notas" on public.notas
  for select to authenticated using (auth.jwt() ->> 'email' = 'tu-correo@ejemplo.com');

-- Permisos mínimos: anon solo inserta; authenticated solo lee.
revoke all on public.notas from anon, authenticated;
grant insert on public.notas to anon;
grant select on public.notas to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Progreso: UNA fila por estudiante que se reemplaza (no crece con el tiempo). Cosméticos, monedas, racha, XP y
-- el día de la última conexión. Copia de respaldo del teléfono y fuente de la Clasificación del curso.
-- Los teléfonos no tocan la tabla directo: usan las tres funciones de abajo. Cada fila tiene un código secreto que
-- crea el teléfono; sin ese código no se puede cambiar ni recuperar.

create table if not exists public.progreso (
  estudiante_id  text primary key check (length(estudiante_id) <= 60),
  secreto        text not null unique check (length(secreto) between 8 and 40),
  codigo_curso   text check (length(codigo_curso) <= 12),
  nombre         text check (length(nombre) <= 100),
  xp             integer not null default 0 check (xp >= 0),
  xp_semana      integer not null default 0 check (xp_semana >= 0),
  semana         date,
  conexion       date,
  datos          jsonb not null default '{}'::jsonb check (pg_column_size(datos) <= 16000),
  actualizado_at timestamptz not null default now()
);
create index if not exists progreso_curso on public.progreso (codigo_curso);

alter table public.progreso enable row level security;
revoke all on public.progreso from anon, authenticated;
grant select on public.progreso to authenticated;

drop policy if exists "docente lee progreso" on public.progreso;
create policy "docente lee progreso" on public.progreso
  for select to authenticated using (auth.jwt() ->> 'email' = 'tu-correo@ejemplo.com');

-- Guardar (o crear) la fila del estudiante. Solo cambia si el secreto coincide. Devuelve true si se guardó.
create or replace function public.guardar_progreso(
  p_id text, p_secreto text, p_curso text, p_nombre text,
  p_xp integer, p_xp_semana integer, p_semana date, p_conexion date, p_datos jsonb
) returns boolean language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into progreso as p (estudiante_id, secreto, codigo_curso, nombre, xp, xp_semana, semana, conexion, datos, actualizado_at)
  values (p_id, p_secreto, upper(p_curso), p_nombre, greatest(p_xp, 0), greatest(p_xp_semana, 0), p_semana, p_conexion,
          coalesce(p_datos, '{}'::jsonb), now())
  on conflict (estudiante_id) do update set
    codigo_curso = excluded.codigo_curso, nombre = excluded.nombre, xp = excluded.xp, xp_semana = excluded.xp_semana,
    semana = excluded.semana, conexion = greatest(p.conexion, excluded.conexion), datos = excluded.datos, actualizado_at = now()
  where p.secreto = p_secreto;
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- Recuperar en otro celular con el código secreto.
create or replace function public.recuperar_progreso(p_secreto text)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(p) from progreso p where p.secreto = upper(trim(p_secreto));
$$;

-- Clasificación de un curso (con su código): solo nombre corto, XP y ropa de Cebollo. Nunca notas ni secretos.
create or replace function public.clasificacion(p_curso text)
returns table (estudiante_id text, nombre text, xp integer, xp_semana integer, semana date, ropa jsonb)
language sql stable security definer set search_path = public as $$
  -- Nombre corto ("Laura Gómez" → "Laura G."), como lo muestra la app.
  select p.estudiante_id, regexp_replace(trim(p.nombre), '^(\S+).*\s(\S)\S*$', '\1 \2.'), p.xp, p.xp_semana, p.semana,
         p.datos -> 'prefs' -> 'ropa'
  from progreso p where p.codigo_curso = upper(trim(p_curso)) limit 200;
$$;

revoke all on function public.guardar_progreso(text, text, text, text, integer, integer, date, date, jsonb) from public;
revoke all on function public.recuperar_progreso(text) from public;
revoke all on function public.clasificacion(text) from public;
grant execute on function public.guardar_progreso(text, text, text, text, integer, integer, date, date, jsonb) to anon, authenticated;
grant execute on function public.recuperar_progreso(text) to anon, authenticated;
grant execute on function public.clasificacion(text) to anon, authenticated;
