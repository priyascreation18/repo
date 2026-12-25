insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('artwork-images', 'artwork-images', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('custom-art-references', 'custom-art-references', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "admin manages artwork images" on storage.objects for all to authenticated
  using (bucket_id = 'artwork-images' and public.is_admin())
  with check (bucket_id = 'artwork-images' and public.is_admin());

-- References are private. Each customer writes only inside a folder named after their user ID.
-- There is deliberately no UPDATE policy, so files cannot be overwritten.
create policy "upload own reference" on storage.objects for insert to authenticated
  with check (bucket_id = 'custom-art-references' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read own reference or admin" on storage.objects for select to authenticated
  using (bucket_id = 'custom-art-references'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
-- A customer can clean up a failed upload, but not remove files already attached to a request.
create policy "delete unattached reference or admin" on storage.objects for delete to authenticated
  using (bucket_id = 'custom-art-references' and (public.is_admin() or (
    (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.custom_art_requests r where name = any(r.reference_image_urls)))));
