begin;
\ir ayudas.psql
select plan(33);

select pg_temp.son_las('2026-03-02 10:00'); -- lunes
select pg_temp.persona(1, 'admin'), pg_temp.persona(2), pg_temp.persona(3), pg_temp.persona(4);
insert into public.actividades (id, nombre, color, activa) values
  (pg_temp.id(1), 'Funcional', '#e11d48', true), (pg_temp.id(2), 'Yoga', '#00aa88', true), (pg_temp.id(3), 'Vieja', '#000000', false);
create function pg_temp.guardar(p_id uuid, p_act int default 1, dia int default 1, hora time default '18:00', dur int default 60,
  cupo int default 12, profe text default 'Leo', activo boolean default true) returns uuid language sql as
  $$ select public.guardar_horario(p_id, pg_temp.id(p_act), dia, hora, dur, cupo, profe, activo) $$;

-- Permisos y validación
select pg_temp.soy(2);
select throws_ok($$select pg_temp.guardar(null)$$, 'P0001', 'NO_AUTORIZADO', 'un alumno no puede');
select set_config('request.jwt.claims', '', true);
select throws_ok($$select pg_temp.guardar(null)$$, 'P0001', 'NO_AUTORIZADO', 'sin sesión tampoco');
select pg_temp.soy(1);
select throws_ok($$select pg_temp.guardar(null, cupo => 0)$$, 'P0001', 'DATOS_INVALIDOS', 'cupo cero');
select throws_ok($$select pg_temp.guardar(null, dia => 8)$$, 'P0001', 'DATOS_INVALIDOS', 'día inexistente');
select throws_ok($$select pg_temp.guardar(null, dur => 0)$$, 'P0001', 'DATOS_INVALIDOS', 'duración cero');
select throws_ok($$select pg_temp.guardar(null, hora => null)$$, 'P0001', 'DATOS_INVALIDOS', 'sin hora');
select throws_ok($$select pg_temp.guardar(null, p_act => 3)$$, 'P0001', 'DATOS_INVALIDOS', 'actividad inactiva');
select throws_ok($$select pg_temp.guardar(null, p_act => 9)$$, 'P0001', 'DATOS_INVALIDOS', 'actividad inexistente');
select throws_ok($$select pg_temp.guardar(null, activo => false)$$, 'P0001', 'DATOS_INVALIDOS', 'no se crea ya desactivado');
select throws_ok($$select pg_temp.guardar(pg_temp.id(99))$$, 'P0001', 'DATOS_INVALIDOS', 'horario inexistente');
select is_empty('select 1 from public.horarios', 'nada de eso guardó algo');

-- Alta
create temp table h as select pg_temp.guardar(null, profe => '  ') as id;
select is((select count(*)::int from public.clases where horario = (select id from h)), 4, 'al crear genera las 4 semanas');
select is((select profe from public.horarios), null, 'un profe en blanco queda vacío');

-- Clases del 2, 9, 16 y 23. El 9 está editada a mano; el 16, cancelada.
create temp view c as select * from public.clases where horario = (select id from h);
update public.clases set editada_a_mano = true, inicio = '2026-03-09 20:00-03', fin = '2026-03-09 21:00-03' where fecha_origen = '2026-03-09';
update public.clases set cancelada = true where fecha_origen = '2026-03-16';
insert into public.clases (horario, fecha_origen, actividad, inicio, fin, cupo)
  values ((select id from h), '2026-02-23', pg_temp.id(1), '2026-02-23 18:00-03', '2026-02-23 19:00-03', 12);
insert into public.reservas (clase, alumno, origen) select id, pg_temp.id(2), 'fija' from c where not cancelada;
insert into public.reservas (clase, alumno, origen) select id, pg_temp.id(3), 'suelta' from c where fecha_origen = '2026-03-23';
insert into public.turnos_fijos (alumno, horario, desde) select pg_temp.id(2), id, '2026-02-01' from h;

-- Sin cambios
select pg_temp.guardar((select id from h), profe => null);
select is_empty('select 1 from public.notificaciones', 'guardar sin cambios no avisa a nadie');

-- Cambio de hora
select pg_temp.guardar((select id from h), hora => '19:00', profe => null);
select results_eq(
  $$select fecha_origen, pg_temp.ba(inicio)::time, pg_temp.ba(fin)::time, modificada_en is not null from c order by 1$$,
  $$values ('2026-02-23'::date, '18:00'::time, '19:00'::time, false),
           ('2026-03-02', '19:00', '20:00', true),
           ('2026-03-09', '20:00', '21:00', false),
           ('2026-03-16', '18:00', '19:00', false),
           ('2026-03-23', '19:00', '20:00', true)$$,
  'mueve las futuras y respeta pasadas, editadas a mano y canceladas');
select results_eq(
  $$select destinatario, tipo, jsonb_array_length(datos -> 'clases') from public.notificaciones order by 1$$,
  $$values (pg_temp.id(2), 'clase_modificada', 2), (pg_temp.id(3), 'clase_modificada', 1)$$,
  'un solo aviso por persona, con todas sus clases afectadas');
select is(
  (select datos #> '{clases,0}' from public.notificaciones where destinatario = pg_temp.id(3)),
  jsonb_build_object('clase', (select id from c where fecha_origen = '2026-03-23'), 'actividad', 'Funcional',
    'inicio_anterior', '2026-03-23 18:00-03'::timestamptz, 'inicio', '2026-03-23 19:00-03'::timestamptz,
    'fin', '2026-03-23 20:00-03'::timestamptz, 'cupo', 12, 'profe', null),
  'el aviso trae la hora anterior y la nueva');
delete from public.notificaciones;

-- Una hora que hoy ya pasó no mueve la clase de hoy
select pg_temp.guardar((select id from h), hora => '09:00', profe => null);
select is((select pg_temp.ba(inicio) from c where fecha_origen = '2026-03-02'), '2026-03-02 19:00', 'la de hoy queda como estaba');
select is((select pg_temp.ba(inicio) from c where fecha_origen = '2026-03-23'), '2026-03-23 09:00', 'las demás se mueven');
delete from public.notificaciones;

-- Cupo y profe
update public.clases set modificada_en = null;
select pg_temp.guardar((select id from h), hora => '09:00', cupo => 1, profe => 'Mara');
select is((select array[cupo::text, profe, modificada_en::text] from c where fecha_origen = '2026-03-23'), array['1', 'Mara', null],
  'cambia cupo y profe, y no habilita la cancelación gratis');
select is((select count(*)::int from public.reservas r join c on c.id = r.clase where fecha_origen = '2026-03-23' and estado = 'reservada'), 2,
  'bajar el cupo no saca a nadie');
select is((select count(*)::int from public.notificaciones), 2, 'pero avisa a los anotados');
delete from public.notificaciones;

-- Lo que no se edita
select throws_ok($$select pg_temp.guardar((select id from h), dia => 2)$$, 'P0001', 'DATOS_INVALIDOS', 'no se cambia el día');
select throws_ok($$select pg_temp.guardar((select id from h), p_act => 2)$$, 'P0001', 'DATOS_INVALIDOS', 'no se cambia la actividad');

-- Desactivar. La persona 4 había cancelado tarde y perdido su clase.
insert into public.reservas (clase, alumno, origen, estado, cancelada_en, ocupa_semana)
  select id, pg_temp.id(4), 'suelta', 'cancelada', privado.ahora(), true from c where fecha_origen = '2026-03-23';
insert into public.lista_espera (clase, alumno) select id, pg_temp.id(3) from c where fecha_origen = '2026-03-02';
select pg_temp.guardar((select id from h), activo => false);
select results_eq($$select fecha_origen from c where not cancelada$$, $$values ('2026-02-23'::date)$$, 'cancela todas las futuras y deja las pasadas');
select is((select hasta from public.turnos_fijos), '2026-03-02'::date, 'termina los turnos fijos');
select results_eq(
  $$select c.fecha_origen, r.estado, r.ocupa_semana from public.reservas r join c on c.id = r.clase where alumno = pg_temp.id(2) order by 1$$,
  $$values ('2026-02-23'::date, 'reservada', true), ('2026-03-02', 'cancelada', false), ('2026-03-09', 'cancelada', false), ('2026-03-23', 'cancelada', false)$$,
  'libera la semana de los anotados y conserva el historial');
select is((select ocupa_semana from public.reservas where alumno = pg_temp.id(4)), false, 'también a quien la había perdido, sin mandarle aviso');
select is_empty('select 1 from public.lista_espera', 'descarta la lista de espera');
select results_eq(
  $$select destinatario, tipo, jsonb_array_length(datos -> 'clases') from public.notificaciones order by 1$$,
  $$values (pg_temp.id(2), 'clase_cancelada', 3), (pg_temp.id(3), 'clase_cancelada', 1)$$,
  'un solo aviso de cancelación por persona');
select throws_ok($$select pg_temp.guardar((select id from h))$$, 'P0001', 'DATOS_INVALIDOS', 'desactivar es definitivo');
select is(privado.generar_clases(), 0, 'y no vuelve a generar');
select results_eq(
  $$select distinct autor, accion from public.auditoria$$, $$values (pg_temp.id(1), 'guardar_horario')$$, 'queda registrado quién lo hizo');

select * from finish();
rollback;
