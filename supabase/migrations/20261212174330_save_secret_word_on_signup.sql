/*
# Save secret word at signup

1. Modified objects
- `handle_new_user()` trigger function now also stores the `secret_word`
  from signup metadata into the profile row.
*/

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nickname, email, phone, secret_word)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nickname', split_part(new.email, '@', 1)),
    new.email,
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    coalesce(new.raw_user_meta_data ->> 'secret_word', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;