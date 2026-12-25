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
