begin;
\ir ayudas.psql
select plan(37);

select pg_temp.son_las('2026-03-02 10:00'); -- lunes
select pg_temp.alumno(1, 1), pg_temp.alumno(2, 2), pg_temp.alumno(3, 3), pg_temp.persona(4), pg_temp.alumno(5, 1), pg_temp.alumno(6, 1);
select pg_temp.horario(11, 1), pg_temp.horario(12, 3), pg_temp.horario(13, 5), pg_temp.horario(14, 4, '18:00', 1), pg_temp.horario(15, 2);

-- Alta
select is(pg_temp.fijar(4, '{11}'), 'NO_HABILITADO', 'pendiente');
select is(pg_temp.fijar(1, '{11,12}'), 'LIMITE_SEMANAL', 'más horarios que el plan');
select is(pg_temp.fijar(1, '{99}'), 'DATOS_INVALIDOS', 'horario inexistente');
select is_empty('select 1 from public.turnos_fijos', 'ninguno de esos guardó algo');
select is(pg_temp.fijar(1, '{11}'), 'todas', 'plan 1 fija uno');
select is(pg_temp.fechas(1), '02/03 09/03 16/03 23/03', 'reserva las 4 semanas, incluida la de hoy a la tarde');
select results_eq('select distinct origen from public.reservas', array['fija'], 'con origen fija');
select is_empty('select 1 from public.notificaciones', 'sin email por las reservas fijas');
select is(pg_temp.fijar(1, '{11,11}'), 'todas', 'repetir un horario no cuenta doble, y guardar lo mismo no cambia nada');
select is(pg_temp.fechas(1), '02/03 09/03 16/03 23/03', 'sigue igual');

-- Fechas que quedan afuera
update public.clases set cupo = 1 where id = pg_temp.clase_de(12, '2026-03-11');
insert into public.reservas (clase, alumno, origen) values (pg_temp.clase_de(12, '2026-03-11'), pg_temp.id(5), 'suelta');
update public.clases set cancelada = true where id = pg_temp.clase_de(12, '2026-03-18');
insert into public.reservas (clase, alumno, origen) values
  (pg_temp.clase_de(15, '2026-03-24'), pg_temp.id(2), 'suelta'), (pg_temp.clase_de(13, '2026-03-27'), pg_temp.id(2), 'suelta');
select is(pg_temp.fijar(2, '{12}'), '11/03 SIN_CUPO, 25/03 LIMITE_SEMANAL', 'informa la llena y la semana ya completa');
select is(pg_temp.fechas(2, 12), '04/03', 'y reserva las demás');

-- Cupo de fijos del horario
select is(pg_temp.fijar(3, '{14}'), 'todas', 'toma el único lugar fijo');
select is(pg_temp.fijar(6, '{14}'), 'SIN_CUPO', 'el horario no admite más fijos que su cupo');

-- Cambio: martes 3 a las 19:00. La clase del jueves 5 a las 18:00 está a 47 h.
select pg_temp.son_las('2026-03-03 19:00');
select is(pg_temp.fijar(1, '{14}'), 'SIN_CUPO', 'destino completo');
select is(pg_temp.fijos(1)::text || pg_temp.fechas(1), '{11}02/03 09/03 16/03 23/03', 'no cambia nada');
select is(pg_temp.fijar(3, '{13}'), 'todas', 'cambia jueves por viernes');
select is(pg_temp.fechas(3, 14), '05/03', 'la clase a menos de 48 h queda como estaba');
select is(pg_temp.fechas(3, 13), '06/03 13/03 20/03 27/03', 'el resto pasa al horario nuevo (plan 3: entra también el 6)');
select is(pg_temp.fijos(3), '{13}', 'el turno fijo es el nuevo');
select is_empty('select 1 from public.movimientos_credito', 'sin costo');
select is(pg_temp.fijar(1, '{14}'), 'todas', 'el lugar fijo liberado lo puede tomar otro');
select is(pg_temp.fechas(1), '02/03 12/03 19/03 26/03', 'solo a 48 h o más; la del 5 ni se intenta');

-- Una fecha cancelada a mano no se recrea, y las sueltas no se tocan
select pg_temp.soy(3);
select public.cancelar((select id from public.reservas where clase = pg_temp.clase_de(13, '2026-03-20') and alumno = pg_temp.id(3)), 0, false);
insert into public.reservas (clase, alumno, origen) values (pg_temp.clase_de(11, '2026-03-16'), pg_temp.id(3), 'suelta');
select is(pg_temp.fijar(3, '{13,12}'), '11/03 SIN_CUPO', 'agregar un horario conserva el otro e informa solo lo nuevo');
select is(pg_temp.fechas(3, 13), '06/03 13/03 27/03', 'la cancelada del 20 no vuelve');
select is(pg_temp.fijar(3, '{12}'), 'todas', 'quita el viernes');
select is(pg_temp.fijar(3, '{12,13}'), 'todas', 'y lo vuelve a elegir');
select is(pg_temp.fechas(3, 13), '06/03 13/03 27/03', 'la cancelada del 20 sigue sin volver');
select is(pg_temp.fijar(3, '{}'), 'todas', 'puede dejar todos');
select is(pg_temp.fechas(3), '05/03 16/03', 'quedan la cercana y la suelta');

-- Generación con turnos fijos (criterio 5 con reservas)
update public.perfiles set habilitado_hasta = '2026-03-31' where id = pg_temp.id(1);
select pg_temp.son_las('2026-03-10 03:00');
select ok(privado.generar_clases() > 0, 'se generan clases nuevas');
select is(pg_temp.fechas(1, 14), '12/03 19/03 26/03 02/04', 'con sus reservas fijas');
select pg_temp.soy(1);
select public.cancelar((select id from public.reservas where clase = pg_temp.clase_de(14, '2026-04-02')), 0, false);
select is(privado.generar_clases(), 0, 'correr de nuevo no agrega clases');
select is(pg_temp.fechas(1, 14), '12/03 19/03 26/03', 'ni revive la reserva cancelada');
select pg_temp.son_las('2026-03-18 03:00');
select privado.generar_clases();
select is(pg_temp.fechas(1, 14), '12/03 19/03 26/03 09/04', 'hasta el último día de gracia (10/04)');
select pg_temp.son_las('2026-03-25 03:00');
select privado.generar_clases();
select is(pg_temp.fechas(1, 14), '12/03 19/03 26/03 09/04', 'pero no más allá');

-- Lo que ve para elegir
select results_eq($$select horario, lugares, mio from public.horarios_para_fijar()$$,
  $$values (pg_temp.id(11), 10, false), (pg_temp.id(15), 10, false), (pg_temp.id(12), 9, false), (pg_temp.id(14), 0, true), (pg_temp.id(13), 10, false)$$,
  'horarios en orden, con lugares fijos libres y cuáles son míos');

select * from finish();
rollback;
