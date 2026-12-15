-- ============================================================
-- Espaço CEREJA - Sistema de Reservas
-- Migration 0001: tipos, tabelas base, regras de bloqueio
-- ============================================================

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------- Tipos ----------
do $$ begin
  create type public.user_role as enum ('admin', 'user');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.booking_status as enum ('pending', 'approved', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

-- ---------- Configurações ----------
create table if not exists public.app_settings (
  id smallint primary key default 1 check (id = 1),
  church_name text not null default 'Igreja Adventista do Sétimo Dia',
  church_address text not null default 'R. Sete de Setembro, 426 - Assis Chateaubriand, PR',
  venue_name text not null default 'Espaço CEREJA',
  min_advance_days integer not null default 3,
  admin_emails text[] not null default '{}',
  email_notifications boolean not null default false,
  retention_years integer not null default 2,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (id, admin_emails)
values (1, array['douglasousa@hotmail.com','douglasousa@gmail.com'])
on conflict (id) do nothing;

-- ---------- Perfis ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  role public.user_role not null default 'user',
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Departamentos ----------
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);

insert into public.departments (name, sort_order) values
  ('Ministério Jovem', 10),
  ('Desbravadores', 20),
  ('Aventureiros', 30),
  ('Ministério da Mulher', 40),
  ('Ministério da 3ª Idade', 50),
  ('Classe Jovem', 60),
  ('Escola Sabatina', 70),
  ('Diaconato', 80),
  ('Evento Particular de Membro', 90),
  ('Outro', 100)
on conflict (name) do nothing;

-- ---------- Espaços ----------
create table if not exists public.spaces (
  id text primary key,
  name text not null,
  description text,
  sort_order integer not null default 100
);

insert into public.spaces (id, name, description, sort_order) values
  ('cozinha', 'Cozinha e Espaço Coberto', 'Cozinha, área coberta e mesas', 10),
  ('quadra', 'Quadra', 'Quadra coberta e mesas de jogos', 20),
  ('campo', 'Campo', 'Campo de futebol', 30),
  ('completo', 'Espaço Completo', 'Todas as áreas do Espaço CEREJA', 40)
on conflict (id) do nothing;

-- ---------- Regras de bloqueio recorrente ----------
create table if not exists public.blocked_rules (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  weekday integer not null check (weekday between 0 and 6), -- 0 = domingo
  start_time time not null,
  duration interval not null check (duration > interval '0'),
  spaces text[] not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.blocked_rules (label, weekday, start_time, duration, spaces)
select v.label, v.weekday, v.start_time, v.duration, v.spaces
from (values
  ('Horário do sábado (sexta 18h a sábado 19h)', 5, '18:00'::time, interval '25 hours', array['campo','quadra','completo']),
  ('Culto de quarta-feira', 3, '18:30'::time, interval '2 hours', array['campo','quadra','completo']),
  ('Culto de domingo', 0, '18:30'::time, interval '2 hours', array['campo','quadra','completo'])
) as v(label, weekday, start_time, duration, spaces)
where not exists (select 1 from public.blocked_rules r where r.label = v.label);

-- ---------- Reservas ----------
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete restrict,
  requester_name text not null,
  requester_phone text not null,
  requester_email text,
  department_id uuid references public.departments (id) on delete set null,
  event_type text not null,
  estimated_audience integer not null check (estimated_audience > 0),
  booking_date date not null,
  start_time time not null,
  end_time time not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  spaces text[] not null check (array_length(spaces, 1) >= 1),
  use_ping_pong boolean not null default false,
  use_foosball boolean not null default false,
  needs_keys boolean not null default false,
  block_soccer_field boolean not null default false,
  requester_notes text,
  admin_decision_notes text,
  admin_post_use_notes text,
  status public.booking_status not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  rules_accepted boolean not null default false,
  rules_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_time_order check (end_time > start_time)
);

create index if not exists bookings_date_idx on public.bookings (booking_date);
create index if not exists bookings_status_idx on public.bookings (status);
create index if not exists bookings_user_idx on public.bookings (user_id);

-- ---------- Ocupação por espaço (garante ausência de sobreposição) ----------
create table if not exists public.booking_slots (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  space_id text not null references public.spaces (id),
  slot tstzrange not null,
  status public.booking_status not null default 'pending',
  unique (booking_id, space_id),
  constraint booking_slots_no_overlap
    exclude using gist (space_id with =, slot with &&) where (status = 'approved')
);

create index if not exists booking_slots_booking_idx on public.booking_slots (booking_id);

-- ---------- Vistorias / reportes ----------
create table if not exists public.inspection_reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  description text not null,
  photo_urls text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists inspection_booking_idx on public.inspection_reports (booking_id);

-- ---------- Histórico de anotações do admin ----------
create table if not exists public.booking_notes (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  author_name text,
  note text not null,
  created_at timestamptz not null default now()
);

create index if not exists booking_notes_booking_idx on public.booking_notes (booking_id);
