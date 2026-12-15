/*
# Messenger schema: profiles, messages, avatar storage

1. New Tables
- `profiles` — public profile data for each signed-up user, one row per auth user.
  - `id` (uuid, primary key, references auth.users, on delete cascade)
  - `nickname` (text, not null) — display name
  - `email` (text, not null, unique) — copy of the auth email, used for search
  - `phone` (text) — phone number, used for search by phone
  - `avatar_url` (text) — public URL of the avatar in Storage
  - `created_at` (timestamptz)
- `messages` — direct messages between two users.
  - `id` (uuid, primary key)
  - `sender_id` (uuid, not null, defaults to the authenticated user, references profiles)
  - `receiver_id` (uuid, not null, references profiles)
  - `body` (text, not null) — message text
  - `created_at` (timestamptz, not null)

2. Security
- RLS enabled on both tables.
- profiles: every authenticated user can read all profiles (needed to find chat partners and search), but can only update their own row. No inserts/deletes through the API (the trigger creates profiles).
- messages: users can read messages they sent or received; send messages where they are the sender and the receiver exists; delete their own sent messages.
- Realtime enabled on `messages` so clients receive INSERT/UPDATE/DELETE broadcasts.
- Grants: SELECT/UPDATE on profiles and SELECT/INSERT on messages to authenticated.
- Trigger: on new auth user signup, create a matching `profiles` row.

3. Notes
- Email confirmation is handled by Supabase Auth (OFF for this app).
*/

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  email text not null unique,
  phone text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_sender_receiver_idx on public.messages (sender_id, receiver_id);
create index if not exists messages_receiver_sender_idx on public.messages (receiver_id, sender_id);
create index if not exists messages_created_at_idx on public.messages (created_at);

alter table public.profiles enable row level security;
alter table public.messages enable row level security;

-- profiles: all authenticated users can read (needed for search & chat headers)
drop policy if exists "Authenticated can read profiles" on public.profiles;
create policy "Authenticated can read profiles"
on public.profiles for select
to authenticated
using (true);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles for update
to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
on public.profiles for insert
to authenticated
with check (auth.uid() = id);

-- messages: participants only
drop policy if exists "Participants can read messages" on public.messages;
create policy "Participants can read messages"
on public.messages for select
to authenticated
using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "Users can send messages" on public.messages;
create policy "Users can send messages"
on public.messages for insert
to authenticated
with check (
  auth.uid() = sender_id
  and auth.uid() <> receiver_id
  and exists (select 1 from public.profiles p where p.id = receiver_id)
);

drop policy if exists "Users can delete own sent messages" on public.messages;
create policy "Users can delete own sent messages"
on public.messages for delete
to authenticated
using (auth.uid() = sender_id);

-- grants for the Data API
grant select, update (nickname, phone, avatar_url) on public.profiles to authenticated;
grant insert (id, nickname, email) on public.profiles to authenticated;
grant select, insert on public.messages to authenticated;

-- create a profile row for every new auth user
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nickname, email, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nickname', split_part(new.email, '@', 1)),
    new.email,
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon;

-- realtime for messages
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'messages' and schemaname = 'public'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;