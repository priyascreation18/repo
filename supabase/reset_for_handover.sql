-- RESET FOR GO-LIVE: keeps the admin accounts and the artworks, removes every other user and all orders/requests/test activity.
-- Run in Supabase > SQL Editor. Run STEP 1 first and read the result. It cannot be undone, so take a backup first if unsure
-- (Dashboard > Database > Backups, or just export the tables you care about).

-- STEP 1 (safe, only reads): who stays and who will be deleted
select role, email, full_name, created_at,
       case when role = 'admin' then 'KEEP' else 'DELETE' end as action
from public.profiles order by role, created_at;

-- STEP 2: delete everything below. Select from here to the end and Run.
begin;

-- 2a. Every non-admin login. This also removes their profile, wishlist, cart, orders, order items,
--     custom requests, request notes, enquiries and notifications (they are all linked to the user and cascade).
delete from auth.users
where id not in (select id from public.profiles where role = 'admin');

-- 2b. Test activity that belongs to the admins themselves (their own test orders, requests, enquiries, cart, notifications)
delete from public.orders;                 -- also removes order_items
delete from public.custom_art_requests;    -- also removes request_notes
delete from public.inquiries;
delete from public.cart_items;
delete from public.wishlists;
delete from public.notifications;

-- 2c. Start order numbers again at #1001
alter table public.orders alter column order_no restart with 1001;

-- 2d. Artworks stay, but their saves/enquiry counter starts from zero
update public.artworks set popularity = 0;

-- 2e. Old email delivery log kept by Supabase (only exists when the email feature is installed)
do $$ begin
  if to_regclass('net._http_response') is not null then delete from net._http_response; end if;
end $$;

commit;

-- STEP 3: check. Expected: only admin rows left, all counts 0.
select (select count(*) from public.profiles) as profiles,
       (select count(*) from public.profiles where role = 'admin') as admins,
       (select count(*) from auth.users) as logins,
       (select count(*) from public.orders) as orders,
       (select count(*) from public.custom_art_requests) as requests,
       (select count(*) from public.artworks) as artworks;

-- OPTIONAL: also remove ALL artworks (test products) so the client starts with an empty shop. Remove the two dashes to use.
-- delete from public.artworks;

-- OPTIONAL: put your own test photos away. SQL cannot delete files from Storage safely, so do it in the dashboard:
-- Storage > artwork-images / custom-art-references > open each bucket > select all > Delete.
-- (Deleting rows from storage.objects with SQL leaves the real files behind, still using your quota.)
