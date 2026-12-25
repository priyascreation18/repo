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
