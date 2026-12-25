-- 1. Register normally on the website with the owner's email.
-- 2. Replace the address below and run this in Supabase Dashboard > SQL Editor.
update public.profiles set role = 'admin' where email = 'owner@example.com';
-- The result must say 1 row updated. To remove admin access, set role = 'customer'.
