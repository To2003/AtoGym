begin;
\ir ayudas.psql
select plan(25);

select pg_temp.son_las('2026-03-02 18:00'); -- lunes
select pg_temp.alumno(1, 2), pg_temp.alumno(2, 2);
-- A 48 h, 47 h, 23 h y 1 h
select pg_temp.clase(1, '2026-03-04 18:00'), pg_temp.clase(2, '2026-03-04 17:00'), pg_temp.clase(3, '2026-03-03 17:00'),
  pg_temp.clase(4, '2026-03-02 19:00'), pg_temp.clase(5, '2026-03-07 10:00'), pg_temp.clase(6, '2026-03-02 18:00');
create function pg_temp.cancelar(p_clase int, p_costo int, p_pierde boolean default false, p_alumno int default 1) returns text language plpgsql as $$
begin
  perform pg_temp.soy(p_alumno);
  perform public.cancelar(pg_temp.id(p_clase * 1000 + p_alumno), p_costo, p_pierde);
  return pg_temp.estado(p_clase, p_alumno) || ', saldo ' || privado.saldo(pg_temp.id(p_alumno));
exception when raise_exception then return sqlerrm;
end $$;
create function pg_temp.reservar(p_clase int) returns text language plpgsql as $$
begin
  perform public.reservar(pg_temp.id(p_clase)); return 'ok';
exception when raise_exception then return sqlerrm;
end $$;

select pg_temp.reserva(1, 1);
select is(pg_temp.cancelar(1, 0), 'liberada, saldo 3', 'a 48 h: gratis y libera la semana');
select is_empty('select 1 from public.movimientos_credito', 'sin movimiento de créditos');

select pg_temp.reserva(2, 1);
select is(pg_temp.cancelar(2, 1), 'liberada, saldo 2', 'a 47 h: descuenta 1 y libera');
select results_eq($$select alumno, mes, delta, reserva, autor from public.movimientos_credito$$,
  $$values (pg_temp.id(1), '2026-03-01'::date, -1, pg_temp.id(2001), pg_temp.id(1))$$, 'el movimiento queda en el mes de la acción');
select is(pg_temp.cancelar(2, 1), 'liberada, saldo 2', 'cancelar dos veces no cobra de nuevo');
select is_empty('select 1 from public.notificaciones', 'cancelar no manda email');

select pg_temp.reserva(3, 1);
select results_eq($$select costo, saldo, puede_cambiar, pierde_clase from public.cotizar_cambio(pg_temp.id(3001))$$, $$values (2, 2, true, false)$$, 'cotización a 23 h');
select is(pg_temp.cancelar(3, 1), 'COSTO_CAMBIO', 'si vio otro costo, no cancela');
select is(pg_temp.estado(3, 1) || privado.saldo(pg_temp.id(1)), 'reservada2', 'y nada cambió');
select is(pg_temp.cancelar(3, 2), 'liberada, saldo 0', 'a 23 h: descuenta 2');

-- Criterio 3: sin saldo, la pierde
update public.reservas set estado = 'reservada', ocupa_semana = true, cancelada_en = null where id in (pg_temp.id(1001), pg_temp.id(3001));
select results_eq($$select costo, saldo, puede_cambiar, pierde_clase from public.cotizar_cambio(pg_temp.id(3001))$$, $$values (2, 0, false, true)$$, 'sin saldo: no puede cambiar y la pierde');
select is(pg_temp.cancelar(3, 2, false), 'COSTO_CAMBIO', 'si no le avisamos que la pierde, no cancela');
select is(pg_temp.cancelar(3, 2, true), 'perdida, saldo 0', 'sin saldo: no descuenta y sigue contando');
select is(pg_temp.reservar(5), 'LIMITE_SEMANAL', 'criterio 3: con plan 2 no puede reservar otra esa semana');
select is(pg_temp.reservar(3), 'ok', 'salvo volver a la misma');

-- Saldo insuficiente pero no nulo
select pg_temp.gastar(2, '2026-03-01', -2), pg_temp.reserva(3, 2);
select is(pg_temp.cancelar(3, 2, true, 2), 'perdida, saldo 1', 'con 1 crédito y costo 2, no se lleva el que queda');

-- A menos de 2 h, aunque tenga saldo
select pg_temp.alumno(3, 1), pg_temp.reserva(4, 3);
select results_eq($$select set_config('request.jwt.claims', json_build_object('sub', pg_temp.id(3))::text, true) is not null$$, array[true]);
select results_eq($$select costo, saldo, puede_cambiar, pierde_clase from public.cotizar_cambio(pg_temp.id(4003))$$, $$values (0, 2, false, true)$$, 'cotización a 1 h');
select is(pg_temp.cancelar(4, 0, true, 3), 'perdida, saldo 2', 'a menos de 2 h: no descuenta y la pierde');

-- Exentas
select pg_temp.alumno(4, 1), pg_temp.reserva(4, 4, 'espera');
select is(pg_temp.cancelar(4, 0, false, 4), 'liberada, saldo 2', 'la de la espera es gratis aun a menos de 2 h');
select pg_temp.alumno(5, 1), pg_temp.reserva(3, 5);
update public.reservas set creada_en = '2026-03-01 10:00-03' where id = pg_temp.id(3005);
update public.clases set modificada_en = '2026-03-02 09:00-03' where id = pg_temp.id(3);
select is(pg_temp.cancelar(3, 0, false, 5), 'liberada, saldo 2', 'si el gimnasio cambió la hora, es gratis');

-- Rechazos
select pg_temp.alumno(6, 1), pg_temp.reserva(6, 6), pg_temp.reserva(1, 6);
select is(pg_temp.cancelar(6, 0, true, 6), 'FUERA_DE_PLAZO', 'la clase ya empezó');
select pg_temp.soy(1);
select throws_ok($$select public.cancelar(pg_temp.id(1006), 0, false)$$, 'P0001', 'NO_AUTORIZADO', 'reserva ajena');
select throws_ok($$select public.cancelar(pg_temp.id(999999), 0, false)$$, 'P0001', 'NO_AUTORIZADO', 'reserva inexistente: mismo error, no da pistas');
select is(pg_temp.estado(1, 6), 'reservada', 'la ajena sigue igual');

select * from finish();
rollback;
