-- Envío de la cola de notificaciones. La Edge Function `enviar-notificaciones` se conecta directo a la base:
-- nada de esto se puede llamar desde la API.
create extension if not exists pg_net with schema extensions;

-- Reserva un lote para enviar. Cuenta el intento y aleja el próximo, así dos corridas a la vez no toman lo mismo
-- y un corte a mitad de camino se reintenta solo. Son 3 intentos: ya, a los 15 minutos y a las 2 horas.
create function privado.tomar_notificaciones(p_limite int default 50)
returns table (id uuid, tipo text, datos jsonb, nombre text, email text)
language plpgsql security definer set search_path = '' as $$
begin
  -- No se manda lo que ya no sirve: clases que empezaron o cuentas dadas de baja.
  update public.notificaciones n set intentos = 3, error = 'Ya no correspondía enviarlo'
  where n.enviada_en is null and n.intentos < 3 and n.proximo_intento <= privado.ahora() and (
    not exists (select 1 from jsonb_array_elements(n.datos -> 'clases') c where (c ->> 'inicio')::timestamptz > privado.ahora())
    or not exists (select 1 from public.perfiles p where p.id = n.destinatario and p.activo));

  return query
  with lote as (
    select n.id from public.notificaciones n
    where n.enviada_en is null and n.intentos < 3 and n.proximo_intento <= privado.ahora()
    order by n.creada_en, n.id limit p_limite for update skip locked
  ), tomadas as (
    update public.notificaciones n set intentos = n.intentos + 1,
      proximo_intento = privado.ahora() + case n.intentos when 0 then interval '15 minutes' else interval '2 hours' end
    from lote where n.id = lote.id returning n.*
  )
  select t.id, t.tipo, t.datos, p.nombre, u.email::text
  from tomadas t join public.perfiles p on p.id = t.destinatario join auth.users u on u.id = t.destinatario
  order by t.creada_en, t.id;
end $$;

-- p_error null = enviada.
create function privado.cerrar_notificacion(p_id uuid, p_error text) returns void
language sql security definer set search_path = '' as $$
  update public.notificaciones set error = left(p_error, 500), enviada_en = case when p_error is null then privado.ahora() end where id = p_id
$$;

-- Brevo cortó por límite de envíos: no es culpa del email, así que no gasta el intento. Prueba en una hora.
create function privado.postergar_notificaciones(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.notificaciones set intentos = intentos - 1, error = 'Límite de envíos', proximo_intento = privado.ahora() + interval '1 hour'
  where id = any (p_ids) and enviada_en is null and intentos > 0
$$;

-- Despierta a la función solo si hay algo para mandar. La dirección y el secreto están en Vault (ver docs/OPERACION.md);
-- si no están cargados, no hace nada.
create function privado.enviar_notificaciones() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'envios_url');
  v_secreto text := (select decrypted_secret from vault.decrypted_secrets where name = 'envios_secreto');
begin
  if v_url is null or v_secreto is null or not exists (
    select 1 from public.notificaciones where enviada_en is null and intentos < 3 and proximo_intento <= privado.ahora()) then return; end if;
  perform net.http_post(url := v_url, body := '{}'::jsonb, timeout_milliseconds := 60000,
    headers := jsonb_build_object('content-type', 'application/json', 'x-secreto', v_secreto));
end $$;

select cron.schedule('enviar-notificaciones', '*/5 * * * *', 'select privado.enviar_notificaciones()');
