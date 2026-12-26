begin;
\ir ayudas.psql
select plan(36);

select pg_temp.son_las('2026-03-02 06:00'); -- lunes
select pg_temp.persona(1, 'admin'), pg_temp.persona(9);
select pg_temp.alumno(n, 1) from generate_series(2, 8) n;
-- 1: hoy 18:00, a 12 h. 2: miércoles. 3: jueves. 4: semana que viene.
select pg_temp.clase(1, '2026-03-02 18:00', 1), pg_temp.clase(2, '2026-03-04 18:00', 1), pg_temp.clase(3, '2026-03-05 18:00', 5), pg_temp.clase(4, '2026-03-11 18:00', 1);
create function pg_temp.unirse(p_clase int, p_alumno int) returns text language plpgsql as $$
begin
  perform pg_temp.soy(p_alumno);
  return public.unirse_espera(pg_temp.id(p_clase))::text;
exception when raise_exception then return sqlerrm;
end $$;
-- Reinicia una clase: la ocupa el 2 y esperan los que se indiquen, en ese orden.
create function pg_temp.armar(p_clase int, p_espera int[]) returns void language plpgsql as $$
begin
  delete from public.lista_espera; delete from public.notificaciones; delete from public.movimientos_credito; delete from public.reservas;
  perform pg_temp.reserva(p_clase, 2);
  insert into public.lista_espera (clase, alumno, creada_en)
    select pg_temp.id(p_clase), pg_temp.id(a), '2026-03-01 10:00-03'::timestamptz + make_interval(mins => n::int) from unnest(p_espera) with ordinality x(a, n);
end $$;
create function pg_temp.adentro(p_clase int) returns text language sql as $$
  select coalesce(string_agg(right(alumno::text, 2)::int::text, ' ' order by alumno), '') from public.reservas where clase = pg_temp.id(p_clase) and estado = 'reservada' $$;
create function pg_temp.esperan(p_clase int) returns text language sql as $$
  select coalesce(string_agg(right(alumno::text, 2)::int::text, ' ' order by creada_en), '') from public.lista_espera where clase = pg_temp.id(p_clase) $$;
create function pg_temp.avisos() returns text language sql as $$
  select coalesce(string_agg(right(destinatario::text, 2)::int || ' ' || tipo, ', ' order by destinatario), '') from public.notificaciones where tipo <> 'reserva_confirmada' $$;

-- Entrar y salir
select is(pg_temp.unirse(2, 3), 'CLASE_CON_LUGAR', 'con lugar no hay espera');
select pg_temp.reserva(2, 2);
select is(pg_temp.unirse(2, 3), '1', 'llena: entra primero');
select pg_temp.son_las('2026-03-02 06:01');
select is(pg_temp.unirse(2, 4), '2', 'el siguiente es segundo');
select is(pg_temp.unirse(2, 3), '1', 'volver a tocar no lo mueve');
select is(pg_temp.unirse(2, 2), 'YA_RESERVADA', 'ya está adentro');
select is(pg_temp.unirse(2, 9), 'NO_HABILITADO', 'pendiente');
select is(pg_temp.unirse(99, 3), 'DATOS_INVALIDOS', 'inexistente');
select pg_temp.reserva(3, 5);
select pg_temp.son_las('2026-03-02 06:02');
select is(pg_temp.unirse(2, 5), '3', 'quien ya usó su semana puede esperar igual');
select is(pg_temp.unirse(1, 5), 'LIMITE_SEMANAL', 'pero si hay lugar, el problema es su límite');
select pg_temp.soy(3);
select public.salir_espera(pg_temp.id(2));
select is(pg_temp.esperan(2), '4 5', 'salir es gratis y no afecta a los demás');
update public.clases set cancelada = true where id = pg_temp.id(4);
select is(pg_temp.unirse(4, 3), 'CLASE_CANCELADA', 'cancelada');
update public.clases set cancelada = false where id = pg_temp.id(4);
select pg_temp.son_las('2026-03-02 18:00');
select is(pg_temp.unirse(1, 3), 'FUERA_DE_PLAZO', 'ya empezó');

-- Asignación automática, y quién se saltea
select pg_temp.son_las('2026-03-02 06:00');
select pg_temp.armar(1, '{5,6,3,4}');
select pg_temp.reserva(3, 5); -- 5: sin lugar en su semana
update public.perfiles set habilitado_hasta = '2026-01-01' where id = pg_temp.id(6); -- 6: vencido
select pg_temp.soy(2);
select public.cancelar(pg_temp.id(1002), 2, false);
select is(pg_temp.adentro(1), '3', 'a 12:00 exactas entra el primero que puede');
select is((select origen from public.reservas where clase = pg_temp.id(1) and alumno = pg_temp.id(3)), 'espera', 'con origen espera');
select is(pg_temp.esperan(1), '5 6 4', 'los demás siguen en la lista');
select is(pg_temp.avisos(), '3 entro_desde_espera', 'con su aviso');
select pg_temp.soy(3);
select results_eq($$select costo, pierde_clase from public.cotizar_cambio((select id from public.reservas where clase = pg_temp.id(1) and alumno = pg_temp.id(3)))$$,
  $$values (0, false)$$, 'y puede cancelar gratis');
update public.perfiles set habilitado_hasta = '2026-12-31' where id = pg_temp.id(6);

select pg_temp.son_las('2026-03-02 06:01');
select pg_temp.armar(1, '{3,4}');
select pg_temp.soy(2);
select public.cancelar(pg_temp.id(1002), 2, false);
select is(pg_temp.adentro(1), '', 'a 11:59 no entra nadie solo');
select is(pg_temp.avisos(), '3 lugar_liberado, 4 lugar_liberado', 'se avisa a toda la lista');
select pg_temp.soy(4);
select public.reservar(pg_temp.id(1));
select is(pg_temp.adentro(1) || ' / ' || pg_temp.esperan(1), '4 / 3', 'lo toma el primero que entra, aunque no sea el primero de la lista');

-- Quien había cancelado esa clase y volvió a la lista
select pg_temp.armar(2, '{3}');
insert into public.reservas (clase, alumno, origen, estado, ocupa_semana, cancelada_en) values (pg_temp.id(2), pg_temp.id(3), 'suelta', 'cancelada', true, now());
select pg_temp.soy(2);
select public.cancelar(pg_temp.id(2002), 0, false);
select is(pg_temp.adentro(2), '3', 'reactiva su reserva');

-- Sobrecupo
select pg_temp.armar(2, '{3}');
select pg_temp.reserva(2, 4, 'admin');
select pg_temp.soy(2);
select public.cancelar(pg_temp.id(2002), 0, false);
select is(pg_temp.adentro(2) || ' / ' || pg_temp.esperan(2), '4 / 3', 'con sobrecupo, liberar un lugar no mete a nadie mientras siga llena');

-- Cada camino que libera un lugar
select pg_temp.armar(2, '{3}');
select pg_temp.soy(2);
select public.cambiar(pg_temp.id(2002), pg_temp.id(3), 0);
select is(pg_temp.adentro(2), '3', 'cambiar');

delete from public.reservas; delete from public.lista_espera;
select pg_temp.horario(11, 5, '18:00', 1), pg_temp.horario(12, 6);
select is(pg_temp.fijar(2, '{11}'), 'todas');
create function pg_temp.esperar_viernes() returns void language sql as $$
  insert into public.lista_espera (clase, alumno) select pg_temp.clase_de(11, '2026-03-13'), pg_temp.id(3) on conflict do nothing $$;
select pg_temp.esperar_viernes();
select is(pg_temp.fijar(2, '{12}'), 'todas');
select is(pg_temp.fechas(3), '13/03', 'cambiar los turnos fijos');

delete from public.reservas; delete from public.lista_espera; delete from public.turnos_fijos;
select pg_temp.fijar(2, '{11}'), pg_temp.esperar_viernes();
select pg_temp.soy(1);
select public.registrar_pago(pg_temp.id(2), '2026-12-31', 1, array[pg_temp.id(11)]);
select is(pg_temp.fechas(3), '13/03', 'quitarle un turno fijo al registrar el pago');

delete from public.reservas; delete from public.lista_espera; delete from public.turnos_fijos;
select pg_temp.fijar(2, '{11}'), pg_temp.esperar_viernes();
update public.perfiles set habilitado_hasta = '2026-01-15' where id = pg_temp.id(2);
select privado.aplicar_vencimientos();
select is(pg_temp.fechas(3), '13/03', 'vencer');
update public.perfiles set habilitado_hasta = '2026-12-31' where id = pg_temp.id(2);

delete from public.reservas; delete from public.lista_espera; delete from public.turnos_fijos;
select pg_temp.fijar(2, '{11}'), pg_temp.esperar_viernes();
select pg_temp.soy(1);
select public.guardar_horario(pg_temp.id(11), pg_temp.id(900), 5, '18:00', 60, 1, 'Leo', true);
select is(pg_temp.fechas(3), '', 'cambiar el profe no mete a nadie');
select public.guardar_horario(pg_temp.id(11), pg_temp.id(900), 5, '18:00', 60, 2, 'Leo', true);
select is(pg_temp.fechas(3), '13/03', 'subir el cupo');

-- Clase cancelada por el gimnasio y clase empezada
select pg_temp.armar(2, '{3,4}');
select privado.cancelar_clases(array[pg_temp.id(2)], 'x');
select is(pg_temp.adentro(2) || pg_temp.esperan(2), '', 'si el gimnasio la cancela, nadie entra y la lista se descarta');
select pg_temp.armar(1, '{3}');
select pg_temp.son_las('2026-03-02 18:00');
select privado.procesar_espera(pg_temp.id(1));
select is(pg_temp.adentro(1) || ' / ' || pg_temp.esperan(1), '2 / ', 'si ya empezó, la lista se descarta');
select pg_temp.armar(1, '{3}');
select privado.aplicar_vencimientos();
select is(pg_temp.esperan(1), '', 'la limpieza diaria descarta las de clases empezadas');

-- Dos lugares de una vez
select pg_temp.son_las('2026-03-02 06:00');
select pg_temp.armar(4, '{3,4,5}');
update public.clases set cupo = 3 where id = pg_temp.id(4);
select privado.procesar_espera(pg_temp.id(4));
select is(pg_temp.adentro(4) || ' / ' || pg_temp.esperan(4), '2 3 4 / 5', 'si se liberan dos lugares entran dos, en orden');

select pg_temp.soy(9);
update public.perfiles set activo = false where id = pg_temp.id(9);
select throws_ok($$select public.salir_espera(pg_temp.id(1))$$, 'P0001', 'NO_AUTORIZADO', 'dado de baja');
select throws_ok($$select public.guardar_turnos_fijos('{}')$$, 'P0001', 'NO_AUTORIZADO', 'dado de baja, tampoco fija');

select * from finish();
rollback;
