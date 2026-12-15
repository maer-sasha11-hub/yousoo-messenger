/*
# Add show_status preference and channel post edit flag

1. New columns
- `profiles.show_status` (boolean, default true): when off, the app stops
  sending presence heartbeats so others always see "last seen recently".
- `channel_posts.edited` (boolean, default false): marks an edited channel post.

2. Security
- Column grants updated: authenticated can SELECT show_status and UPDATE
  (show_status) on own profile; authenticated can UPDATE (body, edited) on
  channel posts (RLS still restricts rows to the channel creator).
- Idempotent: ADD COLUMN IF NOT EXISTS, grants safe to re-run.
*/

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS show_status boolean NOT NULL DEFAULT true;

ALTER TABLE public.channel_posts ADD COLUMN IF NOT EXISTS edited boolean NOT NULL DEFAULT false;

GRANT SELECT (id, nickname, email, avatar_url, last_seen, bio, show_phone, created_at, show_status)
ON public.profiles TO authenticated;

GRANT UPDATE (nickname, email, phone, avatar_url, bio, show_phone, last_seen, show_status)
ON public.profiles TO authenticated;

GRANT UPDATE (body, edited) ON public.channel_posts TO authenticated;
