begin;
\ir ayudas.psql
select plan(14);

-- Lunes 2 de marzo de 2026, 10:00
select pg_temp.son_las('2026-03-02 10:00');
insert into public.actividades (id, nombre, color, activa) values
  (pg_temp.id(1), 'Funcional', '#e11d48', true), (pg_temp.id(2), 'Vieja', '#000000', false);
insert into public.horarios (id, actividad, dia_semana, hora, duracion_min, cupo, profe, activo) values
  (pg_temp.id(11), pg_temp.id(1), 1, '18:00', 60, 12, 'Leo', true),
  (pg_temp.id(12), pg_temp.id(1), 1, '08:00', 45, 5, null, true),
  (pg_temp.id(13), pg_temp.id(1), 7, '22:30', 120, 5, null, true),
  (pg_temp.id(14), pg_temp.id(1), 3, '18:00', 60, 5, null, false),
  (pg_temp.id(15), pg_temp.id(2), 3, '18:00', 60, 5, null, true);
insert into public.dias_cerrados values ('2026-03-16', 'Feriado');

select is(privado.generar_clases(pg_temp.id(11)), 3, 'con un horario, genera solo ese (el 16 está cerrado)');
select results_eq(
  $$select fecha_origen, pg_temp.ba(inicio), pg_temp.ba(fin), cupo, profe, actividad from public.clases order by inicio$$,
  $$values ('2026-03-02'::date, '2026-03-02 18:00'::timestamp, '2026-03-02 19:00'::timestamp, 12, 'Leo', pg_temp.id(1)),
           ('2026-03-09', '2026-03-09 18:00', '2026-03-09 19:00', 12, 'Leo', pg_temp.id(1)),
           ('2026-03-23', '2026-03-23 18:00', '2026-03-23 19:00', 12, 'Leo', pg_temp.id(1))$$,
  'las 18:00 son 18:00 de Buenos Aires, con los datos del horario');
select is((select inicio from public.clases order by inicio limit 1), '2026-03-02 21:00+00'::timestamptz, 'guardado como UTC-3');

select is(privado.generar_clases(), 6, 'sin parámetro, completa los demás horarios activos');
select is((select min(fecha_origen) from public.clases where horario = pg_temp.id(12)), '2026-03-09'::date, 'no crea la de hoy a las 8, que ya empezó');
select results_eq(
  $$select pg_temp.ba(inicio), pg_temp.ba(fin) from public.clases where horario = pg_temp.id(13) order by 1 limit 1$$,
  $$values ('2026-03-08 22:30'::timestamp, '2026-03-09 00:30'::timestamp)$$,
  'domingo es 7, y una clase puede cruzar la medianoche');
select is_empty($$select 1 from public.clases where horario in (pg_temp.id(14), pg_temp.id(15))$$, 'ni horarios ni actividades inactivas generan');
select is_empty($$select 1 from public.clases where fecha_origen = '2026-03-16'$$, 'un día cerrado no genera');
select is((select max(fecha_origen) from public.clases), '2026-03-29'::date, 'llega hasta 4 semanas, no más');

update public.clases set cancelada = true where horario = pg_temp.id(11) and fecha_origen = '2026-03-09';
select is(privado.generar_clases(), 0, 'correr de nuevo no agrega nada');
select ok((select cancelada from public.clases where horario = pg_temp.id(11) and fecha_origen = '2026-03-09'), 'ni revive una cancelada');

select pg_temp.son_las('2026-03-03 00:05');
select is(privado.generar_clases(), 2, 'al día siguiente agrega solo el lunes nuevo de cada horario');

select pg_temp.son_las('2026-03-04 23:30');
select is(privado.hoy(), '2026-03-04'::date, 'a las 23:30 todavía es hoy, aunque en UTC ya sea mañana');

select results_eq(
  $$select schedule, command from cron.job where jobname = 'generar-clases'$$,
  $$values ('0 6 * * *', 'select privado.generar_clases()')$$,
  'corre todos los días a las 3:00 de Argentina (6:00 UTC)');

select * from finish();
rollback;
