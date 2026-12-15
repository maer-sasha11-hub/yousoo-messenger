/*
# Allow chat participants to delete messages

1. Modified tables
- `messages`: replaced the delete policy so that either participant of a conversation
  (sender or receiver) can delete messages — needed for the "Delete chat" feature,
  which must remove the whole conversation.

2. Security
- The old policy only allowed senders to delete their own messages, which would leave
  received messages behind when deleting a chat. The new policy covers both sides.
*/

drop policy if exists "Users can delete own sent messages" on public.messages;
create policy "Participants can delete messages"
on public.messages for delete
to authenticated
using (auth.uid() = sender_id or auth.uid() = receiver_id);