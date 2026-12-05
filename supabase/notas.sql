-- Pupitre: tabla de notas en Supabase. Correr una vez en el "SQL Editor" del proyecto.
-- ANTES de correrlo: cambia tu-correo@ejemplo.com (más abajo) por el correo de tu cuenta de docente.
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
