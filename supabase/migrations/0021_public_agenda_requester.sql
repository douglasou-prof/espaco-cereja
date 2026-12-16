-- ============================================================
-- Espaço CEREJA - Migration 0021 (só substitui função; não altera dados)
-- Agenda pública: para reservas aprovadas de "Evento Particular" (membro ou pessoa
-- da comunidade) passa a exibir o nome de quem solicitou; reservas com "Outro"
-- mostram o texto digitado.
-- ============================================================
drop function if exists public.public_agenda(timestamptz, timestamptz);
create or replace function public.public_agenda(p_from timestamptz, p_to timestamptz)
returns table (
  kind text,
  spaces text[],
  label text,
  department text,
  starts_at timestamptz,
  ends_at timestamptz,
  requester text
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
      coalesce(nullif(b.custom_label, ''), b.event_type) as label,
      d.name as department,
      b.starts_at,
      b.ends_at,
      case when d.name ilike 'Evento Particular%' then b.requester_name end as requester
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
      upper(w.slot) as ends_at,
      null::text as requester
    from public.blocked_windows(p_from, p_to) w
    order by 5;
end;
$$;
revoke all on function public.public_agenda(timestamptz, timestamptz) from public;
grant execute on function public.public_agenda(timestamptz, timestamptz) to anon, authenticated;
