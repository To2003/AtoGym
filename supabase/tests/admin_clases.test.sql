begin;
\ir ayudas.psql
select plan(34);

select pg_temp.son_las('2026-03-02 10:00'); -- lunes
select pg_temp.persona(99, 'admin'), pg_temp.alumno(1, 1), pg_temp.alumno(2, 3), pg_temp.alumno(3, 3);
select pg_temp.clase(1, '2026-03-04 18:00', 2), pg_temp.clase(2, '2026-03-05 18:00', 1), pg_temp.clase(3, '2026-03-02 08:00');
select pg_temp.reserva(1, 1), pg_temp.reserva(1, 2), pg_temp.reserva(2, 2);
insert into public.lista_espera (clase, alumno) values (pg_temp.id(1), pg_temp.id(3)), (pg_temp.id(2), pg_temp.id(3));
select pg_temp.soy(99);

-- crear_clase
select lives_ok($$select public.crear_clase(pg_temp.id(900), '2026-03-10', '19:30', 45, 8, '  Leo ')$$, 'crea una clase única');
select results_eq($$select pg_temp.ba(inicio), pg_temp.ba(fin), cupo, profe, horario from public.clases where fin - inicio = interval '45 minutes'$$,
  $$values ('2026-03-10 19:30'::timestamp, '2026-03-10 20:15'::timestamp, 8, 'Leo', null::uuid)$$, 'con hora de Buenos Aires');
select throws_ok($$select public.crear_clase(pg_temp.id(900), '2026-03-02', '09:59', 60, 8, null)$$, 'P0001', 'FUERA_DE_PLAZO', 'no en el pasado');
select throws_ok($$select public.crear_clase(pg_temp.id(900), '2026-03-10', '19:30', 60, 0, null)$$, 'P0001', 'DATOS_INVALIDOS', 'cupo mayor a cero');
select throws_ok($$select public.crear_clase(pg_temp.id(901), '2026-03-10', '19:30', 60, 5, null)$$, 'P0001', 'DATOS_INVALIDOS', 'actividad que existe');

-- editar_clase
select public.editar_clase(pg_temp.id(1), '18:00', 60, 2, 'Caro');
select results_eq($$select profe, editada_a_mano, modificada_en from public.clases where id = pg_temp.id(1)$$, $$values ('Caro', true, null::timestamptz)$$,
  'cambiar el profe no hace gratis la cancelación');
select is((select count(*)::int from public.notificaciones where tipo = 'clase_modificada'), 2, 'pero avisa a los anotados');
select public.editar_clase(pg_temp.id(1), '18:00', 60, 2, 'Caro');
select is((select count(*)::int from public.notificaciones where tipo = 'clase_modificada'), 2, 'guardar sin cambios no avisa');
select public.editar_clase(pg_temp.id(1), '19:00', 60, 2, 'Caro');
select results_eq($$select pg_temp.ba(inicio), modificada_en from public.clases where id = pg_temp.id(1)$$,
  $$select '2026-03-04 19:00'::timestamp, privado.ahora()$$, 'cambiar la hora marca la modificación');
select is((select datos -> 'clases' -> 0 ->> 'inicio_anterior' from public.notificaciones where tipo = 'clase_modificada' order by creada_en desc,
  (datos -> 'clases' -> 0 ->> 'inicio') desc limit 1)::timestamptz, privado.inicio_de('2026-03-04', '18:00'), 'el aviso dice la hora anterior');
select public.editar_clase(pg_temp.id(1), '19:00', 60, 1, 'Caro');
select is(privado.anotados(pg_temp.id(1)), 2, 'bajar el cupo no saca a nadie');
select is(pg_temp.estado(1, 3), null, 'ni hace entrar a quien espera');
select public.editar_clase(pg_temp.id(1), '19:00', 60, 3, 'Caro');
select is(pg_temp.estado(1, 3), 'reservada', 'subirlo hace entrar al primero de la espera');
select throws_ok($$select public.editar_clase(pg_temp.id(3), '19:00', 60, 3, null)$$, 'P0001', 'FUERA_DE_PLAZO', 'una clase que ya empezó no se edita');
select throws_ok($$select public.editar_clase(pg_temp.id(1), null, 60, 3, null)$$, 'P0001', 'DATOS_INVALIDOS', 'pide la hora');

-- cancelar_clase
select pg_temp.gastar(1, '2026-03-01', -2);
select is(public.cancelar_clase(pg_temp.id(1), null, true), 3, 'simular dice a cuántos afecta');
select ok(not (select cancelada from public.clases where id = pg_temp.id(1)) and privado.anotados(pg_temp.id(1)) = 3, 'y no cambia nada');
select throws_ok($$select public.cancelar_clase(pg_temp.id(1), '  ')$$, 'P0001', 'DATOS_INVALIDOS', 'cancelar pide motivo');
select is(public.cancelar_clase(pg_temp.id(1), 'Se rompió el aire'), 3, 'cancela y dice a cuántos avisó');
select is(array[pg_temp.estado(1, 1), pg_temp.estado(1, 2)], array['liberada', 'liberada'], 'libera la semana de cada uno');
select is((select count(*)::int from public.notificaciones where tipo = 'clase_cancelada' and datos ->> 'motivo' = 'Se rompió el aire'), 3, 'con el motivo en el aviso');
select throws_ok($$select public.cancelar_clase(pg_temp.id(1), 'x')$$, 'P0001', 'CLASE_CANCELADA', 'no se cancela dos veces');
select throws_ok($$select public.cancelar_clase(pg_temp.id(3), 'x')$$, 'P0001', 'FUERA_DE_PLAZO', 'ni si ya empezó');

-- cerrar_dias
select pg_temp.horario(10, 4); -- jueves: 5, 12, 19 y 26
select results_eq($$select clases, personas from public.cerrar_dias('2026-03-05', '2026-03-12', null, true)$$, $$values (4, 1)$$, 'simular cuenta clases y personas');
select ok(not exists (select 1 from public.dias_cerrados) and privado.anotados(pg_temp.id(2)) = 1, 'y no cambia nada');
select throws_ok($$select public.cerrar_dias('2026-03-05', '2026-03-12', '')$$, 'P0001', 'DATOS_INVALIDOS', 'cerrar pide motivo');
select results_eq($$select clases, personas from public.cerrar_dias('2026-03-05', '2026-03-12', 'Feriado')$$, $$values (4, 1)$$, 'cierra el rango');
select is((select count(*)::int from public.dias_cerrados), 8, 'guarda cada día');
select is_empty($$select 1 from public.lista_espera$$, 'descarta la espera');
select is((select count(*)::int from public.clases where not cancelada and horario = pg_temp.id(10)), 2, 'quedan las de otros días');
select privado.generar_clases();
select ok((select bool_and(cancelada) from public.clases where pg_temp.ba(inicio)::date between '2026-03-05' and '2026-03-12'), 'los días cerrados no se regeneran');
select throws_ok($$select public.crear_clase(pg_temp.id(900), '2026-03-06', '18:00', 60, 5, null)$$, 'P0001', 'DIA_CERRADO', 'ni se crean clases a mano');
select throws_ok($$select public.cerrar_dias('2026-03-01', '2026-03-05', 'x')$$, 'P0001', 'DATOS_INVALIDOS', 'no se cierran días que pasaron');
select bag_eq($$select accion, count(*)::int from public.auditoria where autor = pg_temp.id(99) group by 1$$,
  $$values ('crear_clase', 1), ('editar_clase', 4), ('cancelar_clase', 1), ('cerrar_dias', 1)$$, 'todo queda en auditoría con su autor');

select * from finish();
rollback;
