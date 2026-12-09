-- Correr UNA vez si ya habías corrido schema.sql antes de esta versión

-- Cada quien puede cambiar SOLO su propio nombre (no es_admin)
revoke update on public.perfiles from authenticated;
grant update (nombre) on public.perfiles to authenticated;
create policy "editar mi nombre" on public.perfiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
