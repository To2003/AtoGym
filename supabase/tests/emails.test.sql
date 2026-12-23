begin;
\ir ayudas.psql
select plan(16);

delete from public.notificaciones;
select pg_temp.son_las('2026-03-02 10:00');
select pg_temp.alumno(1, 3), pg_temp.alumno(2, 3);
select pg_temp.clase(1, '2026-03-04 18:00'), pg_temp.clase(2, '2026-03-02 10:30');
create function pg_temp.avisar(n int, p_alumno int, p_clase int) returns void language sql as $$
  insert into public.notificaciones (id, destinatario, tipo, datos, creada_en, proximo_intento)
  values (pg_temp.id(n), pg_temp.id(p_alumno), 'reserva_confirmada', jsonb_build_object('clases', jsonb_build_array(privado.datos_clase(pg_temp.id(p_clase)))),
    privado.ahora() + n * interval '1 ms', privado.ahora());
$$;
create function pg_temp.tomadas(p_limite int default 50) returns text language sql as
  $$ select coalesce(string_agg(right(id::text, 3)::int::text, ' '), '') from privado.tomar_notificaciones(p_limite) $$;

select pg_temp.avisar(1, 1, 1), pg_temp.avisar(2, 2, 1);
select is(pg_temp.tomadas(1), '1', 'toma de a lotes, lo más viejo primero');
select is(pg_temp.tomadas(), '2', 'lo tomado no se toma otra vez');
select is(pg_temp.tomadas(), '', 'ni siquiera sin haber terminado');
select privado.cerrar_notificacion(pg_temp.id(1), null);
select ok((select enviada_en = privado.ahora() and error is null from public.notificaciones where id = pg_temp.id(1)), 'enviada');

select privado.cerrar_notificacion(pg_temp.id(2), 'Brevo 500');
select is((select error from public.notificaciones where id = pg_temp.id(2)), 'Brevo 500', 'guarda el error');
select pg_temp.son_las('2026-03-02 10:14');
select is(pg_temp.tomadas(), '', 'espera antes de reintentar');
select pg_temp.son_las('2026-03-02 10:15');
select is(pg_temp.tomadas(), '2', 'segundo intento a los 15 minutos');
select pg_temp.son_las('2026-03-02 12:15');
select is(pg_temp.tomadas(), '2', 'tercero a las 2 horas');
select pg_temp.son_las('2026-03-03 12:15');
select is(pg_temp.tomadas(), '', 'y no hay cuarto');

select pg_temp.son_las('2026-03-02 10:00');
select pg_temp.avisar(3, 1, 1);
select pg_temp.tomadas();
select privado.postergar_notificaciones(array[pg_temp.id(3)]);
select pg_temp.son_las('2026-03-02 11:00');
select is((select intentos from public.notificaciones where id = pg_temp.id(3)), 0, 'el límite de envíos no gasta intentos');
select is(pg_temp.tomadas(), '3', 'y prueba en una hora');

select pg_temp.avisar(4, 1, 2), pg_temp.avisar(5, 2, 1);
update public.perfiles set activo = false where id = pg_temp.id(2);
select is(pg_temp.tomadas(), '', 'no manda avisos de clases que empezaron ni a cuentas de baja');
select is((select count(*)::int from public.notificaciones where error = 'Ya no correspondía enviarlo'), 2, 'los descarta');

select lives_ok($$select privado.enviar_notificaciones()$$, 'sin configurar no falla');
select vault.create_secret('http://127.0.0.1:9/x', 'envios_url'), vault.create_secret('s', 'envios_secreto');
select privado.enviar_notificaciones();
select is_empty($$select 1 from net.http_request_queue$$, 'sin nada para mandar no llama');
select pg_temp.avisar(6, 1, 1);
select privado.enviar_notificaciones();
select is((select headers ->> 'x-secreto' from net.http_request_queue), 's', 'con algo pendiente llama con el secreto');

select * from finish();
rollback;
