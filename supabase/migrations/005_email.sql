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
