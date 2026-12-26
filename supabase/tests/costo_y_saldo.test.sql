begin;
\ir ayudas.psql
select plan(24);

-- Criterio 2: tramos exactos
select pg_temp.son_las('2026-03-02 08:00');
select pg_temp.alumno(1, 3), pg_temp.clase(1, '2026-03-12 18:00');
select pg_temp.reserva(1, 1);
create function pg_temp.costo_a(p text) returns text language plpgsql as $$
begin
  perform pg_temp.son_las('2026-03-12 18:00'::timestamp - p::interval);
  return (select costo || ' ' || en_plazo || ' ' || exenta from privado.costo_cambio(pg_temp.id(1001)));
end $$;
select is(pg_temp.costo_a('48:00'), '0 true false', 'a 48:00 cuesta 0');
select is(pg_temp.costo_a('47:59'), '1 true false', 'a 47:59 cuesta 1');
select is(pg_temp.costo_a('24:00'), '1 true false', 'a 24:00 cuesta 1');
select is(pg_temp.costo_a('23:59'), '2 true false', 'a 23:59 cuesta 2');
select is(pg_temp.costo_a('2:00'), '2 true false', 'a 2:00 cuesta 2 y todavía se puede');
select is(pg_temp.costo_a('1:59'), '0 false false', 'a 1:59 está fuera de plazo');

-- Los tramos salen de la configuración
update public.configuracion set horas_gratis = 72;
select is(pg_temp.costo_a('60:00'), '1 true false', 'usa los valores configurados');
update public.configuracion set horas_gratis = 48;

-- Exentas
update public.reservas set origen = 'espera';
select is(pg_temp.costo_a('3:00'), '0 true true', 'la que vino de la espera no cuesta');
select is(pg_temp.costo_a('1:00'), '0 false true', 'pero a menos de 2 h sigue fuera de plazo');
update public.reservas set origen = 'suelta';
update public.clases set modificada_en = '2026-03-05 10:00-03';
select is(pg_temp.costo_a('3:00'), '0 true true', 'si el gimnasio cambió la hora después de reservar, no cuesta');
update public.reservas set creada_en = '2026-03-06 10:00-03';
select is(pg_temp.costo_a('3:00'), '2 true false', 'si reservó después del cambio, cuesta normal');

-- Saldo
select pg_temp.son_las('2026-03-31 23:59');
select pg_temp.alumno(11, 1), pg_temp.alumno(12, 2), pg_temp.alumno(13, 3), pg_temp.persona(14);
select results_eq($$select privado.saldo(pg_temp.id(n)) from generate_series(11, 14) n order by n$$, array[2, 3, 4, 0], 'planes 1, 2 y 3 dan 2, 3 y 4; pendiente, 0');
select pg_temp.gastar(13, '2026-03-01', -3), pg_temp.gastar(13, '2026-02-01', -2), pg_temp.gastar(12, '2026-03-01', 2);
select is(privado.saldo(pg_temp.id(13)), 1, 'cuentan solo los movimientos del mes');
select is(privado.saldo(pg_temp.id(12)), 5, 'un ajuste a favor suma');
update public.perfiles set plan = 1 where id = pg_temp.id(13);
select is(privado.saldo(pg_temp.id(13)), 0, 'bajar de plan no deja saldo negativo');
update public.perfiles set plan = 3 where id = pg_temp.id(13);
select pg_temp.son_las('2026-04-01 00:00');
select is(privado.saldo(pg_temp.id(13)), 4, 'criterio 6: el 1 a las 00:00 vuelve al total');

-- Semana ocupada
select pg_temp.clase(21, '2026-03-08 23:30'), pg_temp.clase(22, '2026-03-09 00:00'), pg_temp.clase(23, '2026-03-15 20:00');
select pg_temp.reserva(21, 12), pg_temp.reserva(22, 12), pg_temp.reserva(23, 12);
select is(privado.semana_ocupada(pg_temp.id(12), '2026-03-08'), 1, 'el domingo a la noche es de la semana que termina');
select is(privado.semana_ocupada(pg_temp.id(12), '2026-03-09'), 2, 'el lunes a las 00:00 abre la siguiente, hasta el domingo');
select is(privado.semana_ocupada(pg_temp.id(12), '2026-03-12', array[pg_temp.id(22012)]), 1, 'se puede excluir una reserva');
update public.reservas set estado = 'cancelada', cancelada_en = now() where id = pg_temp.id(22012);
select is(privado.semana_ocupada(pg_temp.id(12), '2026-03-09'), 2, 'una clase perdida sigue contando');
update public.reservas set ocupa_semana = false where id = pg_temp.id(22012);
select is(privado.semana_ocupada(pg_temp.id(12), '2026-03-09'), 1, 'una liberada no');

-- cotizar_cambio
select pg_temp.son_las('2026-03-11 00:00'); -- 42 h antes de la clase 1
select pg_temp.soy(1);
select results_eq($$select costo, saldo, puede_cambiar, pierde_clase from public.cotizar_cambio(pg_temp.id(1001))$$,
  $$values (1, 4, true, false)$$, 'cotiza costo, saldo y consecuencia');
select pg_temp.soy(11);
select throws_ok($$select public.cotizar_cambio(pg_temp.id(1001))$$, 'P0001', 'NO_AUTORIZADO', 'no se cotiza una reserva ajena');
select pg_temp.soy(1);
select pg_temp.son_las('2026-03-12 18:00');
select throws_ok($$select public.cotizar_cambio(pg_temp.id(1001))$$, 'P0001', 'FUERA_DE_PLAZO', 'ni una clase que ya empezó');

select * from finish();
rollback;
