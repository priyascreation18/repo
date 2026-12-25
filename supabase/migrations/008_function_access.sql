-- The email function reads orders, requests and profiles with Supabase's service_role key.
-- Newer Supabase projects no longer grant that role access to new tables automatically,
-- so give it read-only access to exactly what the function needs.
grant usage on schema public to service_role;
grant select on public.profiles, public.site_settings, public.orders, public.order_items,
  public.custom_art_requests, public.inquiries to service_role;
