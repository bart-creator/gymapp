-- Fix: re-sending a photo or film after a lost answer is an upsert over an existing file, and Supabase Storage needs
-- an UPDATE policy for that (besides SELECT and INSERT). Same rule: only members, only inside their household's folder.
create policy media_update on storage.objects for update
  using (bucket_id = 'exercise-media' and public.is_member(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'exercise-media' and public.is_member(((storage.foldername(name))[1])::uuid));
