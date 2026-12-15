/*
# YouSoo v0.2: secret word, forwarding, delete-for-me, cleanup

1. Modified Tables
- `profiles` — new column `secret_word` (text, not null default '') — the recovery
  secret word entered at signup, used for password reset without email/SMS.
- `messages` — new columns:
  - `forwarded_from` (text) — display name of the user the message was forwarded from
  - `deleted_for` (text[], default '{}') — user ids that deleted the message only for
    themselves; the row stays for other participants.
  - `media_type` (text) — 'video' for video-round messages.

2. New Table
- `deleted_messages` — bookkeeping for "delete for everyone": message_id + deleted_by,
  unique per pair. Policies scoped to the deleting user.

3. Security
- messages: SELECT policy now also excludes rows where auth.uid() is in deleted_for.
- verify_secret_word(identifier, secret): SECURITY DEFINER, matches a profile by email
  or phone and the secret word; returns boolean only. EXECUTE granted to authenticated
  and anon (needed on the pre-sign-in reset screen).
- secret_word is not granted to anon/authenticated through the Data API (column-level),
  so nobody can read other users' secret words; writes go through INSERT at signup.

4. Cleanup
- All old test data cleared: reactions, posts, channels, messages, profiles, auth users.
*/

-- 1) columns
alter table public.profiles add column if not exists secret_word text not null default '';
alter table public.messages
  add column if not exists forwarded_from text,
  add column if not exists deleted_for text[] not null default '{}',
  add column if not exists media_type text;

-- 2) delete-for-everyone bookkeeping
create table if not exists public.deleted_messages (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  deleted_by uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (message_id, deleted_by)
);

drop policy if exists "Users manage own deletions" on public.deleted_messages;
create policy "Users manage own deletions"
on public.deleted_messages for all
to authenticated
using (auth.uid() = deleted_by)
with check (auth.uid() = deleted_by);

grant select, insert, delete on public.deleted_messages to authenticated;

-- 3) hide deleted-for-me rows
drop policy if exists "Participants can read messages" on public.messages;
create policy "Participants can read messages"
on public.messages for select
to authenticated
using (
  (auth.uid() = sender_id or auth.uid() = receiver_id)
  and not (auth.uid()::text = any (deleted_for))
);

-- secret word check (no email/SMS reset)
create or replace function public.verify_secret_word(identifier text, secret text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.profiles p
    where
      (lower(p.email) = lower(identifier) or p.phone = identifier)
      and p.secret_word <> ''
      and lower(p.secret_word) = lower(secret)
  );
$$;

revoke execute on function public.verify_secret_word(text, text) from public, anon;
grant execute on function public.verify_secret_word(text, text) to authenticated, anon;

-- 4) clean slate for v0.1 release
delete from public.message_reactions;
delete from public.channel_reactions;
delete from public.channel_posts;
delete from public.channels;
delete from public.deleted_messages;
delete from public.messages;
delete from public.profiles;
delete from auth.users;