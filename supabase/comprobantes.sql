-- Comprobantes de pago (fotos) para los envíos
alter table public.envios add column if not exists comprobante text;

insert into storage.buckets (id, name, public)
values ('comprobantes', 'comprobantes', false)
on conflict (id) do nothing;

-- Los dos ven los comprobantes; cada uno sube/borra en su carpeta (el admin en cualquiera)
create policy "ver comprobantes" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes');
create policy "subir comprobantes" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin()));
create policy "borrar comprobantes" on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin()));
