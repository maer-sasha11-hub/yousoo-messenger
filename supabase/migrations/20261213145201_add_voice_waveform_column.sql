/*
# Add waveform column for voice messages (Beta 0.3.1)

1. New column
- `messages.waveform` (jsonb, nullable): array of 25-30 normalized loudness
  values (0.1..1.0) sampled from the microphone while recording a voice
  message. Rendered as the playback waveform in the voice player.

2. Security
- RLS on `messages` is unchanged. Table-level grants for `authenticated`
  already cover all columns for SELECT/INSERT/UPDATE, so no new grant is
  needed for the new column.
- Idempotent.
*/

ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS waveform jsonb;