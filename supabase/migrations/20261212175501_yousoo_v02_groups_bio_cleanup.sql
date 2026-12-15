/*
# YouSoo v0.2: groups, bios, phone visibility, clean reset

1. Modified Tables
- `profiles` — new columns:
  - `bio` (text, max 150 chars enforced at app level) — "About me"
  - `show_phone` (boolean, default false) — whether the user shows their phone
    number on their profile card.
- `messages` — new column `group_id` (uuid, references groups, cascade) —
  which group the message belongs to (null for direct chats).

2. New Tables
- `groups` — group chats: id, name, avatar_url, creator_id, created_at.
- `group_members` — membership: id, group_id, user_id, joined_at.
  Unique on (group_id, user_id).
- `group_reactions` — reactions to group messages: id, message_id, user_id, emoji,
  unique (message_id, user_id, emoji).

3. Security
- profiles: SELECT policy remains "all authenticated can read" — BUT phone is hidden
  unless show_phone is true. Enforced with a column-level SELECT grant that EXCLUDES
  phone, plus a security_barrier-free approach: the app reads phone via RPC
  `get_visible_profile(owner_id)` that returns phone only when the owner allows it
  or the requester is the owner.
- groups/group_members: members can read their groups; members see other members;
  creator can insert new memberships and delete members; members can leave
  (delete own membership).
- messages: extended so group members can read/send/delete group messages.
- group_reactions: read for members, write own rows.
- Clean slate: all rows from messages, reactions, channels, posts, groups,
  memberships, profiles, auth.users are deleted for the v0.2 release.

4. Grants
- Column-level grants on profiles (phone excluded from general grant).
- Full grants for new tables per policy scope.
- Realtime publication extended with group tables.
*/

-- 1) columns
alter table public.profiles
  add column if not exists bio text not null default '',
  add column if not exists show_phone boolean not null default false;

alter table public.messages
  add column if not exists group_id uuid;

-- 2) tables
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  avatar_url text,
  creator_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create table if not exists public.group_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

create index if not exists group_members_group_idx on public.group_members (group_id);
create index if not exists group_members_user_idx on public.group_members (user_id);
create index if not exists messages_group_idx on public.messages (group_id);
create index if not exists group_reactions_message_idx on public.group_reactions (message_id);

-- 3) policies

-- groups
drop policy if exists "Members can read own groups" on public.groups;
create policy "Members can read own groups"
on public.groups for select
to authenticated
using (
  auth.uid() = creator_id
  or exists (select 1 from public.group_members gm where gm.group_id = id and gm.user_id = auth.uid())
);

drop policy if exists "Users can create groups" on public.groups;
create policy "Users can create groups"
on public.groups for insert
to authenticated with check (auth.uid() = creator_id);

drop policy if exists "Creators can update own groups" on public.groups;
create policy "Creators can update own groups"
on public.groups for update
to authenticated using (auth.uid() = creator_id) with check (auth.uid() = creator_id);

drop policy if exists "Creators can delete own groups" on public.groups;
create policy "Creators can delete own groups"
on public.groups for delete
to authenticated using (auth.uid() = creator_id);

-- group_members
drop policy if exists "Members can read memberships" on public.group_members;
create policy "Members can read memberships"
on public.group_members for select
to authenticated
using (
  user_id = auth.uid()
  or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = auth.uid())
  or exists (select 1 from public.groups g where g.id = group_id and g.creator_id = auth.uid())
);

drop policy if exists "Creators can add members" on public.group_members;
create policy "Creators can add members"
on public.group_members for insert
to authenticated with check (
  auth.uid() = user_id
  or exists (select 1 from public.groups g where g.id = group_id and g.creator_id = auth.uid())
);

drop policy if exists "Members can leave, creator can remove" on public.group_members;
create policy "Members can leave, creator can remove"
on public.group_members for delete
to authenticated
using (
  auth.uid() = user_id
  or exists (select 1 from public.groups g where g.id = group_id and g.creator_id = auth.uid())
);

-- messages: extend read/insert for groups
drop policy if exists "Participants can read messages" on public.messages;
create policy "Participants can read messages"
on public.messages for select
to authenticated
using (
  (
    (auth.uid() = sender_id or auth.uid() = receiver_id)
    and not (auth.uid()::text = any (deleted_for))
  )
  or (
    group_id is not null
    and exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = auth.uid())
    and not (auth.uid()::text = any (deleted_for))
  )
);

drop policy if exists "Users can send messages" on public.messages;
create policy "Users can send messages"
on public.messages for insert
to authenticated
with check (
  (
    auth.uid() = sender_id
    and auth.uid() <> receiver_id
    and exists (select 1 from public.profiles p where p.id = receiver_id)
  )
  or (
    auth.uid() = sender_id
    and group_id is not null
    and exists (
      select 1 from public.group_members gm
      where gm.group_id = group_id and gm.user_id = auth.uid()
    )
  )
);

drop policy if exists "Participants can delete messages" on public.messages;
create policy "Participants can delete messages"
on public.messages for delete
to authenticated
using (
  auth.uid() = sender_id
  or auth.uid() = receiver_id
  or (group_id is not null and exists (
    select 1 from public.group_members gm
    where gm.group_id = group_id and gm.user_id = auth.uid()
  ))
);

-- group_reactions
drop policy if exists "Members can read group reactions" on public.group_reactions;
create policy "Members can read group reactions"
on public.group_reactions for select
to authenticated
using (auth.uid() = user_id or exists (
  select 1 from public.messages m
  join public.group_members gm on gm.group_id = m.group_id and gm.user_id = auth.uid()
  where m.id = message_id
));

drop policy if exists "Users can add own group reactions" on public.group_reactions;
create policy "Users can add own group reactions"
on public.group_reactions for insert
to authenticated with check (auth.uid() = user_id);

drop policy if exists "Users can remove own group reactions" on public.group_reactions;
create policy "Users can remove own group reactions"
on public.group_reactions for delete
to authenticated using (auth.uid() = user_id);

-- 4) grants + RPC
-- profiles: hide phone by default; visible phone via RPC
grant select (id, nickname, email, avatar_url, last_seen, bio, show_phone, created_at) on public.profiles to authenticated;
grant update (nickname, phone, avatar_url, last_seen, bio, show_phone) on public.profiles to authenticated;
grant insert (id, nickname, email, secret_word) on public.profiles to authenticated;
grant select, insert, delete on public.groups to authenticated;
grant select, insert, delete on public.group_members to authenticated;
grant select, insert, delete on public.group_reactions to authenticated;
grant update (read_at, pinned, body, edited, deleted_for) on public.messages to authenticated;

create or replace function public.get_visible_phone(owner_id uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select case when p.show_phone or p.id = auth.uid() then p.phone else null end
  from public.profiles p
  where p.id = owner_id;
$$;

revoke execute on function public.get_visible_phone(uuid) from public, anon;
grant execute on function public.get_visible_phone(uuid) to authenticated;

-- realtime
do $$
declare
  t text;
begin
  foreach t in array array['groups', 'group_members', 'group_reactions'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and tablename = t and schemaname = 'public'
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- 5) clean slate for v0.2
delete from public.message_reactions;
delete from public.channel_reactions;
delete from public.channel_posts;
delete from public.channels;
delete from public.deleted_messages;
delete from public.group_reactions;
delete from public.group_members;
delete from public.groups;
delete from public.messages;
delete from public.profiles;
delete from auth.users;