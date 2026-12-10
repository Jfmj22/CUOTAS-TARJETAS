-- Llave de transferencia que se muestra arriba a la derecha (la edita el admin desde "Personalizar")
alter table public.ajustes add column if not exists llave text not null default '';
alter table public.ajustes add column if not exists titular text not null default '';
