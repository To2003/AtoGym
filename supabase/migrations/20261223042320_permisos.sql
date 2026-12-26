grant usage on schema privado to authenticated;
grant execute on function privado.esta_activo(), privado.es_admin(), privado.hoy() to authenticated;

-- Un alumno dado de baja no lee nada: toda política pide esta_activo() o es_admin().

grant select, update (nombre, apellido, telefono) on public.perfiles to authenticated;
create policy leer on public.perfiles for select to authenticated
  using ((id = (select auth.uid()) and activo) or (select privado.es_admin()));
create policy editar on public.perfiles for update to authenticated
  using ((id = (select auth.uid()) and activo) or (select privado.es_admin()))
  with check ((id = (select auth.uid()) and activo) or (select privado.es_admin()));

-- Lo propio, o todo si es admin. Se escribe solo con funciones.
grant select on public.reservas, public.lista_espera, public.movimientos_credito, public.turnos_fijos to authenticated;
create policy leer on public.reservas for select to authenticated
  using ((alumno = (select auth.uid()) and (select privado.esta_activo())) or (select privado.es_admin()));
create policy leer on public.lista_espera for select to authenticated
  using ((alumno = (select auth.uid()) and (select privado.esta_activo())) or (select privado.es_admin()));
create policy leer on public.movimientos_credito for select to authenticated
  using ((alumno = (select auth.uid()) and (select privado.esta_activo())) or (select privado.es_admin()));
create policy leer on public.turnos_fijos for select to authenticated
  using ((alumno = (select auth.uid()) and (select privado.esta_activo())) or (select privado.es_admin()));

-- Datos comunes a todos.
grant select on public.actividades, public.horarios, public.clases, public.dias_cerrados to authenticated;
create policy leer on public.actividades for select to authenticated using ((select privado.esta_activo()));
create policy leer on public.horarios for select to authenticated using ((select privado.esta_activo()));
create policy leer on public.clases for select to authenticated using ((select privado.esta_activo()));
create policy leer on public.dias_cerrados for select to authenticated using ((select privado.esta_activo()));

grant insert (nombre, color, activa), update (nombre, color, activa), delete on public.actividades to authenticated;
create policy crear on public.actividades for insert to authenticated with check ((select privado.es_admin()));
create policy editar on public.actividades for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
create policy borrar on public.actividades for delete to authenticated using ((select privado.es_admin()));

grant select, insert (titulo, texto, visible_hasta), update (titulo, texto, visible_hasta), delete on public.avisos to authenticated;
create policy leer on public.avisos for select to authenticated
  using ((visible_hasta >= (select privado.hoy()) and (select privado.esta_activo())) or (select privado.es_admin()));
create policy crear on public.avisos for insert to authenticated with check ((select privado.es_admin()));
create policy editar on public.avisos for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));
create policy borrar on public.avisos for delete to authenticated using ((select privado.es_admin()));

grant select, update (horas_gratis, horas_costo_1, horas_minimas, creditos_plan_1, creditos_plan_2, creditos_plan_3,
  dias_gracia, dias_baja_fijos, horas_espera_auto, semanas_generadas, dias_aviso_apto) on public.configuracion to authenticated;
create policy leer on public.configuracion for select to authenticated using ((select privado.es_admin()));
create policy editar on public.configuracion for update to authenticated
  using ((select privado.es_admin())) with check ((select privado.es_admin()));

grant select on public.auditoria to authenticated;
create policy leer on public.auditoria for select to authenticated using ((select privado.es_admin()));

-- notificaciones: sin permisos ni políticas. Solo la tocan las funciones de la base.
