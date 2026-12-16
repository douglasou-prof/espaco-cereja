-- ============================================================
-- Espaço CEREJA - Migration 0014
-- Empréstimo: membro informa para qual evento pede e, se for o caso,
-- qual ministério da igreja está fazendo o pedido.
-- Somente aditiva: acrescenta colunas e substitui a função loan_create.
-- ============================================================
alter table public.loans add column if not exists event_name text;
alter table public.loans add column if not exists ministry text;

drop function if exists public.loan_create(date, date, jsonb, text);

create or replace function public.loan_create(
  p_pickup date,
  p_return date,
  p_items jsonb,
  p_notes text,
  p_event text,
  p_ministry text default null
)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_item jsonb;
begin
  if not public.has_loan_access() then
    raise exception 'Você ainda não tem acesso ao empréstimo de itens.' using errcode = 'P0001';
  end if;
  if not public.current_profile_approved() then
    raise exception 'Seu cadastro ainda está em análise.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_event,''))) < 3 then
    raise exception 'Informe para qual evento é o empréstimo.' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_event,''))) > 150 or length(trim(coalesce(p_ministry,''))) > 100 then
    raise exception 'Nome do evento ou ministério muito longo.' using errcode = 'P0001';
  end if;
  if p_return < p_pickup then raise exception 'A data de entrega deve ser depois da retirada.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Escolha pelo menos um item.' using errcode = 'P0001';
  end if;

  insert into public.loans (user_id, pickup_date, return_date, notes, event_name, ministry)
  values (auth.uid(), p_pickup, p_return, nullif(trim(coalesce(p_notes,'')),''),
          trim(p_event), nullif(trim(coalesce(p_ministry,'')),''))
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if not exists (select 1 from public.loan_items where id = (v_item->>'item_id')::uuid and active) then
      raise exception 'Item inválido ou indisponível.' using errcode = 'P0001';
    end if;
    insert into public.loan_lines (loan_id, item_id, item_name, quantity)
    select v_id, i.id, i.name, (v_item->>'quantity')::int
    from public.loan_items i where i.id = (v_item->>'item_id')::uuid;
  end loop;
  return v_id;
end; $$;
revoke all on function public.loan_create(date, date, jsonb, text, text, text) from public, anon;
grant execute on function public.loan_create(date, date, jsonb, text, text, text) to authenticated;
