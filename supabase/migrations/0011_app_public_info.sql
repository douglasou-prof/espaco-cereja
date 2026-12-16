-- ============================================================
-- Espaço CEREJA - Migration 0011
-- Informações públicas do app (sem e-mails de administradores)
-- ============================================================

create or replace function public.app_public_info()
returns json
language sql stable security definer set search_path = public, pg_temp
as $$
  select json_build_object(
    'church_name', s.church_name,
    'venue_name', s.venue_name,
    'min_advance_days', s.min_advance_days,
    'banner_text', s.banner_text,
    'banner_active', s.banner_active,
    'banner_until', s.banner_until,
    'support_whatsapp', s.support_whatsapp,
    'public_agenda_enabled', s.public_agenda_enabled
  )
  from public.app_settings s
  where s.id = 1;
$$;
revoke all on function public.app_public_info() from public, anon;
grant execute on function public.app_public_info() to authenticated;
