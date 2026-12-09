-- =========================================================
-- App de cuotas compartidas (John y Leonel)
-- Correr completo en Supabase → SQL Editor → New query → Run
-- =========================================================

-- ---------- Tablas ----------
create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  es_admin boolean not null default false
);

create table if not exists public.creditos (
  id text primary key,
  nombre text not null,
  tarjeta text,
  monto numeric not null,
  num_cuotas int not null,
  dia_pago int not null,
  fecha_primera_cuota date not null,
  fecha_compra date,
  tasa_defecto numeric not null default 0,      -- % mensual, ej. 2.1593
  con_interes boolean not null default true,
  orden int not null default 0
);

create table if not exists public.cuotas (
  id bigserial primary key,
  credito_id text not null references public.creditos(id) on delete cascade,
  numero int not null,
  fecha date not null,
  tasa numeric,                -- null = usar tasa_defecto del crédito
  interes_manual numeric,      -- null = calcular saldo × tasa
  pagada_banco boolean not null default false,
  fecha_pago_banco date,
  unique (credito_id, numero)
);

create table if not exists public.envios (
  id bigserial primary key,
  usuario_id uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  monto numeric not null check (monto > 0),
  fecha date not null default current_date,
  nota text,
  creado_en timestamptz not null default now()
);

create table if not exists public.coberturas (
  id bigserial primary key,
  cuota_id bigint not null references public.cuotas(id) on delete cascade,
  usuario_id uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  monto numeric not null check (monto > 0),
  creado_en timestamptz not null default now(),
  unique (cuota_id, usuario_id)
);

-- ---------- ¿Es John? ----------
create or replace function public.es_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select coalesce((select es_admin from public.perfiles where id = auth.uid()), false);
$$;

-- ---------- Seguridad (RLS) ----------
alter table public.perfiles   enable row level security;
alter table public.creditos   enable row level security;
alter table public.cuotas     enable row level security;
alter table public.envios     enable row level security;
alter table public.coberturas enable row level security;

-- Los dos usuarios ven todo
create policy "leer perfiles"   on public.perfiles   for select to authenticated using (true);
create policy "leer creditos"   on public.creditos   for select to authenticated using (true);
create policy "leer cuotas"     on public.cuotas     for select to authenticated using (true);
create policy "leer envios"     on public.envios     for select to authenticated using (true);
create policy "leer coberturas" on public.coberturas for select to authenticated using (true);

-- Cada quien puede cambiar SOLO su propio nombre (no es_admin)
revoke update on public.perfiles from authenticated;
grant update (nombre) on public.perfiles to authenticated;
create policy "editar mi nombre" on public.perfiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Solo John cambia créditos y cuotas (tasas, fechas, pagada al banco)
create policy "admin edita creditos" on public.creditos for all to authenticated
  using (public.es_admin()) with check (public.es_admin());
create policy "admin edita cuotas" on public.cuotas for all to authenticated
  using (public.es_admin()) with check (public.es_admin());

-- Envíos y coberturas: cada uno los suyos; John puede corregir los de todos
create policy "crear envio"  on public.envios for insert to authenticated
  with check (usuario_id = auth.uid() or public.es_admin());
create policy "editar envio" on public.envios for update to authenticated
  using (usuario_id = auth.uid() or public.es_admin())
  with check (usuario_id = auth.uid() or public.es_admin());
create policy "borrar envio" on public.envios for delete to authenticated
  using (usuario_id = auth.uid() or public.es_admin());

create policy "crear cobertura"  on public.coberturas for insert to authenticated
  with check (usuario_id = auth.uid() or public.es_admin());
create policy "editar cobertura" on public.coberturas for update to authenticated
  using (usuario_id = auth.uid() or public.es_admin())
  with check (usuario_id = auth.uid() or public.es_admin());
create policy "borrar cobertura" on public.coberturas for delete to authenticated
  using (usuario_id = auth.uid() or public.es_admin());

-- ---------- Datos iniciales ----------
insert into public.creditos
  (id, nombre, tarjeta, monto, num_cuotas, dia_pago, fecha_primera_cuota, fecha_compra, tasa_defecto, con_interes, orden)
values
  ('mc6m',   'Compra 6M', 'Mastercard *5219', 6000000, 36, 19, '2026-10-19', '2026-09-27', 2.1593, true,  1),
  ('amex3m', 'Compra 3M', 'AmEx *3053',       3000000, 36,  2, '2026-11-03', '2026-09-27', 2.1593, true,  2),
  ('elite',  'Elite',     'Sin intereses',    3000000, 36,  2, '2027-02-02', null,         0,      false, 3)
on conflict (id) do nothing;

-- 36 cuotas por crédito: la 1 en la fecha inicial, las demás el día de pago de cada mes
insert into public.cuotas (credito_id, numero, fecha)
select c.id, g.n,
  case when g.n = 1 then c.fecha_primera_cuota
  else make_date(
    extract(year from x.d)::int,
    extract(month from x.d)::int,
    least(c.dia_pago, extract(day from (x.d + interval '1 month - 1 day'))::int))
  end
from public.creditos c
cross join lateral generate_series(1, c.num_cuotas) as g(n)
cross join lateral (
  select (date_trunc('month', c.fecha_primera_cuota) + make_interval(months => g.n - 1))::date as d
) x
on conflict (credito_id, numero) do nothing;

-- Tasas reales de los extractos e interés de la cuota 1 (estimado por días)
update public.cuotas set tasa = 2.1155, interes_manual = 38079
  where credito_id = 'amex3m' and numero = 1;   -- 18 días (27-sep a 15-oct)
update public.cuotas set tasa = 2.1003
  where credito_id = 'amex3m' and numero = 2;
update public.cuotas set tasa = 2.1593, interes_manual = 12956
  where credito_id = 'mc6m' and numero = 1;     -- 3 días (27-sep a 30-sep)

-- Cuotas ya pagadas al banco por John (al 9-dic-2026)
update public.cuotas set pagada_banco = true, fecha_pago_banco = fecha
  where (credito_id = 'amex3m' and numero in (1, 2))
     or (credito_id = 'mc6m'   and numero in (1, 2));
