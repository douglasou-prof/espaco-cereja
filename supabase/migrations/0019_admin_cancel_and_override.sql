-- ============================================================
-- Espaço CEREJA - Migration 0019 (somente acrescenta; não apaga dados)
-- 1) Reserva aprovada pode ser cancelada pelo administrador com motivo registrado.
-- 2) Restaura o direito do administrador de reservar horário bloqueado
--    (perdido quando a função foi recriada na 0016) — fica marcado como override.
-- ============================================================
alter table public.bookings add column if not exists cancel_reason text;
alter table public.bookings add column if not exists cancelled_by uuid references public.profiles (id) on delete set null;
alter table public.bookings add column if not exists cancelled_at timestamptz;

drop function if exists public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean);
drop function if exists public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean, text);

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
  v_admin boolean;
begin
  if auth.uid() is null then
    raise exception 'Sessão expirada. Entre novamente.' using errcode = 'P0001';
  end if;

  v_admin := public.is_admin();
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
  -- administradores podem reservar horário bloqueado (marcado como override)
  if v_reason is not null and not v_admin then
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
    requester_notes, status, rules_accepted, rules_accepted_at, custom_label, admin_override
  ) values (
    auth.uid(), p_requester_name, p_requester_phone, p_requester_email, p_department_id,
    p_event_type, p_estimated_audience, p_booking_date, p_start_time, p_end_time, now(), now(),
    p_spaces, coalesce(p_use_ping_pong, false), coalesce(p_use_foosball, false),
    coalesce(p_needs_keys, false), coalesce(p_block_soccer_field, false),
    p_requester_notes, 'pending', true, now(), nullif(trim(coalesce(p_custom_label, '')), ''), (v_admin and v_reason is not null)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean, text) from public, anon;
grant execute on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean, text) to authenticated;

revoke all on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean, text) from public, anon;
grant execute on function public.create_booking(text, text, text, uuid, text, integer, date, time, time, text[], boolean, boolean, boolean, boolean, text, boolean, text) to authenticated;

-- ---------- Cancelamento com motivo ----------
drop function if exists public.cancel_booking(uuid);
create or replace function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings;
  v_admin boolean;
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
begin
  v_admin := public.is_admin();
  select * into v_booking from public.bookings where id = p_booking_id;
  if not found then raise exception 'Reserva não encontrada.' using errcode = 'P0001'; end if;
  if v_booking.user_id <> auth.uid() and not v_admin then raise exception 'Sem permissão para cancelar esta reserva.' using errcode = 'P0001'; end if;
  if v_booking.status not in ('pending','approved') then raise exception 'Esta reserva não pode mais ser cancelada.' using errcode = 'P0001'; end if;
  if v_booking.starts_at < now() and not v_admin then raise exception 'Reservas já iniciadas só podem ser canceladas por um administrador.' using errcode = 'P0001'; end if;
  if v_admin and (v_reason is null or length(v_reason) < 3) then raise exception 'Informe o motivo do cancelamento.' using errcode = 'P0001'; end if;
  update public.bookings set
    status = 'cancelled',
    cancel_reason = v_reason,
    cancelled_by = auth.uid(),
    cancelled_at = now(),
    admin_decision_notes = case when v_admin and v_reason is not null then v_reason else admin_decision_notes end
  where id = p_booking_id;
  if v_admin and v_reason is not null then
    insert into public.booking_notes (booking_id, author_id, author_name, note)
    select p_booking_id, auth.uid(), p.full_name, 'Cancelada: ' || v_reason from public.profiles p where p.id = auth.uid();
  end if;
  perform public.notify_waitlist(v_booking.booking_date, v_booking.start_time, v_booking.end_time, public.expand_spaces(v_booking.spaces, v_block_soccer_field));
end; $$;
revoke all on function public.cancel_booking(uuid, text) from public, anon;
grant execute on function public.cancel_booking(uuid, text) to authenticated;
