-- ============================================================================
-- MedAB Companion — Supabase PostgreSQL Schema, RLS Policies & Atomic RPCs
-- Hedef: companion.imumedab.com (150–400 eşzamanlı kullanıcı)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. STAFF PROFİL & KAPALI (PRIVATE) YETKİ YARDIMCISI
-- ----------------------------------------------------------------------------
create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null default 'staff' check (role in ('staff')),
  created_at timestamptz not null default now()
);

alter table public.staff_profiles enable row level security;

create schema if not exists private;
grant usage on schema private to anon, authenticated;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select (
    coalesce((select auth.jwt()) ->> 'role', '') = 'staff'
    or coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'staff'
    or exists (
      select 1
      from public.staff_profiles sp
      where sp.user_id = (select auth.uid())
        and sp.role = 'staff'
    )
  );
$$;

revoke all on function private.is_staff() from public;
grant execute on function private.is_staff() to anon, authenticated;

drop policy if exists "staff_profiles_self_select" on public.staff_profiles;
create policy "staff_profiles_self_select"
  on public.staff_profiles
  for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));

-- ----------------------------------------------------------------------------
-- 2. ÇEKİRDEK TABLOLAR (HEPSİNDE RLS ZORUNLU)
-- ----------------------------------------------------------------------------

-- 2.1 events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  starts_at timestamptz not null,
  venue text not null,
  is_active boolean not null default true,
  enabled_modules jsonb not null default '["yaka-karti","program","anket","soru-cevap","yemek","destek","nabiz"]'::jsonb,
  pulse_config jsonb not null default '{"show_certificate_card":true,"require_checkin":true,"require_meal":false,"min_session_ratings":2,"min_custom_responses":0}'::jsonb,
  created_at timestamptz not null default now()
);

-- 2.2 program_slots
create table if not exists public.program_slots (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  sort_order integer not null default 0,
  time_label text not null,
  title text not null,
  room text not null default 'Ana Salon',
  speaker text not null default '',
  status text not null default 'upcoming' check (status in ('past', 'live', 'upcoming')),
  created_at timestamptz not null default now()
);

create index if not exists idx_program_slots_event_order
  on public.program_slots (event_id, sort_order);

-- 2.3 registrations
create table if not exists public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  full_name text not null,
  group_label text not null default '',
  seat_label text not null default '',
  checkin_token text not null unique,
  meal_token text not null unique,
  checked_in_at timestamptz,
  meal_claimed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_registrations_event
  on public.registrations (event_id);

-- 2.4 polls & poll_options & poll_votes
create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  question text not null,
  is_active boolean not null default false,
  is_closed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_polls_event_id
  on public.polls (event_id);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null,
  vote_count integer not null default 0 check (vote_count >= 0),
  sort_order integer not null default 0
);

create index if not exists idx_poll_options_poll
  on public.poll_options (poll_id, sort_order);

create table if not exists public.poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  voter_token text not null,
  created_at timestamptz not null default now(),
  unique (poll_id, voter_token)
);

create index if not exists idx_poll_votes_option_id
  on public.poll_votes (option_id);

-- 2.5 qa_messages & qa_votes
create table if not exists public.qa_messages (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 3 and 500),
  author_label text not null default 'Anonim',
  vote_count integer not null default 0 check (vote_count >= 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'answered', 'hidden')),
  created_at timestamptz not null default now()
);

create index if not exists idx_qa_messages_event_status
  on public.qa_messages (event_id, status, vote_count desc);

create table if not exists public.qa_votes (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.qa_messages(id) on delete cascade,
  voter_token text not null,
  created_at timestamptz not null default now(),
  unique (message_id, voter_token)
);

-- 2.6 support_tickets
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  category text not null check (category in ('kayip-esya', 'ses-projeksiyon', 'masa-ping', 'diger')),
  note text not null check (char_length(trim(note)) between 2 and 600),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  created_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_event
  on public.support_tickets (event_id, created_at desc);

-- 2.7 pulse_ratings (oturum sonu nabız puanlamaları)
create table if not exists public.pulse_ratings (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  slot_id uuid not null references public.program_slots(id) on delete cascade,
  voter_token text not null,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now(),
  unique (slot_id, voter_token)
);

create index if not exists idx_pulse_ratings_event_id
  on public.pulse_ratings (event_id);

-- 2.7b pulse_questions & pulse_answers (staff tarafından eklenen özel nabız soruları)
create table if not exists public.pulse_questions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  prompt text not null check (char_length(trim(prompt)) between 2 and 400),
  question_type text not null check (question_type in ('rating_5', 'open_text', 'single_choice')),
  options jsonb not null default '[]'::jsonb,
  is_required boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_pulse_questions_event_order
  on public.pulse_questions (event_id, sort_order, created_at);

create table if not exists public.pulse_answers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  question_id uuid not null references public.pulse_questions(id) on delete cascade,
  voter_token text not null,
  rating smallint check (rating is null or rating between 1 and 5),
  answer_text text not null default '',
  created_at timestamptz not null default now(),
  unique (question_id, voter_token)
);

create index if not exists idx_pulse_answers_event_id
  on public.pulse_answers (event_id);
create index if not exists idx_pulse_answers_question_id
  on public.pulse_answers (question_id);

-- 2.8 audit_logs
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_token text,
  result text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created
  on public.audit_logs (created_at desc);
create index if not exists idx_audit_logs_actor_id
  on public.audit_logs (actor_id);
create index if not exists idx_audit_logs_event_id
  on public.audit_logs (event_id);

-- ----------------------------------------------------------------------------
-- 3. RLS ETKİNLEŞTİRME, DATA API YETKİLERİ & POLİTİKALAR (INITPLAN + TEKİL PERMISSIVE)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;

grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;

grant select on public.program_slots to anon, authenticated;
grant insert, update, delete on public.program_slots to authenticated;

grant select on public.polls to anon, authenticated;
grant insert, update, delete on public.polls to authenticated;

grant select on public.poll_options to anon, authenticated;
grant insert, update, delete on public.poll_options to authenticated;

grant select, insert on public.qa_messages to anon, authenticated;
grant update, delete on public.qa_messages to authenticated;

grant insert on public.support_tickets to anon, authenticated;
grant select, update, delete on public.support_tickets to authenticated;

grant select on public.staff_profiles to authenticated;
grant select, insert, update, delete on public.registrations to authenticated;
grant select on public.poll_votes to authenticated;
grant select on public.qa_votes to authenticated;
grant select on public.pulse_ratings to authenticated;
grant select on public.pulse_questions to anon, authenticated;
grant insert, update, delete on public.pulse_questions to authenticated;
grant select on public.pulse_answers to authenticated;
grant select on public.audit_logs to authenticated;

alter table public.events enable row level security;
alter table public.program_slots enable row level security;
alter table public.registrations enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.qa_messages enable row level security;
alter table public.qa_votes enable row level security;
alter table public.support_tickets enable row level security;
alter table public.pulse_ratings enable row level security;
alter table public.pulse_questions enable row level security;
alter table public.pulse_answers enable row level security;
alter table public.audit_logs enable row level security;

-- events
drop policy if exists "events_read" on public.events;
drop policy if exists "events_staff_insert" on public.events;
drop policy if exists "events_staff_update" on public.events;
drop policy if exists "events_staff_delete" on public.events;
create policy "events_read"
  on public.events for select
  using (is_active = true or (select private.is_staff()));
create policy "events_staff_insert"
  on public.events for insert
  to authenticated
  with check ((select private.is_staff()));
create policy "events_staff_update"
  on public.events for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy "events_staff_delete"
  on public.events for delete
  to authenticated
  using ((select private.is_staff()));

-- program_slots
drop policy if exists "program_slots_read" on public.program_slots;
drop policy if exists "program_slots_staff_insert" on public.program_slots;
drop policy if exists "program_slots_staff_update" on public.program_slots;
drop policy if exists "program_slots_staff_delete" on public.program_slots;
create policy "program_slots_read"
  on public.program_slots for select
  using (true);
create policy "program_slots_staff_insert"
  on public.program_slots for insert
  to authenticated
  with check ((select private.is_staff()));
create policy "program_slots_staff_update"
  on public.program_slots for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy "program_slots_staff_delete"
  on public.program_slots for delete
  to authenticated
  using ((select private.is_staff()));

-- registrations
drop policy if exists "registrations_staff_all" on public.registrations;
create policy "registrations_staff_all"
  on public.registrations for all
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

-- polls
drop policy if exists "polls_read" on public.polls;
drop policy if exists "polls_staff_insert" on public.polls;
drop policy if exists "polls_staff_update" on public.polls;
drop policy if exists "polls_staff_delete" on public.polls;
create policy "polls_read"
  on public.polls for select
  using (is_active = true or is_closed = true or (select private.is_staff()));
create policy "polls_staff_insert"
  on public.polls for insert
  to authenticated
  with check ((select private.is_staff()));
create policy "polls_staff_update"
  on public.polls for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy "polls_staff_delete"
  on public.polls for delete
  to authenticated
  using ((select private.is_staff()));

-- poll_options
drop policy if exists "poll_options_read" on public.poll_options;
drop policy if exists "poll_options_staff_insert" on public.poll_options;
drop policy if exists "poll_options_staff_update" on public.poll_options;
drop policy if exists "poll_options_staff_delete" on public.poll_options;
create policy "poll_options_read"
  on public.poll_options for select
  using (true);
create policy "poll_options_staff_insert"
  on public.poll_options for insert
  to authenticated
  with check ((select private.is_staff()));
create policy "poll_options_staff_update"
  on public.poll_options for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy "poll_options_staff_delete"
  on public.poll_options for delete
  to authenticated
  using ((select private.is_staff()));

-- poll_votes
drop policy if exists "poll_votes_staff_read" on public.poll_votes;
create policy "poll_votes_staff_read"
  on public.poll_votes for select
  to authenticated
  using ((select private.is_staff()));

-- qa_messages
drop policy if exists "qa_messages_read" on public.qa_messages;
drop policy if exists "qa_messages_insert" on public.qa_messages;
drop policy if exists "qa_messages_staff_update" on public.qa_messages;
drop policy if exists "qa_messages_staff_delete" on public.qa_messages;
create policy "qa_messages_read"
  on public.qa_messages for select
  using (status in ('approved', 'answered') or (select private.is_staff()));
create policy "qa_messages_insert"
  on public.qa_messages for insert
  with check ((status = 'pending' and vote_count = 0) or (select private.is_staff()));
create policy "qa_messages_staff_update"
  on public.qa_messages for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy "qa_messages_staff_delete"
  on public.qa_messages for delete
  to authenticated
  using ((select private.is_staff()));

-- qa_votes
drop policy if exists "qa_votes_staff_read" on public.qa_votes;
create policy "qa_votes_staff_read"
  on public.qa_votes for select
  to authenticated
  using ((select private.is_staff()));

-- support_tickets
drop policy if exists "support_tickets_staff_read" on public.support_tickets;
drop policy if exists "support_tickets_insert" on public.support_tickets;
drop policy if exists "support_tickets_staff_update" on public.support_tickets;
drop policy if exists "support_tickets_staff_delete" on public.support_tickets;
create policy "support_tickets_staff_read"
  on public.support_tickets for select
  to authenticated
  using ((select private.is_staff()));
create policy "support_tickets_insert"
  on public.support_tickets for insert
  with check (status = 'open' or (select private.is_staff()));
create policy "support_tickets_staff_update"
  on public.support_tickets for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy "support_tickets_staff_delete"
  on public.support_tickets for delete
  to authenticated
  using ((select private.is_staff()));

-- pulse_ratings
drop policy if exists "pulse_ratings_staff_read" on public.pulse_ratings;
create policy "pulse_ratings_staff_read"
  on public.pulse_ratings for select
  to authenticated
  using ((select private.is_staff()));

-- pulse_questions & pulse_answers
drop policy if exists "pulse_questions_read" on public.pulse_questions;
drop policy if exists "pulse_questions_staff_insert" on public.pulse_questions;
drop policy if exists "pulse_questions_staff_update" on public.pulse_questions;
drop policy if exists "pulse_questions_staff_delete" on public.pulse_questions;
create policy "pulse_questions_read"
  on public.pulse_questions for select
  using (is_active = true or (select private.is_staff()));
create policy "pulse_questions_staff_insert"
  on public.pulse_questions for insert
  to authenticated
  with check ((select private.is_staff()));
create policy "pulse_questions_staff_update"
  on public.pulse_questions for update
  to authenticated
  using ((select private.is_staff()))
  with check ((select private.is_staff()));
create policy "pulse_questions_staff_delete"
  on public.pulse_questions for delete
  to authenticated
  using ((select private.is_staff()));

drop policy if exists "pulse_answers_staff_read" on public.pulse_answers;
create policy "pulse_answers_staff_read"
  on public.pulse_answers for select
  to authenticated
  using ((select private.is_staff()));

-- audit_logs
drop policy if exists "audit_logs_staff_read" on public.audit_logs;
create policy "audit_logs_staff_read"
  on public.audit_logs for select
  to authenticated
  using ((select private.is_staff()));

-- ----------------------------------------------------------------------------
-- 4. ATOMİK RPC FONKSİYONLARI (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 4.1 verify_qr_checkin(p_token text)
create or replace function public.verify_qr_checkin(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations%rowtype;
  v_clean_token text := trim(coalesce(p_token, ''));
begin
  if not private.is_staff() then
    raise exception 'Bu işlem yalnızca görevli yetkisi gerektirir.';
  end if;

  if v_clean_token = '' then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid',
      'message', 'Geçersiz veya boş QR kodu.'
    );
  end if;

  select *
    into v_reg
    from public.registrations
   where checkin_token = v_clean_token
   for update;

  if not found then
    insert into public.audit_logs (event_id, actor_id, action, target_token, result)
    values (null, (select auth.uid()), 'checkin_verify', v_clean_token, 'not_found');

    return jsonb_build_object(
      'ok', false,
      'status', 'not_found',
      'message', 'Yaka kartı kaydı bulunamadı.'
    );
  end if;

  if v_reg.checked_in_at is not null then
    insert into public.audit_logs (event_id, actor_id, action, target_token, result)
    values (v_reg.event_id, (select auth.uid()), 'checkin_verify', v_clean_token, 'already_checked_in');

    return jsonb_build_object(
      'ok', false,
      'status', 'already_used',
      'message', 'Bu yaka kartı ile daha önce giriş yapılmış.',
      'registration', to_jsonb(v_reg)
    );
  end if;

  update public.registrations
     set checked_in_at = now()
   where id = v_reg.id
  returning * into v_reg;

  insert into public.audit_logs (event_id, actor_id, action, target_token, result)
  values (v_reg.event_id, (select auth.uid()), 'checkin_verify', v_clean_token, 'success');

  return jsonb_build_object(
    'ok', true,
    'status', 'checked_in',
    'message', 'Giriş onaylandı.',
    'registration', to_jsonb(v_reg)
  );
end;
$$;

-- 4.2 claim_meal_coupon(p_token text)
create or replace function public.claim_meal_coupon(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations%rowtype;
  v_clean_token text := trim(coalesce(p_token, ''));
begin
  if not private.is_staff() then
    raise exception 'Bu işlem yalnızca görevli yetkisi gerektirir.';
  end if;

  if v_clean_token = '' then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid',
      'message', 'Geçersiz veya boş yemek kuponu kodu.'
    );
  end if;

  select *
    into v_reg
    from public.registrations
   where meal_token = v_clean_token
   for update;

  if not found then
    insert into public.audit_logs (event_id, actor_id, action, target_token, result)
    values (null, (select auth.uid()), 'meal_claim', v_clean_token, 'not_found');

    return jsonb_build_object(
      'ok', false,
      'status', 'not_found',
      'message', 'Yemek kuponu bulunamadı.'
    );
  end if;

  if v_reg.meal_claimed_at is not null then
    insert into public.audit_logs (event_id, actor_id, action, target_token, result)
    values (v_reg.event_id, (select auth.uid()), 'meal_claim', v_clean_token, 'already_claimed');

    return jsonb_build_object(
      'ok', false,
      'status', 'already_used',
      'message', 'Bu yemek kuponu daha önce kullanılmış.',
      'registration', to_jsonb(v_reg)
    );
  end if;

  update public.registrations
     set meal_claimed_at = now()
   where id = v_reg.id
  returning * into v_reg;

  insert into public.audit_logs (event_id, actor_id, action, target_token, result)
  values (v_reg.event_id, (select auth.uid()), 'meal_claim', v_clean_token, 'success');

  return jsonb_build_object(
    'ok', true,
    'status', 'claimed',
    'message', 'Yemek kuponu onaylandı ve düşüldü.',
    'registration', to_jsonb(v_reg)
  );
end;
$$;

-- 4.3 cast_poll_vote(p_poll_id uuid, p_option_id uuid, p_voter_token text)
create or replace function public.cast_poll_vote(
  p_poll_id uuid,
  p_option_id uuid,
  p_voter_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_poll public.polls%rowtype;
  v_opt public.poll_options%rowtype;
  v_voter text := trim(coalesce(p_voter_token, ''));
begin
  if v_voter = '' then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid_voter',
      'message', 'Oy kullanmak için oturum belirteci gereklidir.'
    );
  end if;

  select * into v_poll
    from public.polls
   where id = p_poll_id;

  if not found or not v_poll.is_active or v_poll.is_closed then
    return jsonb_build_object(
      'ok', false,
      'status', 'closed',
      'message', 'Bu anket şu anda oylamaya açık değil.'
    );
  end if;

  select * into v_opt
    from public.poll_options
   where id = p_option_id
     and poll_id = p_poll_id
   for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid_option',
      'message', 'Seçilen anket seçeneği geçersiz.'
    );
  end if;

  begin
    insert into public.poll_votes (poll_id, option_id, voter_token)
    values (p_poll_id, p_option_id, v_voter);
  exception
    when unique_violation then
      return jsonb_build_object(
        'ok', false,
        'status', 'already_voted',
        'message', 'Bu ankette daha önce oy kullandınız.'
      );
  end;

  update public.poll_options
     set vote_count = vote_count + 1
   where id = p_option_id
  returning * into v_opt;

  return jsonb_build_object(
    'ok', true,
    'status', 'voted',
    'message', 'Oyunuz kaydedildi.',
    'option', to_jsonb(v_opt)
  );
end;
$$;

-- 4.4 set_live_program_slot(p_slot_id uuid)
create or replace function public.set_live_program_slot(p_slot_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slot public.program_slots%rowtype;
begin
  if not private.is_staff() then
    raise exception 'Bu işlem yalnızca görevli yetkisi gerektirir.';
  end if;

  select * into v_slot
    from public.program_slots
   where id = p_slot_id
   for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'status', 'not_found',
      'message', 'Oturum bulunamadı.'
    );
  end if;

  update public.program_slots
     set status = 'past'
   where event_id = v_slot.event_id
     and status = 'live'
     and id <> p_slot_id;

  update public.program_slots
     set status = 'live'
   where id = p_slot_id
  returning * into v_slot;

  insert into public.audit_logs (event_id, actor_id, action, target_token, result)
  values (v_slot.event_id, (select auth.uid()), 'set_live_slot', v_slot.title, 'live');

  return jsonb_build_object(
    'ok', true,
    'status', 'live',
    'message', 'Oturum canlı yayına alındı.',
    'slot', to_jsonb(v_slot)
  );
end;
$$;

-- 4.5 Katılımcı token ile kendi kaydını güvenli okuma
create or replace function public.get_registration_by_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reg public.registrations%rowtype;
  v_clean text := trim(coalesce(p_token, ''));
begin
  if v_clean = '' then
    return null;
  end if;

  select * into v_reg
    from public.registrations
   where checkin_token = v_clean
      or meal_token = v_clean
   limit 1;

  if not found then
    return null;
  end if;

  return to_jsonb(v_reg);
end;
$$;

-- 4.6 Soru-cevap mükerrer kontrollü oy verme
create or replace function public.upvote_qa_message(
  p_message_id uuid,
  p_voter_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.qa_messages%rowtype;
  v_voter text := trim(coalesce(p_voter_token, ''));
begin
  if v_voter = '' then
    return jsonb_build_object('ok', false, 'status', 'invalid_voter', 'message', 'Geçersiz oturum.');
  end if;

  select * into v_msg
    from public.qa_messages
   where id = p_message_id
     and status in ('approved', 'answered')
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'not_found', 'message', 'Soru bulunamadı.');
  end if;

  begin
    insert into public.qa_votes (message_id, voter_token)
    values (p_message_id, v_voter);
  exception
    when unique_violation then
      return jsonb_build_object('ok', false, 'status', 'already_voted', 'message', 'Bu soruyu zaten desteklediniz.');
  end;

  update public.qa_messages
     set vote_count = vote_count + 1
   where id = p_message_id
  returning * into v_msg;

  return jsonb_build_object(
    'ok', true,
    'status', 'upvoted',
    'message', 'Oy eklendi.',
    'message_row', to_jsonb(v_msg)
  );
end;
$$;

-- 4.7 Oturum sonu nabız puanı kaydetme
create or replace function public.submit_pulse_rating(
  p_event_id uuid,
  p_slot_id uuid,
  p_voter_token text,
  p_rating smallint,
  p_comment text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.pulse_ratings%rowtype;
begin
  if p_rating < 1 or p_rating > 5 then
    return jsonb_build_object('ok', false, 'message', 'Puan 1 ile 5 arasında olmalıdır.');
  end if;

  insert into public.pulse_ratings (event_id, slot_id, voter_token, rating, comment)
  values (p_event_id, p_slot_id, trim(p_voter_token), p_rating, left(coalesce(p_comment, ''), 400))
  on conflict (slot_id, voter_token)
  do update set rating = excluded.rating, comment = excluded.comment, created_at = now()
  returning * into v_row;

  return jsonb_build_object('ok', true, 'message', 'Nabız puanınız kaydedildi.', 'rating', to_jsonb(v_row));
end;
$$;

-- 4.8 Özel nabız sorusu yanıt kaydetme
create or replace function public.submit_pulse_answer(
  p_event_id uuid,
  p_question_id uuid,
  p_voter_token text,
  p_rating smallint default null,
  p_answer_text text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_q public.pulse_questions%rowtype;
  v_row public.pulse_answers%rowtype;
  v_voter text := trim(coalesce(p_voter_token, ''));
  v_text text := left(trim(coalesce(p_answer_text, '')), 600);
begin
  if v_voter = '' then
    return jsonb_build_object('ok', false, 'message', 'Yanıt vermek için katılımcı girişi gereklidir.');
  end if;

  select * into v_q
    from public.pulse_questions
   where id = p_question_id
     and is_active = true;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'Bu nabız sorusu şu anda aktif değil.');
  end if;

  if v_q.question_type = 'rating_5' and (p_rating is null or p_rating < 1 or p_rating > 5) then
    return jsonb_build_object('ok', false, 'message', 'Lütfen 1 ile 5 arasında bir puan seçin.');
  end if;

  if v_q.question_type in ('open_text', 'single_choice') and char_length(v_text) < 1 then
    return jsonb_build_object('ok', false, 'message', 'Lütfen yanıtınızı yazın veya seçin.');
  end if;

  insert into public.pulse_answers (event_id, question_id, voter_token, rating, answer_text)
  values (v_q.event_id, p_question_id, v_voter, p_rating, v_text)
  on conflict (question_id, voter_token)
  do update set
    rating = excluded.rating,
    answer_text = excluded.answer_text,
    created_at = now()
  returning * into v_row;

  return jsonb_build_object('ok', true, 'message', 'Yanıtınız kaydedildi.', 'answer', to_jsonb(v_row));
end;
$$;

-- RPC Execute İzinleri (PUBLIC/anon üzerinde görevli RPC yetkisi kesinlikle kapalı)
revoke all on function public.verify_qr_checkin(text) from public, anon;
grant execute on function public.verify_qr_checkin(text) to authenticated;

revoke all on function public.claim_meal_coupon(text) from public, anon;
grant execute on function public.claim_meal_coupon(text) to authenticated;

revoke all on function public.set_live_program_slot(uuid) from public, anon;
grant execute on function public.set_live_program_slot(uuid) to authenticated;

revoke all on function public.cast_poll_vote(uuid, uuid, text) from public;
grant execute on function public.cast_poll_vote(uuid, uuid, text) to anon, authenticated;

revoke all on function public.get_registration_by_token(text) from public;
grant execute on function public.get_registration_by_token(text) to anon, authenticated;

revoke all on function public.upvote_qa_message(uuid, text) from public;
grant execute on function public.upvote_qa_message(uuid, text) to anon, authenticated;

revoke all on function public.submit_pulse_rating(uuid, uuid, text, smallint, text) from public;
grant execute on function public.submit_pulse_rating(uuid, uuid, text, smallint, text) to anon, authenticated;

revoke all on function public.submit_pulse_answer(uuid, uuid, text, smallint, text) from public;
grant execute on function public.submit_pulse_answer(uuid, uuid, text, smallint, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. SUPABASE REALTIME PUBLICATION
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'events'
  ) then
    alter publication supabase_realtime add table public.events;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'program_slots'
  ) then
    alter publication supabase_realtime add table public.program_slots;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'polls'
  ) then
    alter publication supabase_realtime add table public.polls;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'poll_options'
  ) then
    alter publication supabase_realtime add table public.poll_options;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'qa_messages'
  ) then
    alter publication supabase_realtime add table public.qa_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pulse_questions'
  ) then
    alter publication supabase_realtime add table public.pulse_questions;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'audit_logs'
  ) then
    alter publication supabase_realtime add table public.audit_logs;
  end if;
end $$;


-- ----------------------------------------------------------------------------
-- 7. GÖREVLİ ARKA PLAN WEB PUSH ABONELİKLERİ (SADECE STAFF, 0 PING KAYDI)
-- ----------------------------------------------------------------------------
create table if not exists public.staff_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  station text not null default 'genel',
  user_agent text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_staff_push_subscriptions_user_id
  on public.staff_push_subscriptions (user_id);

alter table public.staff_push_subscriptions enable row level security;

revoke all on public.staff_push_subscriptions from anon;
grant select, insert, update, delete on public.staff_push_subscriptions to authenticated;

drop policy if exists "staff_push_subscriptions_self_select" on public.staff_push_subscriptions;
create policy "staff_push_subscriptions_self_select"
  on public.staff_push_subscriptions
  for select
  to authenticated
  using ((select private.is_staff()) and user_id = (select auth.uid()));

drop policy if exists "staff_push_subscriptions_self_insert" on public.staff_push_subscriptions;
create policy "staff_push_subscriptions_self_insert"
  on public.staff_push_subscriptions
  for insert
  to authenticated
  with check ((select private.is_staff()) and user_id = (select auth.uid()));

drop policy if exists "staff_push_subscriptions_self_update" on public.staff_push_subscriptions;
create policy "staff_push_subscriptions_self_update"
  on public.staff_push_subscriptions
  for update
  to authenticated
  using ((select private.is_staff()) and user_id = (select auth.uid()))
  with check ((select private.is_staff()) and user_id = (select auth.uid()));

drop policy if exists "staff_push_subscriptions_self_delete" on public.staff_push_subscriptions;
create policy "staff_push_subscriptions_self_delete"
  on public.staff_push_subscriptions
  for delete
  to authenticated
  using ((select private.is_staff()) and user_id = (select auth.uid()));


-- ----------------------------------------------------------------------------
-- 8. ATOMİK MODÜL AÇ/KAPAT & SON DEĞİŞİKLİK KAYDI RPC
-- ----------------------------------------------------------------------------
create or replace function public.set_event_module_enabled(
  p_event_id uuid,
  p_module_key text,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event public.events%rowtype;
  v_current text[];
  v_next text[];
  v_key text := trim(coalesce(p_module_key, ''));
  v_actor_id uuid := (select auth.uid());
  v_actor_name text;
  v_now timestamptz := now();
begin
  if not (select private.is_staff()) then
    raise exception 'Bu işlem yalnızca görevlilere açıktır.';
  end if;

  if v_key = '' or v_key = 'ayarlar' then
    raise exception 'Geçersiz modül anahtarı.';
  end if;

  select * into v_event
  from public.events
  where id = p_event_id
  for update;

  if not found then
    raise exception 'Etkinlik bulunamadı.';
  end if;

  select coalesce(array_agg(val), array[]::text[])
  into v_current
  from jsonb_array_elements_text(coalesce(v_event.enabled_modules, '[]'::jsonb)) as t(val);

  if p_enabled then
    if not (v_key = any(v_current)) then
      v_next := array_append(v_current, v_key);
    else
      v_next := v_current;
    end if;
  else
    v_next := array_remove(v_current, v_key);
  end if;

  update public.events
  set enabled_modules = to_jsonb(coalesce(v_next, array[]::text[]))
  where id = v_event.id
  returning * into v_event;

  select coalesce(
    sp.full_name,
    (select auth.jwt()) ->> 'email',
    'Görevli'
  )
  into v_actor_name
  from public.staff_profiles sp
  where sp.user_id = v_actor_id;

  if v_actor_name is null then
    v_actor_name := coalesce((select auth.jwt()) ->> 'email', 'Görevli');
  end if;

  insert into public.audit_logs (event_id, actor_id, action, target_token, result, created_at)
  values (
    v_event.id,
    v_actor_id,
    'toggle_module',
    v_key,
    case when p_enabled then 'enabled' else 'disabled' end,
    v_now
  );

  return jsonb_build_object(
    'id', v_event.id,
    'slug', v_event.slug,
    'title', v_event.title,
    'starts_at', v_event.starts_at,
    'venue', v_event.venue,
    'is_active', v_event.is_active,
    'enabled_modules', v_event.enabled_modules,
    'pulse_config', v_event.pulse_config,
    'last_change', jsonb_build_object(
      'module_key', v_key,
      'enabled', p_enabled,
      'actor_name', v_actor_name,
      'created_at', v_now
    )
  );
end;
$$;

revoke all on function public.set_event_module_enabled(uuid, text, boolean) from public;
grant execute on function public.set_event_module_enabled(uuid, text, boolean) to authenticated;

create or replace function public.get_module_audit_summary(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_latest jsonb;
  v_by_module jsonb;
begin
  if not (select private.is_staff()) then
    raise exception 'Bu işlem yalnızca görevlilere açıktır.';
  end if;

  select jsonb_build_object(
    'module_key', al.target_token,
    'enabled', (al.result = 'enabled'),
    'actor_name', coalesce(sp.full_name, 'Görevli'),
    'created_at', al.created_at
  )
  into v_latest
  from public.audit_logs al
  left join public.staff_profiles sp on sp.user_id = al.actor_id
  where al.event_id = p_event_id
    and al.action = 'toggle_module'
  order by al.created_at desc
  limit 1;

  select coalesce(
    jsonb_object_agg(
      sub.target_token,
      jsonb_build_object(
        'enabled', (sub.result = 'enabled'),
        'actor_name', sub.actor_name,
        'created_at', sub.created_at
      )
    ),
    '{}'::jsonb
  )
  into v_by_module
  from (
    select distinct on (al.target_token)
      al.target_token,
      al.result,
      coalesce(sp.full_name, 'Görevli') as actor_name,
      al.created_at
    from public.audit_logs al
    left join public.staff_profiles sp on sp.user_id = al.actor_id
    where al.event_id = p_event_id
      and al.action = 'toggle_module'
    order by al.target_token, al.created_at desc
  ) sub;

  return jsonb_build_object(
    'latest', v_latest,
    'by_module', coalesce(v_by_module, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.get_module_audit_summary(uuid) from public;
grant execute on function public.get_module_audit_summary(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 9. ANONİM SORU GÖNDEREN KİMLİĞİ (YALNIZCA STAFF MODERASYONU GÖRÜR)
-- ----------------------------------------------------------------------------
create table if not exists public.qa_message_identities (
  message_id uuid primary key references public.qa_messages(id) on delete cascade,
  sender_name text not null,
  sender_token text not null default '',
  is_anonymous boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.qa_message_identities enable row level security;

revoke all on public.qa_message_identities from anon;
grant select on public.qa_message_identities to authenticated;

drop policy if exists "qa_message_identities_staff_read" on public.qa_message_identities;
create policy "qa_message_identities_staff_read"
  on public.qa_message_identities
  for select
  to authenticated
  using ((select private.is_staff()));

create or replace function public.submit_qa_question(
  p_event_id uuid,
  p_body text,
  p_is_anonymous boolean default true,
  p_sender_token text default null,
  p_sender_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_body text := trim(coalesce(p_body, ''));
  v_token text := upper(trim(coalesce(p_sender_token, '')));
  v_real_name text;
  v_public_author text;
  v_msg public.qa_messages%rowtype;
begin
  if length(v_body) < 3 then
    raise exception 'Sorunuz en az 3 karakter olmalıdır.';
  end if;

  if length(v_body) > 500 then
    v_body := left(v_body, 500);
  end if;

  if v_token <> '' then
    select r.full_name
    into v_real_name
    from public.registrations r
    where r.event_id = p_event_id
      and (r.checkin_token = v_token or r.meal_token = v_token)
    limit 1;
  end if;

  v_real_name := coalesce(nullif(trim(v_real_name), ''), nullif(trim(coalesce(p_sender_name, '')), ''), 'Katılımcı');
  v_public_author := case when coalesce(p_is_anonymous, true) then 'Anonim' else v_real_name end;

  insert into public.qa_messages (event_id, body, author_label, vote_count, status)
  values (p_event_id, v_body, v_public_author, 0, 'pending')
  returning * into v_msg;

  insert into public.qa_message_identities (message_id, sender_name, sender_token, is_anonymous)
  values (v_msg.id, v_real_name, v_token, coalesce(p_is_anonymous, true));

  return jsonb_build_object(
    'id', v_msg.id,
    'event_id', v_msg.event_id,
    'body', v_msg.body,
    'author_label', v_msg.author_label,
    'vote_count', v_msg.vote_count,
    'status', v_msg.status,
    'created_at', v_msg.created_at
  );
end;
$$;

revoke all on function public.submit_qa_question(uuid, text, boolean, text, text) from public;
grant execute on function public.submit_qa_question(uuid, text, boolean, text, text) to anon, authenticated;

create or replace function public.get_staff_qa_messages(p_event_id uuid)
returns table (
  id uuid,
  event_id uuid,
  body text,
  author_label text,
  sender_name text,
  sender_token text,
  is_anonymous boolean,
  vote_count integer,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (select private.is_staff()) then
    raise exception 'Bu işlem yalnızca görevlilere açıktır.';
  end if;

  return query
  select
    m.id,
    m.event_id,
    m.body,
    m.author_label,
    coalesce(i.sender_name, m.author_label) as sender_name,
    coalesce(i.sender_token, '') as sender_token,
    coalesce(i.is_anonymous, (m.author_label = 'Anonim')) as is_anonymous,
    m.vote_count,
    m.status,
    m.created_at
  from public.qa_messages m
  left join public.qa_message_identities i on i.message_id = m.id
  where m.event_id = p_event_id
  order by m.vote_count desc, m.created_at desc;
end;
$$;

revoke all on function public.get_staff_qa_messages(uuid) from public;
grant execute on function public.get_staff_qa_messages(uuid) to authenticated;


-- ----------------------------------------------------------------------------
-- 10. ARA GÖREVLİ YETKİSİ: staff_profiles.can_manage_menus (DEFAULT FALSE)
-- ----------------------------------------------------------------------------
alter table public.staff_profiles
  add column if not exists can_manage_menus boolean not null default false;

create or replace function private.can_manage_menus()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff_profiles sp
    where sp.user_id = (select auth.uid())
      and sp.role = 'staff'
      and sp.can_manage_menus = true
  );
$$;

revoke all on function private.can_manage_menus() from public;
grant execute on function private.can_manage_menus() to anon, authenticated;

create or replace function private.guard_events_enabled_modules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.enabled_modules is distinct from old.enabled_modules then
    if (select auth.uid()) is not null and not (select private.can_manage_menus()) then
      raise exception 'Katılımcı menülerini değiştirme yetkiniz bulunmuyor.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_events_enabled_modules on public.events;
create trigger trg_guard_events_enabled_modules
  before update on public.events
  for each row
  execute function private.guard_events_enabled_modules();


-- ----------------------------------------------------------------------------
-- 11. TELEFON NUMARASI (BAŞINDA 0 OLMADAN) VEYA KOD İLE GİRİŞ NORMALİZASYONU
-- ----------------------------------------------------------------------------
create or replace function private.normalize_checkin_identifier(p_raw text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_trim text := trim(coalesce(p_raw, ''));
  v_digits text;
begin
  if v_trim = '' then
    return '';
  end if;

  if v_trim ~ '^[0-9\s\+\-\(\)]+$' then
    v_digits := regexp_replace(v_trim, '[^0-9]', '', 'g');
    if length(v_digits) = 12 and left(v_digits, 2) = '90' then
      v_digits := substring(v_digits from 3);
    elsif length(v_digits) = 13 and left(v_digits, 3) = '090' then
      v_digits := substring(v_digits from 4);
    elsif length(v_digits) = 11 and left(v_digits, 1) = '0' then
      v_digits := substring(v_digits from 2);
    end if;
    return v_digits;
  end if;

  return upper(v_trim);
end;
$$;

revoke all on function private.normalize_checkin_identifier(text) from public;
grant execute on function private.normalize_checkin_identifier(text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 12. GENEL ETKİNLİK GERİ BİLDİRİMLERİ (KATILIMCIDAN SERBEST GERİ BİLDİRİM)
-- ----------------------------------------------------------------------------
create table if not exists public.event_feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  voter_token text not null,
  sender_name text not null default '',
  is_anonymous boolean not null default false,
  rating smallint check (rating is null or (rating >= 1 and rating <= 5)),
  body text not null check (char_length(trim(body)) >= 2 and char_length(body) <= 1000),
  created_at timestamptz not null default now()
);

create index if not exists idx_event_feedback_event_created
  on public.event_feedback (event_id, created_at desc);

alter table public.event_feedback enable row level security;

revoke all on public.event_feedback from public, anon;
grant select, delete on public.event_feedback to authenticated;

drop policy if exists "event_feedback_staff_read" on public.event_feedback;
create policy "event_feedback_staff_read"
  on public.event_feedback
  for select
  to authenticated
  using ((select private.is_staff()));

drop policy if exists "event_feedback_staff_delete" on public.event_feedback;
create policy "event_feedback_staff_delete"
  on public.event_feedback
  for delete
  to authenticated
  using ((select private.is_staff()));

create or replace function public.submit_event_feedback(
  p_event_id uuid,
  p_voter_token text,
  p_body text,
  p_rating smallint default null,
  p_is_anonymous boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text := private.normalize_checkin_identifier(p_voter_token);
  v_body text := left(trim(coalesce(p_body, '')), 1000);
  v_reg public.registrations%rowtype;
  v_row public.event_feedback%rowtype;
begin
  if v_norm = '' then
    return jsonb_build_object(
      'ok', false,
      'message', 'Geri bildirim göndermek için katılımcı girişi gereklidir.'
    );
  end if;

  if char_length(v_body) < 2 then
    return jsonb_build_object(
      'ok', false,
      'message', 'Lütfen en az 2 karakterlik bir geri bildirim yazın.'
    );
  end if;

  if p_rating is not null and (p_rating < 1 or p_rating > 5) then
    return jsonb_build_object(
      'ok', false,
      'message', 'Puan 1 ile 5 arasında olmalıdır.'
    );
  end if;

  select * into v_reg
    from public.registrations
   where event_id = p_event_id
     and (checkin_token = v_norm or meal_token = v_norm)
   limit 1;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'message', 'Katılımcı kaydı doğrulanamadı.'
    );
  end if;

  insert into public.event_feedback (
    event_id,
    voter_token,
    sender_name,
    is_anonymous,
    rating,
    body
  )
  values (
    p_event_id,
    v_reg.checkin_token,
    v_reg.full_name,
    coalesce(p_is_anonymous, false),
    p_rating,
    v_body
  )
  returning * into v_row;

  return jsonb_build_object(
    'ok', true,
    'message', 'Geri bildiriminiz iletildi.',
    'feedback', jsonb_build_object(
      'id', v_row.id,
      'rating', v_row.rating,
      'body', v_row.body,
      'is_anonymous', v_row.is_anonymous,
      'created_at', v_row.created_at
    )
  );
end;
$$;

revoke all on function public.submit_event_feedback(uuid, text, text, smallint, boolean) from public;
grant execute on function public.submit_event_feedback(uuid, text, text, smallint, boolean) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 13. KATILIMCI "SORULARIM" GÖRÜNTÜLEME & SİLME RPC'LERİ
-- ----------------------------------------------------------------------------
create index if not exists idx_qa_message_identities_sender_token
  on public.qa_message_identities (sender_token);

create or replace function public.get_my_qa_messages(
  p_event_id uuid,
  p_sender_token text
)
returns table (
  id uuid,
  event_id uuid,
  body text,
  author_label text,
  is_anonymous boolean,
  vote_count integer,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text := private.normalize_checkin_identifier(p_sender_token);
  v_canon_token text;
begin
  if v_norm = '' then
    return;
  end if;

  select r.checkin_token
    into v_canon_token
    from public.registrations r
   where r.event_id = p_event_id
     and (r.checkin_token = v_norm or r.meal_token = v_norm)
   limit 1;

  if v_canon_token is null then
    return;
  end if;

  return query
  select
    m.id,
    m.event_id,
    m.body,
    m.author_label,
    i.is_anonymous,
    m.vote_count,
    m.status,
    m.created_at
  from public.qa_message_identities i
  join public.qa_messages m on m.id = i.message_id
  where m.event_id = p_event_id
    and i.sender_token = v_canon_token
  order by m.created_at desc;
end;
$$;

revoke all on function public.get_my_qa_messages(uuid, text) from public;
grant execute on function public.get_my_qa_messages(uuid, text) to anon, authenticated;

create or replace function public.delete_my_qa_message(
  p_message_id uuid,
  p_sender_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text := private.normalize_checkin_identifier(p_sender_token);
  v_msg public.qa_messages%rowtype;
  v_canon_token text;
begin
  if v_norm = '' then
    return jsonb_build_object('ok', false, 'message', 'Oturum doğrulanamadı.');
  end if;

  select * into v_msg
    from public.qa_messages
   where id = p_message_id
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'Soru bulunamadı.');
  end if;

  select r.checkin_token
    into v_canon_token
    from public.registrations r
   where r.event_id = v_msg.event_id
     and (r.checkin_token = v_norm or r.meal_token = v_norm)
   limit 1;

  if v_canon_token is null or not exists (
    select 1
      from public.qa_message_identities i
     where i.message_id = p_message_id
       and i.sender_token = v_canon_token
  ) then
    return jsonb_build_object('ok', false, 'message', 'Bu soruyu silme yetkiniz bulunmuyor.');
  end if;

  delete from public.qa_messages where id = p_message_id;

  return jsonb_build_object(
    'ok', true,
    'message', 'Sorunuz silindi.',
    'event_id', v_msg.event_id
  );
end;
$$;

revoke all on function public.delete_my_qa_message(uuid, text) from public;
grant execute on function public.delete_my_qa_message(uuid, text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 14. ETKİNLİK GÜNÜ GÜVENLİK SERTLEŞTİRMESİ (EN AZ YETKİ + SAHTE TOKEN ENGELİ)
-- ----------------------------------------------------------------------------
revoke truncate, trigger, references on all tables in schema public from public, anon, authenticated;
revoke insert on public.qa_messages from anon;
revoke all on function private.guard_events_enabled_modules() from public, anon, authenticated;

drop policy if exists "qa_messages_insert" on public.qa_messages;
drop policy if exists "qa_messages_staff_insert" on public.qa_messages;
create policy "qa_messages_staff_insert"
  on public.qa_messages
  for insert
  to authenticated
  with check ((select private.is_staff()));

drop policy if exists "poll_options_read" on public.poll_options;
create policy "poll_options_read"
  on public.poll_options
  for select
  using (
    exists (
      select 1
      from public.polls p
      where p.id = poll_options.poll_id
        and (p.is_active = true or p.is_closed = true)
    )
    or (select private.is_staff())
  );

drop policy if exists "staff_comms_realtime_select" on realtime.messages;
create policy "staff_comms_realtime_select"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.topic() like 'medab-staff-comms:%'
    and (select private.is_staff())
  );

drop policy if exists "staff_comms_realtime_insert" on realtime.messages;
create policy "staff_comms_realtime_insert"
  on realtime.messages
  for insert
  to authenticated
  with check (
    realtime.topic() like 'medab-staff-comms:%'
    and (select private.is_staff())
  );


-- ----------------------------------------------------------------------------
-- 15. ANKET OY DEĞİŞTİRME & SORU-CEVAP OY GERİ ÇEKME RPC'LERİ
-- ----------------------------------------------------------------------------
create or replace function public.cast_poll_vote(
  p_poll_id uuid,
  p_option_id uuid,
  p_voter_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_poll public.polls%rowtype;
  v_opt public.poll_options%rowtype;
  v_existing_option_id uuid;
  v_norm text := private.normalize_checkin_identifier(p_voter_token);
  v_canon_voter text;
begin
  if v_norm = '' then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid_voter',
      'message', 'Oy kullanmak için önce giriş yapmalısınız.'
    );
  end if;

  select * into v_poll
    from public.polls
   where id = p_poll_id;

  if not found or not v_poll.is_active or v_poll.is_closed then
    return jsonb_build_object(
      'ok', false,
      'status', 'closed',
      'message', 'Bu anket şu anda oylamaya açık değil.'
    );
  end if;

  select r.checkin_token into v_canon_voter
    from public.registrations r
   where r.event_id = v_poll.event_id
     and (r.checkin_token = v_norm or r.meal_token = v_norm)
   limit 1;

  if v_canon_voter is null then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid_voter',
      'message', 'Oy kullanmak için kayıtlı bir katılımcı hesabı gereklidir.'
    );
  end if;

  if not exists (
    select 1
      from public.poll_options
     where id = p_option_id
       and poll_id = p_poll_id
  ) then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid_option',
      'message', 'Seçilen anket seçeneği geçersiz.'
    );
  end if;

  select pv.option_id
    into v_existing_option_id
    from public.poll_votes pv
   where pv.poll_id = p_poll_id
     and pv.voter_token = v_canon_voter
   for update;

  if found then
    if v_existing_option_id = p_option_id then
      select * into v_opt
        from public.poll_options
       where id = p_option_id;

      return jsonb_build_object(
        'ok', true,
        'status', 'same_option',
        'message', 'Bu seçenek zaten seçili.',
        'option', to_jsonb(v_opt)
      );
    end if;

    perform 1
      from public.poll_options
     where id in (v_existing_option_id, p_option_id)
     order by id
     for update;

    update public.poll_options
       set vote_count = greatest(0, vote_count - 1)
     where id = v_existing_option_id;

    update public.poll_votes
       set option_id = p_option_id
     where poll_id = p_poll_id
       and voter_token = v_canon_voter;

    update public.poll_options
       set vote_count = vote_count + 1
     where id = p_option_id
    returning * into v_opt;

    return jsonb_build_object(
      'ok', true,
      'status', 'changed',
      'message', 'Oyunuz değiştirildi.',
      'previous_option_id', v_existing_option_id,
      'option', to_jsonb(v_opt)
    );
  end if;

  select * into v_opt
    from public.poll_options
   where id = p_option_id
     and poll_id = p_poll_id
   for update;

  begin
    insert into public.poll_votes (poll_id, option_id, voter_token)
    values (p_poll_id, p_option_id, v_canon_voter);
  exception
    when unique_violation then
      select pv.option_id
        into v_existing_option_id
        from public.poll_votes pv
       where pv.poll_id = p_poll_id
         and pv.voter_token = v_canon_voter
       for update;

      if v_existing_option_id = p_option_id then
        return jsonb_build_object(
          'ok', true,
          'status', 'same_option',
          'message', 'Bu seçenek zaten seçili.',
          'option', to_jsonb(v_opt)
        );
      end if;

      perform 1
        from public.poll_options
       where id in (v_existing_option_id, p_option_id)
       order by id
       for update;

      update public.poll_options
         set vote_count = greatest(0, vote_count - 1)
       where id = v_existing_option_id;

      update public.poll_votes
         set option_id = p_option_id
       where poll_id = p_poll_id
         and voter_token = v_canon_voter;

      update public.poll_options
         set vote_count = vote_count + 1
       where id = p_option_id
      returning * into v_opt;

      return jsonb_build_object(
        'ok', true,
        'status', 'changed',
        'message', 'Oyunuz değiştirildi.',
        'previous_option_id', v_existing_option_id,
        'option', to_jsonb(v_opt)
      );
  end;

  update public.poll_options
     set vote_count = vote_count + 1
   where id = p_option_id
  returning * into v_opt;

  return jsonb_build_object(
    'ok', true,
    'status', 'voted',
    'message', 'Oyunuz kaydedildi.',
    'option', to_jsonb(v_opt)
  );
end;
$$;

revoke all on function public.cast_poll_vote(uuid, uuid, text) from public;
grant execute on function public.cast_poll_vote(uuid, uuid, text) to anon, authenticated;

create or replace function public.upvote_qa_message(
  p_message_id uuid,
  p_voter_token text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_msg public.qa_messages%rowtype;
  v_norm text := private.normalize_checkin_identifier(p_voter_token);
  v_canon_voter text;
begin
  if v_norm = '' then
    return jsonb_build_object('ok', false, 'status', 'invalid_voter', 'message', 'Oy vermek için giriş yapmalısınız.');
  end if;

  select * into v_msg
    from public.qa_messages
   where id = p_message_id
     and status in ('approved', 'answered')
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'status', 'not_found', 'message', 'Soru bulunamadı.');
  end if;

  select r.checkin_token into v_canon_voter
    from public.registrations r
   where r.event_id = v_msg.event_id
     and (r.checkin_token = v_norm or r.meal_token = v_norm)
   limit 1;

  if v_canon_voter is null then
    return jsonb_build_object('ok', false, 'status', 'invalid_voter', 'message', 'Katılımcı kaydı doğrulanamadı.');
  end if;

  delete from public.qa_votes
   where message_id = p_message_id
     and voter_token = v_canon_voter;

  if found then
    update public.qa_messages
       set vote_count = greatest(0, vote_count - 1)
     where id = p_message_id
    returning * into v_msg;

    return jsonb_build_object(
      'ok', true,
      'status', 'removed',
      'message', 'Oyunuz geri alındı.',
      'message_row', to_jsonb(v_msg)
    );
  end if;

  insert into public.qa_votes (message_id, voter_token)
  values (p_message_id, v_canon_voter);

  update public.qa_messages
     set vote_count = vote_count + 1
   where id = p_message_id
  returning * into v_msg;

  return jsonb_build_object(
    'ok', true,
    'status', 'upvoted',
    'message', 'Oy eklendi.',
    'message_row', to_jsonb(v_msg)
  );
end;
$$;

revoke all on function public.upvote_qa_message(uuid, text) from public;
grant execute on function public.upvote_qa_message(uuid, text) to anon, authenticated;


-- ----------------------------------------------------------------------------
-- 16. DİNAMİK KATILIMCI EKLEME & GİZLİ SONUÇLU ANKETLER
-- ----------------------------------------------------------------------------
alter table public.polls
  add column if not exists hide_results_until_closed boolean not null default false;

drop policy if exists "poll_options_read" on public.poll_options;
create policy "poll_options_read"
  on public.poll_options
  for select
  using (
    exists (
      select 1
      from public.polls p
      where p.id = poll_options.poll_id
        and (p.is_active = true or p.is_closed = true)
        and p.hide_results_until_closed = false
    )
    or (select private.is_staff())
  );

create or replace function public.get_public_polls(p_event_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'event_id', p.event_id,
        'question', p.question,
        'is_active', p.is_active,
        'is_closed', p.is_closed,
        'hide_results_until_closed', p.hide_results_until_closed,
        'created_at', p.created_at,
        'options', coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', po.id,
                'poll_id', po.poll_id,
                'label', po.label,
                'sort_order', po.sort_order,
                'vote_count', case
                  when p.hide_results_until_closed then null
                  else po.vote_count
                end
              )
              order by po.sort_order asc, po.id asc
            )
            from public.poll_options po
            where po.poll_id = p.id
          ),
          '[]'::jsonb
        )
      )
      order by p.created_at desc
    ),
    '[]'::jsonb
  )
  from public.polls p
  where p.event_id = p_event_id
    and (p.is_active = true or p.is_closed = true);
$$;

revoke all on function public.get_public_polls(uuid) from public;
grant execute on function public.get_public_polls(uuid) to anon, authenticated;

create or replace function public.create_registration_staff(
  p_event_id uuid,
  p_full_name text,
  p_checkin_token text,
  p_group_label text default 'MedAB Katılımcısı',
  p_seat_label text default 'Serbest Oturma',
  p_mark_checked_in boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := left(trim(coalesce(p_full_name, '')), 120);
  v_norm_token text := private.normalize_checkin_identifier(p_checkin_token);
  v_group text := left(trim(coalesce(nullif(p_group_label, ''), 'MedAB Katılımcısı')), 80);
  v_seat text := left(trim(coalesce(nullif(p_seat_label, ''), 'Serbest Oturma')), 80);
  v_meal_token text;
  v_reg public.registrations%rowtype;
begin
  if not private.is_staff() then
    raise exception 'Bu işlem yalnızca görevli yetkisi gerektirir.';
  end if;

  if v_name = '' or char_length(v_name) < 2 then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid_name',
      'message', 'Lütfen katılımcı adını ve soyadını girin.'
    );
  end if;

  if v_norm_token = '' or char_length(v_norm_token) < 4 then
    return jsonb_build_object(
      'ok', false,
      'status', 'invalid_token',
      'message', 'Geçerli bir telefon numarası veya katılımcı kodu girin.'
    );
  end if;

  v_meal_token := 'MEDAB-MEAL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  begin
    insert into public.registrations (
      event_id,
      full_name,
      group_label,
      seat_label,
      checkin_token,
      meal_token,
      checked_in_at
    )
    values (
      p_event_id,
      v_name,
      v_group,
      v_seat,
      v_norm_token,
      v_meal_token,
      case when coalesce(p_mark_checked_in, false) then now() else null end
    )
    returning * into v_reg;
  exception
    when unique_violation then
      return jsonb_build_object(
        'ok', false,
        'status', 'duplicate',
        'message', 'Bu telefon numarası veya kod ile kayıtlı bir katılımcı zaten var.'
      );
  end;

  insert into public.audit_logs (event_id, actor_id, action, target_token, result)
  values (v_reg.event_id, (select auth.uid()), 'create_registration', v_reg.checkin_token, 'created');

  return jsonb_build_object(
    'ok', true,
    'status', 'created',
    'message', 'Katılımcı eklendi.',
    'registration', to_jsonb(v_reg)
  );
end;
$$;

revoke all on function public.create_registration_staff(uuid, text, text, text, text, boolean) from public;
grant execute on function public.create_registration_staff(uuid, text, text, text, text, boolean) to authenticated;


-- ----------------------------------------------------------------------------
-- 17. İSTEĞE BAĞLI MİSAFİR ANKET & SORU-CEVAP ERİŞİMİ (pulse_config.allow_guest_interactions)
-- Varsayılan: false. Yalnızca Staff Ekran Yönetimi'nden açıldığında VOTER-* cihaz
-- belirteciyle girişsiz anket oyu, soru sorma, oy verme ve kendi sorularını yönetmeye izin verir.
-- ----------------------------------------------------------------------------
-- Uygulanan migrasyon: add_guest_interaction_toggle_support
