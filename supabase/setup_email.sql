-- Run once in SQL Editor AFTER deploying the function. Replace both values.
insert into public.email_config (id, function_url, secret) values (
  1,
  'https://YOUR-PROJECT-REF.supabase.co/functions/v1/send-notification',
  'PASTE-THE-SAME-LONG-RANDOM-SECRET-YOU-SET-IN-SUPABASE'
) on conflict (id) do update set function_url = excluded.function_url, secret = excluded.secret;
