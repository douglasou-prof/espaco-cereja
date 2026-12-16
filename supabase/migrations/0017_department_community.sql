-- ============================================================
-- Espaço CEREJA - Migration 0017: departamento "Evento Particular de pessoa da comunidade"
-- Somente acrescenta um departamento (não altera nem remove nada).
-- ============================================================
insert into public.departments (name, sort_order) values
  ('Evento Particular de pessoa da comunidade (não membro)', 95)
on conflict (name) do nothing;
