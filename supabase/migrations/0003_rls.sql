-- ============================================================
-- Espaço CEREJA - Migration 0003: Row Level Security
-- ============================================================

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.spaces enable row level security;
alter table public.blocked_rules enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_slots enable row level security;
alter table public.inspection_reports enable row level security;
alter table public.booking_notes enable row level security;
alter table public.app_settings enable row level security;

-- ---------- profiles ----------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists profiles_update_admin on public.profiles;
create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists profiles_delete_admin on public.profiles;
create policy profiles_delete_admin on public.profiles
  for delete to authenticated
  using (public.is_admin());

-- ---------- departments ----------
drop policy if exists departments_select on public.departments;
create policy departments_select on public.departments
  for select to authenticated
  using (true);

drop policy if exists departments_admin_write on public.departments;
create policy departments_admin_write on public.departments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- spaces ----------
drop policy if exists spaces_select on public.spaces;
create policy spaces_select on public.spaces
  for select to authenticated
  using (true);

drop policy if exists spaces_admin_write on public.spaces;
create policy spaces_admin_write on public.spaces
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- blocked_rules ----------
drop policy if exists blocked_rules_select on public.blocked_rules;
create policy blocked_rules_select on public.blocked_rules
  for select to authenticated
  using (true);

drop policy if exists blocked_rules_admin_write on public.blocked_rules;
create policy blocked_rules_admin_write on public.blocked_rules
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- bookings ----------
drop policy if exists bookings_select on public.bookings;
create policy bookings_select on public.bookings
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists bookings_update_admin on public.bookings;
create policy bookings_update_admin on public.bookings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists bookings_delete_admin on public.bookings;
create policy bookings_delete_admin on public.bookings
  for delete to authenticated
  using (public.is_admin());

-- ---------- booking_slots ----------
drop policy if exists booking_slots_select on public.booking_slots;
create policy booking_slots_select on public.booking_slots
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = booking_slots.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------- inspection_reports ----------
drop policy if exists inspection_select on public.inspection_reports;
create policy inspection_select on public.inspection_reports
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = inspection_reports.booking_id and b.user_id = auth.uid()
    )
  );

drop policy if exists inspection_insert on public.inspection_reports;
create policy inspection_insert on public.inspection_reports
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.bookings b
      where b.id = inspection_reports.booking_id and b.user_id = auth.uid()
    )
  );

-- ---------- booking_notes ----------
drop policy if exists booking_notes_select on public.booking_notes;
create policy booking_notes_select on public.booking_notes
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.id = booking_notes.booking_id and b.user_id = auth.uid()
    )
  );

drop policy if exists booking_notes_insert_admin on public.booking_notes;
create policy booking_notes_insert_admin on public.booking_notes
  for insert to authenticated
  with check (public.is_admin());

-- ---------- app_settings ----------
drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings
  for select to authenticated
  using (true);

drop policy if exists app_settings_update_admin on public.app_settings;
create policy app_settings_update_admin on public.app_settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------- Privilégios ----------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.app_settings, public.spaces, public.departments to anon;
