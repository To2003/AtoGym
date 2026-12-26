create extension if not exists pg_cron;

create function privado.inicio_de(p_fecha date, p_hora time) returns timestamptz
language sql stable set search_path = '' as $$
  select (p_fecha + p_hora) at time zone 'America/Argentina/Buenos_Aires'
$$;

-- Crea las clases que faltan desde hoy hasta completar las semanas configuradas.
-- Si la clase ya existe, en cualquier estado, no la toca.
create function privado.generar_clases(p_horario uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_creadas int;
begin
  -- El bloqueo evita generar con la hora vieja si alguien está editando el horario.
  with vigentes as (
    select h.* from public.horarios h
    where h.activo and (p_horario is null or h.id = p_horario)
      and exists (select 1 from public.actividades a where a.id = h.actividad and a.activa)
    order by h.id
    for share of h
  )
  insert into public.clases (horario, fecha_origen, actividad, inicio, fin, cupo, profe)
  select h.id, f.fecha, h.actividad, i.inicio, i.inicio + make_interval(mins => h.duracion_min), h.cupo, h.profe
  from vigentes h
  cross join generate_series(0, (privado.config()).semanas_generadas * 7 - 1) as n
  cross join lateral (select privado.hoy() + n as fecha) f
  cross join lateral (select privado.inicio_de(f.fecha, h.hora) as inicio) i
  where extract(isodow from f.fecha) = h.dia_semana
    and i.inicio > privado.ahora()
    and not exists (select 1 from public.dias_cerrados d where d.fecha = f.fecha)
  order by h.id, f.fecha
  on conflict (horario, fecha_origen) do nothing;
  get diagnostics v_creadas = row_count;
  return v_creadas;
end $$;

-- 3:00 de Argentina. pg_cron usa UTC.
select cron.schedule('generar-clases', '0 6 * * *', 'select privado.generar_clases()');

-- Cancelación por parte del gimnasio: libera la semana de cada anotado, descarta la espera
-- y encola un solo aviso por persona. Devuelve a cuántas personas afecta.
create function privado.cancelar_clases(p_clases uuid[], p_motivo text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
  v_afectados int;
begin
  select array_agg(id) into v_ids from (
    select id from public.clases
    where id = any (p_clases) and not cancelada and inicio > privado.ahora()
    order by id for update
  ) c;

  insert into public.notificaciones (destinatario, tipo, datos)
  select r.alumno, 'clase_cancelada', jsonb_build_object(
    'motivo', p_motivo,
    'clases', jsonb_agg(jsonb_build_object('clase', c.id, 'actividad', a.nombre, 'inicio', c.inicio) order by c.inicio))
  from public.reservas r
  join public.clases c on c.id = r.clase
  join public.actividades a on a.id = c.actividad
  where r.clase = any (v_ids) and r.estado = 'reservada'
  group by r.alumno;
  get diagnostics v_afectados = row_count;

  -- También libera la semana de quien había cancelado tarde: el gimnasio no dio la clase.
  update public.reservas set estado = 'cancelada', ocupa_semana = false,
    cancelada_en = coalesce(cancelada_en, privado.ahora())
  where clase = any (v_ids) and ocupa_semana;
  delete from public.lista_espera where clase = any (v_ids);
  update public.clases set cancelada = true where id = any (v_ids);
  return v_afectados;
end $$;

create function public.guardar_horario(
  p_id uuid, p_actividad uuid, p_dia_semana int, p_hora time, p_duracion int, p_cupo int, p_profe text, p_activo boolean
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_id;
  v_profe text := nullif(trim(p_profe), '');
  v_previo public.horarios;
begin
  if not privado.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_actividad is null or p_hora is null or p_activo is null
    or p_dia_semana is null or p_dia_semana not between 1 and 7
    or p_duracion is null or p_duracion not between 1 and 480
    or p_cupo is null or p_cupo < 1
    or length(v_profe) > 80
  then raise exception 'DATOS_INVALIDOS'; end if;

  if p_id is null then
    if not p_activo or not exists (select 1 from public.actividades where id = p_actividad and activa) then
      raise exception 'DATOS_INVALIDOS';
    end if;
    insert into public.horarios (actividad, dia_semana, hora, duracion_min, cupo, profe)
      values (p_actividad, p_dia_semana, p_hora, p_duracion, p_cupo, v_profe)
      returning id into v_id;
    perform privado.generar_clases(v_id);
  else
    select * into v_previo from public.horarios where id = p_id for update;
    -- Un horario desactivado no vuelve: sus clases canceladas no reviven. Se crea otro.
    if not found or not v_previo.activo
      or v_previo.actividad <> p_actividad or v_previo.dia_semana <> p_dia_semana
    then raise exception 'DATOS_INVALIDOS'; end if;

    if p_activo then
      update public.horarios set hora = p_hora, duracion_min = p_duracion, cupo = p_cupo, profe = v_profe where id = p_id;
      perform privado.actualizar_clases_de(p_id);
    else
      update public.horarios set activo = false where id = p_id;
      update public.turnos_fijos set hasta = greatest(desde, privado.hoy()) where horario = p_id and hasta is null;
      perform privado.cancelar_clases(array(select id from public.clases where horario = p_id), 'El horario ya no se dicta');
    end if;
  end if;

  insert into public.auditoria (autor, accion, detalle) values (auth.uid(), 'guardar_horario', jsonb_build_object(
    'horario', v_id, 'hora', p_hora, 'duracion', p_duracion, 'cupo', p_cupo, 'profe', v_profe, 'activo', p_activo));
  return v_id;
end $$;

-- Lleva los datos del horario a sus clases futuras no editadas a mano, y avisa a los anotados.
create function privado.actualizar_clases_de(p_horario uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.clases where horario = p_horario and inicio > privado.ahora() order by id for update;

  with nuevas as (
    select c.id, c.inicio as inicio_anterior, i.inicio, i.inicio + make_interval(mins => h.duracion_min) as fin, h.cupo, h.profe
    from public.clases c
    join public.horarios h on h.id = c.horario
    cross join lateral (select privado.inicio_de(c.fecha_origen, h.hora) as inicio) i
    where h.id = p_horario and not c.cancelada and not c.editada_a_mano
      and c.inicio > privado.ahora() and i.inicio > privado.ahora()
      and (c.inicio, c.fin, c.cupo, c.profe) is distinct from (i.inicio, i.inicio + make_interval(mins => h.duracion_min), h.cupo, h.profe)
  ), cambiadas as (
    update public.clases c set inicio = n.inicio, fin = n.fin, cupo = n.cupo, profe = n.profe,
      modificada_en = case when n.inicio <> n.inicio_anterior then privado.ahora() else c.modificada_en end
    from nuevas n where c.id = n.id
    returning c.id, c.actividad, n.inicio_anterior, c.inicio, c.fin, c.cupo, c.profe
  )
  insert into public.notificaciones (destinatario, tipo, datos)
  select r.alumno, 'clase_modificada', jsonb_build_object('clases', jsonb_agg(jsonb_build_object(
    'clase', c.id, 'actividad', a.nombre, 'inicio_anterior', c.inicio_anterior, 'inicio', c.inicio,
    'fin', c.fin, 'cupo', c.cupo, 'profe', c.profe) order by c.inicio))
  from cambiadas c
  join public.actividades a on a.id = c.actividad
  join public.reservas r on r.clase = c.id and r.estado = 'reservada'
  group by r.alumno;
end $$;

grant execute on function public.guardar_horario(uuid, uuid, int, time, int, int, text, boolean) to authenticated;
