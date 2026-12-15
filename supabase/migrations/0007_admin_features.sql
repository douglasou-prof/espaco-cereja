-- ============================================================
-- Espaço CEREJA - Migration 0007
-- 1) Administradores podem reservar horários/dias bloqueados
-- 2) Administradores podem criar usuários
-- ============================================================

alter table public.bookings
  add column if not exists admin_override boolean not null default false;

-- Faixas ocupadas herdam a marcação de exceção administrativa
create or replace function public.sync_booking_slots()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_spaces text[]; v_slot tstzrange;
begin
  v_spaces := public.expand_spaces(new.spaces, new.block_soccer_field);
  v_slot := tstzrange(new.starts_at, new.ends_at);
  delete from public.booking_slots bs where bs.booking_id = new.id and not (bs.space_id = any (v_spaces));
  insert into public.booking_slots (booking_id, space_id, slot, status, admin_override)
  select new.id, s, v_slot, new.status, new.admin_override from unnest(v_spaces) as s
  on conflict (booking_id, space_id) do update
    set slot = excluded.slot, status = excluded.status, admin_override = excluded.admin_override;
  return new;
end; $$;

alter table public.booking_slots
  add column if not exists admin_override boolean not null default false;

create or replace function public.validate_booking_slot()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_reason text;
begin
  if lower(new.slot) >= upper(new.slot) then
    raise exception 'Horário inválido.' using errcode = 'P0001';
  end if;

  if new.status in ('pending','approved') and not coalesce(new.admin_override, false) then
    v_reason := public.booking_block_reason(array[new.space_id], new.slot);
    if v_reason is not null then
      raise exception 'Horário indisponível: %', v_reason using errcode = 'P0001';
    end if;
  end if;
  return new;
end; $$;

create or replace function public.create_booking(
  p_requester_name text, p_requester_phone text, p_requester_email text, p_department_id uuid, p_event_type text,
  p_estimated_audience integer, p_booking_date date, p_start_time time, p_end_time time, p_spaces text[],
  p_use_ping_pong boolean, p_use_foosball boolean, p_needs_keys boolean, p_block_soccer_field boolean,
  p_requester_notes text, p_rules_accepted boolean)
returns uuid language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_profile public.profiles; v_id uuid; v_spaces text[]; v_reason text; v_slot tstzrange; v_admin boolean; v_block text;
begin
  if auth.uid() is null then raise exception 'Sessão expirada. Entre novamente.' using errcode = 'P0001'; end if;
  select * into v_profile from public.profiles where id = auth.uid();
  if not found then raise exception 'Perfil não encontrado.' using errcode = 'P0001'; end if;
  v_admin := public.is_admin();
  if not v_profile.is_approved and v_profile.role <> 'admin' then raise exception 'Seu cadastro ainda está em análise.' using errcode = 'P0001'; end if;
  if not coalesce(p_rules_accepted,false) then raise exception 'É preciso aceitar o termo de uso e responsabilidade.' using errcode = 'P0001'; end if;
  if p_start_time >= p_end_time then raise exception 'O horário de término deve ser depois do início.' using errcode = 'P0001'; end if;
  if p_booking_date < (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Não é possível reservar uma data no passado.' using errcode = 'P0001'; end if;
  if p_spaces is null or array_length(p_spaces,1) is null then raise exception 'Escolha pelo menos uma área.' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(p_spaces) s where s not in (select id from public.spaces)) then raise exception 'Área inválida.' using errcode = 'P0001'; end if;
  if coalesce(p_estimated_audience,0) <= 0 then raise exception 'Informe o público estimado.' using errcode = 'P0001'; end if;
  v_spaces := public.expand_spaces(p_spaces, p_block_soccer_field);
  v_slot := tstzrange(((p_booking_date + p_start_time) at time zone 'America/Sao_Paulo'),((p_booking_date + p_end_time) at time zone 'America/Sao_Paulo'));
  v_block := public.booking_block_reason(v_spaces, v_slot);
  if v_block is not null and not v_admin then
    raise exception 'Horário indisponível: %.', v_block using errcode = 'P0001';
  end if;
  v_reason := public.booking_conflict_reason(v_spaces, v_slot);
  if v_reason is not null then raise exception 'Já existe reserva aprovada neste horário para uma das áreas escolhidas.' using errcode = 'P0001'; end if;
  insert into public.bookings (user_id, requester_name, requester_phone, requester_email, department_id, event_type, estimated_audience, booking_date, start_time, end_time, starts_at, ends_at, spaces, use_ping_pong, use_foosball, needs_keys, block_soccer_field, requester_notes, status, rules_accepted, rules_accepted_at, admin_override)
  values (auth.uid(), p_requester_name, p_requester_phone, p_requester_email, p_department_id, p_event_type, p_estimated_audience, p_booking_date, p_start_time, p_end_time, now(), now(), p_spaces, coalesce(p_use_ping_pong,false), coalesce(p_use_foosball,false), coalesce(p_needs_keys,false), coalesce(p_block_soccer_field,false), p_requester_notes, 'pending', true, now(), (v_admin and v_block is not null))
  returning id into v_id;
  return v_id;
end; $$;

revoke all on function public.create_booking(text,text,text,uuid,text,integer,date,time,time,text[],boolean,boolean,boolean,boolean,text,boolean) from public, anon;
grant execute on function public.create_booking(text,text,text,uuid,text,integer,date,time,time,text[],boolean,boolean,boolean,boolean,text,boolean) to authenticated;

-- ---------- Criação de usuários por administradores ----------
create or replace function public.admin_create_user(
  p_email text, p_password text, p_full_name text, p_phone text, p_role public.user_role)
returns uuid language plpgsql security definer set search_path = public, auth, extensions, pg_temp
as $$
declare v_id uuid; v_email text;
begin
  if not public.is_admin() then
    raise exception 'Apenas administradores podem criar usuários.' using errcode = 'P0001';
  end if;
  v_email := lower(trim(coalesce(p_email, '')));
  if v_email = '' or position('@' in v_email) = 0 then
    raise exception 'Informe um e-mail válido.' using errcode = 'P0001';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'A senha provisória deve ter pelo menos 8 caracteres.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_full_name), '') = '' then
    raise exception 'Informe o nome completo.' using errcode = 'P0001';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'Já existe um usuário com este e-mail.' using errcode = 'P0001';
  end if;

  v_id := gen_random_uuid();

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
          extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}'::jsonb,
          jsonb_build_object('full_name', trim(p_full_name), 'phone', coalesce(p_phone, '')),
          now(), now(), '', '', '', '');

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
          'email', now(), now(), now());

  update public.profiles
  set full_name = trim(p_full_name), phone = nullif(trim(coalesce(p_phone, '')), ''),
      role = p_role, is_approved = true, updated_at = now()
  where id = v_id;

  return v_id;
end; $$;

revoke all on function public.admin_create_user(text, text, text, text, public.user_role) from public, anon;
grant execute on function public.admin_create_user(text, text, text, text, public.user_role) to authenticated;
