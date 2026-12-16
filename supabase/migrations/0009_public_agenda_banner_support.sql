-- ============================================================
-- Espaço CEREJA - Migration 0009
-- Aviso no app, suporte técnico, agenda pública (só leitura)
-- ============================================================

alter table public.app_settings
  add column if not exists banner_text text,
  add column if not exists banner_active boolean not null default false,
  add column if not exists banner_until date,
  add column if not exists support_whatsapp text default '5544920005827',
  add column if not exists public_agenda_enabled boolean not null default true;

-- Agenda pública: apenas áreas, horário, tipo e departamento.
-- Nunca devolve nome, telefone, e-mail ou observações de quem reservou.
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
      array[w.space_id] as spaces,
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
