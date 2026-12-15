/*
# File and video attachments (YouSoo Beta 0.3.4)

1. Plain-English explanation
- Users can now attach not only photos and voice messages, but also ordinary
  files (PDF, ZIP, DOC, TXT, APK, etc.) and regular video files (MP4, MOV,
  WEBM) through the paperclip button.
- Regular (non-circular) videos are stored in a separate column so they are
  not confused with 15-second round video notes.

2. Modified tables
- `messages` — new columns:
  - `file_name` (text) — original file name shown in the chat.
  - `file_size` (numeric) — file size in bytes, shown as a download label.
- `attachment_type` now also accepts 'file' for documents and 'video' for
  regular video files (no DB constraint existed; this is app-level usage).

3. Security changes
- None: RLS policies are unchanged. The new columns inherit existing
  table-level grants; the full-row SELECT/INSERT grants already cover them.
- Re-grant column-level UPDATE safety net is not needed since the table uses
  table-level grants.

4. Notes
- All statements are idempotent and safe to re-run.
*/

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS file_size numeric(20, 0);