-- Gym app: synced tables, household membership, pairing, RLS and storage (GYM_APP.md chapter 13).
-- Column names and meanings mirror the phone's SQLite schema (src/db/schema.ts). Times are epoch ms.
-- The phone's in-progress workout state (state_json) never leaves the phone.

create extension if not exists pgcrypto;

-- ---------- Households and membership ----------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.pairing_codes (
  code text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

-- Failed redeem attempts, for the per-user limit.
create table public.pairing_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index on public.pairing_attempts (user_id, at);

create function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members m where m.household_id = h and m.user_id = auth.uid());
$$;

-- ---------- Synced tables ----------

create sequence public.sync_rev;

create table public.people (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  slug text not null,
  name text not null
);

create table public.exercises (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  slug text,
  name text not null,
  load_type text not null,
  step_g integer,
  bar_g integer not null,
  measure text not null,
  media_uri text,
  animation_note text
);

create table public.plan_items (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  day smallint not null,
  exercise_id text not null,
  position integer not null,
  label text not null,
  warmup_sets smallint not null,
  warmup_reps smallint,
  min_sets smallint not null,
  max_sets smallint not null,
  reps_min smallint not null,
  reps_max smallint not null,
  per_side smallint not null,
  rest_min_s integer,
  rest_max_s integer not null,
  check_only smallint not null
);

create table public.cycles (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  number integer not null,
  started_at bigint not null,
  ended_at bigint
);

create table public.workouts (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  cycle_id text not null,
  day smallint not null,
  started_at bigint not null,
  finished_at bigint
);

create table public.workout_participants (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  workout_id text not null,
  person_id text not null,
  week integer not null,
  finished_at bigint,
  counted smallint not null default 0
);

create table public.workout_items (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  workout_id text not null,
  exercise_id text not null,
  position integer not null,
  label text not null,
  warmup_sets smallint not null,
  warmup_reps smallint,
  min_sets smallint not null,
  max_sets smallint not null,
  reps_min smallint not null,
  reps_max smallint not null,
  per_side smallint not null,
  rest_min_s integer,
  rest_max_s integer not null,
  check_only smallint not null
);

create table public.set_logs (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  workout_item_id text not null,
  person_id text not null,
  kind text not null,
  set_index smallint not null,
  load_g integer,
  reps integer,
  seconds integer,
  difficulty text,
  completed_at bigint not null
);

create table public.body_weights (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  person_id text not null,
  measured_at bigint not null,
  grams integer not null
);

create table public.exercise_notes (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  client_updated_at bigint not null,
  deleted_at bigint,
  server_rev bigint not null default 0,
  exercise_id text not null,
  person_id text not null,
  text text not null
);

-- Every write gets a fresh server_rev (phones pull "server_rev > last seen").
-- On conflict the newer client_updated_at wins for the whole row; an older write is dropped, so
-- re-sending the same rows (a retry) changes nothing.
create function public.sync_stamp() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.client_updated_at < old.client_updated_at then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.household_id <> old.household_id then
    raise exception 'household_id cannot change';
  end if;
  new.server_rev := nextval('public.sync_rev');
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['people', 'exercises', 'plan_items', 'cycles', 'workouts', 'workout_participants',
                           'workout_items', 'set_logs', 'body_weights', 'exercise_notes'] loop
    execute format('create trigger %I_sync before insert or update on public.%I for each row execute function public.sync_stamp()', t, t);
    execute format('create index on public.%I (household_id, server_rev)', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy member_select on public.%I for select using (public.is_member(household_id))', t);
    execute format('create policy member_insert on public.%I for insert with check (public.is_member(household_id))', t);
    execute format('create policy member_update on public.%I for update using (public.is_member(household_id)) with check (public.is_member(household_id))', t);
    -- No delete policy: rows are soft-deleted with deleted_at, so removals sync too.
  end loop;
end;
$$;

-- ---------- RLS on membership tables ----------

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.pairing_attempts enable row level security;

create policy member_select on public.households for select using (public.is_member(id));
create policy own_rows on public.household_members for select using (user_id = auth.uid());
-- pairing_codes and pairing_attempts: no policies; only the functions below touch them.

-- ---------- Household and pairing functions ----------

-- First phone: creates the household and joins it.
create function public.create_household() returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into households default values returning id into h;
  insert into household_members (household_id, user_id) values (h, auth.uid());
  return h;
end;
$$;

-- One-time code: 8 characters without look-alikes (no 0/O, 1/I/L), valid for 10 minutes.
create function public.create_pairing_code(h uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  if not is_member(h) then raise exception 'not a member'; end if;
  delete from pairing_codes where household_id = h or expires_at < now();
  c := '';
  for i in 1..8 loop
    c := c || substr(alphabet, 1 + (get_byte(gen_random_bytes(1), 0) % length(alphabet)), 1);
  end loop;
  insert into pairing_codes (code, household_id, expires_at) values (c, h, now() + interval '10 minutes');
  return c;
end;
$$;

-- Second phone: joins with the code. At most 10 failed attempts per hour per user.
-- A wrong code returns null instead of raising: raising would roll back the recorded attempt and defeat the limit.
create function public.redeem_pairing_code(c text) returns uuid
language plpgsql security definer set search_path = public as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from pairing_attempts where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'too many attempts';
  end if;
  update pairing_codes set used_at = now()
    where code = upper(trim(c)) and used_at is null and expires_at > now()
    returning household_id into h;
  if h is null then
    insert into pairing_attempts (user_id) values (auth.uid());
    return null;
  end if;
  insert into household_members (household_id, user_id) values (h, auth.uid()) on conflict do nothing;
  return h;
end;
$$;

revoke all on function public.create_household() from public, anon;
revoke all on function public.create_pairing_code(uuid) from public, anon;
revoke all on function public.redeem_pairing_code(text) from public, anon;
grant execute on function public.create_household() to authenticated;
grant execute on function public.create_pairing_code(uuid) to authenticated;
grant execute on function public.redeem_pairing_code(text) to authenticated;

-- ---------- Storage: own exercise photos and films ----------

insert into storage.buckets (id, name, public, file_size_limit)
values ('exercise-media', 'exercise-media', false, 20971520)
on conflict (id) do nothing;

-- Objects live under "<household_id>/<file>"; only members of that household reach them.
create policy media_select on storage.objects for select
  using (bucket_id = 'exercise-media' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy media_insert on storage.objects for insert
  with check (bucket_id = 'exercise-media' and public.is_member(((storage.foldername(name))[1])::uuid));
