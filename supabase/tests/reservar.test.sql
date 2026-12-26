begin;
\ir ayudas.psql
select plan(27);

select pg_temp.son_las('2026-03-02 10:00'); -- lunes
select pg_temp.alumno(1, 1), pg_temp.alumno(2, 2), pg_temp.alumno(3, 3), pg_temp.alumno(4, 1), pg_temp.persona(5);
select pg_temp.clase(1, '2026-03-04 18:00'), pg_temp.clase(2, '2026-03-05 18:00'), pg_temp.clase(3, '2026-03-05 20:00'),
  pg_temp.clase(4, '2026-03-08 20:00'), pg_temp.clase(5, '2026-03-09 08:00'), pg_temp.clase(6, '2026-03-06 18:00', 1),
  pg_temp.clase(7, '2026-03-02 10:00'), pg_temp.clase(8, '2026-03-02 10:01'), pg_temp.clase(9, '2026-03-07 10:00');
create function pg_temp.reservar(p_clase int, p_alumno int) returns text language plpgsql as $$
begin
  perform pg_temp.soy(p_alumno);
  perform public.reservar(pg_temp.id(p_clase));
  return 'ok';
exception when raise_exception then return sqlerrm;
end $$;

select is(pg_temp.reservar(1, 1), 'ok', 'reserva');
select results_eq($$select estado, ocupa_semana, origen from public.reservas$$, $$values ('reservada', true, 'suelta')$$, 'queda como suelta y ocupa la semana');
select results_eq($$select destinatario, tipo, datos #>> '{clases,0,actividad}' from public.notificaciones$$,
  $$values (pg_temp.id(1), 'reserva_confirmada', 'Funcional')$$, 'encola la confirmación');
select is(pg_temp.reservar(1, 1), 'YA_RESERVADA', 'no se reserva dos veces');

-- Criterio 8
select is(pg_temp.reservar(2, 1), 'LIMITE_SEMANAL', 'plan 1 rechaza la 2.ª');
select is(pg_temp.reservar(2, 2) || pg_temp.reservar(3, 2), 'okok', 'plan 2 admite dos, incluso el mismo día');
select is(pg_temp.reservar(1, 2), 'LIMITE_SEMANAL', 'plan 2 rechaza la 3.ª');
select is(pg_temp.reservar(1, 3) || pg_temp.reservar(2, 3) || pg_temp.reservar(3, 3), 'okokok', 'plan 3 admite tres');
select is(pg_temp.reservar(4, 3), 'LIMITE_SEMANAL', 'plan 3 rechaza la 4.ª, el domingo de esa semana');
select is(pg_temp.reservar(5, 3), 'ok', 'el lunes ya es otra semana');

-- Cupo
select is(pg_temp.reservar(6, 4), 'ok', 'toma el último lugar');
select pg_temp.alumno(6, 1);
select is(pg_temp.reservar(6, 6), 'SIN_CUPO', 'sin lugar');
update public.clases set cupo = 2 where id = pg_temp.id(1);
select is(pg_temp.reservar(1, 6), 'SIN_CUPO', 'con el cupo reducido por debajo de los anotados, no entran nuevos');

-- Plazos y habilitación
select is(pg_temp.reservar(7, 6), 'FUERA_DE_PLAZO', 'ya empezó');
select is(pg_temp.reservar(8, 6), 'ok', 'hasta el minuto antes se puede');
select is(pg_temp.reservar(99, 6), 'DATOS_INVALIDOS', 'clase inexistente');
update public.clases set cancelada = true where id = pg_temp.id(9);
select is(pg_temp.reservar(9, 6), 'CLASE_CANCELADA', 'clase cancelada');
select is(pg_temp.reservar(5, 5), 'NO_HABILITADO', 'pendiente');
update public.perfiles set habilitado_hasta = '2026-02-27' where id = pg_temp.id(6);
select is(pg_temp.reservar(5, 6), 'ok', 'el último día de gracia se puede');
select pg_temp.clase(10, '2026-03-10 08:00');
update public.perfiles set plan = 3 where id = pg_temp.id(6);
select is(pg_temp.reservar(10, 6), 'NO_HABILITADO', 'el siguiente no');
update public.perfiles set activo = false where id = pg_temp.id(4);
select is(pg_temp.reservar(5, 4), 'NO_AUTORIZADO', 'dado de baja');
select set_config('request.jwt.claims', '', true);
select throws_ok($$select public.reservar(pg_temp.id(5))$$, 'P0001', 'NO_AUTORIZADO', 'sin sesión');

-- Volver a anotarse
select pg_temp.alumno(7, 1), pg_temp.reserva(5, 7, 'espera'), pg_temp.gastar(7, '2026-03-01', -1);
update public.reservas set estado = 'cancelada', cancelada_en = privado.ahora(), creada_en = '2026-02-20 10:00-03' where id = pg_temp.id(5007);
insert into public.lista_espera (clase, alumno) values (pg_temp.id(5), pg_temp.id(7));
select is(pg_temp.reservar(10, 7), 'LIMITE_SEMANAL', 'perdida: no puede reservar otra esa semana');
select is(pg_temp.reservar(5, 7), 'ok', 'perdida: sí puede volver a la misma, sin contarla dos veces');
select results_eq(
  $$select id, estado, ocupa_semana, origen, creada_en, cancelada_en from public.reservas where alumno = pg_temp.id(7)$$,
  $$values (pg_temp.id(5007), 'reservada', true, 'suelta', privado.ahora(), null::timestamptz)$$,
  'reactiva la misma fila, deja de estar exenta y renueva la fecha');
select is(privado.saldo(pg_temp.id(7)), 1, 'no devuelve créditos');
select is_empty($$select 1 from public.lista_espera$$, 'sale de la lista de espera');

select * from finish();
rollback;
