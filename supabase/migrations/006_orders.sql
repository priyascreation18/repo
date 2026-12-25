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
