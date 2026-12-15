-- ============================================================
-- Espaço CEREJA - Migration 0002: funções de regra de negócio
-- ============================================================

-- ---------- Helpers ----------
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_approved
  );
$$;

create or replace function public.current_profile_approved()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and (p.is_approved or p.role = 'admin')
  );
$$;

-- ---------- Janelas de bloqueio recorrentes ----------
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
  )
  select s.space_id,
         tstzrange(
           ((days.d + r.start_time) at time zone 'America/Sao_Paulo'),
           ((days.d + r.start_time + r.duration) at time zone 'America/Sao_Paulo')
         ) as slot,
         r.label
  from public.blocked_rules r
  join days on extract(dow from days.d)::int = r.weekday
  cross join lateral unnest(r.spaces) as s(space_id)
  where r.active;
$$;

create or replace function public.booking_block_reason(p_spaces text[], p_slot tstzrange)
returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select w.label
  from public.blocked_windows(lower(p_slot), upper(p_slot)) w
  where w.space_id = any (p_spaces) and w.slot && p_slot
  limit 1;
$$;

create or replace function public.booking_conflict_reason(p_spaces text[], p_slot tstzrange)
returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select b.requester_name
  from public.booking_slots bs
  join public.bookings b on b.id = bs.booking_id
  where bs.status = 'approved'
    and bs.space_id = any (p_spaces)
    and bs.slot && p_slot
  limit 1;
$$;

-- ---------- Normaliza espaços escolhidos ----------
create or replace function public.expand_spaces(p_spaces text[], p_block_soccer boolean)
returns text[]
language sql immutable
as $$
  select array(
    select distinct s
    from unnest(
      case
        when 'completo' = any (p_spaces) then array['cozinha', 'quadra', 'campo', 'completo']
        when coalesce(p_block_soccer, false) then p_spaces || array['campo', 'quadra']
        else p_spaces
      end
    ) as s
  );
$$;

-- ---------- Perfil novo a partir do cadastro ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_admin_emails text[];
  v_is_admin boolean;
begin
  select coalesce(admin_emails, '{}') into v_admin_emails
  from public.app_settings where id = 1;

  v_is_admin := exists (
    select 1 from unnest(v_admin_emails) e where lower(e) = lower(coalesce(new.email, ''))
  );

  insert into public.profiles (id, full_name, email, phone, role, is_approved)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    case when v_is_admin then 'admin'::public.user_role else 'user'::public.user_role end,
    v_is_admin
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Proteção contra autopromoção ----------
create or replace function public.prevent_profile_escalation()
returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if (new.role is distinct from old.role or new.is_approved is distinct from old.is_approved)
     and not public.is_admin() then
    raise exception 'Somente administradores podem alterar permissões.'
      using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_prevent_escalation on public.profiles;
create trigger profiles_prevent_escalation
  before update on public.profiles
  for each row execute function public.prevent_profile_escalation();

-- ---------- Cálculo de datas em horário de Brasília ----------
create or replace function public.bookings_set_times()
returns trigger
language plpgsql
as $$
begin
  new.starts_at := ((new.booking_date + new.start_time) at time zone 'America/Sao_Paulo');
  new.ends_at   := ((new.booking_date + new.end_time)   at time zone 'America/Sao_Paulo');
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists bookings_set_times on public.bookings;
create trigger bookings_set_times
  before insert or update of booking_date, start_time, end_time on public.bookings
  for each row execute function public.bookings_set_times();

-- ---------- Validação de cada faixa ocupada ----------
create or replace function public.validate_booking_slot()
returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_reason text;
begin
  if lower(new.slot) >= upper(new.slot) then
    raise exception 'Horário inválido.' using errcode = 'P0001';
  end if;

  if new.status in ('pending', 'approved') then
    v_reason := public.booking_block_reason(array[new.space_id], new.slot);
    if v_reason is not null then
      raise exception 'Horário indisponível: %', v_reason using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists booking_slots_validate on public.booking_slots;
create trigger booking_slots_validate
  before insert or update on public.booking_slots
  for each row execute function public.validate_booking_slot();

-- ---------- Sincronização reserva -> faixas ocupadas ----------
create or replace function public.sync_booking_slots()
returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_spaces text[];
  v_slot tstzrange;
begin
  v_spaces := public.expand_spaces(new.spaces, new.block_soccer_field);
  v_slot := tstzrange(new.starts_at, new.ends_at);

  delete from public.booking_slots bs
  where bs.booking_id = new.id
    and not (bs.space_id = any (v_spaces));

  insert into public.booking_slots (booking_id, space_id, slot, status)
  select new.id, s, v_slot, new.status
  from unnest(v_spaces) as s
  on conflict (booking_id, space_id)
    do update set slot = excluded.slot, status = excluded.status;

  return new;
end;
$$;

drop trigger if exists bookings_sync_slots on public.bookings;
create trigger bookings_sync_slots
  after insert or update of starts_at, ends_at, spaces, block_soccer_field, status on public.bookings
  for each row execute function public.sync_booking_slots();

-- ---------- Criar reserva ----------
create or replace function public.create_booking(
  p_requester_name text,
  p_requester_phone text,
  p_requester_email text,
  p_department_id uuid,
  p_event_type text,
  p_estimated_audience integer,
  p_booking_date date,
  p_start_time time,
  p_end_time time,
  p_spaces text[],
  p_use_ping_pong boolean,
  p_use_foosball boolean,
  p_needs_keys boolean,
  p_block_soccer_field boolean,
  p_requester_notes text,
  p_rules_accepted boolean
)
returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_id uuid;
  v_spaces text[];
  v_reason text;
  v_slot tstzrange;
begin
  if auth.uid() is null then
    raise exception 'Sessão expirada. Entre novamente.' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if not found then
    raise exception 'Perfil não encontrado.' using errcode = 'P0001';
  end if;
  if not v_profile.is_approved and v_profile.role <> 'admin' then
    raise exception 'Seu cadastro ainda está em análise.' using errcode = 'P0001';
  end if;

  if not coalesce(p_rules_accepted, false) then
    raise exception 'É preciso aceitar o termo de uso e responsabilidade.' using errcode = 'P0001';
  end if;

  if p_start_time >= p_end_time then
    raise exception 'O horário de término deve ser depois do início.' using errcode = 'P0001';
  end if;

  if p_booking_date < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Não é possível reservar uma data no passado.' using errcode = 'P0001';
  end if;

  if p_spaces is null or array_length(p_spaces, 1) is null then
    raise exception 'Escolha pelo menos uma área.' using errcode = 'P0001';
  end if;

  if exists (select 1 from unnest(p_spaces) s where s not in (select id from public.spaces)) then
    raise exception 'Área inválida.' using errcode = 'P0001';
  end if;

  if coalesce(p_estimated_audience, 0) <= 0 then
    raise exception 'Informe o público estimado.' using errcode = 'P0001';
  end if;

  v_spaces := public.expand_spaces(p_spaces, p_block_soccer_field);
  v_slot := tstzrange(
    ((p_booking_date + p_start_time) at time zone 'America/Sao_Paulo'),
    ((p_booking_date + p_end_time) at time zone 'America/Sao_Paulo')
  );

  v_reason := public.booking_block_reason(v_spaces, v_slot);
  if v_reason is not null then
    raise exception 'Horário indisponível: %.', v_reason using errcode = 'P0001';
  end if;

  v_reason := public.booking_conflict_reason(v_spaces, v_slot);
  if v_reason is not null then
    raise exception 'Já existe reserva aprovada neste horário para uma das áreas escolhidas.'
      using errcode = 'P0001';
  end if;

  insert into public.bookings (
    user_id, requester_name, requester_phone, requester_email, department_id,
    event_type, estimated_audience, booking_date, start_time, end_time, starts_at, ends_at,
    spaces, use_ping_pong, use_foosball, needs_keys, block_soccer_field,
    requester_notes, status, rules_accepted, rules_accepted_at
  ) values (
    auth.uid(), p_requester_name, p_requester_phone, p_requester_email, p_department_id,
    p_event_type, p_estimated_audience, p_booking_date, p_start_time, p_end_time, now(), now(),
    p_spaces, coalesce(p_use_ping_pong, false), coalesce(p_use_foosball, false),
    coalesce(p_needs_keys, false), coalesce(p_block_soccer_field, false),
    p_requester_notes, 'pending', true, now()
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- ---------- Aprovar / recusar ----------
create or replace function public.review_booking(
  p_booking_id uuid,
  p_decision public.booking_status,
  p_notes text
)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas administradores podem revisar reservas.' using errcode = 'P0001';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decisão inválida.' using errcode = 'P0001';
  end if;

  begin
    update public.bookings
    set status = p_decision,
        admin_decision_notes = p_notes,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = p_booking_id
      and status = 'pending';
  exception
    when exclusion_violation then
      raise exception 'Já existe uma reserva aprovada neste espaço e horário.'
        using errcode = 'P0001';
  end;

  if not found then
    raise exception 'Reserva não encontrada ou já revisada.' using errcode = 'P0001';
  end if;

  if nullif(trim(coalesce(p_notes, '')), '') is not null then
    insert into public.booking_notes (booking_id, author_id, author_name, note)
    select p_booking_id, auth.uid(), p.full_name, trim(p_notes)
    from public.profiles p where p.id = auth.uid();
  end if;
end;
$$;

-- ---------- Cancelar ----------
create or replace function public.cancel_booking(p_booking_id uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings;
begin
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then
    raise exception 'Reserva não encontrada.' using errcode = 'P0001';
  end if;

  if v_booking.user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Sem permissão para cancelar esta reserva.' using errcode = 'P0001';
  end if;

  if v_booking.status not in ('pending', 'approved') then
    raise exception 'Esta reserva não pode mais ser cancelada.' using errcode = 'P0001';
  end if;

  if v_booking.starts_at < now() and not public.is_admin() then
    raise exception 'Reservas já iniciadas só podem ser canceladas por um administrador.'
      using errcode = 'P0001';
  end if;

  update public.bookings
  set status = 'cancelled',
      admin_decision_notes = case when public.is_admin() then coalesce(admin_decision_notes, 'Cancelada pela administração') else admin_decision_notes end
  where id = p_booking_id;
end;
$$;

-- ---------- Anotações pós-uso ----------
create or replace function public.add_booking_note(p_booking_id uuid, p_note text)
returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  if not public.is_admin() then
    raise exception 'Apenas administradores podem registrar anotações.' using errcode = 'P0001';
  end if;

  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'Escreva a anotação.' using errcode = 'P0001';
  end if;

  select full_name into v_name from public.profiles where id = auth.uid();

  insert into public.booking_notes (booking_id, author_id, author_name, note)
  values (p_booking_id, auth.uid(), v_name, trim(p_note));

  update public.bookings
  set admin_post_use_notes = trim(p_note)
  where id = p_booking_id;
end;
$$;

-- ---------- Calendário público (sem dados pessoais de terceiros) ----------
create or replace function public.public_calendar(p_from date, p_to date)
returns table (
  id uuid,
  kind text,
  spaces text[],
  label text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  is_mine boolean,
  event_type text,
  department_name text,
  requester_name text
)
language sql stable security definer set search_path = public, pg_temp
as $$
  with me as (
    select public.is_admin() as admin, auth.uid() as uid
  ),
  bookings as (
    select
      b.id,
      'booking'::text as kind,
      b.spaces,
      case b.status when 'approved' then 'Reservado' else 'Aguardando confirmação' end as label,
      b.starts_at,
      b.ends_at,
      b.status::text as status,
      (b.user_id = me.uid) as is_mine,
      case when me.admin or b.user_id = me.uid then b.event_type end as event_type,
      case when me.admin or b.user_id = me.uid then d.name end as department_name,
      case when me.admin or b.user_id = me.uid then b.requester_name end as requester_name
    from public.bookings b
    left join public.departments d on d.id = b.department_id
    cross join me
    where b.status in ('pending', 'approved')
      and b.booking_date between p_from and p_to
  ),
  blocks as (
    select
      null::uuid as id,
      'block'::text as kind,
      array[w.space_id] as spaces,
      w.label,
      lower(w.slot) as starts_at,
      upper(w.slot) as ends_at,
      'blocked'::text as status,
      false as is_mine,
      null::text as event_type,
      null::text as department_name,
      null::text as requester_name
    from public.blocked_windows(
      (p_from::timestamp at time zone 'America/Sao_Paulo'),
      ((p_to + 1)::timestamp at time zone 'America/Sao_Paulo')
    ) w
  )
  select * from bookings
  union all
  select * from blocks
  order by starts_at;
$$;

-- ---------- Estatísticas e retenção ----------
create or replace function public.db_size_bytes()
returns bigint
language sql security definer set search_path = public, pg_temp
as $$
  select pg_database_size(current_database());
$$;

create or replace function public.enforce_retention()
returns table (deleted integer, db_size bigint)
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_years integer;
  v_deleted integer := 0;
begin
  select coalesce(retention_years, 2) into v_years from public.app_settings where id = 1;
  v_years := coalesce(v_years, 2);

  delete from public.bookings
  where created_at < now() - make_interval(years => v_years);
  get diagnostics v_deleted = row_count;

  return query select v_deleted, pg_database_size(current_database());
end;
$$;

-- ---------- Permissões de execução ----------
revoke all on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean) from public, anon;
grant execute on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean) to authenticated;

revoke all on function public.review_booking(uuid, public.booking_status, text) from public, anon;
grant execute on function public.review_booking(uuid, public.booking_status, text) to authenticated;

revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

revoke all on function public.add_booking_note(uuid, text) from public, anon;
grant execute on function public.add_booking_note(uuid, text) to authenticated;

grant execute on function public.public_calendar(date, date) to authenticated;
grant execute on function public.booking_block_reason(text[], tstzrange) to authenticated;
grant execute on function public.booking_conflict_reason(text[], tstzrange) to authenticated;

revoke all on function public.enforce_retention() from public, anon, authenticated;
grant execute on function public.enforce_retention() to service_role;

revoke all on function public.db_size_bytes() from public, anon;
grant execute on function public.db_size_bytes() to authenticated;
