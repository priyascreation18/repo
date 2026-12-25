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
