-- Lo que las pantallas necesitan mostrar sin calcular nada: saldo que queda, clases usadas en la semana
-- y si se puede entrar a la lista de espera.

-- Misma regla para mostrar el botón y para aceptar el pedido.
create function privado.puede_esperar(p_clase uuid, p_rechazo text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_rechazo in ('SIN_CUPO', 'LIMITE_SEMANAL'), false)
    and privado.anotados(p_clase) >= (select cupo from public.clases where id = p_clase)
$$;

create or replace function public.unirse_espera(p_clase uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_alumno uuid := auth.uid();
  v_rechazo text;
begin
  if not privado.esta_activo() then raise exception 'NO_AUTORIZADO'; end if;
  perform privado.bloquear(array[p_clase], v_alumno);
  v_rechazo := privado.motivo_rechazo(v_alumno, p_clase);
  if v_rechazo is null then raise exception 'CLASE_CON_LUGAR'; end if;
  if not privado.puede_esperar(p_clase, v_rechazo) then raise exception '%', v_rechazo; end if;

  insert into public.lista_espera (clase, alumno, creada_en) values (p_clase, v_alumno, privado.ahora())
    on conflict (clase, alumno) do nothing;
  return (
    select count(*) from public.lista_espera o
    join public.lista_espera yo on yo.clase = o.clase and yo.alumno = v_alumno
    where o.clase = p_clase and (o.creada_en, o.id) <= (yo.creada_en, yo.id));
end $$;

drop function public.cotizar_cambio(uuid);
create function public.cotizar_cambio(p_reserva uuid,
  out costo int, out saldo int, out puede_cambiar boolean, out pierde_clase boolean, out saldo_despues int)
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
  saldo_despues := case when puede_cambiar then saldo - costo else saldo end;
end $$;

drop function public.agenda(date, date, uuid);
create function public.agenda(p_desde date, p_hasta date, p_cambiando uuid default null)
returns table (clase uuid, actividad uuid, actividad_nombre text, color text, inicio timestamptz, fin timestamptz, profe text,
  cupo int, libres int, cancelada boolean, reserva uuid, perdida boolean, posicion_espera int, rechazo text,
  puede_esperar boolean, usadas_semana int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_alumno uuid := auth.uid();
  v_cambiando uuid := (select r.id from public.reservas r
    where r.id = p_cambiando and r.alumno = v_alumno and r.estado = 'reservada');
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
    m.rechazo, privado.puede_esperar(c.id, m.rechazo),
    privado.semana_ocupada(v_alumno, privado.fecha_de(c.inicio))
  from public.clases c
  join public.actividades a on a.id = c.actividad
  -- offset 0: sin eso Postgres calcula el rechazo una vez por cada columna que lo usa.
  cross join lateral (select privado.motivo_rechazo(v_alumno, c.id, v_cambiando) as rechazo offset 0) m
  left join public.reservas r on r.clase = c.id and r.alumno = v_alumno
  left join public.lista_espera e on e.clase = c.id and e.alumno = v_alumno
  where c.inicio >= privado.inicio_de(p_desde, '00:00') and c.inicio < privado.inicio_de(p_hasta + 1, '00:00')
  order by c.inicio, a.nombre, c.id;
end $$;

grant execute on function public.cotizar_cambio(uuid), public.agenda(date, date, uuid) to authenticated;
