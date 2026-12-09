-- Permisos de acceso a las tablas (proyectos nuevos de Supabase no los dan solos).
-- La seguridad real la dan las reglas RLS de schema.sql.
grant usage on schema public to authenticated;

grant select on public.perfiles, public.creditos, public.cuotas,
                public.envios, public.coberturas to authenticated;

grant insert, update, delete on public.creditos, public.cuotas to authenticated;
grant insert, update, delete on public.envios, public.coberturas to authenticated;
grant usage, select on all sequences in schema public to authenticated;

grant update (nombre) on public.perfiles to authenticated;
grant execute on function public.es_admin() to authenticated;
