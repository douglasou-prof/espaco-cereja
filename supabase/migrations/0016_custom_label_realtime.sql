-- ============================================================
-- Espaço CEREJA - Migration 0016
-- 1) Reserva "Outro": campo de texto livre com o nome do evento.
-- 2) Agenda: reservas aprovadas de "Evento Particular" (membro ou pessoa da
--    comunidade) mostram o nome de quem solicitou.
-- 3) Atualização em tempo real da agenda (Supabase Realtime).
-- Somente aditiva: nova coluna, funções substituídas, nenhum dado alterado.
-- ============================================================
alter table public.bookings add column if not exists custom_label text;

drop function if exists public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean);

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
  p_rules_accepted boolean,
  p_custom_label text default null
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

  if (p_event_type = 'Outro'
      or exists (select 1 from public.departments d where d.id = p_department_id and d.name = 'Outro'))
     and length(trim(coalesce(p_custom_label, ''))) < 3 then
    raise exception 'Descreva o evento escolhido em "Outro".' using errcode = 'P0001';
  end if;

  insert into public.bookings (
    user_id, requester_name, requester_phone, requester_email, department_id,
    event_type, estimated_audience, booking_date, start_time, end_time, starts_at, ends_at,
    spaces, use_ping_pong, use_foosball, needs_keys, block_soccer_field,
    requester_notes, status, rules_accepted, rules_accepted_at, custom_label
  ) values (
    auth.uid(), p_requester_name, p_requester_phone, p_requester_email, p_department_id,
    p_event_type, p_estimated_audience, p_booking_date, p_start_time, p_end_time, now(), now(),
    p_spaces, coalesce(p_use_ping_pong, false), coalesce(p_use_foosball, false),
    coalesce(p_needs_keys, false), coalesce(p_block_soccer_field, false),
    p_requester_notes, 'pending', true, now(), nullif(trim(coalesce(p_custom_label, '')), '')
  )
  returning id into v_id;

  return v_id;
end;
$$;;

revoke all on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean, text) from public, anon;
grant execute on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean, text) to authenticated;

drop function if exists public.public_calendar(date, date);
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
  requester_name text,
  custom_label text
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
      case
        when me.admin or b.user_id = me.uid then d.name
        when b.status = 'approved' and d.name ilike 'Evento Particular%' then d.name
      end as department_name,
      case
        when me.admin or b.user_id = me.uid then b.requester_name
        when b.status = 'approved' and d.name ilike 'Evento Particular%' then b.requester_name
      end as requester_name,
      case when me.admin or b.user_id = me.uid or b.status = 'approved' then b.custom_label end as custom_label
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
      null::text as requester_name,
      null::text as custom_label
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
grant execute on function public.public_calendar(date, date) to authenticated;

-- Tempo real: publica as mudanças das tabelas usadas pela agenda.
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['bookings','booking_notes','manual_blocks','blocked_rules','profiles','loans','loan_access','expenses','loan_items','departments','app_settings'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
