/*
# Channel subscriptions, channel avatars, group descriptions (Beta 0.3.5)

1. Plain-English explanation
- Channels become private: a channel appears in the chat list only for its
  creator and for people who subscribed to it. A new table stores
  subscriptions; the search screen gets a "Subscribe" button.
- Channels can now have their own avatar photo (like groups already can).
- Groups can now have a text description (like channels already can).

2. New Tables
- `channel_subscribers`
  - `id` (uuid, primary key)
  - `channel_id` (uuid, references channels, cascade delete)
  - `user_id` (uuid, references profiles, cascade delete)
  - `created_at` (timestamptz)
  - unique on (channel_id, user_id)

3. Modified Tables
- `channels`: new column `avatar_url` (text).
- `groups`: new column `description` (text).

4. Security
- RLS enabled on `channel_subscribers`.
- SELECT: users see their own subscriptions plus subscriptions of channels
  they own (needed to count subscribers).
- INSERT: any authenticated user subscribes themselves
  (user_id must equal auth.uid()).
- DELETE: a user unsubscribes themselves; the channel creator can also
  remove a subscriber.
- Grants: SELECT/INSERT/DELETE for authenticated; SELECT for service_role.
*/

CREATE TABLE IF NOT EXISTS public.channel_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES public.channels(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channel_subscribers_unique UNIQUE (channel_id, user_id)
);

ALTER TABLE public.channel_subscribers ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.channel_subscribers TO authenticated;
GRANT SELECT ON public.channel_subscribers TO service_role;

DROP POLICY IF EXISTS "read own or owned subscriptions" ON channel_subscribers;
CREATE POLICY "read own or owned subscriptions"
ON channel_subscribers FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM channels c
    WHERE c.id = channel_subscribers.channel_id AND c.creator_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "subscribe self" ON channel_subscribers;
CREATE POLICY "subscribe self"
ON channel_subscribers FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "unsubscribe self or creator removes" ON channel_subscribers;
CREATE POLICY "unsubscribe self or creator removes"
ON channel_subscribers FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
  OR EXISTS (
    SELECT 1 FROM channels c
    WHERE c.id = channel_subscribers.channel_id AND c.creator_id = auth.uid()
  )
);

ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS description text;