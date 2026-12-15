/*
# Fix broken group membership checks in RLS policies (v0.2)

1. Problem
- The v0.2 migration created policies whose membership subqueries compared
  `gm.group_id = gm.group_id` (and `gm.group_id = gm.id`), which is always true.
  That means ANY member of ANY group could read messages, memberships and
  reactions of EVERY group — a real data-isolation hole.

2. What this migration changes (no schema changes)
- `messages` SELECT policy: membership subquery now correctly correlates
  `gm.group_id = messages.group_id AND gm.user_id = auth.uid()`.
- `messages` DELETE policy: same correlated membership check added; sender,
  receiver and group-membership deletion rights preserved.
- `messages` INSERT policy: same correlated membership check for group sends.
- `group_members` SELECT policy: a member sees memberships of their own groups,
  a creator sees memberships of groups they created, plus their own rows.
- `groups` SELECT policy: creator or actual member (correlated) can read.

3. Security
- Policies are dropped and recreated (CREATE POLICY has no IF NOT EXISTS).
- All policies remain scoped `TO authenticated`; no grants change.
- RLS stays enabled on all tables.
*/

DROP POLICY IF EXISTS "Participants can read messages" ON messages;
CREATE POLICY "Participants can read messages"
ON messages FOR SELECT
TO authenticated
USING (
  (
    (auth.uid() = sender_id OR auth.uid() = receiver_id)
    AND NOT ((auth.uid())::text = ANY (deleted_for))
  )
  OR (
    group_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM group_members gm
      WHERE gm.group_id = messages.group_id AND gm.user_id = auth.uid()
    )
    AND NOT ((auth.uid())::text = ANY (deleted_for))
  )
);

DROP POLICY IF EXISTS "Participants can delete messages" ON messages;
CREATE POLICY "Participants can delete messages"
ON messages FOR DELETE
TO authenticated
USING (
  auth.uid() = sender_id
  OR auth.uid() = receiver_id
  OR (
    group_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM group_members gm
      WHERE gm.group_id = messages.group_id AND gm.user_id = auth.uid()
    )
  )
);

DROP POLICY IF EXISTS "Users can send messages" ON messages;
CREATE POLICY "Users can send messages"
ON messages FOR INSERT
TO authenticated
WITH CHECK (
  (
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

DROP POLICY IF EXISTS "Members can read memberships" ON group_members;
CREATE POLICY "Members can read memberships"
ON group_members FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM groups g
    WHERE g.id = group_members.group_id AND g.creator_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM group_members gm2
    WHERE gm2.group_id = group_members.group_id AND gm2.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Members can read own groups" ON groups;
CREATE POLICY "Members can read own groups"
ON groups FOR SELECT
TO authenticated
USING (
  auth.uid() = creator_id
  OR EXISTS (
    SELECT 1 FROM group_members gm
    WHERE gm.group_id = groups.id AND gm.user_id = auth.uid()
  )
);