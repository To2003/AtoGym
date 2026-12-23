begin;
\ir ayudas.psql
select plan(30);

select pg_temp.son_las('2026-03-02 10:00'); -- lunes
select pg_temp.persona(1, 'admin'), pg_temp.persona(2), pg_temp.alumno(3, 1), pg_temp.alumno(4, 1);
select pg_temp.horario(11, 1), pg_temp.horario(12, 3), pg_temp.horario(13, 5);
create function pg_temp.pagar(p_alumno int, p_hasta date, p_plan int, p_quitar int[] default '{}') returns text language plpgsql as $$
begin
  perform pg_temp.soy(1);
  perform public.registrar_pago(pg_temp.id(p_alumno), p_hasta, p_plan, (select coalesce(array_agg(pg_temp.id(x)), '{}') from unnest(p_quitar) x));
  return 'ok';
exception when raise_exception then return sqlerrm;
end $$;

-- Pago
select pg_temp.soy(3);
select throws_ok($$select public.registrar_pago(pg_temp.id(3), '2099-01-01', 3, '{}')$$, 'P0001', 'NO_AUTORIZADO', 'un alumno no puede');
select is(pg_temp.pagar(2, '2026-03-31', 4), 'DATOS_INVALIDOS', 'plan inexistente');
select is(pg_temp.pagar(2, null, 1), 'DATOS_INVALIDOS', 'sin fecha');
select is(pg_temp.pagar(99, '2026-03-31', 1), 'DATOS_INVALIDOS', 'alumno inexistente');
select is(pg_temp.pagar(2, '2026-03-15', 3), 'ok', 'registra el pago');
select is((select plan || ' ' || habilitado_hasta from public.perfiles where id = pg_temp.id(2)), '3 2026-03-15', 'define plan y vencimiento');
select is(pg_temp.fijar(2, '{11,12,13}'), '27/03 NO_HABILITADO', 'fija tres; más allá de la gracia (25/03) no reserva');
select is(pg_temp.pagar(2, '2026-04-30', 3), 'ok', 'renueva');
select is(pg_temp.fechas(2, 13), '06/03 13/03 20/03 27/03', 'al renovar completa las reservas fijas del período');

-- Criterio 9: bajar de 3 a 1
insert into public.reservas (clase, alumno, origen) values (pg_temp.clase_de(13, '2026-03-13'), pg_temp.id(4), 'suelta');
delete from public.reservas where alumno = pg_temp.id(2) and clase = pg_temp.clase_de(12, '2026-03-18');
insert into public.reservas (clase, alumno, origen) values (pg_temp.clase_de(12, '2026-03-18'), pg_temp.id(2), 'suelta');
select is(pg_temp.pagar(2, '2026-04-30', 1), 'SOBRAN_FIJOS', 'sin elegir cuáles quitar, no guarda');
select is(pg_temp.pagar(2, '2026-04-30', 1, '{11}'), 'SOBRAN_FIJOS', 'quitando uno solo, tampoco');
select is((select plan::int from public.perfiles where id = pg_temp.id(2)) || pg_temp.fijos(2)::text, '3{11,12,13}', 'y no cambió nada');
select is(pg_temp.pagar(2, '2026-04-30', 1, '{11,12}'), 'ok', 'dejando uno, guarda');
select is(pg_temp.fijos(2), '{13}', 'queda un turno fijo');
select is(pg_temp.fechas(2, 11) || pg_temp.fechas(2, 12), '18/03', 'borra las clases futuras de los que quitó, aun a menos de 48 h; la suelta queda');
select is(pg_temp.fechas(2, 13), '06/03 13/03 20/03 27/03', 'las del que conserva, también');
select is_empty('select 1 from public.movimientos_credito', 'sin costo');
select is(pg_temp.pagar(2, '2026-04-30', 2), 'ok', 'subir de plan no pide nada');
select results_eq($$select distinct autor, accion from public.auditoria$$, $$values (pg_temp.id(1), 'registrar_pago')$$, 'queda registrado');

-- Vencimientos. El 3 paga hasta el 28/02: la gracia termina el 10/03 y los fijos caen el 30/03.
update public.perfiles set habilitado_hasta = '2026-02-28' where id = pg_temp.id(3);
insert into public.turnos_fijos (alumno, horario, desde) values (pg_temp.id(3), pg_temp.id(12), '2026-01-01');
insert into public.reservas (clase, alumno, origen, estado, ocupa_semana, cancelada_en) values
  (pg_temp.clase_de(12, '2026-03-04'), pg_temp.id(3), 'fija', 'reservada', true, null),
  (pg_temp.clase_de(12, '2026-03-11'), pg_temp.id(3), 'fija', 'reservada', true, null),
  (pg_temp.clase_de(12, '2026-03-18'), pg_temp.id(3), 'fija', 'cancelada', false, now()),
  (pg_temp.clase_de(12, '2026-03-25'), pg_temp.id(3), 'fija', 'reservada', true, null);
insert into public.lista_espera (clase, alumno) values (pg_temp.clase_de(13, '2026-03-27'), pg_temp.id(3));
select pg_temp.son_las('2026-03-10 03:00');
select privado.aplicar_vencimientos();
select is(pg_temp.fechas(3), '04/03 11/03 25/03', 'el último día de gracia no pasa nada');
select pg_temp.son_las('2026-03-11 02:50');
select privado.aplicar_vencimientos();
select is(pg_temp.fechas(3), '04/03', 'al día siguiente borra las futuras y deja el historial');
select is_empty($$select 1 from public.lista_espera$$, 'y lo saca de las listas de espera');
select is(pg_temp.fijos(3), '{12}', 'conserva su turno fijo');
select is(pg_temp.fechas(2, 13), '06/03 13/03 20/03 27/03', 'no toca a los que están al día');
select is(privado.aplicar_vencimientos(), 0, 'correr de nuevo da lo mismo');
select is(pg_temp.pagar(3, '2026-04-30', 1), 'ok', 'vuelve a pagar');
select is(pg_temp.fechas(3), '04/03 11/03 25/03', 'recupera sus fechas fijas, menos la que había cancelado');
update public.perfiles set habilitado_hasta = '2026-02-28' where id = pg_temp.id(3);
select pg_temp.son_las('2026-03-29 02:50');
select privado.aplicar_vencimientos();
select is(pg_temp.fijos(3), '{12}', 'a los 29 días todavía conserva el turno fijo');
select pg_temp.son_las('2026-03-30 02:50');
select privado.aplicar_vencimientos();
select is(pg_temp.fijos(3), '{}', 'a los 30 lo pierde');

select results_eq($$select jobname::text, schedule from cron.job where jobname <> 'enviar-notificaciones' order by jobname$$,
  $$values ('aplicar-vencimientos', '50 5 * * *'), ('generar-clases', '0 6 * * *')$$, 'corre todos los días antes de generar clases');

select * from finish();
rollback;
