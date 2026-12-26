-- Funciones del panel. Todas piden ser admin y dejan rastro en auditoria.

create function privado.exigir_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not privado.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
end $$;

create function privado.auditar(p_accion text, p_detalle jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.auditoria (autor, accion, detalle) values (auth.uid(), p_accion, p_detalle)
$$;

-- Texto obligatorio que escribe la admin (motivos).
create function privado.motivo_valido(p_motivo text) returns text
language plpgsql immutable set search_path = '' as $$
begin
  if coalesce(length(trim(p_motivo)), 0) not between 1 and 200 then raise exception 'DATOS_INVALIDOS'; end if;
  return trim(p_motivo);
end $$;

create function privado.anotados_en(p_clases uuid[]) returns int
language sql stable security definer set search_path = '' as $$
  select count(distinct r.alumno)::int from public.reservas r join public.clases c on c.id = r.clase
  where c.id = any (p_clases) and not c.cancelada and c.inicio > privado.ahora() and r.estado = 'reservada'
$$;

---------------------------------------------------------------- Clases

create function public.crear_clase(p_actividad uuid, p_fecha date, p_hora time, p_duracion int, p_cupo int, p_profe text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_inicio timestamptz := privado.inicio_de(p_fecha, p_hora);
  v_profe text := nullif(trim(p_profe), '');
  v_id uuid;
begin
  perform privado.exigir_admin();
  if v_inicio is null or p_duracion is null or p_duracion not between 1 and 480 or p_cupo is null or p_cupo < 1 or length(v_profe) > 80
    or not exists (select 1 from public.actividades where id = p_actividad and activa)
  then raise exception 'DATOS_INVALIDOS'; end if;
  if v_inicio <= privado.ahora() then raise exception 'FUERA_DE_PLAZO'; end if;
  if exists (select 1 from public.dias_cerrados where fecha = p_fecha) then raise exception 'DIA_CERRADO'; end if;
  insert into public.clases (actividad, inicio, fin, cupo, profe)
    values (p_actividad, v_inicio, v_inicio + make_interval(mins => p_duracion), p_cupo, v_profe) returning id into v_id;
  perform privado.auditar('crear_clase', privado.datos_clase(v_id));
  return v_id;
end $$;

-- Cambia la clase dentro de su día. Queda editada a mano: los cambios del horario ya no la pisan.
create function public.editar_clase(p_clase uuid, p_hora time, p_duracion int, p_cupo int, p_profe text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.clases;
  v_inicio timestamptz;
  v_fin timestamptz;
  v_profe text := nullif(trim(p_profe), '');
begin
  perform privado.exigir_admin();
  if p_hora is null or p_duracion is null or p_duracion not between 1 and 480 or p_cupo is null or p_cupo < 1 or length(v_profe) > 80
  then raise exception 'DATOS_INVALIDOS'; end if;
  select * into v from public.clases where id = p_clase for update;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  if v.cancelada then raise exception 'CLASE_CANCELADA'; end if;
  v_inicio := privado.inicio_de(privado.fecha_de(v.inicio), p_hora);
  v_fin := v_inicio + make_interval(mins => p_duracion);
  if v.inicio <= privado.ahora() or v_inicio <= privado.ahora() then raise exception 'FUERA_DE_PLAZO'; end if;
  if (v.inicio, v.fin, v.cupo, v.profe) is not distinct from (v_inicio, v_fin, p_cupo, v_profe) then return; end if;

  update public.clases set inicio = v_inicio, fin = v_fin, cupo = p_cupo, profe = v_profe, editada_a_mano = true,
    modificada_en = case when v_inicio <> v.inicio then privado.ahora() else modificada_en end
    where id = p_clase;
  insert into public.notificaciones (destinatario, tipo, datos)
    select r.alumno, 'clase_modificada', jsonb_build_object('clases', jsonb_build_array(
      privado.datos_clase(p_clase) || jsonb_build_object('inicio_anterior', v.inicio, 'cupo', p_cupo)))
    from public.reservas r where r.clase = p_clase and r.estado = 'reservada';
  perform privado.auditar('editar_clase', privado.datos_clase(p_clase) || jsonb_build_object('inicio_anterior', v.inicio, 'cupo', p_cupo));
  if p_cupo > v.cupo then perform privado.procesar_espera(p_clase); end if;
end $$;

-- Con p_simular solo dice a cuántas personas afecta.
create function public.cancelar_clase(p_clase uuid, p_motivo text, p_simular boolean default false) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v public.clases;
  v_afectados int;
begin
  perform privado.exigir_admin();
  select * into v from public.clases where id = p_clase;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  if v.cancelada then raise exception 'CLASE_CANCELADA'; end if;
  if v.inicio <= privado.ahora() then raise exception 'FUERA_DE_PLAZO'; end if;
  if p_simular then return privado.anotados_en(array[p_clase]); end if;
  v_afectados := privado.cancelar_clases(array[p_clase], privado.motivo_valido(p_motivo));
  perform privado.auditar('cancelar_clase', privado.datos_clase(p_clase) || jsonb_build_object('motivo', trim(p_motivo), 'personas', v_afectados));
  return v_afectados;
end $$;

create function public.cerrar_dias(p_desde date, p_hasta date, p_motivo text, p_simular boolean default false, out clases int, out personas int)
language plpgsql security definer set search_path = '' as $$
declare
  v_ids uuid[];
begin
  perform privado.exigir_admin();
  if p_desde is null or p_hasta is null or p_desde < privado.hoy() or p_hasta - p_desde not between 0 and 366 then
    raise exception 'DATOS_INVALIDOS';
  end if;
  if not p_simular then
    perform privado.motivo_valido(p_motivo);
    -- Espera a que termine de generar clases quien lo esté haciendo, y frena al que venga atrás.
    perform 1 from public.horarios order by id for update;
    insert into public.dias_cerrados (fecha, motivo) select p_desde + n, trim(p_motivo) from generate_series(0, p_hasta - p_desde) n
      on conflict (fecha) do update set motivo = excluded.motivo;
  end if;
  v_ids := array(select c.id from public.clases c
    where not c.cancelada and c.inicio > privado.ahora()
      and c.inicio >= privado.inicio_de(p_desde, '00:00') and c.inicio < privado.inicio_de(p_hasta + 1, '00:00'));
  clases := cardinality(v_ids);
  personas := privado.anotados_en(v_ids);
  if p_simular then return; end if;
  perform privado.cancelar_clases(v_ids, trim(p_motivo));
  perform privado.auditar('cerrar_dias', jsonb_build_object('desde', p_desde, 'hasta', p_hasta, 'motivo', trim(p_motivo),
    'clases', clases, 'personas', personas));
end $$;

---------------------------------------------------------------- Alumnos en clases

-- La admin puede pasar el cupo y el plan, pero solo si lo confirma. Lo demás no se fuerza.
create function privado.exigir_lugar(p_alumno uuid, p_clase uuid, p_cambiando uuid, p_forzar boolean) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_rechazo text := privado.motivo_rechazo(p_alumno, p_clase, p_cambiando);
begin
  if v_rechazo is null or (coalesce(p_forzar, false) and v_rechazo in ('SIN_CUPO', 'LIMITE_SEMANAL')) then return; end if;
  -- Si se pasan las dos cosas, el detalle avisa la segunda: se confirman juntas.
  raise exception '%', v_rechazo using detail = case when v_rechazo = 'LIMITE_SEMANAL'
    and privado.anotados(p_clase) >= (select cupo from public.clases where id = p_clase) then 'SIN_CUPO' else '' end;
end $$;

create function public.admin_reservar(p_alumno uuid, p_clase uuid, p_forzar boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  perform privado.exigir_admin();
  perform privado.bloquear(array[p_clase], p_alumno);
  perform privado.exigir_lugar(p_alumno, p_clase, null, p_forzar);
  v_id := privado.anotar(p_alumno, p_clase, 'admin');
  insert into public.notificaciones (destinatario, tipo, datos)
    values (p_alumno, 'reserva_confirmada', jsonb_build_object('clases', jsonb_build_array(privado.datos_clase(p_clase))));
  perform privado.auditar('admin_reservar', jsonb_build_object('alumno', p_alumno, 'clase', p_clase, 'forzado', coalesce(p_forzar, false)));
  return v_id;
end $$;

-- Reserva activa de una clase que no empezó, ya con los bloqueos tomados.
create function privado.reserva_para_admin(p_reserva uuid, p_destino uuid default null) returns public.reservas
language plpgsql security definer set search_path = '' as $$
declare
  v public.reservas;
begin
  perform privado.exigir_admin();
  select * into v from public.reservas where id = p_reserva;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  perform privado.bloquear(array_remove(array[v.clase, p_destino], null), v.alumno);
  select * into v from public.reservas where id = p_reserva;
  if not found or v.estado <> 'reservada' then raise exception 'DATOS_INVALIDOS'; end if;
  if (select inicio from public.clases where id = v.clase) <= privado.ahora() then raise exception 'FUERA_DE_PLAZO'; end if;
  return v;
end $$;

create function public.admin_mover(p_reserva uuid, p_destino uuid, p_forzar boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.reservas := privado.reserva_para_admin(p_reserva, p_destino);
  v_id uuid;
begin
  perform privado.exigir_lugar(v.alumno, p_destino, p_reserva, p_forzar);
  perform privado.soltar(p_reserva, 0, false, '');
  v_id := privado.anotar(v.alumno, p_destino, 'admin');
  insert into public.notificaciones (destinatario, tipo, datos) values (v.alumno, 'movido_por_admin',
    jsonb_build_object('clases', jsonb_build_array(privado.datos_clase(p_destino)), 'anterior', privado.datos_clase(v.clase)));
  perform privado.auditar('admin_mover', jsonb_build_object('alumno', v.alumno, 'de', v.clase, 'a', p_destino, 'forzado', coalesce(p_forzar, false)));
  perform privado.procesar_espera(v.clase);
  return v_id;
end $$;

create function public.admin_quitar(p_reserva uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.reservas := privado.reserva_para_admin(p_reserva);
begin
  perform privado.soltar(p_reserva, 0, false, '');
  perform privado.auditar('admin_quitar', jsonb_build_object('alumno', v.alumno, 'clase', v.clase));
  perform privado.procesar_espera(v.clase);
end $$;

-- Desde el día de la clase, y se puede corregir después. null = sin marcar.
create function public.marcar_asistencia(p_reserva uuid, p_estado text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_dia date;
begin
  perform privado.exigir_admin();
  if p_estado not in ('presente', 'ausente') then raise exception 'DATOS_INVALIDOS'; end if;
  select privado.fecha_de(c.inicio) into v_dia from public.reservas r join public.clases c on c.id = r.clase
    where r.id = p_reserva and r.estado = 'reservada' for update of r;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  if v_dia > privado.hoy() then raise exception 'FUERA_DE_PLAZO'; end if;
  update public.reservas set asistencia = p_estado where id = p_reserva;
  perform privado.auditar('marcar_asistencia', jsonb_build_object('reserva', p_reserva, 'estado', p_estado));
end $$;

---------------------------------------------------------------- Ficha del alumno

create function public.ajustar_creditos(p_alumno uuid, p_delta int, p_motivo text) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_motivo text;
  v_mes date := date_trunc('month', privado.hoy())::date;
  v_saldo int;
  v_bruto int;
begin
  perform privado.exigir_admin();
  v_motivo := privado.motivo_valido(p_motivo);
  if p_delta is null or p_delta = 0 or p_delta not between -50 and 50 then raise exception 'DATOS_INVALIDOS'; end if;
  perform 1 from public.perfiles where id = p_alumno and activo and plan is not null for no key update;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  v_saldo := privado.saldo(p_alumno);
  if v_saldo + p_delta < 0 then raise exception 'SIN_CREDITOS'; end if;

  -- Si bajó de plan, la cuenta puede dar menos que 0 aunque se muestre 0. Se empareja para que el ajuste valga entero.
  select privado.creditos_del_plan(plan) + coalesce((select sum(delta) from public.movimientos_credito where alumno = p_alumno and mes = v_mes), 0)
    into v_bruto from public.perfiles where id = p_alumno;
  if v_bruto < 0 then
    insert into public.movimientos_credito (alumno, mes, delta, motivo, autor) values (p_alumno, v_mes, -v_bruto, 'Cambio de plan', auth.uid());
  end if;
  insert into public.movimientos_credito (alumno, mes, delta, motivo, autor) values (p_alumno, v_mes, p_delta, v_motivo, auth.uid());
  perform privado.auditar('ajustar_creditos', jsonb_build_object('alumno', p_alumno, 'delta', p_delta, 'motivo', v_motivo));
  return v_saldo + p_delta;
end $$;

create function public.cargar_apto(p_alumno uuid, p_vence date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_admin();
  update public.perfiles set apto_vence = p_vence where id = p_alumno;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  perform privado.auditar('cargar_apto', jsonb_build_object('alumno', p_alumno, 'vence', p_vence));
end $$;

-- Baja lógica. Las reservas futuras se borran, igual que al vencer la cuota, así se regeneran si vuelve.
create function public.baja_alumno(p_alumno uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_liberadas uuid[];
begin
  perform privado.exigir_admin();
  if p_alumno = auth.uid() then raise exception 'DATOS_INVALIDOS'; end if;
  perform 1 from public.horarios where id = any (privado.fijos_de(p_alumno)) order by id for no key update;
  perform privado.bloquear(array(select r.clase from public.reservas r join public.clases c on c.id = r.clase
    where r.alumno = p_alumno and r.estado = 'reservada' and c.inicio > privado.ahora()), p_alumno);

  update public.perfiles set activo = false where id = p_alumno and activo;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  update public.turnos_fijos set hasta = greatest(desde, privado.hoy()) where alumno = p_alumno and hasta is null;
  delete from public.lista_espera where alumno = p_alumno;
  with borradas as (
    delete from public.reservas r using public.clases c
    where c.id = r.clase and r.alumno = p_alumno and r.estado = 'reservada' and c.inicio > privado.ahora()
    returning r.clase
  ) select coalesce(array_agg(b.clase), '{}') into v_liberadas from borradas b;
  perform privado.auditar('baja_alumno', jsonb_build_object('alumno', p_alumno, 'clases_liberadas', cardinality(v_liberadas)));
  perform privado.procesar_esperas(v_liberadas);
end $$;

create function public.reactivar_alumno(p_alumno uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privado.exigir_admin();
  update public.perfiles set activo = true where id = p_alumno and not activo;
  if not found then raise exception 'DATOS_INVALIDOS'; end if;
  perform privado.auditar('reactivar_alumno', jsonb_build_object('alumno', p_alumno));
end $$;

---------------------------------------------------------------- Lecturas

create function privado.estado_cuota(p_hasta date) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_hasta is null then 'pendiente'
    when privado.hoy() <= p_hasta then 'al_dia'
    when privado.hoy() <= p_hasta + (privado.config()).dias_gracia then 'en_gracia'
    else 'vencida' end
$$;

create function public.admin_alumnos()
returns table (id uuid, nombre text, apellido text, email text, telefono text, rol text, activo boolean, plan int, habilitado_hasta date,
  estado_cuota text, cuota_por_vencer boolean, saldo int, apto_vence date, apto_por_vencer boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_admin();
  return query
  select p.id, p.nombre, p.apellido, u.email::text, p.telefono, p.rol, p.activo, p.plan::int, p.habilitado_hasta,
    privado.estado_cuota(p.habilitado_hasta),
    coalesce(p.habilitado_hasta between privado.hoy() and privado.hoy() + 7, false),
    privado.saldo(p.id), p.apto_vence,
    coalesce(p.apto_vence <= privado.hoy() + (privado.config()).dias_aviso_apto, false)
  from public.perfiles p join auth.users u on u.id = p.id
  order by lower(p.apellido), lower(p.nombre), p.id;
end $$;

-- Anotados sobre cupo en las últimas 4 semanas, por horario vigente. Sin clases todavía: porcentaje null.
create function public.ocupacion()
returns table (horario uuid, actividad text, dia_semana int, hora time, clases int, porcentaje int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.exigir_admin();
  return query
  select h.id, a.nombre, h.dia_semana::int, h.hora, count(c.id)::int, round(avg(privado.anotados(c.id) * 100.0 / c.cupo))::int
  from public.horarios h
  join public.actividades a on a.id = h.actividad
  left join public.clases c on c.horario = h.id and not c.cancelada
    and c.inicio <= privado.ahora() and c.inicio > privado.ahora() - interval '28 days'
  where h.activo
  group by h.id, a.nombre
  order by 6 desc nulls last, h.dia_semana, h.hora, h.id;
end $$;

---------------------------------------------------------------- Agenda del alumno: muestra todas las semanas configuradas

create function privado.agenda_hasta() returns date
language sql stable security definer set search_path = '' as $$
  select privado.hoy() + (privado.config()).semanas_generadas * 7 - 1
$$;

create or replace function public.agenda(p_desde date, p_hasta date default null, p_cambiando uuid default null)
returns table (clase uuid, actividad uuid, actividad_nombre text, color text, inicio timestamptz, fin timestamptz, profe text,
  cupo int, libres int, cancelada boolean, reserva uuid, perdida boolean, posicion_espera int, rechazo text,
  puede_esperar boolean, usadas_semana int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_alumno uuid := auth.uid();
  v_hasta date := coalesce(p_hasta, privado.agenda_hasta());
  v_cambiando uuid := (select r.id from public.reservas r
    where r.id = p_cambiando and r.alumno = v_alumno and r.estado = 'reservada');
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  if p_desde is null or v_hasta - p_desde not between 0 and 83 then raise exception 'DATOS_INVALIDOS'; end if;
  return query
  select c.id, a.id, a.nombre, a.color, c.inicio, c.fin, c.profe, c.cupo,
    greatest(0, c.cupo - privado.anotados(c.id)), c.cancelada,
    case when r.estado = 'reservada' then r.id end,
    coalesce(r.estado = 'cancelada' and r.ocupa_semana, false),
    case when e.id is not null then (
      select count(*)::int from public.lista_espera o where o.clase = c.id and (o.creada_en, o.id) <= (e.creada_en, e.id)) end,
    m.rechazo, privado.puede_esperar(c.id, m.rechazo),
    privado.semana_ocupada(v_alumno, privado.fecha_de(c.inicio))
  from public.clases c
  join public.actividades a on a.id = c.actividad
  -- offset 0: sin eso Postgres calcula el rechazo una vez por cada columna que lo usa.
  cross join lateral (select privado.motivo_rechazo(v_alumno, c.id, v_cambiando) as rechazo offset 0) m
  left join public.reservas r on r.clase = c.id and r.alumno = v_alumno
  left join public.lista_espera e on e.clase = c.id and e.alumno = v_alumno
  where c.inicio >= privado.inicio_de(p_desde, '00:00') and c.inicio < privado.inicio_de(v_hasta + 1, '00:00')
  order by c.inicio, a.nombre, c.id;
end $$;

drop function public.mi_resumen();
create function public.mi_resumen(out saldo int, out creditos_total int, out plan int, out estado_cuota text,
  out habilitado_hasta date, out reservable_hasta date, out entrenamientos_mes int, out apto_vence date, out apto_por_vencer boolean,
  out agenda_hasta date)
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.perfiles;
  v_cfg public.configuracion := privado.config();
  v_mes date := date_trunc('month', privado.hoy())::date;
begin
  select * into v from public.perfiles p where p.id = auth.uid() and p.activo;
  if not found then raise exception 'NO_AUTORIZADO'; end if;
  saldo := privado.saldo(v.id);
  creditos_total := privado.creditos_del_plan(v.plan);
  plan := v.plan;
  habilitado_hasta := v.habilitado_hasta;
  reservable_hasta := v.habilitado_hasta + v_cfg.dias_gracia;
  estado_cuota := privado.estado_cuota(v.habilitado_hasta);
  entrenamientos_mes := (select count(*) from public.reservas r join public.clases c on c.id = r.clase
    where r.alumno = v.id and r.asistencia = 'presente'
      and c.inicio >= privado.inicio_de(v_mes, '00:00')
      and c.inicio < privado.inicio_de((v_mes + interval '1 month')::date, '00:00'));
  apto_vence := v.apto_vence;
  apto_por_vencer := coalesce(v.apto_vence <= privado.hoy() + v_cfg.dias_aviso_apto, false);
  agenda_hasta := privado.agenda_hasta();
end $$;

grant execute on function public.mi_resumen(), public.crear_clase(uuid, date, time, int, int, text),
  public.editar_clase(uuid, time, int, int, text), public.cancelar_clase(uuid, text, boolean),
  public.cerrar_dias(date, date, text, boolean), public.admin_reservar(uuid, uuid, boolean),
  public.admin_mover(uuid, uuid, boolean), public.admin_quitar(uuid), public.marcar_asistencia(uuid, text),
  public.ajustar_creditos(uuid, int, text), public.cargar_apto(uuid, date), public.baja_alumno(uuid),
  public.reactivar_alumno(uuid), public.admin_alumnos(), public.ocupacion() to authenticated;
