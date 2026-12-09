-- =========================================================
-- Correr DESPUÉS de crear las dos cuentas en
-- Authentication → Users → Add user → Create new user
--   john@cuotas.example.com    (marcar "Auto Confirm User")
--   leonel@cuotas.example.com  (marcar "Auto Confirm User")
-- Las contraseñas las defines tú ahí; no van en el código.
-- =========================================================
insert into public.perfiles (id, nombre, es_admin)
select id, 'John', true  from auth.users where email = 'john@cuotas.example.com'
union all
select id, 'Leonel', false from auth.users where email = 'leonel@cuotas.example.com'
on conflict (id) do update set nombre = excluded.nombre, es_admin = excluded.es_admin;

-- Verificar: deben salir 2 filas
select nombre, es_admin from public.perfiles;
