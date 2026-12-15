-- ============================================================
-- Espaço CEREJA - Migration 0004: Storage para fotos de vistoria
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vistorias',
  'vistorias',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

drop policy if exists vistorias_insert on storage.objects;
create policy vistorias_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vistorias'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists vistorias_select on storage.objects;
create policy vistorias_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'vistorias'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

drop policy if exists vistorias_delete on storage.objects;
create policy vistorias_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'vistorias'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
