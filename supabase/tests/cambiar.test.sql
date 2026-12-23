begin;
\ir ayudas.psql
select plan(26);

select pg_temp.son_las('2026-03-02 18:00'); -- lunes
select pg_temp.alumno(1, 1), pg_temp.alumno(2, 1), pg_temp.alumno(3, 2);
-- 1: a 47 h. 2: misma semana. 3: llena. 4: semana siguiente. 5: cancelada. 6: a 1 h. 7: ya empezó. 8: a 5 días. 9: a 23 h
select pg_temp.clase(1, '2026-03-04 17:00'), pg_temp.clase(2, '2026-03-06 18:00'), pg_temp.clase(3, '2026-03-06 19:00', 1),
  pg_temp.clase(4, '2026-03-10 18:00'), pg_temp.clase(5, '2026-03-06 20:00'), pg_temp.clase(6, '2026-03-02 19:00'),
  pg_temp.clase(7, '2026-03-02 17:30'), pg_temp.clase(8, '2026-03-07 18:00'), pg_temp.clase(9, '2026-03-03 17:00');
update public.clases set cancelada = true where id = pg_temp.id(5);
select pg_temp.reserva(3, 2);

create function pg_temp.cambiar(p_de int, p_a int, p_costo int, p_alumno int default 1) returns text language plpgsql as $$
begin
  perform pg_temp.soy(p_alumno);
  perform public.cambiar((select id from public.reservas where clase = pg_temp.id(p_de) and alumno = pg_temp.id(p_alumno)), pg_temp.id(p_a), p_costo);
  return 'ok';
exception when raise_exception then return sqlerrm;
end $$;
-- Todo lo que un cambio podría tocar.
create function pg_temp.foto() returns jsonb language sql volatile as $$
  select jsonb_build_object(
    'reservas', (select jsonb_agg(r order by r.id) from public.reservas r),
    'movimientos', (select jsonb_agg(m order by m.id) from public.movimientos_credito m),
    'avisos', (select count(*) from public.notificaciones), 'espera', (select count(*) from public.lista_espera));
$$;

-- Criterio 4: cada fallo deja todo igual
select pg_temp.reserva(1, 1), pg_temp.reserva(6, 3);
create temp table antes as select pg_temp.foto() as f;
select is(pg_temp.cambiar(1, 3, 1), 'SIN_CUPO', 'destino lleno');
select is(pg_temp.foto(), (select f from antes), 'queda la original y no descuenta');
select is(pg_temp.cambiar(1, 5, 1), 'CLASE_CANCELADA', 'destino cancelado');
select is(pg_temp.cambiar(1, 7, 1), 'FUERA_DE_PLAZO', 'destino que ya empezó');
select is(pg_temp.cambiar(1, 1, 1), 'YA_RESERVADA', 'a la misma clase');
select is(pg_temp.cambiar(1, 99, 1), 'DATOS_INVALIDOS', 'a una inexistente');
select is(pg_temp.cambiar(1, 2, 0), 'COSTO_CAMBIO', 'con un costo distinto del que vio');
select is(pg_temp.cambiar(6, 2, 0, 3), 'FUERA_DE_PLAZO', 'origen a menos de 2 h');
select pg_temp.soy(2);
select throws_ok($$select public.cambiar(pg_temp.id(1001), pg_temp.id(2), 1)$$, 'P0001', 'NO_AUTORIZADO', 'reserva ajena');
select is(pg_temp.foto(), (select f from antes), 'ninguno de esos fallos cambió nada');

select pg_temp.gastar(1, '2026-03-01', -2);
delete from antes; insert into antes select pg_temp.foto();
select is(pg_temp.cambiar(1, 2, 1), 'SIN_CREDITOS', 'sin saldo');
select is(pg_temp.foto(), (select f from antes), 'y todo sigue igual');
delete from public.movimientos_credito;

-- Dentro de la misma semana
select is(pg_temp.cambiar(1, 2, 1), 'ok', 'con plan 1 cambia dentro de la semana: su lugar se libera primero');
select is(pg_temp.estado(1, 1) || ' ' || pg_temp.estado(2, 1), 'liberada reservada', 'suelta una y toma la otra');
select is(privado.saldo(pg_temp.id(1)), 1, 'descuenta 1');
select results_eq($$select delta, reserva, motivo from public.movimientos_credito$$, $$values (-1, pg_temp.id(1001), 'Cambio de clase')$$, 'con su movimiento');
select results_eq($$select tipo, datos ? 'anterior' from public.notificaciones where destinatario = pg_temp.id(1)$$, $$values ('reserva_confirmada', true)$$, 'un solo email, que menciona la anterior');
select is(pg_temp.cambiar(1, 8, 0), 'DATOS_INVALIDOS', 'una reserva ya cancelada no se cambia');

-- A otra semana
select is(pg_temp.cambiar(2, 4, 0), 'ok', 'a otra semana, si ahí tiene lugar en el plan');
select is(privado.saldo(pg_temp.id(1)), 1, 'a más de 48 h es gratis');
select pg_temp.clase(10, '2026-03-11 18:00'), pg_temp.reserva(8, 1);
delete from antes; insert into antes select pg_temp.foto();
select is(pg_temp.cambiar(8, 10, 0), 'LIMITE_SEMANAL', 'si esa semana ya está completa, no');
select is(pg_temp.foto(), (select f from antes), 'y todo sigue igual');

-- Exentas
select pg_temp.alumno(4, 1), pg_temp.reserva(9, 4, 'espera');
select is(pg_temp.cambiar(9, 2, 0, 4), 'ok', 'la que vino de la espera cambia gratis');
select is((select origen from public.reservas where clase = pg_temp.id(2) and alumno = pg_temp.id(4)), 'suelta', 'la nueva ya no es exenta');
select pg_temp.alumno(5, 1), pg_temp.reserva(6, 5, 'espera');
select is(pg_temp.cambiar(6, 2, 0, 5), 'FUERA_DE_PLAZO', 'pero a menos de 2 h no se cambia');

-- Volver a una clase que había soltado
select pg_temp.alumno(6, 1), pg_temp.reserva(8, 6);
insert into public.reservas (clase, alumno, origen, estado, ocupa_semana, cancelada_en) values (pg_temp.id(2), pg_temp.id(6), 'suelta', 'cancelada', false, now());
select is(pg_temp.cambiar(8, 2, 0, 6), 'ok', 'cambiar a una clase que había cancelado reactiva esa reserva');

select * from finish();
rollback;
