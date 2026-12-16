-- ============================================================
-- Espaço CEREJA - Migration 0013
-- Permite ao membro apagar fotos da própria pasta (ex.: refazer foto
-- antes de enviar a retirada) e ao admin apagar qualquer foto do bucket.
-- Apenas acrescenta uma política nova; não altera dados existentes.
-- ============================================================
drop policy if exists emprestimos_delete on storage.objects;
create policy emprestimos_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'emprestimos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
