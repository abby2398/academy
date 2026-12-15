-- Abbytes Academy: run once in Supabase > SQL Editor.
-- Row Level Security means each student can only ever touch their own rows,
-- which is what makes it safe to ship the anon key in the browser.

create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 60),
  created_at   timestamptz not null default now()
);

create table if not exists public.progress (
  user_id    uuid not null references auth.users(id) on delete cascade,
  topic_slug text not null check (topic_slug ~ '^a(0[1-9]|10)-[a-z0-9-]+$'),
  completed  boolean not null default false,
  note       text check (char_length(note) <= 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, topic_slug)
);

alter table public.profiles enable row level security;
alter table public.progress enable row level security;

create policy "profiles: read own"   on public.profiles for select using ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update using ((select auth.uid()) = id);

create policy "progress: read own"   on public.progress for select using ((select auth.uid()) = user_id);
create policy "progress: insert own" on public.progress for insert with check ((select auth.uid()) = user_id);
create policy "progress: update own" on public.progress for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "progress: delete own" on public.progress for delete using ((select auth.uid()) = user_id);

-- Auto-create a profile row when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(new.raw_user_meta_data ->> 'display_name', 60));
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
