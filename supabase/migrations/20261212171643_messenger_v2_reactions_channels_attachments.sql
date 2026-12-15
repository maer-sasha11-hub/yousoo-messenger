/*
# Messenger v2: reactions, read receipts, channels, attachments, presence

1. Modified Tables
- `messages` — new columns:
  - `attachment_url` (text) — Storage URL for image/voice attachments
  - `attachment_type` (text) — 'image' or 'audio'
  - `duration_seconds` (numeric) — voice message length
  - `edited` (boolean) — message was edited
  - `reply_to_id` (uuid) — the message being replied to
  - `pinned` (boolean) — pinned to the top of the chat
  - `read_at` (timestamptz) — when the receiver read the message (read receipts)
- `profiles` — new column `last_seen` (timestamptz) for online status.

2. New Tables
- `message_reactions` — one reaction per (message, user, emoji):
  id, message_id, user_id, emoji, created_at. Unique on (message_id, user_id, emoji).
- `channels` — broadcast channels: id, name, description, creator_id, created_at.
- `channel_posts` — posts in a channel: id, channel_id, author_id, body, attachment_url, attachment_type, created_at.
- `channel_reactions` — reactions to posts: id, post_id, user_id, emoji. Unique per (post, user, emoji).

3. Security
- messages: new UPDATE policy — chat participants can update (read receipts, pinning, editing).
- message_reactions / channel_reactions: all authenticated can read; users manage only their own rows.
- channels: all authenticated can read (needed for search); only the creator inserts/updates/deletes.
- channel_posts: all authenticated can read; only the channel creator inserts; creator or author can delete.
- Grants updated for all touched tables/columns, including profiles.last_seen.
- Realtime publication extended with message_reactions, channel_posts, channel_reactions.
- Storage: new public bucket `attachments` (images, voice notes) scoped to the owner's folder.
*/

alter table public.messages
  add column if not exists attachment_url text,
  add column if not exists attachment_type text,
  add column if not exists duration_seconds numeric(6,1),
  add column if not exists edited boolean not null default false,
  add column if not exists reply_to_id uuid references public.messages(id) on delete set null,
  add column if not exists pinned boolean not null default false,
  add column if not exists read_at timestamptz;

alter table public.profiles add column if not exists last_seen timestamptz;

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  creator_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.channel_posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text,
  attachment_url text,
  attachment_type text,
  created_at timestamptz not null default now()
);

create table if not exists public.channel_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.channel_posts(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (post_id, user_id, emoji)
);

create index if not exists message_reactions_message_idx on public.message_reactions (message_id);
create index if not exists channel_posts_channel_idx on public.channel_posts (channel_id, created_at);
create index if not exists channel_reactions_post_idx on public.channel_reactions (post_id);

-- messages: participants can update (read receipts, pin, edit)
drop policy if exists "Participants can update messages" on public.messages;
create policy "Participants can update messages"
on public.messages for update
to authenticated
using (auth.uid() = sender_id or auth.uid() = receiver_id)
with check (auth.uid() = sender_id or auth.uid() = receiver_id);

-- message_reactions
drop policy if exists "Authenticated can read message reactions" on public.message_reactions;
create policy "Authenticated can read message reactions"
on public.message_reactions for select
to authenticated using (true);

drop policy if exists "Users can add own message reactions" on public.message_reactions;
create policy "Users can add own message reactions"
on public.message_reactions for insert
to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users can remove own message reactions" on public.message_reactions;
create policy "Users can remove own message reactions"
on public.message_reactions for delete
to authenticated using (auth.uid() = user_id);

-- channels
drop policy if exists "Authenticated can read channels" on public.channels;
create policy "Authenticated can read channels"
on public.channels for select
to authenticated using (true);

drop policy if exists "Users can create channels" on public.channels;
create policy "Users can create channels"
on public.channels for insert
to authenticated with check (auth.uid() = creator_id);

drop policy if exists "Creators can update own channels" on public.channels;
create policy "Creators can update own channels"
on public.channels for update
to authenticated using (auth.uid() = creator_id) with check (auth.uid() = creator_id);

drop policy if exists "Creators can delete own channels" on public.channels;
create policy "Creators can delete own channels"
on public.channels for delete
to authenticated using (auth.uid() = creator_id);

-- channel_posts
drop policy if exists "Authenticated can read channel posts" on public.channel_posts;
create policy "Authenticated can read channel posts"
on public.channel_posts for select
to authenticated using (true);

drop policy if exists "Channel creator can publish posts" on public.channel_posts;
create policy "Channel creator can publish posts"
on public.channel_posts for insert
to authenticated with check (
  auth.uid() = author_id
  and exists (select 1 from public.channels c where c.id = channel_id and c.creator_id = auth.uid())
);

drop policy if exists "Post author or channel creator can delete posts" on public.channel_posts;
create policy "Post author or channel creator can delete posts"
on public.channel_posts for delete
to authenticated using (
  auth.uid() = author_id
  or exists (select 1 from public.channels c where c.id = channel_id and c.creator_id = auth.uid())
);

-- channel_reactions
drop policy if exists "Authenticated can read channel reactions" on public.channel_reactions;
create policy "Authenticated can read channel reactions"
on public.channel_reactions for select
to authenticated using (true);

drop policy if exists "Users can add own channel reactions" on public.channel_reactions;
create policy "Users can add own channel reactions"
on public.channel_reactions for insert
to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users can remove own channel reactions" on public.channel_reactions;
create policy "Users can remove own channel reactions"
on public.channel_reactions for delete
to authenticated using (auth.uid() = user_id);

-- grants
grant update (read_at, pinned, body, edited) on public.messages to authenticated;
grant update (nickname, phone, avatar_url, last_seen) on public.profiles to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;
grant select, insert, update, delete on public.channels to authenticated;
grant select, insert, delete on public.channel_posts to authenticated;
grant select, insert, delete on public.channel_reactions to authenticated;

-- realtime
do $$
declare
  t text;
begin
  foreach t in array array['message_reactions', 'channel_posts', 'channel_reactions'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and tablename = t and schemaname = 'public'
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- attachments bucket
insert into storage.buckets (id, name, public) values ('attachments', 'attachments', true)
on conflict (id) do nothing;

drop policy if exists "Public read attachments" on storage.objects;
create policy "Public read attachments"
on storage.objects for select
to anon, authenticated
using (bucket_id = 'attachments');

drop policy if exists "Users can upload own attachments" on storage.objects;
create policy "Users can upload own attachments"
on storage.objects for insert
to authenticated
with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can update own attachments" on storage.objects;
create policy "Users can update own attachments"
on storage.objects for update
to authenticated
using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users can delete own attachments" on storage.objects;
create policy "Users can delete own attachments"
on storage.objects for delete
to authenticated
using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);