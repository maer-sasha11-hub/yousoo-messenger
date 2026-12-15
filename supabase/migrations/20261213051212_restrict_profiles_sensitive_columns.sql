/*
# Lock down sensitive profile columns (phone, secret word) and add login lookup RPC

1. Problem
- Table-wide grants let ANY signed-in user SELECT other users' `phone` and
  `secret_word` columns. The secret word is the password-recovery credential,
  so this allowed full account takeover. The intended v0.2 column restriction
  was never in effect.

2. What this migration changes
- Revokes broad table privileges on `profiles` from `anon` and `authenticated`,
  then re-grants only what the app actually uses:
  * SELECT on safe columns only (no `phone`, no `secret_word`)
  * UPDATE on the columns a user edits on their own profile
    (nickname, avatar_url, phone, email, bio, show_phone, last_seen)
  * INSERT on the columns a new profile row needs (registration trigger also
    inserts as the definer and does not depend on these grants)
- The client no longer needs to read the `phone` column directly:
  * own phone → existing `get_visible_phone` RPC (returns it for the owner)
  * other users' phones → existing `get_visible_phone` RPC (only when the
    owner enabled "show phone")
  * login by phone / password-reset by phone → new `find_login_email` RPC
- New function `find_login_email(phone text) returns text`: SECURITY DEFINER,
  returns the login email for a phone number, or NULL. Needed on the sign-in
  screen, so EXECUTE is granted to `anon` and `authenticated`.

3. Security
- RLS policies on `profiles` are unchanged (still owner-scoped for writes,
  members-only reads); the column grants add defense in depth.
- `secret_word` is no longer readable or writable by any client role at all;
  it is written only by the definer trigger at signup and read only inside
  the definer recovery RPCs.
- Idempotent: REVOKE/GRANT are safe to re-run.
*/

REVOKE ALL PRIVILEGES ON TABLE public.profiles FROM anon, authenticated;

GRANT SELECT (id, nickname, email, avatar_url, last_seen, bio, show_phone, created_at)
ON public.profiles TO authenticated;

GRANT INSERT (id, nickname, email, phone, avatar_url, bio, show_phone, created_at, last_seen)
ON public.profiles TO anon, authenticated;

GRANT UPDATE (nickname, email, phone, avatar_url, bio, show_phone, last_seen)
ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.find_login_email(p_phone text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  select email from public.profiles
  where phone = p_phone
  limit 1;
$function$;

REVOKE EXECUTE ON FUNCTION public.find_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_login_email(text) TO anon, authenticated;