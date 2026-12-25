create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

alter table public.profiles enable row level security;
alter table public.artworks enable row level security;
alter table public.wishlists enable row level security;
alter table public.inquiries enable row level security;
alter table public.custom_art_requests enable row level security;
alter table public.request_notes enable row level security;
alter table public.site_settings enable row level security;

-- Table privileges (RLS below then limits the rows).
revoke all on public.profiles, public.artworks, public.wishlists, public.inquiries,
  public.custom_art_requests, public.request_notes, public.site_settings, public.artwork_listing
  from anon, authenticated;
grant select on public.artworks, public.artwork_listing, public.site_settings to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;  -- role is not updatable via the API
grant insert, update, delete on public.artworks to authenticated;
grant select, insert, delete on public.wishlists to authenticated;
grant select, insert on public.inquiries to authenticated;
grant select, insert, update on public.custom_art_requests to authenticated;
grant select, insert, update on public.request_notes to authenticated;
grant update on public.site_settings to authenticated;

create policy "read own profile or admin" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "update own name" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "public reads published art" on public.artworks for select
  using (is_published or public.is_admin());
create policy "admin adds art" on public.artworks for insert to authenticated with check (public.is_admin());
create policy "admin edits art" on public.artworks for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin deletes art" on public.artworks for delete to authenticated using (public.is_admin());

create policy "own wishlist read" on public.wishlists for select to authenticated using (user_id = auth.uid());
create policy "own wishlist add" on public.wishlists for insert to authenticated
  with check (user_id = auth.uid()
    and exists (select 1 from public.artworks a where a.id = artwork_id and a.is_published));
create policy "own wishlist remove" on public.wishlists for delete to authenticated using (user_id = auth.uid());

create policy "own inquiries or admin" on public.inquiries for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "create own inquiry" on public.inquiries for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.artworks a
    where a.id = artwork_id and a.is_published and a.availability_status <> 'Sold'));

create policy "own requests or admin" on public.custom_art_requests for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy "create own request" on public.custom_art_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'Submitted'
    and not exists (select 1 from unnest(reference_image_urls) p
                    where split_part(p, '/', 1) <> auth.uid()::text));
create policy "admin updates requests" on public.custom_art_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "admin notes" on public.request_notes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "settings are public" on public.site_settings for select using (true);
create policy "admin edits settings" on public.site_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

alter publication supabase_realtime add table
  public.artworks, public.site_settings, public.custom_art_requests, public.inquiries;
