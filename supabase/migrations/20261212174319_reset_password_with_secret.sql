/*
# Password reset by secret word (no email/SMS)

1. New Functions
- `public.reset_password_with_secret(identifier text, secret text, new_password text)`
  - SECURITY DEFINER. Verifies the secret word against the profile matched by email or
    phone; on success updates the auth user's password in auth.users in the exact
    GoTrue bcrypt format and returns true; otherwise false.

2. Security
- EXECUTE granted to anon + authenticated (reset screen runs pre-auth).
- gotrue uses format 'bcrypt$<hash>' for encrypted_password.
*/

create extension if not exists pgcrypto with schema extensions;

create or replace function public.reset_password_with_secret(
  identifier text,
  secret text,
  new_password text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  target_user_id uuid;
begin
  if new_password is null or length(new_password) < 6 then
    return false;
  end if;

  select p.id into target_user_id
  from public.profiles p
  where
    (lower(p.email) = lower(identifier) or p.phone = identifier)
    and p.secret_word <> ''
    and lower(p.secret_word) = lower(secret)
  limit 1;

  if target_user_id is null then
    return false;
  end if;

  update auth.users
  set encrypted_password = 'bcrypt$' || crypt(new_password, gen_salt('bf', 10)),
      updated_at = now()
  where id = target_user_id;

  return true;
end;
$$;

revoke execute on function public.reset_password_with_secret(text, text, text) from public, anon;
grant execute on function public.reset_password_with_secret(text, text, text) to authenticated, anon;