-- ONE-FILE SETUP: paste this whole file into Supabase > SQL Editor and click Run, once, on a NEW empty project.
-- It is migrations 001 to 010 joined together in order. (Do not run it again on a project that already has the tables.)


-- ============================================================
-- 001_schema.sql
-- ============================================================
-- Raisin Art schema
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  email text not null default '',
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create table public.artworks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '',
  image_urls text[] not null default '{}',
  category text not null default 'Wall art',
  price numeric(10,2) not null check (price >= 0),
  original_price numeric(10,2) check (original_price is null or original_price >= 0),
  availability_status text not null default 'Available'
    check (availability_status in ('Available','Sold','Reserved','Limited Stock','Custom Order Available')),
  stock_quantity int check (stock_quantity is null or stock_quantity >= 0),
  is_limited_offer boolean not null default false,
  offer_expiry timestamptz,
  is_featured boolean not null default false,
  is_published boolean not null default false,
  dimensions text not null default '',
  materials text not null default '',
  customization_available boolean not null default true,
  estimated_delivery text not null default '',
  popularity int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.artworks (created_at desc);
create index on public.artworks (category);
create index on public.artworks (availability_status);
create index on public.artworks (price);
create index on public.artworks (popularity desc);

create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  artwork_id uuid not null references public.artworks on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, artwork_id)
);
create index on public.wishlists (artwork_id);

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  artwork_id uuid references public.artworks on delete set null,
  artwork_title text not null default '',
  contact_method text not null check (contact_method in ('whatsapp','phone','email')),
  customization_details jsonb not null default '{}',
  message text not null default '' check (char_length(message) <= 4000),
  created_at timestamptz not null default now()
);
create index on public.inquiries (user_id, created_at desc);
create index on public.inquiries (artwork_id);

create table public.custom_art_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  customer_email text not null check (char_length(customer_email) <= 200),
  title text not null check (char_length(title) between 1 and 160),
  description text not null check (char_length(description) between 1 and 4000),
  reference_image_urls text[] not null default '{}' check (cardinality(reference_image_urls) <= 5),
  preferred_size text not null default '',
  preferred_colors text not null default '',
  budget_range text not null default '',
  required_date date,
  additional_instructions text not null default '',
  status text not null default 'Submitted'
    check (status in ('Submitted','Under Review','Accepted','In Progress','Completed','Rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.custom_art_requests (user_id, created_at desc);
create index on public.custom_art_requests (status);

-- Internal notes live in their own admin-only table. If they were a column on
-- custom_art_requests, a customer could read them through the API.
create table public.request_notes (
  request_id uuid primary key references public.custom_art_requests on delete cascade,
  admin_notes text not null default '',
  updated_at timestamptz not null default now()
);

create table public.site_settings (
  id int primary key default 1 check (id = 1),
  business_name text not null default 'Raisin Art',
  artist_name text not null default '',
  whatsapp_number text not null default '',
  phone_number text not null default '',
  email text not null default '',
  about_text text not null default '',
  social_links jsonb not null default '{}',
  banner_title text not null default 'Handcrafted Art, Made With Love.',
  banner_subtitle text not null default 'One-of-a-kind pieces, poured and finished by hand.',
  updated_at timestamptz not null default now()
);
insert into public.site_settings (id) values (1);

-- Listing view: an expired offer falls back to the original price.
create view public.artwork_listing with (security_invoker = true) as
select a.*,
  (a.is_limited_offer and (a.offer_expiry is null or a.offer_expiry > now())) as offer_active,
  case when a.is_limited_offer and a.offer_expiry <= now() and a.original_price is not null
       then a.original_price else a.price end as current_price
from public.artworks a;

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger touch before update of title, description, image_urls, category, price, original_price,
  availability_status, stock_quantity, is_limited_offer, offer_expiry, is_featured, is_published,
  dimensions, materials, customization_available, estimated_delivery
  on public.artworks for each row execute function public.touch_updated_at();
create trigger touch before update on public.custom_art_requests for each row execute function public.touch_updated_at();
create trigger touch before update on public.request_notes for each row execute function public.touch_updated_at();
create trigger touch before update on public.site_settings for each row execute function public.touch_updated_at();

-- Every new auth user gets a customer profile. Sign-up metadata can never set the role.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email,''), left(coalesce(new.raw_user_meta_data->>'full_name',''),120));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Popularity = saves + enquiries.
create function public.bump_popularity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.artworks set popularity = greatest(popularity - 1, 0) where id = old.artwork_id;
    return old;
  end if;
  update public.artworks set popularity = popularity + 1 where id = new.artwork_id;
  return new;
end $$;
create trigger popularity_wish after insert or delete on public.wishlists
  for each row execute function public.bump_popularity();
create trigger popularity_inquiry after insert on public.inquiries
  for each row execute function public.bump_popularity();

-- The artwork title is copied by the database, so it survives deletion and cannot be faked.
create function public.stamp_inquiry() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select title into new.artwork_title from public.artworks where id = new.artwork_id;
  new.created_at = now();
  return new;
end $$;
create trigger stamp before insert on public.inquiries for each row execute function public.stamp_inquiry();

-- ============================================================
-- 002_rls.sql
-- ============================================================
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

-- ============================================================
-- 003_storage.sql
-- ============================================================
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

-- ============================================================
-- 004_notifications.sql
-- ============================================================
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  message text not null,
  kind text not null default 'account' check (kind in ('account','admin-requests','admin-inquiries')),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;
create policy "own notifications read" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "own notifications update" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own notifications delete" on public.notifications for delete to authenticated using (user_id = auth.uid());
-- No insert policy: only the triggers below can create notifications.

create function public.notify_admins(msg text, k text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, message, kind)
  select id, msg, k from public.profiles where role = 'admin';
$$;
revoke all on function public.notify_admins(text, text) from public, anon, authenticated;

create function public.on_request_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_admins('New custom request "' || left(new.title, 80) || '" from ' || left(new.customer_name, 60), 'admin-requests');
  insert into public.notifications (user_id, message) values (new.user_id, 'We received your request "' || left(new.title, 80) || '".');
  return new;
end $$;
create trigger notify_request_created after insert on public.custom_art_requests
  for each row execute function public.on_request_created();

create function public.on_request_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, message)
  values (new.user_id, 'Your request "' || left(new.title, 80) || '" is now ' || new.status || '.');
  return new;
end $$;
create trigger notify_request_status after update of status on public.custom_art_requests
  for each row when (old.status is distinct from new.status) execute function public.on_request_status();

create function public.on_inquiry_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_admins('New enquiry about "' || left(new.artwork_title, 80) || '" by ' || new.contact_method, 'admin-inquiries');
  return new;
end $$;
-- "z" so it fires after stamp_inquiry has filled in the artwork title
create trigger z_notify_inquiry after insert on public.inquiries
  for each row execute function public.on_inquiry_created();

alter publication supabase_realtime add table public.notifications;

-- ============================================================
-- 005_email.sql
-- ============================================================
-- Sends an email for every new notification, through the "send-notification" function.
create extension if not exists pg_net;

-- Private settings. RLS is on with no policies, so the website can never read them.
create table public.email_config (
  id int primary key default 1 check (id = 1),
  function_url text,
  secret text
);
alter table public.email_config enable row level security;
revoke all on public.email_config from anon, authenticated;

create function public.send_notification_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select * into c from public.email_config where id = 1;
  if c.function_url is null or c.secret is null then return new; end if;  -- not set up yet
  perform net.http_post(
    url := c.function_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', c.secret),
    body := jsonb_build_object('record', to_jsonb(new)));
  return new;
exception when others then
  return new;  -- an email problem must never block the notification itself
end $$;

create trigger email_on_notification after insert on public.notifications
  for each row execute function public.send_notification_email();

-- ============================================================
-- 006_orders.sql
-- ============================================================
-- Cart, order requests (no online payment), automatic stock handling.

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  artwork_id uuid not null references public.artworks on delete cascade,
  quantity int not null default 1 check (quantity between 1 and 50),
  customization jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (user_id, artwork_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity (start with 1001) unique,
  user_id uuid not null references public.profiles on delete cascade,
  customer_name text not null check (char_length(customer_name) between 1 and 120),
  phone text not null check (char_length(phone) between 10 and 20),
  email text not null check (char_length(email) <= 200),
  address text not null check (char_length(address) between 10 and 600),
  notes text not null default '' check (char_length(notes) <= 1000),
  status text not null default 'Placed' check (status in ('Placed','Confirmed','Shipped','Delivered','Cancelled')),
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.orders (user_id, created_at desc);
create index on public.orders (status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  artwork_id uuid references public.artworks on delete set null,
  title text not null,
  unit_price numeric(10,2) not null,
  quantity int not null check (quantity > 0),
  customization jsonb not null default '{}'
);
create index on public.order_items (order_id);

create trigger touch before update on public.orders for each row execute function public.touch_updated_at();

-- Notifications can now point at an order, and there are two new kinds.
alter table public.notifications add column ref_id uuid;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('account','admin-requests','admin-inquiries','admin-orders','order'));

drop function public.notify_admins(text, text);
create function public.notify_admins(msg text, k text, ref uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, message, kind, ref_id)
  select id, msg, k, ref from public.profiles where role = 'admin';
$$;
revoke all on function public.notify_admins(text, text, uuid) from public, anon, authenticated;

-- Row Level Security
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
revoke all on public.cart_items, public.orders, public.order_items from anon, authenticated;
grant select, insert, update, delete on public.cart_items to authenticated;
grant select on public.orders, public.order_items to authenticated;
grant update (status) on public.orders to authenticated;  -- admins only, by policy

create policy "own cart" on public.cart_items for select to authenticated using (user_id = auth.uid());
create policy "add to own cart" on public.cart_items for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.artworks a where a.id = artwork_id and a.is_published));
create policy "change own cart" on public.cart_items for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "empty own cart" on public.cart_items for delete to authenticated using (user_id = auth.uid());

create policy "own orders or admin" on public.orders for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "admin updates orders" on public.orders for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "own order items or admin" on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.user_id = auth.uid() or public.is_admin())));
-- No insert policies: orders are created only by place_order() below, which sets prices and stock itself.

-- Place an order from the signed-in customer's cart. Prices and stock are decided here, never by the browser.
create function public.place_order(p_name text, p_phone text, p_email text, p_address text, p_notes text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r record; oid uuid; ono bigint; price numeric; grand numeric := 0; n int := 0; left_over int;
begin
  if uid is null then raise exception 'Log in to place an order.'; end if;
  p_name := btrim(coalesce(p_name, '')); p_phone := btrim(coalesce(p_phone, ''));
  p_email := btrim(coalesce(p_email, '')); p_address := btrim(coalesce(p_address, '')); p_notes := btrim(coalesce(p_notes, ''));
  if p_name = '' then raise exception 'Enter your name.'; end if;
  if char_length(regexp_replace(p_phone, '\D', '', 'g')) not between 10 and 15 then raise exception 'Enter a valid mobile number.'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.'; end if;
  if char_length(p_address) < 10 then raise exception 'Enter your full delivery address.'; end if;

  insert into public.orders (user_id, customer_name, phone, email, address, notes)
  values (uid, left(p_name, 120), p_phone, left(p_email, 200), left(p_address, 600), left(p_notes, 1000))
  returning id, order_no into oid, ono;

  for r in
    select c.quantity, c.customization, a.id as aid, a.title, a.price, a.original_price, a.is_limited_offer, a.offer_expiry,
           a.availability_status as st, a.stock_quantity as stock, a.is_published
    from public.cart_items c join public.artworks a on a.id = c.artwork_id
    where c.user_id = uid order by a.id for update of a
  loop
    if not r.is_published or r.st in ('Sold', 'Reserved') or r.stock = 0 then
      raise exception '"%" is not available right now. Remove it from your cart to continue.', r.title;
    elsif r.stock is null and r.quantity > 1 then
      raise exception '"%" is one of a kind, so only 1 can be ordered.', r.title;
    elsif r.stock is not null and r.quantity > r.stock then
      raise exception 'Only % of "%" left. Lower the quantity to continue.', r.stock, r.title;
    end if;

    price := case when r.is_limited_offer and r.offer_expiry <= now() and r.original_price is not null then r.original_price else r.price end;
    insert into public.order_items (order_id, artwork_id, title, unit_price, quantity, customization)
    values (oid, r.aid, r.title, price, r.quantity, r.customization);
    grand := grand + price * r.quantity;
    n := n + 1;

    if r.stock is null then   -- one-of-a-kind piece: hold it for this order
      update public.artworks set availability_status = 'Reserved' where id = r.aid;
    else
      left_over := r.stock - r.quantity;
      update public.artworks set stock_quantity = left_over,
        availability_status = case when left_over = 0 then 'Sold' else availability_status end where id = r.aid;
    end if;
  end loop;

  if n = 0 then raise exception 'Your cart is empty.'; end if;
  update public.orders set total = grand where id = oid;
  delete from public.cart_items where user_id = uid;

  perform public.notify_admins('New order #' || ono || ' from ' || left(p_name, 60) || ' (' || n || ' item' || case when n > 1 then 's' else '' end || ')', 'admin-orders', oid);
  insert into public.notifications (user_id, message, kind, ref_id)
  values (uid, 'Order #' || ono || ' is placed. The artist will contact you to confirm it.', 'order', oid);
  return jsonb_build_object('id', oid, 'order_no', ono);
end $$;

create function public.cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'Cancelled' where id = p_order and user_id = auth.uid() and status = 'Placed';
  if not found then
    raise exception 'Only orders waiting for confirmation can be cancelled here. Please contact the artist.';
  end if;
end $$;

revoke execute on function public.place_order(text, text, text, text, text), public.cancel_order(uuid) from public, anon;
grant execute on function public.place_order(text, text, text, text, text), public.cancel_order(uuid) to authenticated;

-- A cancelled order cannot be reopened (its stock has already been returned).
create function public.guard_order_status() returns trigger language plpgsql as $$
begin
  if old.status = 'Cancelled' and new.status <> 'Cancelled' then raise exception 'A cancelled order cannot be reopened.'; end if;
  return new;
end $$;
create trigger guard_status before update of status on public.orders for each row execute function public.guard_order_status();

create function public.on_order_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'Cancelled' then   -- put the pieces back on sale
    update public.artworks a set
      stock_quantity = case when a.stock_quantity is null then null else a.stock_quantity + i.quantity end,
      availability_status = case
        when a.stock_quantity is null and a.availability_status = 'Reserved' then 'Available'
        when a.stock_quantity is not null and a.availability_status = 'Sold' then 'Available'
        else a.availability_status end
    from public.order_items i where i.order_id = new.id and i.artwork_id = a.id;
  end if;
  if auth.uid() = new.user_id then
    perform public.notify_admins('Order #' || new.order_no || ' was ' || lower(new.status) || ' by the customer.', 'admin-orders', new.id);
  else
    insert into public.notifications (user_id, message, kind, ref_id)
    values (new.user_id, 'Your order #' || new.order_no || ' is now ' || new.status || '.', 'order', new.id);
  end if;
  return new;
end $$;
create trigger notify_order_status after update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public.on_order_status();

alter publication supabase_realtime add table public.orders, public.cart_items;

-- ============================================================
-- 007_email_details.sql
-- ============================================================
-- 1. The website address, so emails can link back to the site (set it in Admin > Settings).
alter table public.site_settings add column site_url text not null default '' check (char_length(site_url) <= 200);

-- 2. Custom requests now collect a mobile number, like orders do.
alter table public.custom_art_requests add column customer_phone text not null default ''
  check (customer_phone = '' or char_length(regexp_replace(customer_phone, '\D', '', 'g')) between 10 and 15);

-- 3. Notifications point at the request or enquiry they are about, so emails can include its details.
create or replace function public.on_request_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_admins('New custom request "' || left(new.title, 80) || '" from ' || left(new.customer_name, 60), 'admin-requests', new.id);
  insert into public.notifications (user_id, message, ref_id) values (new.user_id, 'We received your request "' || left(new.title, 80) || '".', new.id);
  return new;
end $$;

create or replace function public.on_request_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, message, ref_id)
  values (new.user_id, 'Your request "' || left(new.title, 80) || '" is now ' || new.status || '.', new.id);
  return new;
end $$;

create or replace function public.on_inquiry_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_admins('New enquiry about "' || left(new.artwork_title, 80) || '" by ' || new.contact_method, 'admin-inquiries', new.id);
  return new;
end $$;

-- ============================================================
-- 008_function_access.sql
-- ============================================================
-- The email function reads orders, requests and profiles with Supabase's service_role key.
-- Newer Supabase projects no longer grant that role access to new tables automatically,
-- so give it read-only access to exactly what the function needs.
grant usage on schema public to service_role;
grant select on public.profiles, public.site_settings, public.orders, public.order_items,
  public.custom_art_requests, public.inquiries to service_role;

-- ============================================================
-- 009_verified_email.sql
-- ============================================================
-- Verified email: orders and custom requests always use the signed-in account's CONFIRMED email.
-- What the browser sends as "email" is ignored, so nobody can order with an address they do not own.
-- (Needs Authentication > Sign In / Providers > Email > "Confirm email" switched ON in Supabase.)

create or replace function public.place_order(p_name text, p_phone text, p_email text, p_address text, p_notes text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  acct_email text; acct_confirmed timestamptz;
  r record; oid uuid; ono bigint; price numeric; grand numeric := 0; n int := 0; left_over int;
begin
  if uid is null then raise exception 'Log in to place an order.'; end if;
  select u.email, u.email_confirmed_at into acct_email, acct_confirmed from auth.users u where u.id = uid;
  if acct_confirmed is null then
    raise exception 'Confirm your email address first. Open the confirmation email we sent when you registered, then try again.';
  end if;
  p_email := acct_email;   -- always the verified account email; whatever the browser sent is ignored
  p_name := btrim(coalesce(p_name, '')); p_phone := btrim(coalesce(p_phone, ''));
  p_address := btrim(coalesce(p_address, '')); p_notes := btrim(coalesce(p_notes, ''));
  if p_name = '' then raise exception 'Enter your name.'; end if;
  if char_length(regexp_replace(p_phone, '\D', '', 'g')) not between 10 and 15 then raise exception 'Enter a valid mobile number.'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Enter a valid email address.'; end if;
  if char_length(p_address) < 10 then raise exception 'Enter your full delivery address.'; end if;

  insert into public.orders (user_id, customer_name, phone, email, address, notes)
  values (uid, left(p_name, 120), p_phone, left(p_email, 200), left(p_address, 600), left(p_notes, 1000))
  returning id, order_no into oid, ono;

  for r in
    select c.quantity, c.customization, a.id as aid, a.title, a.price, a.original_price, a.is_limited_offer, a.offer_expiry,
           a.availability_status as st, a.stock_quantity as stock, a.is_published
    from public.cart_items c join public.artworks a on a.id = c.artwork_id
    where c.user_id = uid order by a.id for update of a
  loop
    if not r.is_published or r.st in ('Sold', 'Reserved') or r.stock = 0 then
      raise exception '"%" is not available right now. Remove it from your cart to continue.', r.title;
    elsif r.stock is null and r.quantity > 1 then
      raise exception '"%" is one of a kind, so only 1 can be ordered.', r.title;
    elsif r.stock is not null and r.quantity > r.stock then
      raise exception 'Only % of "%" left. Lower the quantity to continue.', r.stock, r.title;
    end if;

    price := case when r.is_limited_offer and r.offer_expiry <= now() and r.original_price is not null then r.original_price else r.price end;
    insert into public.order_items (order_id, artwork_id, title, unit_price, quantity, customization)
    values (oid, r.aid, r.title, price, r.quantity, r.customization);
    grand := grand + price * r.quantity;
    n := n + 1;

    if r.stock is null then   -- one-of-a-kind piece: hold it for this order
      update public.artworks set availability_status = 'Reserved' where id = r.aid;
    else
      left_over := r.stock - r.quantity;
      update public.artworks set stock_quantity = left_over,
        availability_status = case when left_over = 0 then 'Sold' else availability_status end where id = r.aid;
    end if;
  end loop;

  if n = 0 then raise exception 'Your cart is empty.'; end if;
  update public.orders set total = grand where id = oid;
  delete from public.cart_items where user_id = uid;

  perform public.notify_admins('New order #' || ono || ' from ' || left(p_name, 60) || ' (' || n || ' item' || case when n > 1 then 's' else '' end || ')', 'admin-orders', oid);
  insert into public.notifications (user_id, message, kind, ref_id)
  values (uid, 'Order #' || ono || ' is placed. The artist will contact you to confirm it.', 'order', oid);
  return jsonb_build_object('id', oid, 'order_no', ono);
end $$;

-- Custom requests: force customer_email to the verified account email.
create function public.force_verified_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare acct_email text; acct_confirmed timestamptz;
begin
  select u.email, u.email_confirmed_at into acct_email, acct_confirmed from auth.users u where u.id = new.user_id;
  if acct_confirmed is null then
    raise exception 'Confirm your email address first. Open the confirmation email we sent when you registered, then try again.';
  end if;
  new.customer_email := acct_email;
  return new;
end $$;
revoke all on function public.force_verified_email() from public, anon, authenticated;
create trigger force_verified_email before insert on public.custom_art_requests
  for each row execute function public.force_verified_email();

-- ============================================================
-- 010_festival.sql
-- ============================================================
-- Festival effect chosen by the admin (Admin > Settings). 'none' = no effect.
alter table public.site_settings add column festival text not null default 'none'
  check (festival in ('none', 'christmas', 'newyear', 'diwali'));
