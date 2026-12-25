-- Festival effect chosen by the admin (Admin > Settings). 'none' = no effect.
alter table public.site_settings add column festival text not null default 'none'
  check (festival in ('none', 'christmas', 'newyear', 'diwali'));
