-- ============================================================
-- Espaço CEREJA - Migration 0012
-- Controle de gastos (admin) e Empréstimo de itens
-- Somente adiciona tabelas, funções e políticas novas.
-- ============================================================

-- ---------------- 1) CONTROLE DE GASTOS (só administradores) ----------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null,
  description text not null,
  category text not null default 'manutencao'
    check (category in ('manutencao','limpeza','material','outros')),
  amount_cents bigint not null check (amount_cents >= 0),
  requester_name text,
  supplier text,
  notes text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_date_idx on public.expenses (expense_date desc);

alter table public.expenses enable row level security;

drop policy if exists expenses_admin_all on public.expenses;
create policy expenses_admin_all on public.expenses
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.expenses to authenticated;

-- Verifica se o usuário tem acesso ao empréstimo (admin sempre tem).


-- ---------------- 2) CATÁLOGO DE ITENS PARA EMPRÉSTIMO ----------------
create table if not exists public.loan_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

alter table public.loan_items enable row level security;

-- Tabela de liberação por usuário
create table if not exists public.loan_access (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  active boolean not null default true,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.loan_access enable row level security;

drop policy if exists loan_access_select on public.loan_access;
create policy loan_access_select on public.loan_access
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

grant select on public.loan_access to authenticated;

-- Verifica acesso ao empréstimo (admin sempre tem).
create or replace function public.has_loan_access()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select public.is_admin() or exists (
    select 1 from public.loan_access a where a.user_id = auth.uid() and a.active
  );
$$;
grant execute on function public.has_loan_access() to authenticated;

drop policy if exists loan_items_select on public.loan_items;
create policy loan_items_select on public.loan_items
  for select to authenticated using (public.is_admin() or (active and public.has_loan_access()));

drop policy if exists loan_items_admin_write on public.loan_items;
create policy loan_items_admin_write on public.loan_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.loan_items to authenticated;

-- ---------------- 3) LIBERAÇÃO DO ACESSO POR USUÁRIO ----------------




create or replace function public.grant_loan_access(p_user_id uuid, p_active boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then raise exception 'Apenas administradores podem liberar este acesso.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id and is_approved) then
    raise exception 'Usuário não encontrado ou não liberado.' using errcode = 'P0001';
  end if;
  insert into public.loan_access (user_id, active, granted_by, granted_at, updated_at)
  values (p_user_id, p_active, auth.uid(), now(), now())
  on conflict (user_id) do update set active = excluded.active, updated_at = now(),
    granted_by = case when excluded.active then auth.uid() else loan_access.granted_by end,
    granted_at = case when excluded.active then now() else loan_access.granted_at end;
end; $$;
revoke all on function public.grant_loan_access(uuid, boolean) from public, anon;
grant execute on function public.grant_loan_access(uuid, boolean) to authenticated;

-- ---------------- 4) EMPRÉSTIMOS ----------------
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','out','return_pending','completed','return_rejected','cancelled')),
  pickup_date date not null,
  return_date date not null,
  notes text,
  photo_paths text[] not null default '{}',
  term_accepted_at timestamptz,
  picked_up_at timestamptz,
  returned_at timestamptz,
  return_condition text check (return_condition in ('ok','damaged')),
  damage_notes text,
  admin_decision_notes text,
  admin_return_notes text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint loans_dates check (return_date >= pickup_date)
);

create index if not exists loans_user_idx on public.loans (user_id, created_at desc);
create index if not exists loans_status_idx on public.loans (status);

create table if not exists public.loan_lines (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans (id) on delete cascade,
  item_id uuid references public.loan_items (id) on delete set null,
  item_name text not null,
  quantity integer not null check (quantity > 0 and quantity <= 500)
);
create index if not exists loan_lines_loan_idx on public.loan_lines (loan_id);

alter table public.loans enable row level security;
alter table public.loan_lines enable row level security;

drop policy if exists loans_select on public.loans;
create policy loans_select on public.loans
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists loan_lines_select on public.loan_lines;
create policy loan_lines_select on public.loan_lines
  for select to authenticated using (
    public.is_admin() or exists (select 1 from public.loans l where l.id = loan_id and l.user_id = auth.uid())
  );

grant select on public.loans, public.loan_lines to authenticated;

create or replace function public.loan_create(p_pickup date, p_return date, p_items jsonb, p_notes text)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_id uuid;
  v_item jsonb;
  v_count integer := 0;
begin
  if not public.has_loan_access() then
    raise exception 'Você ainda não tem acesso ao empréstimo de itens.' using errcode = 'P0001';
  end if;
  if not public.current_profile_approved() then
    raise exception 'Seu cadastro ainda está em análise.' using errcode = 'P0001';
  end if;
  if p_return < p_pickup then raise exception 'A data de entrega deve ser depois da retirada.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Escolha pelo menos um item.' using errcode = 'P0001';
  end if;

  insert into public.loans (user_id, pickup_date, return_date, notes)
  values (auth.uid(), p_pickup, p_return, nullif(trim(coalesce(p_notes,'')),''))
  returning id into v_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if not exists (select 1 from public.loan_items where id = (v_item->>'item_id')::uuid and active) then
      raise exception 'Item inválido ou indisponível.' using errcode = 'P0001';
    end if;
    insert into public.loan_lines (loan_id, item_id, item_name, quantity)
    select v_id, i.id, i.name, (v_item->>'quantity')::int
    from public.loan_items i where i.id = (v_item->>'item_id')::uuid;
    v_count := v_count + 1;
  end loop;
  return v_id;
end; $$;
revoke all on function public.loan_create(date, date, jsonb, text) from public, anon;
grant execute on function public.loan_create(date, date, jsonb, text) to authenticated;

create or replace function public.loan_review(p_loan_id uuid, p_decision text, p_notes text)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_user uuid;
begin
  if not public.is_admin() then raise exception 'Apenas administradores podem aprovar empréstimos.' using errcode = 'P0001'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Decisão inválida.' using errcode = 'P0001'; end if;
  update public.loans set status = p_decision, admin_decision_notes = nullif(trim(coalesce(p_notes,'')),''),
    reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = p_loan_id and status = 'pending'
  returning user_id into v_user;
  if not found then raise exception 'Empréstimo não encontrado ou já revisado.' using errcode = 'P0001'; end if;
  if p_decision = 'rejected' then
    perform public.loan_maybe_close_access(v_user);
  end if;
end; $$;
revoke all on function public.loan_review(uuid, text, text) from public, anon;
grant execute on function public.loan_review(uuid, text, text) to authenticated;

create or replace function public.loan_maybe_close_access(p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  -- Liberação some sozinha quando não há mais nenhum pedido em andamento.
  if not exists (
    select 1 from public.loans
    where user_id = p_user and status in ('pending','approved','out','return_pending')
  ) then
    update public.loan_access set active = false, updated_at = now() where user_id = p_user;
  end if;
end; $$;
revoke all on function public.loan_maybe_close_access(uuid) from public, anon, authenticated;

create or replace function public.loan_pickup(p_loan_id uuid, p_photo_paths text[], p_term boolean)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if p_term is not true then raise exception 'É preciso aceitar o termo de responsabilidade.' using errcode = 'P0001'; end if;
  if p_photo_paths is null or array_length(p_photo_paths,1) is null then
    raise exception 'Envie pelo menos uma foto do que está sendo levado.' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(p_photo_paths) p where p not like auth.uid()::text || '/%') then
    raise exception 'Foto inválida.' using errcode = 'P0001';
  end if;
  update public.loans set status = 'out', photo_paths = p_photo_paths,
    term_accepted_at = now(), picked_up_at = now(), updated_at = now()
  where id = p_loan_id and user_id = auth.uid() and status = 'approved';
  if not found then raise exception 'Empréstimo não encontrado ou fora da etapa de retirada.' using errcode = 'P0001'; end if;
end; $$;
revoke all on function public.loan_pickup(uuid, text[], boolean) from public, anon;
grant execute on function public.loan_pickup(uuid, text[], boolean) to authenticated;

create or replace function public.loan_return(p_loan_id uuid, p_condition text, p_damage_notes text)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if p_condition not in ('ok','damaged') then raise exception 'Informe a condição dos itens.' using errcode = 'P0001'; end if;
  if p_condition = 'damaged' and length(trim(coalesce(p_damage_notes,''))) < 5 then
    raise exception 'Descreva o que estragou.' using errcode = 'P0001';
  end if;
  update public.loans set status = 'return_pending', return_condition = p_condition,
    damage_notes = nullif(trim(coalesce(p_damage_notes,'')),''), returned_at = now(), updated_at = now()
  where id = p_loan_id and user_id = auth.uid() and status = 'out';
  if not found then raise exception 'Empréstimo não encontrado ou fora da etapa de entrega.' using errcode = 'P0001'; end if;
end; $$;
revoke all on function public.loan_return(uuid, text, text) from public, anon;
grant execute on function public.loan_return(uuid, text, text) to authenticated;

create or replace function public.loan_return_review(p_loan_id uuid, p_approve boolean, p_notes text)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_user uuid;
begin
  if not public.is_admin() then raise exception 'Apenas administradores podem avaliar a entrega.' using errcode = 'P0001'; end if;
  if p_approve is not true and length(trim(coalesce(p_notes,''))) < 5 then
    raise exception 'Explique o motivo da recusa da entrega.' using errcode = 'P0001';
  end if;
  update public.loans set status = case when p_approve then 'completed' else 'return_rejected' end,
    admin_return_notes = nullif(trim(coalesce(p_notes,'')),''),
    reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
  where id = p_loan_id and status = 'return_pending'
  returning user_id into v_user;
  if not found then raise exception 'Empréstimo não encontrado ou fora da etapa de avaliação.' using errcode = 'P0001'; end if;
  perform public.loan_maybe_close_access(v_user);
end; $$;
revoke all on function public.loan_return_review(uuid, boolean, text) from public, anon;
grant execute on function public.loan_return_review(uuid, boolean, text) to authenticated;

create or replace function public.loan_cancel(p_loan_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_user uuid;
begin
  update public.loans set status = 'cancelled', updated_at = now()
  where id = p_loan_id and user_id = auth.uid() and status in ('pending','approved')
  returning user_id into v_user;
  if not found then raise exception 'Empréstimo não encontrado ou que não pode mais ser cancelado.' using errcode = 'P0001'; end if;
  perform public.loan_maybe_close_access(v_user);
end; $$;
revoke all on function public.loan_cancel(uuid) from public, anon;
grant execute on function public.loan_cancel(uuid) to authenticated;

-- ---------------- 5) FOTOS DO EMPRÉSTIMO (storage privado) ----------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'emprestimos',
  'emprestimos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do nothing;

drop policy if exists emprestimos_insert on storage.objects;
create policy emprestimos_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'emprestimos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists emprestimos_select on storage.objects;
create policy emprestimos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'emprestimos'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );
