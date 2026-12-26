begin;
\ir ayudas.psql
select plan(20);

select pg_temp.son_las('2026-03-02 10:00'); -- lunes
select pg_temp.alumno(1, 1), pg_temp.alumno(2, 3), pg_temp.persona(3), pg_temp.persona(4);
select pg_temp.clase(1, '2026-03-04 18:00', 2), pg_temp.clase(2, '2026-03-05 18:00', 1), pg_temp.clase(3, '2026-03-06 18:00'),
  pg_temp.clase(4, '2026-03-08 23:30'), pg_temp.clase(5, '2026-03-09 00:00'), pg_temp.clase(6, '2026-03-02 08:00');
update public.clases set cancelada = true where id = pg_temp.id(3);
select pg_temp.reserva(1, 1), pg_temp.reserva(1, 2), pg_temp.reserva(2, 2);
insert into public.reservas (clase, alumno, origen) values (pg_temp.id(1), pg_temp.id(4), 'admin'); -- sobrecupo
insert into public.lista_espera (clase, alumno, creada_en) values
  (pg_temp.id(2), pg_temp.id(4), '2026-03-01 10:00-03'), (pg_temp.id(2), pg_temp.id(1), '2026-03-01 11:00-03');

select pg_temp.soy(1);
create temp view a as select * from public.agenda('2026-03-02', '2026-03-08');
select results_eq($$select clase from a$$, $$values (pg_temp.id(6)), (pg_temp.id(1)), (pg_temp.id(2)), (pg_temp.id(3)), (pg_temp.id(4))$$,
  'trae la semana en orden, con días de Buenos Aires');
select results_eq($$select libres from a$$, array[10, 0, 0, 10, 10], 'lugares libres, nunca negativos');
select results_eq($$select reserva from a where clase = pg_temp.id(1)$$, $$values (pg_temp.id(1001))$$, 'marca la mía');
select results_eq($$select posicion_espera from a where clase = pg_temp.id(2)$$, array[2], 'y mi posición en la espera');
select results_eq($$select rechazo from a$$, array['FUERA_DE_PLAZO', 'YA_RESERVADA', 'LIMITE_SEMANAL', 'CLASE_CANCELADA', 'LIMITE_SEMANAL'],
  'dice por qué no puedo reservar cada una');
select results_eq($$select puede_esperar from a$$, array[false, false, true, false, false], 'a la espera solo se entra si está llena');
select results_eq($$select distinct usadas_semana from a$$, array[1], 'cuántas clases de la semana lleva usadas');
select results_eq($$select costo, saldo, saldo_despues from public.cotizar_cambio(pg_temp.id(1001))$$, $$values (0, 2, 2)$$, 'cotizar dice con cuánto queda');
select results_eq($$select rechazo from public.agenda('2026-03-02', '2026-03-08', pg_temp.id(1001))$$,
  array['FUERA_DE_PLAZO', 'YA_RESERVADA', 'SIN_CUPO', 'CLASE_CANCELADA', null], 'si estoy cambiando esa reserva, no la cuenta en la semana');
select results_eq($$select rechazo from public.agenda('2026-03-08', '2026-03-08', pg_temp.id(1002))$$, array['LIMITE_SEMANAL'],
  'pasar una reserva ajena no cambia nada');
select is_empty(
  $$select 1 from a where (clase = pg_temp.id(1) and (to_jsonb(a)::text like '%' || pg_temp.id(2) || '%' or to_jsonb(a)::text like '%' || pg_temp.id(1002) || '%'))
    or to_jsonb(a)::text like '%' || pg_temp.id(2002) || '%'
    or (clase <> pg_temp.id(4) and to_jsonb(a)::text like '%' || pg_temp.id(4) || '%')$$,
  'ningún dato identifica a otro alumno');
select pg_temp.soy(3);
select results_eq($$select distinct rechazo from public.agenda('2026-03-04', '2026-03-05')$$, array['NO_HABILITADO'], 'un pendiente ve la agenda, sin poder reservar');
select throws_ok($$select * from public.agenda('2026-01-01', '2026-12-31')$$, 'P0001', 'DATOS_INVALIDOS', 'no se pide un año entero');
update public.perfiles set activo = false where id = pg_temp.id(3);
select throws_ok($$select * from public.agenda('2026-03-04', '2026-03-05')$$, 'P0001', 'NO_AUTORIZADO', 'dado de baja no la ve');

-- mi_resumen
select pg_temp.clase(11, '2026-02-28 18:00'), pg_temp.clase(12, '2026-03-01 09:00'), pg_temp.clase(13, '2026-03-01 11:00');
select pg_temp.reserva(11, 2), pg_temp.reserva(12, 2), pg_temp.reserva(13, 2);
update public.reservas set asistencia = 'presente' where id in (pg_temp.id(11002), pg_temp.id(12002));
update public.reservas set asistencia = 'ausente' where id = pg_temp.id(13002);
update public.perfiles set apto_vence = '2026-04-01' where id = pg_temp.id(2);
select pg_temp.gastar(2, '2026-03-01', -1);
create function pg_temp.cuota(p_hasta date) returns text language plpgsql as $$
begin
  update public.perfiles set habilitado_hasta = p_hasta where id = pg_temp.id(2);
  return (select estado_cuota from public.mi_resumen());
end $$;
select pg_temp.soy(2);
select results_eq($$select saldo, creditos_total, plan, entrenamientos_mes, apto_vence, apto_por_vencer from public.mi_resumen()$$,
  $$values (3, 4, 3, 1, '2026-04-01'::date, true)$$, 'saldo, plan, solo los presentes de este mes, y apto a 30 días');
select is(pg_temp.cuota('2026-03-02'), 'al_dia', 'el día que vence está al día');
select is(pg_temp.cuota('2026-02-20'), 'en_gracia', 'a los 10 días está en gracia');
select is(pg_temp.cuota('2026-02-19'), 'vencida', 'a los 11, vencida');
select is((select reservable_hasta from public.mi_resumen()), '2026-03-01'::date, 'dice hasta cuándo puede reservar');
update public.perfiles set habilitado_hasta = null, plan = null, apto_vence = '2026-04-02' where id = pg_temp.id(2);
select results_eq($$select estado_cuota, saldo, apto_por_vencer from public.mi_resumen()$$, $$values ('pendiente', 0, false)$$, 'pendiente');

select * from finish();
rollback;
