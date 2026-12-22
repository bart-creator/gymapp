-- Fix: on Supabase pgcrypto lives in the "extensions" schema, so gen_random_bytes() was not found from
-- this function's search_path. Random bytes now come from the built-in gen_random_uuid(), no extension needed.
create or replace function public.create_pairing_code(h uuid) returns text
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text := '';
begin
  if not is_member(h) then raise exception 'not a member'; end if;
  delete from pairing_codes where household_id = h or expires_at < now();
  for i in 1..8 loop
    -- Byte 0 of a v4 UUID is fully random.
    c := c || substr(alphabet, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % length(alphabet)), 1);
  end loop;
  insert into pairing_codes (code, household_id, expires_at) values (c, h, now() + interval '10 minutes');
  return c;
end;
$$;
