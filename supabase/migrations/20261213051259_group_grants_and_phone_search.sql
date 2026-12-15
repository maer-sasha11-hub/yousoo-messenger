/*
# Tighten group table grants to authenticated-only; add phone search RPC

1. Grants (security)
- `groups`, `group_members`, `group_reactions` had full table grants to `anon`.
  This app requires sign-in, so anon needs nothing: REVOKE ALL from anon.
  `authenticated` keeps the CRUD grant (RLS policies restrict which rows).
- New function `find_profile_by_phone(p_phone text) returns table (id uuid, nickname text)`:
  lets the "find people" screen resolve a phone number to a profile without
  exposing everyone's phone column. SECURITY DEFINER, EXECUTE granted to
  authenticated (search happens after sign-in).

2. Notes
- No schema or RLS policy changes; grants and one new function only.
- Idempotent.
*/

REVOKE ALL PRIVILEGES ON TABLE public.groups FROM anon;
REVOKE ALL PRIVILEGES ON TABLE public.group_members FROM anon;
REVOKE ALL PRIVILEGES ON TABLE public.group_reactions FROM anon;

CREATE OR REPLACE FUNCTION public.find_profile_by_phone(p_phone text)
RETURNS TABLE (id uuid, nickname text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  select id, nickname from public.profiles
  where phone = p_phone
  limit 1;
$function$;

REVOKE EXECUTE ON FUNCTION public.find_profile_by_phone(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_profile_by_phone(text) TO authenticated;