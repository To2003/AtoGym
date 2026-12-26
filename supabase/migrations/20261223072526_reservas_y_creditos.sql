-- ───────── Reglas ─────────

create function privado.fecha_de(p timestamptz) returns date
language sql stable set search_path = '' as $$ select (p at time zone 'America/Argentina/Buenos_Aires')::date $$;

-- Única función de costo: la usan cotizar_cambio, cancelar y cambiar.
create function privado.costo_cambio(p_reserva uuid, out costo int, out en_plazo boolean, out exenta boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_falta interval;
  v_cfg public.configuracion := privado.config();
begin
  select c.inicio - privado.ahora(), r.origen = 'espera' or coalesce(c.modificada_en > r.creada_en, false)
    into v_falta, exenta
    from public.reservas r join public.clases c on c.id = r.clase where r.id = p_reserva;
  en_plazo := v_falta >= make_interval(hours => v_cfg.horas_minimas);
  costo := case
    when exenta or not en_plazo or v_falta >= make_interval(hours => v_cfg.horas_gratis) then 0
    when v_falta >= make_interval(hours => v_cfg.horas_costo_1) then 1
    else 2
  end;
end $$;

-- El saldo se calcula: créditos del plan más movimientos del mes en curso.
create function privado.creditos_del_plan(p_plan int) returns int
language sql stable security definer set search_path = '' as $$
  select case p_plan when 1 then creditos_plan_1 when 2 then creditos_plan_2 when 3 then creditos_plan_3 else 0 end
  from public.configuracion
$$;

create function privado.saldo(p_alumno uuid) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, privado.creditos_del_plan(p.plan) + coalesce((
    select sum(m.delta) from public.movimientos_credito m
    where m.alumno = p.id and m.mes = date_trunc('month', privado.hoy())::date), 0))::int
  from public.perfiles p where p.id = p_alumno
$$;

-- Reservas que cuentan en la semana (lunes a domingo) de esa fecha.
create function privado.semana_ocupada(p_alumno uuid, p_fecha date, p_excluir uuid[] default '{}') returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int
  from public.reservas r join public.clases c on c.id = r.clase
  where r.alumno = p_alumno and r.ocupa_semana and r.id <> all (p_excluir)
    and c.inicio >= privado.inicio_de(date_trunc('week', p_fecha)::date, '00:00')
    and c.inicio < privado.inicio_de(date_trunc('week', p_fecha)::date + 7, '00:00')
$$;

create function privado.anotados(p_clase uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.reservas where clase = p_clase and estado = 'reservada'
$$;

create function privado.habilitado_para(p_alumno uuid, p_fecha date) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select activo and plan is not null and p_fecha <= habilitado_hasta + (privado.config()).dias_gracia
    from public.perfiles where id = p_alumno), false)
$$;

-- Código de error si el alumno no puede tomar esa clase, o null si puede.
-- p_cambiando: reserva que soltaría a cambio; no cuenta en el límite semanal.
create function privado.motivo_rechazo(p_alumno uuid, p_clase uuid, p_cambiando uuid default null) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_clase public.clases;
  v_mia public.reservas;
  v_fecha date;
begin
  select * into v_clase from public.clases where id = p_clase;
  if not found then return 'DATOS_INVALIDOS'; end if;
  if v_clase.cancelada then return 'CLASE_CANCELADA'; end if;
  if v_clase.inicio <= privado.ahora() then return 'FUERA_DE_PLAZO'; end if;
  v_fecha := privado.fecha_de(v_clase.inicio);
  if not privado.habilitado_para(p_alumno, v_fecha) then return 'NO_HABILITADO'; end if;
  select * into v_mia from public.reservas where clase = p_clase and alumno = p_alumno;
  if v_mia.estado = 'reservada' then return 'YA_RESERVADA'; end if;
  -- Si había perdido esta misma clase, volver no la cuenta dos veces.
  if privado.semana_ocupada(p_alumno, v_fecha, array_remove(array[v_mia.id, p_cambiando], null))
    >= (select plan from public.perfiles where id = p_alumno)
  then return 'LIMITE_SEMANAL'; end if;
  if privado.anotados(p_clase) >= v_clase.cupo then return 'SIN_CUPO'; end if;
  return null;
end $$;

-- ───────── Piezas de escritura. Quien las llama ya bloqueó clase y perfil. ─────────

create function privado.anotar(p_alumno uuid, p_clase uuid, p_origen text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.reservas (clase, alumno, origen, creada_en) values (p_clase, p_alumno, p_origen, privado.ahora())
  on conflict (clase, alumno) do update set estado = 'reservada', ocupa_semana = true, origen = excluded.origen,
    asistencia = null, creada_en = excluded.creada_en, cancelada_en = null
  returning id into v_id;
  delete from public.lista_espera where clase = p_clase and alumno = p_alumno;
  return v_id;
end $$;

create function privado.soltar(p_reserva uuid, p_costo int, p_pierde boolean, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reservas set estado = 'cancelada', ocupa_semana = p_pierde, asistencia = null, cancelada_en = privado.ahora()
    where id = p_reserva;
  if p_costo > 0 and not p_pierde then
    insert into public.movimientos_credito (alumno, mes, delta, motivo, reserva, autor)
      select alumno, date_trunc('month', privado.hoy())::date, -p_costo, p_motivo, id, auth.uid()
      from public.reservas where id = p_reserva;
  end if;
end $$;

create function privado.datos_clase(p_clase uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('clase', c.id, 'actividad', a.nombre, 'inicio', c.inicio, 'fin', c.fin, 'profe', c.profe)
  from public.clases c join public.actividades a on a.id = c.actividad where c.id = p_clase
$$;

-- Lista de espera: se completa en H4. Se llama desde cada operación que libera un lugar.
create function privado.procesar_espera(p_clase uuid) returns void
language sql set search_path = '' as $$ select $$;

-- Bloquea en el orden acordado: clases por id y después el perfil.
create function privado.bloquear(p_clases uuid[], p_alumno uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.clases where id = any (p_clases) order by id for update;
  perform 1 from public.perfiles where id = p_alumno for no key update;
end $$;

-- La reserva, si es de quien llama y se puede tocar. Mismo error si es ajena o no existe.
create function privado.reserva_propia(p_reserva uuid) returns public.reservas
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.reservas;
begin
  select * into v from public.reservas where id = p_reserva and alumno = auth.uid();
  if not found or not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  return v;
end $$;

-- ───────── RPC del alumno ─────────

create function public.reservar(p_clase uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_alumno uuid := auth.uid();
  v_rechazo text;
  v_id uuid;
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  perform privado.bloquear(array[p_clase], v_alumno);
  v_rechazo := privado.motivo_rechazo(v_alumno, p_clase);
  if v_rechazo is not null then raise exception '%', v_rechazo; end if;
  v_id := privado.anotar(v_alumno, p_clase, 'suelta');
  insert into public.notificaciones (destinatario, tipo, datos)
    values (v_alumno, 'reserva_confirmada', jsonb_build_object('clases', jsonb_build_array(privado.datos_clase(p_clase))));
  return v_id;
end $$;

-- pierde_clase: qué pasa si cancela (no si cambia).
create function public.cotizar_cambio(p_reserva uuid,
  out costo int, out saldo int, out puede_cambiar boolean, out pierde_clase boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_reserva public.reservas := privado.reserva_propia(p_reserva);
  v record;
begin
  if v_reserva.estado <> 'reservada' then raise exception 'DATOS_INVALIDOS'; end if;
  if (select inicio from public.clases where id = v_reserva.clase) <= privado.ahora() then
    raise exception 'FUERA_DE_PLAZO';
  end if;
  select * into v from privado.costo_cambio(p_reserva);
  costo := v.costo;
  saldo := privado.saldo(v_reserva.alumno);
  puede_cambiar := v.en_plazo and saldo >= costo;
  pierde_clase := not v.exenta and not puede_cambiar;
end $$;

-- p_costo_visto y p_pierde_visto: lo que se le mostró. Si ya no es así, no se cancela.
create function public.cancelar(p_reserva uuid, p_costo_visto int, p_pierde_visto boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_reserva public.reservas := privado.reserva_propia(p_reserva);
  v record;
begin
  perform privado.bloquear(array[v_reserva.clase], v_reserva.alumno);
  v_reserva := privado.reserva_propia(p_reserva);
  if v_reserva.estado = 'cancelada' then return; end if; -- doble toque
  select * into v from public.cotizar_cambio(p_reserva);
  if (v.costo, v.pierde_clase) is distinct from (p_costo_visto, p_pierde_visto) then
    raise exception 'COSTO_CAMBIO';
  end if;
  perform privado.soltar(p_reserva, v.costo, v.pierde_clase, 'Cancelación de clase');
  perform privado.procesar_espera(v_reserva.clase);
end $$;

create function public.cambiar(p_reserva uuid, p_destino uuid, p_costo_visto int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_reserva public.reservas := privado.reserva_propia(p_reserva);
  v record;
  v_rechazo text;
  v_id uuid;
begin
  perform privado.bloquear(array[v_reserva.clase, p_destino], v_reserva.alumno);
  v_reserva := privado.reserva_propia(p_reserva);
  if v_reserva.estado = 'cancelada' then raise exception 'DATOS_INVALIDOS'; end if;

  select * into v from privado.costo_cambio(p_reserva);
  if not v.en_plazo then raise exception 'FUERA_DE_PLAZO'; end if;
  if v.costo is distinct from p_costo_visto then raise exception 'COSTO_CAMBIO'; end if;
  if privado.saldo(v_reserva.alumno) < v.costo then raise exception 'SIN_CREDITOS'; end if;
  v_rechazo := privado.motivo_rechazo(v_reserva.alumno, p_destino, p_reserva);
  if v_rechazo is not null then raise exception '%', v_rechazo; end if;

  perform privado.soltar(p_reserva, v.costo, false, 'Cambio de clase');
  v_id := privado.anotar(v_reserva.alumno, p_destino, 'suelta');
  insert into public.notificaciones (destinatario, tipo, datos) values (v_reserva.alumno, 'reserva_confirmada',
    jsonb_build_object('clases', jsonb_build_array(privado.datos_clase(p_destino)), 'anterior', privado.datos_clase(v_reserva.clase)));
  perform privado.procesar_espera(v_reserva.clase);
  return v_id;
end $$;

-- ───────── Lecturas ─────────

-- Clases entre dos fechas con lo que le importa a quien mira. Sin datos de otros alumnos.
-- rechazo: por qué no puede reservarla, o null si puede. p_cambiando: reserva propia que quiere cambiar.
create function public.agenda(p_desde date, p_hasta date, p_cambiando uuid default null)
returns table (clase uuid, actividad uuid, actividad_nombre text, color text, inicio timestamptz, fin timestamptz, profe text,
  cupo int, libres int, cancelada boolean, reserva uuid, perdida boolean, posicion_espera int, rechazo text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_alumno uuid := auth.uid();
  v_cambiando uuid := (select r.id from public.reservas r where r.id = p_cambiando and r.alumno = v_alumno);
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  if p_desde is null or p_hasta is null or p_hasta - p_desde not between 0 and 34 then raise exception 'DATOS_INVALIDOS'; end if;
  return query
  select c.id, a.id, a.nombre, a.color, c.inicio, c.fin, c.profe, c.cupo,
    greatest(0, c.cupo - privado.anotados(c.id)), c.cancelada,
    case when r.estado = 'reservada' then r.id end,
    coalesce(r.estado = 'cancelada' and r.ocupa_semana, false),
    case when e.id is not null then (
      select count(*)::int from public.lista_espera o where o.clase = c.id and (o.creada_en, o.id) <= (e.creada_en, e.id)) end,
    privado.motivo_rechazo(v_alumno, c.id, v_cambiando)
  from public.clases c
  join public.actividades a on a.id = c.actividad
  left join public.reservas r on r.clase = c.id and r.alumno = v_alumno
  left join public.lista_espera e on e.clase = c.id and e.alumno = v_alumno
  where c.inicio >= privado.inicio_de(p_desde, '00:00') and c.inicio < privado.inicio_de(p_hasta + 1, '00:00')
  order by c.inicio, a.nombre, c.id;
end $$;

create function public.mi_resumen(out saldo int, out creditos_total int, out plan int, out estado_cuota text,
  out habilitado_hasta date, out reservable_hasta date, out entrenamientos_mes int, out apto_vence date, out apto_por_vencer boolean)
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
  estado_cuota := case
    when v.habilitado_hasta is null then 'pendiente'
    when privado.hoy() <= v.habilitado_hasta then 'al_dia'
    when privado.hoy() <= reservable_hasta then 'en_gracia'
    else 'vencida' end;
  entrenamientos_mes := (select count(*) from public.reservas r join public.clases c on c.id = r.clase
    where r.alumno = v.id and r.asistencia = 'presente'
      and c.inicio >= privado.inicio_de(v_mes, '00:00')
      and c.inicio < privado.inicio_de((v_mes + interval '1 month')::date, '00:00'));
  apto_vence := v.apto_vence;
  apto_por_vencer := coalesce(v.apto_vence <= privado.hoy() + v_cfg.dias_aviso_apto, false);
end $$;

grant execute on function public.reservar(uuid), public.cotizar_cambio(uuid), public.cancelar(uuid, int, boolean),
  public.cambiar(uuid, uuid, int), public.agenda(date, date, uuid), public.mi_resumen() to authenticated;
