-- Run this in your Supabase project's SQL editor.
-- This version uses Supabase's built-in auth.users table (handles email
-- verification and Google OAuth for you) instead of a custom login table.

-- One profile row per authenticated user, auto-created on signup (see trigger below).
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  email text,
  id_verified boolean default false,
  verification_status text default 'unverified' check (verification_status in ('unverified','pending','verified')),
  id_type text,
  id_number text,
  stripe_account_id text,
  created_at timestamptz default now()
);

-- Auto-create a profile whenever someone signs up via email or Google.
create or replace function handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), new.email);
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

create table if not exists worker_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id) on delete cascade,
  category text not null check (category in ('basic','vehicle','labor','home')),
  completed_count int default 0,
  avg_rating numeric default 0,
  unique (user_id, category)
);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  poster_id uuid references profiles(id) on delete cascade,
  worker_id uuid references profiles(id),
  category text not null check (category in ('basic','vehicle','labor','home')),
  title text not null,
  description text,
  price_cents int not null,
  lat double precision,
  lng double precision,
  needed_by text,
  status text not null default 'payment_pending'
    check (status in ('payment_pending','open','accepted','submitted','confirmed','disputed','cancelled')),
  proof_photo_url text,
  checkout_session_id text,
  escrow_payment_intent_id text,
  created_at timestamptz default now()
);

create table if not exists ratings (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references tasks(id) on delete cascade,
  rater_id uuid references profiles(id),
  ratee_id uuid references profiles(id),
  stars int check (stars between 1 and 5),
  comment text,
  created_at timestamptz default now()
);

create table if not exists category_floors (
  category text primary key,
  floor_cents int not null
);
insert into category_floors (category, floor_cents) values
  ('basic', 10000), ('vehicle', 15000), ('labor', 20000), ('home', 25000)
on conflict (category) do nothing;

-- ---- Row Level Security ---------------------------------------------
-- The web app talks to Supabase directly using a public "anon" key, so
-- these policies are what actually keeps data safe -- not the client code.

alter table profiles enable row level security;
alter table tasks enable row level security;
alter table worker_categories enable row level security;
alter table ratings enable row level security;

create policy "profiles are publicly viewable" on profiles for select using (true);
create policy "users can update own profile" on profiles for update using (auth.uid() = id);

create policy "tasks are publicly viewable" on tasks for select using (true);
create policy "signed in users can post tasks" on tasks
  for insert with check (auth.uid() = poster_id);

-- Covers two cases in one policy: (1) a worker accepting an open task, where
-- they aren't yet poster/worker on the row but will become worker_id after
-- the update, and (2) the poster or worker updating a task they're already
-- part of (submit, confirm, etc).
create policy "task participants can update" on tasks
  for update
  using (auth.uid() = poster_id or auth.uid() = worker_id or status = 'open')
  with check (auth.uid() = poster_id or auth.uid() = worker_id);

create policy "categories publicly viewable" on worker_categories for select using (true);
create policy "users manage own categories" on worker_categories
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "ratings publicly viewable" on ratings for select using (true);
create policy "signed in users can rate" on ratings
  for insert with check (auth.uid() = rater_id);
