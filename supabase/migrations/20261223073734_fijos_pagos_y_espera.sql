-- ───────── Lista de espera ─────────

-- Se llama después de liberar lugares. Bloquea la clase y, de a uno, a quienes esperan.
create or replace function privado.procesar_espera(p_clase uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_clase public.clases;
  v_alumno uuid;
begin
  select * into v_clase from public.clases where id = p_clase for update;
  if not found then return; end if;
  if v_clase.cancelada or v_clase.inicio <= privado.ahora() then
    delete from public.lista_espera where clase = p_clase;
    return;
  end if;
  if privado.anotados(p_clase) >= v_clase.cupo then return; end if;

  if v_clase.inicio - privado.ahora() < make_interval(hours => (privado.config()).horas_espera_auto) then
    insert into public.notificaciones (destinatario, tipo, datos)
      select alumno, 'lugar_liberado', jsonb_build_object('clases', jsonb_build_array(privado.datos_clase(p_clase)))
      from public.lista_espera where clase = p_clase;
    return;
  end if;

  for v_alumno in select alumno from public.lista_espera where clase = p_clase order by creada_en, id loop
    perform privado.bloquear('{}', v_alumno);
    if privado.motivo_rechazo(v_alumno, p_clase) is null then
      perform privado.anotar(v_alumno, p_clase, 'espera');
      insert into public.notificaciones (destinatario, tipo, datos)
        values (v_alumno, 'entro_desde_espera', jsonb_build_object('clases', jsonb_build_array(privado.datos_clase(p_clase))));
    end if;
    exit when privado.anotados(p_clase) >= v_clase.cupo;
  end loop;
end $$;

create function privado.procesar_esperas(p_clases uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_clase uuid;
begin
  for v_clase in select distinct unnest(p_clases) order by 1 loop
    perform privado.procesar_espera(v_clase);
  end loop;
end $$;

-- Devuelve la posición. Quien ya usó su semana puede esperar: se lo saltea si sigue así.
create function public.unirse_espera(p_clase uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_alumno uuid := auth.uid();
  v_rechazo text;
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  perform privado.bloquear(array[p_clase], v_alumno);
  v_rechazo := privado.motivo_rechazo(v_alumno, p_clase);
  if v_rechazo is null then raise exception 'CLASE_CON_LUGAR'; end if;
  if v_rechazo not in ('SIN_CUPO', 'LIMITE_SEMANAL')
    or privado.anotados(p_clase) < (select cupo from public.clases where id = p_clase)
  then raise exception '%', v_rechazo; end if;

  insert into public.lista_espera (clase, alumno, creada_en) values (p_clase, v_alumno, privado.ahora())
    on conflict (clase, alumno) do nothing;
  return (
    select count(*) from public.lista_espera o
    join public.lista_espera yo on yo.clase = o.clase and yo.alumno = v_alumno
    where o.clase = p_clase and (o.creada_en, o.id) <= (yo.creada_en, yo.id));
end $$;

create function public.salir_espera(p_clase uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  delete from public.lista_espera where clase = p_clase and alumno = auth.uid();
end $$;

-- ───────── Turnos fijos ─────────

-- Bloquea horarios, sus clases futuras y al alumno, en el orden acordado.
create function privado.bloquear_fijos(p_horarios uuid[], p_alumno uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.horarios where id = any (p_horarios) order by id for no key update;
  perform privado.bloquear(
    array(select id from public.clases where horario = any (p_horarios) and inicio > privado.ahora()), p_alumno);
end $$;

create function privado.fijos_de(p_alumno uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(horario order by horario), '{}') from public.turnos_fijos where alumno = p_alumno and hasta is null
$$;

-- Reserva las clases ya generadas de esos horarios. Nunca recrea una reserva que ya existe, en cualquier estado.
-- Devuelve las fechas que quedaron afuera y por qué.
create function privado.reservar_fijas(p_alumno uuid, p_horarios uuid[], p_desde timestamptz)
returns table (clase uuid, inicio timestamptz, actividad text, motivo text)
language plpgsql security definer set search_path = '' as $$
begin
  for clase, inicio, actividad in
    select c.id, c.inicio, a.nombre from public.clases c join public.actividades a on a.id = c.actividad
    where c.horario = any (p_horarios) and not c.cancelada and c.inicio > privado.ahora() and c.inicio >= p_desde
      and not exists (select 1 from public.reservas r where r.clase = c.id and r.alumno = p_alumno)
    order by c.inicio, c.id
  loop
    motivo := privado.motivo_rechazo(p_alumno, clase);
    if motivo is null then perform privado.anotar(p_alumno, clase, 'fija');
    else return next; end if;
  end loop;
end $$;

-- Termina turnos fijos y borra sus reservas fijas desde esa hora. Devuelve las clases con lugar liberado.
create function privado.quitar_fijos(p_alumno uuid, p_horarios uuid[], p_desde timestamptz) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  v_liberadas uuid[];
begin
  update public.turnos_fijos set hasta = greatest(desde, privado.hoy())
    where alumno = p_alumno and horario = any (p_horarios) and hasta is null;
  with borradas as (
    delete from public.reservas r using public.clases c
    where c.id = r.clase and r.alumno = p_alumno and r.origen = 'fija' and r.estado = 'reservada'
      and c.horario = any (p_horarios) and c.inicio > privado.ahora() and c.inicio >= p_desde
    returning r.clase
  ) select coalesce(array_agg(b.clase), '{}') into v_liberadas from borradas b;
  return v_liberadas;
end $$;

-- Reemplaza la lista completa. La primera vez reserva todo lo generado; al cambiar, solo a 48 h o más.
create function public.guardar_turnos_fijos(p_horarios uuid[])
returns table (clase uuid, inicio timestamptz, actividad text, motivo text)
language plpgsql security definer set search_path = '' as $$
declare
  v_alumno uuid := auth.uid();
  v_nuevos uuid[] := array(select distinct x from unnest(p_horarios) x order by x);
  v_previos uuid[];
  v_agregar uuid[];
  v_desde timestamptz := privado.ahora();
  v_liberadas uuid[];
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  if p_horarios is null or array_position(p_horarios, null) is not null then raise exception 'DATOS_INVALIDOS'; end if;

  perform privado.bloquear_fijos(v_nuevos || privado.fijos_de(v_alumno), v_alumno);
  v_previos := privado.fijos_de(v_alumno);
  v_agregar := array(select unnest(v_nuevos) except select unnest(v_previos));

  if cardinality(v_nuevos) > 0 and not privado.habilitado_para(v_alumno, privado.hoy()) then raise exception 'NO_HABILITADO'; end if;
  if cardinality(v_nuevos) > (select plan from public.perfiles where id = v_alumno) then raise exception 'LIMITE_SEMANAL'; end if;
  if (select count(*) from public.horarios h join public.actividades a on a.id = h.actividad
      where h.id = any (v_agregar) and h.activo and a.activa) <> cardinality(v_agregar)
  then raise exception 'DATOS_INVALIDOS'; end if;
  if exists (select 1 from public.horarios h where h.id = any (v_agregar)
      and h.cupo <= (select count(*) from public.turnos_fijos t where t.horario = h.id and t.hasta is null))
  then raise exception 'SIN_CUPO'; end if;

  if cardinality(v_previos) > 0 then
    v_desde := v_desde + make_interval(hours => (privado.config()).horas_gratis);
  end if;
  v_liberadas := privado.quitar_fijos(v_alumno, array(select unnest(v_previos) except select unnest(v_nuevos)), v_desde);
  insert into public.turnos_fijos (alumno, horario, desde) select v_alumno, x, privado.hoy() from unnest(v_agregar) x;
  return query select * from privado.reservar_fijas(v_alumno, v_agregar, v_desde);
  perform privado.procesar_esperas(v_liberadas);
end $$;

-- Horarios vigentes con sus lugares fijos libres, para elegir.
create function public.horarios_para_fijar()
returns table (horario uuid, actividad text, color text, dia_semana int, hora time, duracion_min int, profe text, lugares int, mio boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  return query
  select h.id, a.nombre, a.color, h.dia_semana::int, h.hora, h.duracion_min, h.profe,
    greatest(0, h.cupo - (select count(*) from public.turnos_fijos t where t.horario = h.id and t.hasta is null))::int,
    h.id = any (privado.fijos_de(auth.uid()))
  from public.horarios h join public.actividades a on a.id = h.actividad
  where h.activo and a.activa
  order by h.dia_semana, h.hora, a.nombre, h.id;
end $$;

-- ───────── Pagos y vencimientos ─────────

-- Devuelve las fechas fijas que no se pudieron reservar.
create function public.registrar_pago(p_alumno uuid, p_hasta date, p_plan int, p_fijos_a_quitar uuid[] default '{}')
returns table (clase uuid, inicio timestamptz, actividad text, motivo text)
language plpgsql security definer set search_path = '' as $$
declare
  v_quitar uuid[] := coalesce(p_fijos_a_quitar, '{}');
  v_liberadas uuid[];
begin
  if not privado.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_hasta is null or p_plan is null or p_plan not between 1 and 3
    or not exists (select 1 from public.perfiles where id = p_alumno and activo)
  then raise exception 'DATOS_INVALIDOS'; end if;

  perform privado.bloquear_fijos(privado.fijos_de(p_alumno), p_alumno);
  v_liberadas := privado.quitar_fijos(p_alumno, v_quitar, privado.ahora());
  if cardinality(privado.fijos_de(p_alumno)) > p_plan then raise exception 'SOBRAN_FIJOS'; end if;
  update public.perfiles set habilitado_hasta = p_hasta, plan = p_plan where id = p_alumno;
  return query select * from privado.reservar_fijas(p_alumno, privado.fijos_de(p_alumno), privado.ahora());
  perform privado.procesar_esperas(v_liberadas);

  insert into public.auditoria (autor, accion, detalle) values (auth.uid(), 'registrar_pago', jsonb_build_object(
    'alumno', p_alumno, 'hasta', p_hasta, 'plan', p_plan, 'fijos_quitados', v_quitar));
end $$;

-- Pasada la gracia borra las reservas futuras activas; las canceladas quedan, para que no revivan si vuelve.
-- Devuelve cuántas reservas borró.
create function privado.aplicar_vencimientos() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_cfg public.configuracion := privado.config();
  v_liberadas uuid[];
begin
  delete from public.lista_espera e using public.clases c where c.id = e.clase and c.inicio <= privado.ahora();

  perform 1 from public.clases where id in (
    select r.clase from public.reservas r join public.perfiles p on p.id = r.alumno
    where r.estado = 'reservada' and p.habilitado_hasta + v_cfg.dias_gracia < privado.hoy()
  ) and inicio > privado.ahora() order by id for update;
  perform 1 from public.perfiles where habilitado_hasta + v_cfg.dias_gracia < privado.hoy() order by id for no key update;

  -- Se vuelve a mirar el vencimiento: pudo pagar mientras esperábamos el bloqueo.
  with borradas as (
    delete from public.reservas r using public.clases c, public.perfiles p
    where c.id = r.clase and p.id = r.alumno and r.estado = 'reservada' and c.inicio > privado.ahora()
      and p.habilitado_hasta + v_cfg.dias_gracia < privado.hoy()
    returning r.clase
  ) select coalesce(array_agg(b.clase), '{}') into v_liberadas from borradas b;
  delete from public.lista_espera e using public.perfiles p
    where p.id = e.alumno and p.habilitado_hasta + v_cfg.dias_gracia < privado.hoy();
  update public.turnos_fijos t set hasta = greatest(t.desde, privado.hoy()) from public.perfiles p
    where p.id = t.alumno and t.hasta is null and p.habilitado_hasta + v_cfg.dias_baja_fijos <= privado.hoy();

  perform privado.procesar_esperas(v_liberadas);
  return cardinality(v_liberadas);
end $$;

-- 2:50 de Argentina, antes de generar clases.
select cron.schedule('aplicar-vencimientos', '50 5 * * *', 'select privado.aplicar_vencimientos()');

-- ───────── Cambios a funciones de H2 ─────────

-- Igual que antes, y además reserva los turnos fijos en las clases recién creadas.
create or replace function privado.generar_clases(p_horario uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_nuevas uuid[];
  v record;
begin
  -- El bloqueo evita generar con la hora vieja si alguien está editando el horario.
  with vigentes as (
    select h.* from public.horarios h
    where h.activo and (p_horario is null or h.id = p_horario)
      and exists (select 1 from public.actividades a where a.id = h.actividad and a.activa)
    order by h.id
    for share of h
  ), nuevas as (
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
    on conflict (horario, fecha_origen) do nothing
    returning id
  ) select coalesce(array_agg(id), '{}') into v_nuevas from nuevas;

  perform 1 from public.perfiles where id in (
    select t.alumno from public.turnos_fijos t join public.clases c on c.horario = t.horario
    where t.hasta is null and c.id = any (v_nuevas)
  ) order by id for no key update;
  for v in
    select c.id as clase, t.alumno from public.clases c join public.turnos_fijos t on t.horario = c.horario and t.hasta is null
    where c.id = any (v_nuevas) order by c.inicio, c.id, t.desde, t.id
  loop
    if privado.motivo_rechazo(v.alumno, v.clase) is null then
      perform privado.anotar(v.alumno, v.clase, 'fija');
    end if;
  end loop;
  return cardinality(v_nuevas);
end $$;

-- Igual que antes, y además procesa la espera de las clases donde subió el cupo.
create or replace function privado.actualizar_clases_de(p_horario uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_con_mas_cupo uuid[];
begin
  perform 1 from public.clases where horario = p_horario and inicio > privado.ahora() order by id for update;

  with nuevas as (
    select c.id, c.inicio as inicio_anterior, c.cupo as cupo_anterior, i.inicio, i.inicio + make_interval(mins => h.duracion_min) as fin, h.cupo, h.profe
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
    returning c.id, c.actividad, n.inicio_anterior, n.cupo_anterior, c.inicio, c.fin, c.cupo, c.profe
  ), avisadas as (
    insert into public.notificaciones (destinatario, tipo, datos)
    select r.alumno, 'clase_modificada', jsonb_build_object('clases', jsonb_agg(jsonb_build_object(
      'clase', c.id, 'actividad', a.nombre, 'inicio_anterior', c.inicio_anterior, 'inicio', c.inicio,
      'fin', c.fin, 'cupo', c.cupo, 'profe', c.profe) order by c.inicio))
    from cambiadas c
    join public.actividades a on a.id = c.actividad
    join public.reservas r on r.clase = c.id and r.estado = 'reservada'
    group by r.alumno
  ) select coalesce(array_agg(id), '{}') into v_con_mas_cupo from cambiadas where cupo > cupo_anterior;

  perform privado.procesar_esperas(v_con_mas_cupo);
end $$;

grant execute on function public.unirse_espera(uuid), public.salir_espera(uuid), public.guardar_turnos_fijos(uuid[]),
  public.horarios_para_fijar(), public.registrar_pago(uuid, date, int, uuid[]) to authenticated;
