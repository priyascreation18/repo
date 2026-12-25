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
