-- Lo nuevo nace cerrado: cada permiso se otorga a mano.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- Funciones auxiliares. La API no expone este esquema.
create schema privado;

create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '' check (length(nombre) <= 80),
  apellido text not null default '' check (length(apellido) <= 80),
  telefono text check (length(telefono) <= 30),
  rol text not null default 'alumno' check (rol in ('alumno', 'admin')),
  activo boolean not null default true,
  habilitado_hasta date,
  plan smallint check (plan between 1 and 3),
  apto_vence date,
  creado_en timestamptz not null default now(),
  constraint habilitado_con_plan check (habilitado_hasta is null or plan is not null)
);

create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null check (length(titulo) between 1 and 120),
  texto text not null check (length(texto) between 1 and 2000),
  visible_hasta date not null,
  autor uuid not null default auth.uid() references public.perfiles (id),
  creado_en timestamptz not null default now()
);

create table public.actividades (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique check (length(nombre) between 1 and 60),
  color text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  activa boolean not null default true
);

create table public.horarios (
  id uuid primary key default gen_random_uuid(),
  actividad uuid not null references public.actividades (id),
  dia_semana smallint not null check (dia_semana between 1 and 7),
  hora time not null,
  duracion_min int not null check (duracion_min between 1 and 480),
  cupo int not null check (cupo > 0),
  profe text check (length(profe) <= 80),
  activo boolean not null default true
);
comment on column public.horarios.dia_semana is '1 = lunes, 7 = domingo';
create index on public.horarios (actividad);

create table public.clases (
  id uuid primary key default gen_random_uuid(),
  horario uuid references public.horarios (id),
  fecha_origen date,
  actividad uuid not null references public.actividades (id),
  inicio timestamptz not null,
  fin timestamptz not null,
  cupo int not null check (cupo > 0),
  profe text check (length(profe) <= 80),
  cancelada boolean not null default false,
  modificada_en timestamptz,
  editada_a_mano boolean not null default false,
  unique (horario, fecha_origen),
  check (fin > inicio),
  check ((horario is null) = (fecha_origen is null))
);
comment on column public.clases.modificada_en is 'Último cambio de hora. Quien reservó antes cancela gratis.';
comment on column public.clases.editada_a_mano is 'Los cambios del horario no la pisan.';
create index on public.clases (inicio);
create index on public.clases (actividad);

create table public.turnos_fijos (
  id uuid primary key default gen_random_uuid(),
  alumno uuid not null references public.perfiles (id),
  horario uuid not null references public.horarios (id),
  desde date not null,
  hasta date,
  check (hasta >= desde)
);
create unique index turnos_fijos_vigente on public.turnos_fijos (alumno, horario) where hasta is null;
create index on public.turnos_fijos (horario);

create table public.reservas (
  id uuid primary key default gen_random_uuid(),
  clase uuid not null references public.clases (id),
  alumno uuid not null references public.perfiles (id),
  estado text not null default 'reservada' check (estado in ('reservada', 'cancelada')),
  ocupa_semana boolean not null default true,
  origen text not null check (origen in ('fija', 'suelta', 'espera', 'admin')),
  asistencia text check (asistencia in ('presente', 'ausente')),
  creada_en timestamptz not null default now(),
  cancelada_en timestamptz,
  unique (clase, alumno),
  check (estado = 'cancelada' or ocupa_semana),
  check (estado = 'reservada' or asistencia is null),
  check ((estado = 'cancelada') = (cancelada_en is not null))
);
create index on public.reservas (alumno);

create table public.lista_espera (
  id uuid primary key default gen_random_uuid(),
  clase uuid not null references public.clases (id),
  alumno uuid not null references public.perfiles (id),
  creada_en timestamptz not null default now(),
  unique (clase, alumno)
);
create index on public.lista_espera (alumno);

create table public.movimientos_credito (
  id uuid primary key default gen_random_uuid(),
  alumno uuid not null references public.perfiles (id),
  mes date not null check (extract(day from mes) = 1),
  delta int not null check (delta <> 0),
  motivo text not null check (length(motivo) between 1 and 200),
  reserva uuid references public.reservas (id) on delete set null,
  autor uuid references public.perfiles (id),
  creado_en timestamptz not null default now()
);
create index on public.movimientos_credito (alumno, mes);
create index on public.movimientos_credito (reserva);

create table public.dias_cerrados (
  fecha date primary key,
  motivo text not null check (length(motivo) between 1 and 200)
);

create table public.configuracion (
  id boolean primary key default true check (id),
  horas_gratis int not null default 48,
  horas_costo_1 int not null default 24,
  horas_minimas int not null default 2,
  creditos_plan_1 int not null default 2 check (creditos_plan_1 >= 0),
  creditos_plan_2 int not null default 3 check (creditos_plan_2 >= 0),
  creditos_plan_3 int not null default 4 check (creditos_plan_3 >= 0),
  dias_gracia int not null default 10 check (dias_gracia >= 0),
  dias_baja_fijos int not null default 30,
  horas_espera_auto int not null default 12 check (horas_espera_auto >= 0),
  semanas_generadas int not null default 4 check (semanas_generadas between 1 and 12),
  dias_aviso_apto int not null default 30 check (dias_aviso_apto >= 0),
  constraint tramos_en_orden check (horas_gratis >= horas_costo_1 and horas_costo_1 >= horas_minimas and horas_minimas >= 0),
  constraint fijos_despues_de_gracia check (dias_baja_fijos >= dias_gracia)
);
insert into public.configuracion default values;

create table public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  destinatario uuid not null references public.perfiles (id) on delete cascade,
  tipo text not null check (tipo in ('reserva_confirmada', 'clase_cancelada', 'clase_modificada',
    'movido_por_admin', 'entro_desde_espera', 'lugar_liberado')),
  datos jsonb not null default '{}',
  creada_en timestamptz not null default now(),
  enviada_en timestamptz,
  intentos int not null default 0,
  proximo_intento timestamptz not null default now(),
  error text
);
create index notificaciones_pendientes on public.notificaciones (proximo_intento) where enviada_en is null;
create index on public.notificaciones (destinatario);

create table public.auditoria (
  id bigint generated always as identity primary key,
  autor uuid references public.perfiles (id),
  accion text not null,
  detalle jsonb not null default '{}',
  fecha timestamptz not null default now()
);
create index on public.auditoria (fecha);

-- Única fuente de la hora: los tests la reemplazan dentro de una transacción.
create function privado.ahora() returns timestamptz
language sql stable set search_path = '' as $$ select now() $$;

create function privado.hoy() returns date
language sql stable security definer set search_path = '' as $$
  select (privado.ahora() at time zone 'America/Argentina/Buenos_Aires')::date
$$;

create function privado.config() returns public.configuracion
language sql stable security definer set search_path = '' as $$ select c from public.configuracion c $$;

create function privado.esta_activo() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo)
$$;

create function privado.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.perfiles where id = auth.uid() and activo and rol = 'admin')
$$;

-- De la metadata del registro (la escribe el usuario) solo se toman los datos personales.
create function privado.crear_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombre, apellido, telefono) values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'nombre', '')), 80),
    left(trim(coalesce(new.raw_user_meta_data ->> 'apellido', '')), 80),
    nullif(left(trim(new.raw_user_meta_data ->> 'telefono'), 30), '')
  );
  return new;
end $$;

create trigger crear_perfil after insert on auth.users
  for each row execute function privado.crear_perfil();

alter table public.perfiles enable row level security;
alter table public.avisos enable row level security;
alter table public.actividades enable row level security;
alter table public.horarios enable row level security;
alter table public.clases enable row level security;
alter table public.turnos_fijos enable row level security;
alter table public.reservas enable row level security;
alter table public.lista_espera enable row level security;
alter table public.movimientos_credito enable row level security;
alter table public.dias_cerrados enable row level security;
alter table public.configuracion enable row level security;
alter table public.notificaciones enable row level security;
alter table public.auditoria enable row level security;
