-- ============================================================
-- Espaço CEREJA - Migration 0010
-- Corrige a agenda pública (conversão de área única para lista)
-- ============================================================

create or replace function public.public_agenda(p_from timestamptz, p_to timestamptz)
returns table (
  kind text,
  spaces text[],
  label text,
  department text,
  starts_at timestamptz,
  ends_at timestamptz
)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if not coalesce((select public_agenda_enabled from public.app_settings where id = 1), true) then
    return;
  end if;

  return query
    select
      'booking'::text as kind,
      b.spaces,
      b.event_type as label,
      d.name as department,
      b.starts_at,
      b.ends_at
    from public.bookings b
    left join public.departments d on d.id = b.department_id
    where b.status = 'approved'
      and b.starts_at < p_to
      and b.ends_at > p_from
    union all
    select
      'block'::text as kind,
      array[w.space_id],
      w.label,
      null::text as department,
      lower(w.slot) as starts_at,
      upper(w.slot) as ends_at
    from public.blocked_windows(p_from, p_to) w
    order by 5;
end;
$$;
revoke all on function public.public_agenda(timestamptz, timestamptz) from public;
grant execute on function public.public_agenda(timestamptz, timestamptz) to anon, authenticated;
