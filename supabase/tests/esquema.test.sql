begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

select bag_eq(
  $$select tablename::text from pg_tables where schemaname = 'public'$$,
  array['perfiles','avisos','actividades','horarios','clases','turnos_fijos','reservas','lista_espera',
        'movimientos_credito','dias_cerrados','configuracion','notificaciones','auditoria'],
  'están las 13 tablas del spec y ninguna más');
select is_empty(
  $$select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','p') and not relrowsecurity$$,
  'todas las tablas tienen RLS');
select results_eq(
  $$select horas_gratis, horas_costo_1, horas_minimas, creditos_plan_1, creditos_plan_2, creditos_plan_3,
           dias_gracia, dias_baja_fijos, horas_espera_auto, semanas_generadas, dias_aviso_apto
    from public.configuracion$$,
  $$values (48, 24, 2, 2, 3, 4, 10, 30, 12, 4, 30)$$,
  'configuración con los valores del spec, en una sola fila');
select throws_ok($$insert into public.configuracion default values$$, '23505', null, 'no admite otra fila de configuración');
select throws_ok($$update public.configuracion set horas_costo_1 = 60$$, '23514', null, 'los tramos de horas van en orden');

-- Funciones: estas tres pruebas cuidan también las migraciones futuras.
create temp view funciones as
  select p.oid, p.pronamespace::regnamespace::text as esquema, p.proname::text as nombre, p.prosecdef, p.proconfig
  from pg_proc p
  where p.pronamespace in ('public'::regnamespace, 'privado'::regnamespace)
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');
select is_empty(
  $$select nombre from funciones where has_function_privilege('anon', oid, 'execute')$$,
  'anon no ejecuta ninguna función');
select is_empty(
  $$select nombre from funciones where not coalesce(proconfig @> array['search_path=""'], false)$$,
  'todas las funciones tienen search_path fijo');
select bag_eq(
  $$select nombre from funciones where esquema = 'privado' and has_function_privilege('authenticated', oid, 'execute')$$,
  array['es_admin','esta_activo','hoy'],
  'de privado, solo se ejecutan las que usan las políticas');
select is_empty(
  $$select table_name, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon','PUBLIC')$$,
  'anon no tiene permisos sobre ninguna tabla');

-- Perfil al registrarse
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.local',
   '{"nombre":"  Ana ","apellido":"Paz","telefono":"11 1234","rol":"admin","plan":3,"habilitado_hasta":"2099-01-01"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.local', '{}');
select results_eq(
  $$select nombre, apellido, telefono, rol, activo, plan::int, habilitado_hasta from public.perfiles where id = '00000000-0000-0000-0000-00000000000a'$$,
  $$values ('Ana', 'Paz', '11 1234', 'alumno', true, null::int, null::date)$$,
  'el perfil nace alumno y pendiente aunque la metadata pida otra cosa');
select ok(exists (select 1 from public.perfiles where id = '00000000-0000-0000-0000-00000000000b'), 'sin metadata también se crea');

select throws_ok($$update public.perfiles set plan = 4 where nombre = 'Ana'$$, '23514', null, 'no existe el plan 4');
select throws_ok($$update public.perfiles set habilitado_hasta = '2026-01-31' where nombre = 'Ana'$$, '23514', null, 'habilitado exige plan');

insert into public.actividades (id, nombre, color) values ('00000000-0000-0000-0000-0000000000ac', 'Funcional', '#e11d48');
select throws_ok(
  $$insert into public.horarios (actividad, dia_semana, hora, duracion_min, cupo) values ('00000000-0000-0000-0000-0000000000ac', 1, '18:00', 60, 0)$$,
  '23514', null, 'el cupo es mayor a cero');
insert into public.horarios (id, actividad, dia_semana, hora, duracion_min, cupo)
  values ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000ac', 1, '18:00', 60, 12);
select throws_ok(
  $$insert into public.clases (actividad, inicio, fin, cupo) values ('00000000-0000-0000-0000-0000000000ac', now(), now(), 5)$$,
  '23514', null, 'la clase termina después de empezar');
insert into public.clases (id, horario, fecha_origen, actividad, inicio, fin, cupo)
  values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000f1', '2026-01-05', '00000000-0000-0000-0000-0000000000ac', now(), now() + interval '1 hour', 12);
select throws_ok(
  $$insert into public.clases (horario, fecha_origen, actividad, inicio, fin, cupo) select horario, fecha_origen, actividad, inicio, fin, cupo from public.clases where id = '00000000-0000-0000-0000-0000000000c1'$$,
  '23505', null, 'una sola clase por horario y fecha');
insert into public.reservas (clase, alumno, origen) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'suelta');
select throws_ok(
  $$insert into public.reservas (clase, alumno, origen) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'fija')$$,
  '23505', null, 'una sola reserva por clase y alumno');
select throws_ok($$delete from public.actividades$$, '23503', null, 'no se borra una actividad con historial');

select * from finish();
rollback;
