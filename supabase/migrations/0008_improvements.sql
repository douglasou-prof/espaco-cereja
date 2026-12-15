-- ============================================================
-- Espaço CEREJA - Migration 0008
-- Bloqueios manuais, lista de espera, lembretes, reset de senha
-- ============================================================

-- ---------- 1) Bloqueios manuais em datas específicas ----------
create table if not exists public.manual_blocks (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  date_from date not null,
  date_to date not null,
  time_from time,
  time_to time,
  spaces text[] not null check (array_length(spaces, 1) >= 1),
  active boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint manual_blocks_range check (date_to >= date_from),
  constraint manual_blocks_time check (time_to is null or time_from is null or time_to > time_from)
);

alter table public.manual_blocks enable row level security;

drop policy if exists manual_blocks_select on public.manual_blocks;
create policy manual_blocks_select on public.manual_blocks
  for select to authenticated using (true);

drop policy if exists manual_blocks_admin_write on public.manual_blocks;
create policy manual_blocks_admin_write on public.manual_blocks
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.manual_blocks to authenticated;

-- Janelas de bloqueio = regras semanais + bloqueios manuais
create or replace function public.blocked_windows(p_from timestamptz, p_to timestamptz)
returns table (space_id text, slot tstzrange, label text)
language sql stable security definer set search_path = public, pg_temp
as $$
  with days as (
    select gs::date as d
    from generate_series(
      ((p_from at time zone 'America/Sao_Paulo')::date - 1)::timestamp,
      ((p_to   at time zone 'America/Sao_Paulo')::date + 1)::timestamp,
      interval '1 day'
    ) as gs
  ),
  weekly as (
    select s.space_id,
           tstzrange(((days.d + r.start_time) at time zone 'America/Sao_Paulo'),((days.d + r.start_time + r.duration) at time zone 'America/Sao_Paulo')) as slot,
           r.label
    from public.blocked_rules r
    join days on extract(dow from days.d)::int = r.weekday
    cross join lateral unnest(r.spaces) as s(space_id)
    where r.active
  ),
  manual as (
    select s.space_id,
           tstzrange(
             ((b.date_from + coalesce(b.time_from, '00:00'::time)) at time zone 'America/Sao_Paulo'),
             ((b.date_to + coalesce(b.time_to, '23:59:59'::time)) at time zone 'America/Sao_Paulo')
           ) as slot,
           b.label
    from public.manual_blocks b
    cross join lateral unnest(b.spaces) as s(space_id)
    where b.active
      and tstzrange(
            ((b.date_from + coalesce(b.time_from, '00:00'::time)) at time zone 'America/Sao_Paulo'),
            ((b.date_to + coalesce(b.time_to, '23:59:59'::time)) at time zone 'America/Sao_Paulo')
          ) && tstzrange(p_from, p_to)
  )
  select * from weekly union all select * from manual;
$$;

-- ---------- 2) Lista de espera ----------
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  booking_date date not null,
  start_time time not null,
  end_time time not null,
  spaces text[] not null,
  note text,
  status text not null default 'waiting' check (status in ('waiting','notified','done','cancelled')),
  created_at timestamptz not null default now(),
  notified_at timestamptz
);

create index if not exists waitlist_date_idx on public.waitlist (booking_date);

alter table public.waitlist enable row level security;

drop policy if exists waitlist_select on public.waitlist;
create policy waitlist_select on public.waitlist
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists waitlist_update on public.waitlist;
create policy waitlist_update on public.waitlist
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

grant select, insert, update, delete on public.waitlist to authenticated;

create or replace function public.join_waitlist(p_date date, p_start time, p_end time, p_spaces text[], p_note text)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_id uuid;
begin
  if not public.current_profile_approved() then
    raise exception 'Seu cadastro ainda está em análise.' using errcode = 'P0001';
  end if;
  if p_start >= p_end then raise exception 'O horário de término deve ser depois do início.' using errcode = 'P0001'; end if;
  if p_spaces is null or array_length(p_spaces,1) is null then raise exception 'Escolha pelo menos uma área.' using errcode = 'P0001'; end if;
  insert into public.waitlist (user_id, booking_date, start_time, end_time, spaces, note)
  values (auth.uid(), p_date, p_start, p_end, p_spaces, nullif(trim(coalesce(p_note,'')),''))
  returning id into v_id;
  return v_id;
end; $$;
revoke all on function public.join_waitlist(date, time, time, text[], text) from public, anon;
grant execute on function public.join_waitlist(date, time, time, text[], text) to authenticated;

-- Avisa a lista de espera quando uma reserva é cancelada ou recusada
create or replace function public.notify_waitlist(p_date date, p_start time, p_end time, p_spaces text[])
returns integer language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_count integer := 0;
begin
  with upd as (
    update public.waitlist w
    set status = 'notified', notified_at = now()
    where w.status = 'waiting'
      and w.booking_date = p_date
      and w.start_time < p_end
      and w.end_time > p_start
      and w.spaces && p_spaces
    returning 1
  )
  select count(*) into v_count from upd;
  return v_count;
end; $$;
revoke all on function public.notify_waitlist(date, time, time, text[]) from public, anon, authenticated;

create or replace function public.cancel_booking(p_booking_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_booking public.bookings;
begin
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
  if v_booking.user_id <> auth.uid() and not public.is_admin() then raise exception 'Sem permissão para cancelar esta reserva.' using errcode = 'P0001'; end if;
  if v_booking.status not in ('pending','approved') then raise exception 'Esta reserva não pode mais ser cancelada.' using errcode = 'P0001'; end if;
  if v_booking.starts_at < now() and not public.is_admin() then raise exception 'Reservas já iniciadas só podem ser canceladas por um administrador.' using errcode = 'P0001'; end if;
  update public.bookings set status = 'cancelled',
    admin_decision_notes = case when public.is_admin() then coalesce(admin_decision_notes,'Cancelada pela administração') else admin_decision_notes end
  where id = p_booking_id;
  perform public.notify_waitlist(v_booking.booking_date, v_booking.start_time, v_booking.end_time, public.expand_spaces(v_booking.spaces, v_booking.block_soccer_field));
end; $$;
revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

create or replace function public.review_booking(p_booking_id uuid, p_decision public.booking_status, p_notes text)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_booking public.bookings;
begin
  if not public.is_admin() then raise exception 'Apenas administradores podem revisar reservas.' using errcode = 'P0001'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Decisão inválida.' using errcode = 'P0001'; end if;
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then raise exception 'Reserva não encontrada ou já revisada.' using errcode = 'P0001'; end if;
  begin
    update public.bookings set status = p_decision, admin_decision_notes = p_notes, reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_booking_id and status = 'pending';
  exception when exclusion_violation then
    raise exception 'Já existe uma reserva aprovada neste espaço e horário.' using errcode = 'P0001';
  end;
  if not found then raise exception 'Reserva não encontrada ou já revisada.' using errcode = 'P0001'; end if;
  if nullif(trim(coalesce(p_notes,'')),'') is not null then
    insert into public.booking_notes (booking_id, author_id, author_name, note)
    select p_booking_id, auth.uid(), p.full_name, trim(p_notes) from public.profiles p where p.id = auth.uid();
  end if;
  if p_decision = 'rejected' then
    perform public.notify_waitlist(v_booking.booking_date, v_booking.start_time, v_booking.end_time, public.expand_spaces(v_booking.spaces, v_booking.block_soccer_field));
  end if;
end; $$;
revoke all on function public.review_booking(uuid, public.booking_status, text) from public, anon;
grant execute on function public.review_booking(uuid, public.booking_status, text) to authenticated;

-- ---------- 3) Lembrete de reserva (WhatsApp) ----------
alter table public.bookings add column if not exists reminder_sent_at timestamptz;

create or replace function public.mark_reminder(p_booking_id uuid)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  update public.bookings set reminder_sent_at = now()
  where id = p_booking_id and (user_id = auth.uid() or public.is_admin());
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
end; $$;
revoke all on function public.mark_reminder(uuid) from public, anon;
grant execute on function public.mark_reminder(uuid) to authenticated;

-- ---------- 4) Redefinição de senha por administrador ----------
create or replace function public.admin_reset_password(p_user_id uuid, p_password text)
returns void language plpgsql security definer set search_path = public, auth, extensions, pg_temp
as $$
begin
  if not public.is_admin() then raise exception 'Apenas administradores podem redefinir senhas.' using errcode = 'P0001'; end if;
  if length(coalesce(p_password,'')) < 8 then raise exception 'A nova senha deve ter pelo menos 8 caracteres.' using errcode = 'P0001'; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then raise exception 'Usuário não encontrado.' using errcode = 'P0001'; end if;
  update auth.users
  set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      updated_at = now()
  where id = p_user_id;
end; $$;
revoke all on function public.admin_reset_password(uuid, text) from public, anon;
grant execute on function public.admin_reset_password(uuid, text) to authenticated;
