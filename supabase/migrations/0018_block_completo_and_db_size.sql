-- ============================================================
-- Espaço CEREJA - Migration 0018 (só substitui funções; não apaga nem altera dados)
-- 1) Bloqueio com área "Espaço Completo" passa a valer para qualquer área
--    (antes, um bloqueio só de "completo" não barrava reserva de campo/quadra/cozinha).
-- 2) Tamanho do banco: somente administradores e cadastros aprovados.
-- ============================================================
create or replace function public.booking_block_reason(p_spaces text[], p_slot tstzrange)
returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select w.label
  from public.blocked_windows(lower(p_slot), upper(p_slot)) w
  where (w.space_id = any (p_spaces)
         or (w.space_id = 'completo' and p_spaces && array['cozinha', 'quadra', 'campo', 'completo']))
    and w.slot && p_slot
  limit 1;
$$;

create or replace function public.db_size_bytes()
returns bigint
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.current_profile_approved() then
    raise exception 'Seu cadastro ainda está em análise.' using errcode = 'P0001';
  end if;
  return pg_database_size(current_database());
end;
$$;
