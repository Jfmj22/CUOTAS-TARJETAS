-- Personalización de la app (título, subtítulo, ícono). Solo el administrador la edita.
create table if not exists public.ajustes (
  id int primary key default 1 check (id = 1),
  titulo text not null default 'Cuotas compartidas',
  subtitulo text not null default 'Control de cuotas de tarjetas',
  icono text not null default '💳'
);
insert into public.ajustes (id) values (1) on conflict do nothing;

alter table public.ajustes enable row level security;
create policy "leer ajustes" on public.ajustes for select to authenticated using (true);
create policy "admin edita ajustes" on public.ajustes for update to authenticated
  using (public.es_admin()) with check (public.es_admin());

grant select, update on public.ajustes to authenticated;
