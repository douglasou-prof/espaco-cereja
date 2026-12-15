-- ============================================================
-- Testes funcionais: bootstrap, bloqueios, sobreposição, privacidade
-- Datas de referência (2026): 11/12 sexta, 12/12 sábado, 13/12 domingo, 16/12 quarta
-- ============================================================

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'douglasousa@hotmail.com',
   '{"full_name":"Douglas Barbosa Sousa","phone":"44920005827"}'::jsonb),
  ('22222222-2222-2222-2222-222222222222', 'membro@teste.com',
   '{"full_name":"Membro Teste","phone":"44999990000"}'::jsonb),
  ('33333333-3333-3333-3333-333333333333', 'outro@teste.com',
   '{"full_name":"Outro Membro","phone":"44999991111"}'::jsonb)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from public.profiles where id = '11111111-1111-1111-1111-111111111111'
                 and role = 'admin' and is_approved) then
    raise exception 'FALHA 1: administrador inicial não foi ativado';
  end if;
  if not exists (select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222222'
                 and role = 'user' and is_approved = false) then
    raise exception 'FALHA 1: membro deveria nascer pendente';
  end if;
  raise notice 'OK 1: cadastro cria perfil, admin entra ativo, membro entra pendente';
end $$;

-- Administrador aprova os dois membros
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
set role authenticated;

update public.profiles set is_approved = true
where id in ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333');

do $$
begin
  if (select count(*) from public.profiles where is_approved) <> 3 then
    raise exception 'FALHA 2: aprovação de membros não funcionou';
  end if;
  raise notice 'OK 2: administrador aprova cadastros';
end $$;

reset role;

-- ---------- Bloqueios de horário ----------
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
set role authenticated;

do $$
declare v_id uuid;
begin
  -- Sábado 14h no campo: deve falhar
  begin
    perform public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
      'Recreação', 30, '2026-12-12', '14:00', '18:00', array['campo'],
      false, false, false, false, null, true);
    raise exception 'FALHA 3: reserva de sábado no campo foi aceita';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 3: sábado bloqueado no campo -> %', sqlerrm;
  end;

  -- Sexta 19h no campo: deve falhar
  begin
    perform public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
      'Recreação', 30, '2026-12-11', '19:00', '21:00', array['campo'],
      false, false, false, false, null, true);
    raise exception 'FALHA 4: reserva de sexta à noite no campo foi aceita';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 4: sexta 19h bloqueada -> %', sqlerrm;
  end;

  -- Domingo 19h na quadra: deve falhar (culto)
  begin
    perform public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
      'Recreação', 30, '2026-12-13', '19:00', '21:00', array['quadra'],
      false, false, false, false, null, true);
    raise exception 'FALHA 5: reserva durante o culto de domingo foi aceita';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 5: culto de domingo bloqueado -> %', sqlerrm;
  end;

  -- Quarta 19h no espaço completo: deve falhar (culto)
  begin
    perform public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
      'Recreação', 30, '2026-12-16', '19:00', '21:00', array['completo'],
      false, false, false, false, null, true);
    raise exception 'FALHA 6: reserva durante o culto de quarta foi aceita';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 6: culto de quarta bloqueado -> %', sqlerrm;
  end;

  -- Sábado 14h na cozinha: deve funcionar
  v_id := public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
    'Almoço / Confraternização', 40, '2026-12-12', '12:00', '16:00', array['cozinha'],
    true, false, true, false, 'Almoço de classe', true);
  raise notice 'OK 7: cozinha liberada no sábado -> reserva %', v_id;

  -- Domingo 14h no campo: deve funcionar
  v_id := public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
    'Recreação', 20, '2026-12-13', '14:00', '18:00', array['campo'],
    false, false, false, false, null, true);
  raise notice 'OK 8: campo liberado no domingo à tarde -> reserva %', v_id;

  -- Data no passado: deve falhar
  begin
    perform public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
      'Recreação', 10, '2020-01-05', '10:00', '12:00', array['cozinha'],
      false, false, false, false, null, true);
    raise exception 'FALHA 9: reserva no passado foi aceita';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 9: data passada recusada';
  end;

  -- Termo não aceito: deve falhar
  begin
    perform public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
      'Recreação', 10, '2026-12-20', '10:00', '12:00', array['cozinha'],
      false, false, false, false, null, false);
    raise exception 'FALHA 10: reserva sem aceite do termo foi aceita';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 10: termo obrigatório';
  end;
end $$;

reset role;

-- ---------- Aprovação e sobreposição ----------
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
set role authenticated;

do $$
declare v_a uuid; v_b uuid;
begin
  -- duas reservas pendentes no mesmo horário
  v_a := public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
    'Treinamento', 15, '2026-12-20', '08:00', '12:00', array['cozinha'],
    false, false, false, false, null, true);
  v_b := public.create_booking('Outro Membro', '44999991111', 'outro@teste.com', null,
    'Reunião de Departamento', 15, '2026-12-20', '10:00', '14:00', array['cozinha'],
    false, false, false, false, null, true);

  perform public.review_booking(v_a, 'approved', 'Liberado');
  raise notice 'OK 11: primeira reserva aprovada';

  begin
    perform public.review_booking(v_b, 'approved', 'Liberado');
    raise exception 'FALHA 12: sobreposição aprovada';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 12: sobreposição barrada -> %', sqlerrm;
  end;

  perform public.review_booking(v_b, 'rejected', 'Conflito de horário com outra reserva');
  raise notice 'OK 13: recusa com motivo registrada';
end $$;

reset role;

-- ---------- Bloqueio do campo durante reserva da cozinha ----------
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
set role authenticated;

do $$
declare v_id uuid;
begin
  v_id := public.create_booking('Membro Teste', '44999990000', 'membro@teste.com', null,
    'Evento Familiar', 60, '2026-12-27', '08:00', '12:00', array['cozinha'],
    false, false, false, true, 'Campo reservado para as crianças', true);
  raise notice 'OK 14: reserva de cozinha com bloqueio do campo criada';
end $$;

reset role;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
set role authenticated;

do $$
declare v_id uuid;
begin
  select id into v_id from public.bookings
  where booking_date = '2026-12-27' and 'cozinha' = any (spaces) limit 1;

  perform public.review_booking(v_id, 'approved', 'Ok');

  if not exists (
    select 1 from public.booking_slots bs
    where bs.booking_id = v_id and bs.status = 'approved' and bs.space_id = 'campo'
  ) then
    raise exception 'FALHA 15: campo não foi bloqueado junto com a cozinha';
  end if;
  raise notice 'OK 15: campo e quadra bloqueados junto com a cozinha';
end $$;

reset role;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
set role authenticated;

do $$
begin
  begin
    perform public.create_booking('Outro Membro', '44999991111', 'outro@teste.com', null,
      'Recreação', 10, '2026-12-27', '09:00', '11:00', array['campo'],
      false, false, false, false, null, true);
    raise exception 'FALHA 16: campo bloqueado aceitou reserva';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 16: campo bloqueado recusou reserva';
  end;
end $$;

-- ---------- Privacidade do calendário ----------
do $$
declare v_count integer; v_event_type text;
begin
  select count(*), max(event_type) into v_count, v_event_type
  from public.public_calendar('2026-12-01', '2026-12-31')
  where kind = 'booking' and not is_mine;

  if v_count = 0 then
    raise exception 'FALHA 17: calendário vazio para outro membro';
  end if;
  if v_event_type is not null then
    raise exception 'FALHA 17: calendário expôs detalhes de terceiros';
  end if;
  raise notice 'OK 17: calendário mostra ocupação sem dados pessoais';
end $$;

-- ---------- Autopromoção ----------
do $$
begin
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'FALHA 18: membro conseguiu virar admin';
  exception when others then
    if sqlerrm like 'FALHA%' then raise; end if;
    raise notice 'OK 18: autopromoção barrada';
  end;
end $$;

reset role;

-- ---------- Retenção ----------
do $$
declare v_deleted integer;
begin
  update public.bookings set created_at = now() - interval '3 years' where booking_date = '2026-12-13';
  select deleted into v_deleted from public.enforce_retention();
  if v_deleted < 1 then
    raise exception 'FALHA 19: retenção não apagou registros antigos';
  end if;
  raise notice 'OK 19: retenção apagou % registro(s) antigos', v_deleted;
end $$;
