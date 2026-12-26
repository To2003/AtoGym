begin;
\ir ayudas.psql
select plan(57);

select pg_temp.son_las('2026-03-02 10:00'); -- lunes
select pg_temp.persona(99, 'admin'), pg_temp.alumno(1, 1), pg_temp.alumno(2, 2), pg_temp.alumno(3, 3), pg_temp.persona(4), pg_temp.alumno(5, 3);
select pg_temp.clase(1, '2026-03-04 18:00', 1), pg_temp.clase(2, '2026-03-05 18:00', 1), pg_temp.clase(3, '2026-03-06 18:00'),
  pg_temp.clase(4, '2026-03-02 08:00'), pg_temp.clase(5, '2026-03-02 20:00'), pg_temp.clase(6, '2026-03-02 11:00');
create function pg_temp.error_de(p_sql text) returns text language plpgsql as $$
declare v_detalle text;
begin
  execute p_sql;
  return 'bien';
exception when raise_exception then
  get stacked diagnostics v_detalle = pg_exception_detail;
  return trim(sqlerrm || ' ' || v_detalle);
end $$;
select pg_temp.soy(99);

-- admin_reservar
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(1), pg_temp.id(1))$$), 'bien', 'anota a un alumno');
select is((select origen from public.reservas where alumno = pg_temp.id(1)), 'admin', 'queda como anotado por la admin');
select is((select count(*)::int from public.notificaciones where tipo = 'reserva_confirmada' and destinatario = pg_temp.id(1)), 1, 'y se le avisa');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(2), pg_temp.id(1))$$), 'SIN_CUPO', 'el sobrecupo pide confirmación');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(2), pg_temp.id(1), true)$$), 'bien', 'confirmado, entra');
select is(privado.anotados(pg_temp.id(1)), 2, 'por encima del cupo');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(1), pg_temp.id(3))$$), 'LIMITE_SEMANAL', 'pasar el plan pide confirmación');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(3), pg_temp.id(2))$$), 'bien', 'llena la clase 2');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(1), pg_temp.id(2))$$), 'LIMITE_SEMANAL SIN_CUPO', 'si pasa las dos cosas, avisa las dos');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(1), pg_temp.id(3), true)$$), 'bien', 'confirmado, pasa el plan');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(4), pg_temp.id(3), true)$$), 'NO_HABILITADO', 'a un pendiente no se lo anota ni forzando');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(1), pg_temp.id(3), true)$$), 'YA_RESERVADA', 'ni dos veces en la misma');
select is(pg_temp.error_de($$select public.admin_reservar(pg_temp.id(5), pg_temp.id(4), true)$$), 'FUERA_DE_PLAZO', 'ni en una clase que empezó');

-- admin_mover
insert into public.lista_espera (clase, alumno) values (pg_temp.id(2), pg_temp.id(5));
create function pg_temp.res(p_clase int, p_alumno int) returns uuid language sql as
  $$ select id from public.reservas where clase = pg_temp.id(p_clase) and alumno = pg_temp.id(p_alumno) $$;
select is(pg_temp.error_de($$select public.admin_mover(pg_temp.res(2, 3), pg_temp.id(1))$$), 'SIN_CUPO', 'mover a una llena pide confirmación');
select is(pg_temp.estado(2, 3), 'reservada', 'y si falla no toca nada');
select is(pg_temp.error_de($$select public.admin_mover(pg_temp.res(2, 3), pg_temp.id(3))$$), 'bien', 'mueve');
select is(array[pg_temp.estado(2, 3), pg_temp.estado(3, 3)], array['liberada', 'reservada'], 'libera una y ocupa la otra');
select is(privado.saldo(pg_temp.id(3)), 4, 'sin costo');
select is(pg_temp.estado(2, 5), 'reservada', 'el lugar liberado va para la espera');
select is((select datos -> 'anterior' ->> 'clase' from public.notificaciones where tipo = 'movido_por_admin'), pg_temp.id(2)::text, 'avisa de dónde a dónde');
select is(pg_temp.error_de($$select public.admin_mover(pg_temp.res(2, 3), pg_temp.id(1), true)$$), 'DATOS_INVALIDOS', 'una reserva cancelada no se mueve');

-- admin_quitar
insert into public.lista_espera (clase, alumno) values (pg_temp.id(2), pg_temp.id(3));
select public.admin_quitar(pg_temp.res(2, 5));
select is(array[pg_temp.estado(2, 5), pg_temp.estado(2, 3)], array['liberada', 'reservada'], 'quitar libera la semana y da paso a la espera');
select is(privado.saldo(pg_temp.id(5)), 4, 'sin costo');

-- marcar_asistencia
select pg_temp.reserva(4, 2), pg_temp.reserva(5, 5);
select public.marcar_asistencia(pg_temp.id(4002), 'presente');
select is((select asistencia from public.reservas where id = pg_temp.id(4002)), 'presente', 'marca presente');
select public.marcar_asistencia(pg_temp.id(4002), 'ausente');
select is((select asistencia from public.reservas where id = pg_temp.id(4002)), 'ausente', 'se corrige');
select public.marcar_asistencia(pg_temp.id(4002), null);
select is((select asistencia from public.reservas where id = pg_temp.id(4002)), null, 'y se borra');
select is(pg_temp.error_de($$select public.marcar_asistencia(pg_temp.id(5005), 'presente')$$), 'bien', 'antes de empezar, si es hoy');
select is(pg_temp.error_de($$select public.marcar_asistencia(pg_temp.res(3, 3), 'presente')$$), 'FUERA_DE_PLAZO', 'no en un día que no llegó');
select is(pg_temp.error_de($$select public.marcar_asistencia(pg_temp.res(3, 3), 'tarde')$$), 'DATOS_INVALIDOS', 'solo presente o ausente');
select is(pg_temp.error_de($$select public.marcar_asistencia(pg_temp.res(2, 5), 'presente')$$), 'DATOS_INVALIDOS', 'no en una reserva cancelada');

-- ajustar_creditos
select is(public.ajustar_creditos(pg_temp.id(1), 2, 'Cumpleaños'), 4, 'suma y devuelve el saldo');
select is(public.ajustar_creditos(pg_temp.id(1), -4, 'Corrección'), 0, 'resta hasta 0');
select is(pg_temp.error_de($$select public.ajustar_creditos(pg_temp.id(1), -1, 'x')$$), 'SIN_CREDITOS', 'nunca queda negativo');
select is(pg_temp.error_de($$select public.ajustar_creditos(pg_temp.id(1), 1, ' ')$$), 'DATOS_INVALIDOS', 'pide motivo');
select is(pg_temp.error_de($$select public.ajustar_creditos(pg_temp.id(1), 0, 'x')$$), 'DATOS_INVALIDOS', 'y una cantidad');
select results_eq($$select motivo, autor from public.movimientos_credito where alumno = pg_temp.id(1) and delta = 2$$,
  $$values ('Cumpleaños', pg_temp.id(99))$$, 'el movimiento dice por qué y quién');
select pg_temp.gastar(5, '2026-03-01', -4);
update public.perfiles set plan = 1 where id = pg_temp.id(5); -- bajó de plan: la cuenta da -2 y se muestra 0
select is(public.ajustar_creditos(pg_temp.id(5), 1, 'Regalo'), 1, 'después de bajar de plan, sumar 1 da 1');
select is(privado.saldo(pg_temp.id(5)), 1, 'y es lo que ve el alumno');

-- cargar_apto
select public.cargar_apto(pg_temp.id(1), '2026-03-20');
select results_eq($$select apto_vence, apto_por_vencer from public.admin_alumnos() where id = pg_temp.id(1)$$, $$values ('2026-03-20'::date, true)$$, 'carga el apto');

-- baja y reactivar
update public.perfiles set plan = 3 where id = pg_temp.id(5);
select pg_temp.horario(20, 6), pg_temp.horario(21, 7);
select pg_temp.fijar(3, array[20]), pg_temp.fijar(2, array[21]);
select pg_temp.soy(99);
insert into public.lista_espera (clase, alumno) values (pg_temp.id(2), pg_temp.id(5)), (pg_temp.id(1), pg_temp.id(3));
select pg_temp.reserva(4, 3);
update public.reservas set asistencia = 'presente' where id = pg_temp.id(4003);
select public.baja_alumno(pg_temp.id(3));
select is((select activo from public.perfiles where id = pg_temp.id(3)), false, 'da de baja');
select results_eq($$select clase, asistencia from public.reservas where alumno = pg_temp.id(3) and estado = 'reservada'$$,
  $$values (pg_temp.id(4), 'presente')$$, 'libera lo futuro y conserva el historial');
select is(pg_temp.estado(2, 5), 'reservada', 'su lugar va para la espera');
select ok(pg_temp.fijos(3) = '{}' and not exists (select 1 from public.lista_espera where alumno = pg_temp.id(3)), 'terminan sus turnos fijos y sus esperas');
select is(pg_temp.fijos(2), array[21], 'los de otros siguen');
select is(pg_temp.error_de($$select public.baja_alumno(pg_temp.id(3))$$), 'DATOS_INVALIDOS', 'no dos veces');
select is(pg_temp.error_de($$select public.baja_alumno(pg_temp.id(99))$$), 'DATOS_INVALIDOS', 'ni a una misma');
select public.reactivar_alumno(pg_temp.id(3));
select ok((select activo and plan = 3 from public.perfiles where id = pg_temp.id(3)), 'al reactivar conserva plan y vencimiento');
select is(pg_temp.fijar(3, array[20]), 'todas', 'y puede volver a elegir sus turnos fijos, con todas las fechas');
select pg_temp.soy(99);

-- admin_alumnos
select results_eq($$select email, plan, estado_cuota, saldo from public.admin_alumnos() where id in (pg_temp.id(2), pg_temp.id(4)) order by email$$,
  $$values ('persona2@test.local', 2, 'al_dia', 3), ('persona4@test.local', null::int, 'pendiente', 0)$$, 'lista a todos con su estado');
update public.perfiles set habilitado_hasta = '2026-03-09' where id = pg_temp.id(1);
update public.perfiles set habilitado_hasta = '2026-03-10' where id = pg_temp.id(2);
select results_eq($$select cuota_por_vencer from public.admin_alumnos() where id in (pg_temp.id(1), pg_temp.id(2)) order by email$$, array[true, false], 'por vencer: 7 días');

-- ocupacion
select pg_temp.horario(30, 1, '09:00', 4), pg_temp.horario(31, 2, '09:00', 4);
insert into public.reservas (clase, alumno, origen) select pg_temp.clase_de(30, '2026-03-09'), pg_temp.id(x), 'admin' from unnest(array[1, 2, 5]) x;
insert into public.reservas (clase, alumno, origen) select pg_temp.clase_de(30, '2026-03-16'), pg_temp.id(x), 'admin' from unnest(array[1, 2]) x;
update public.clases set cancelada = true where horario = pg_temp.id(31);
select pg_temp.son_las('2026-03-16 12:00');
select results_eq($$select clases, porcentaje from public.ocupacion() where horario in (pg_temp.id(30), pg_temp.id(31))$$,
  $$values (2, 63), (0, null::int)$$, 'promedia lo dictado, y sin clases no inventa');
select pg_temp.son_las('2026-04-08 12:00');
select is((select clases from public.ocupacion() where horario = pg_temp.id(30)), 2, 'solo las últimas 4 semanas'); -- 16 y 23/3 entran, 9/3 no

select bag_eq($$select distinct accion from public.auditoria where autor = pg_temp.id(99)$$,
  array['admin_reservar', 'admin_mover', 'admin_quitar', 'marcar_asistencia', 'ajustar_creditos', 'cargar_apto', 'baja_alumno', 'reactivar_alumno'],
  'todo queda en auditoría con su autor');

-- La agenda del alumno llega hasta donde se generan clases
update public.configuracion set semanas_generadas = 6;
select pg_temp.soy(1);
select is((select agenda_hasta from public.mi_resumen()), privado.hoy() + 41, 'dice hasta cuándo hay clases');
select lives_ok($$select * from public.agenda(privado.hoy())$$, 'y la agenda las trae sin pedir un límite');

-- Un alumno no usa nada del panel
select results_eq($$select distinct pg_temp.error_de(q) from unnest(array[
  'select public.crear_clase(null, null, null, null, null, null)', 'select public.editar_clase(null, null, null, null, null)',
  'select public.cancelar_clase(pg_temp.id(1), null, true)', 'select public.cerrar_dias(privado.hoy(), privado.hoy(), null, true)',
  'select public.admin_reservar(pg_temp.id(1), pg_temp.id(1), true)',
  'select public.admin_mover(pg_temp.id(5005), pg_temp.id(1), true)', 'select public.admin_quitar(pg_temp.id(5005))',
  'select public.marcar_asistencia(pg_temp.id(5005), null)', 'select public.ajustar_creditos(pg_temp.id(1), 5, ''x'')',
  'select public.cargar_apto(pg_temp.id(1), null)', 'select public.baja_alumno(pg_temp.id(2))', 'select public.reactivar_alumno(pg_temp.id(2))',
  'select * from public.admin_alumnos()', 'select * from public.ocupacion()',
  'select * from public.registrar_pago(pg_temp.id(1), privado.hoy(), 3)', 'select public.guardar_horario(null, null, 1, null, 1, 1, null, true)']) q$$,
  array['NO_AUTORIZADO'], 'un alumno recibe NO_AUTORIZADO en las 16 funciones de admin');
select is_empty($$select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%es_admin()%' and p.prosrc not like '%NO_AUTORIZADO%'$$,
  'ninguna función pregunta por el rol sin rechazar');

select * from finish();
rollback;
