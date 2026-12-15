/*
# Allow self-messages (Favorites chat)

1. Plain-English explanation
- The "Favorites" chat is a chat with yourself: a message is both sent and
  received by the same user (sender_id = receiver_id = auth.uid()).
- The previous INSERT policy on `messages` explicitly required
  `auth.uid() <> receiver_id`, which made every note saved to Favorites fail
  with a row-level-security error.
- This migration replaces the INSERT policy so self-messages are allowed,
  while keeping all other rules unchanged.

2. Modified tables
- `messages`: replaced the INSERT policy "Users can send messages".

3. Security changes
- New policy allows exactly three cases:
  (a) a user sends a message to themselves (Favorites / notes),
  (b) a user sends a direct message to an existing profile,
  (c) a group member sends a message into that group.
- No grants, columns, or other policies are changed.
*/

DROP POLICY IF EXISTS "Users can send messages" ON messages;

CREATE POLICY "Users can send messages"
ON messages FOR INSERT
TO authenticated
WITH CHECK (
  (auth.uid() = sender_id AND auth.uid() = receiver_id)
  OR (
    auth.uid() = sender_id
    AND auth.uid() <> receiver_id
    AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = messages.receiver_id)
  )
  OR (
    auth.uid() = sender_id
    AND group_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM group_members gm
      WHERE gm.group_id = messages.group_id AND gm.user_id = auth.uid()
    )
  )
);