-- ============================================================
-- Espaço CEREJA - Migration 0005: contato público e ajustes
-- ============================================================

drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings
  for select to authenticated
  using (public.is_admin());

create or replace function public.contact_info()
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'church_name', s.church_name,
    'church_address', s.church_address,
    'venue_name', s.venue_name,
    'min_advance_days', s.min_advance_days,
    'admin_whatsapps', coalesce((
      select jsonb_agg(p.phone order by p.full_name)
      from public.profiles p
      where p.role = 'admin' and p.is_approved and coalesce(p.phone, '') <> ''
    ), '[]'::jsonb)
  )
  from public.app_settings s
  where s.id = 1;
$$;

grant execute on function public.contact_info() to authenticated;
