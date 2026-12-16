-- ============================================================
-- Espaço CEREJA - Migration 0015
-- Agenda: em reservas aprovadas de "Evento Particular" (de membro ou de
-- pessoa da comunidade), todos os membros veem o nome de quem solicitou.
-- Somente substitui a função public_calendar; não altera dados.
-- ============================================================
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
      case
        when me.admin or b.user_id = me.uid then d.name
        when b.status = 'approved' and d.name ilike 'Evento Particular%' then d.name
      end as department_name,
      case
        when me.admin or b.user_id = me.uid then b.requester_name
        when b.status = 'approved' and d.name ilike 'Evento Particular%' then b.requester_name
      end as requester_name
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
grant execute on function public.public_calendar(date, date) to authenticated;
