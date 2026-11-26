-- ============================================================
--  HUSTLE HARD 4 US DESIGNS — Supabase schema
--  Paste this whole file into: Supabase Dashboard → SQL Editor → Run
-- ============================================================

-- Quote requests from the Quote Builder wizard
create table if not exists quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  product text not null,
  quantity int not null default 1,
  colors text[] default '{}',
  print_method text,
  needs_design boolean default false,
  notes text,
  name text not null,
  email text not null,
  phone text not null,
  estimate numeric,
  status text not null default 'new'   -- new | contacted | quoted | won | lost
);

-- Contact form messages
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  phone text,
  details text not null,
  status text not null default 'new'   -- new | replied | closed
);

-- Gang sheet builder orders
create table if not exists gang_sheets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sheet_width numeric not null default 22,     -- inches
  sheet_length numeric not null,               -- inches used
  items jsonb not null default '[]',           -- [{name,w,h,x,y,rotated}]
  item_count int not null default 0,
  price numeric not null default 0,
  name text not null,
  email text not null,
  phone text not null,
  notes text,
  status text not null default 'new'           -- new | printing | shipped | done
);

-- 3D printing orders (shop designs or customer uploads)
create table if not exists print3d_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  mode text not null default 'design',      -- design | upload
  design_id text,
  design_name text,
  file_url text,                            -- uploaded STL/3MF in storage
  material text not null,
  color text,
  grams numeric,
  quantity int not null default 1,
  rush boolean default false,
  price numeric,
  notes text,
  name text not null,
  email text not null,
  phone text not null,
  status text not null default 'new'        -- new | printing | ready | done
);

alter table print3d_orders enable row level security;

-- 3D designs managed from the admin panel (merged with data/printing3d.js)
create table if not exists designs3d (
  id text primary key,
  created_at timestamptz not null default now(),
  name text not null,
  image text not null,
  weight_grams numeric not null default 50,
  size_note text,
  badge text,
  blurb text,
  flat_price numeric,          -- null = per-gram pricing; set = flat rate incl. labor
  flat_note text,
  active boolean default true
);

alter table designs3d enable row level security;
create policy "public read designs3d" on designs3d for select using (true);

-- Portfolio / recent work (admin-managed)
create table if not exists portfolio (
  id text primary key,
  created_at timestamptz not null default now(),
  title text not null,
  category text not null,
  image text not null,
  caption text,
  active boolean default true
);
alter table portfolio enable row level security;
create policy "public read portfolio" on portfolio for select using (true);

-- Email subscribers ("10% off first order" capture)
create table if not exists subscribers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null unique,
  source text
);
alter table subscribers enable row level security;

-- Language + referral tracking on leads
alter table quotes         add column if not exists lang text default 'en';
alter table quotes         add column if not exists referral text;
alter table messages       add column if not exists lang text default 'en';
alter table gang_sheets    add column if not exists lang text default 'en';
alter table print3d_orders add column if not exists lang text default 'en';

-- Products managed from the admin panel (merged with data/products.js defaults)
create table if not exists products (
  id text primary key,                          -- url-safe slug
  created_at timestamptz not null default now(),
  name text not null,
  category text not null,                       -- Apparel | Prints | Displays
  price numeric not null,
  price_note text,
  image text not null,                          -- /images/... path or full URL
  badge text,
  featured boolean default false,
  description text,
  options text[] default '{}',
  active boolean default true
);

-- ── Payment binding + uploaded private object references ─────
alter table quotes      add column if not exists artwork_url text;
alter table gang_sheets add column if not exists artwork_urls text[] default '{}';
alter table quotes add column if not exists approved_total numeric;
alter table quotes add column if not exists stripe_checkout_session_id text;
alter table quotes add column if not exists payment_status text not null default 'unpaid';
alter table quotes add column if not exists paid_at timestamptz;
alter table quotes add column if not exists checkout_amount_cents integer;
alter table quotes add column if not exists checkout_currency text;
alter table quotes add column if not exists checkout_description text;
alter table quotes add column if not exists checkout_idempotency_key text;
alter table gang_sheets add column if not exists stripe_checkout_session_id text;
alter table gang_sheets add column if not exists payment_status text not null default 'unpaid';
alter table gang_sheets add column if not exists paid_at timestamptz;
alter table gang_sheets add column if not exists checkout_amount_cents integer;
alter table gang_sheets add column if not exists checkout_currency text;
alter table gang_sheets add column if not exists checkout_description text;
alter table gang_sheets add column if not exists checkout_idempotency_key text;
alter table print3d_orders add column if not exists stripe_checkout_session_id text;
alter table print3d_orders add column if not exists payment_status text not null default 'unpaid';
alter table print3d_orders add column if not exists paid_at timestamptz;
alter table print3d_orders add column if not exists checkout_amount_cents integer;
alter table print3d_orders add column if not exists checkout_currency text;
alter table print3d_orders add column if not exists checkout_description text;
alter table print3d_orders add column if not exists checkout_idempotency_key text;
create unique index if not exists quotes_stripe_session_unique
  on quotes (stripe_checkout_session_id) where stripe_checkout_session_id is not null;
create unique index if not exists gang_sheets_stripe_session_unique
  on gang_sheets (stripe_checkout_session_id) where stripe_checkout_session_id is not null;
create unique index if not exists print3d_orders_stripe_session_unique
  on print3d_orders (stripe_checkout_session_id) where stripe_checkout_session_id is not null;

-- ── Row Level Security: secure by default ────────────────────
-- Anonymous visitors can submit new leads/orders and read public catalog content.
-- Only the server-controlled owner claim can read customer data or administer records.
create or replace function public.is_hh4us_admin()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' -> 'hh4us_admin') = 'true'::jsonb,
    false
  );
$$;

alter table quotes enable row level security;
alter table messages enable row level security;
alter table gang_sheets enable row level security;
alter table products enable row level security;

drop policy if exists "public read print3d" on print3d_orders;
drop policy if exists "public update print3d" on print3d_orders;
drop policy if exists "public insert print3d" on print3d_orders;
drop policy if exists "public read subscribers" on subscribers;
drop policy if exists "public insert subscribers" on subscribers;
drop policy if exists "public write designs3d" on designs3d;
drop policy if exists "public update designs3d" on designs3d;
drop policy if exists "public delete designs3d" on designs3d;
drop policy if exists "public write portfolio" on portfolio;
drop policy if exists "public update portfolio" on portfolio;
drop policy if exists "public delete portfolio" on portfolio;

create policy "public insert quotes" on quotes for insert
  with check (
    status = 'new' and payment_status = 'unpaid'
    and stripe_checkout_session_id is null and paid_at is null
    and checkout_amount_cents is null and checkout_currency is null
    and checkout_description is null and checkout_idempotency_key is null
    and approved_total is null
  );
create policy "auth read quotes" on quotes for select to authenticated using (public.is_hh4us_admin());
create policy "auth update quotes" on quotes for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

create policy "public insert messages" on messages for insert with check (status = 'new');
create policy "auth read messages" on messages for select to authenticated using (public.is_hh4us_admin());
create policy "auth update messages" on messages for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

create policy "public insert gang_sheets" on gang_sheets for insert
  with check (
    status = 'new' and payment_status = 'unpaid'
    and stripe_checkout_session_id is null and paid_at is null
    and checkout_amount_cents is null and checkout_currency is null
    and checkout_description is null and checkout_idempotency_key is null
  );
create policy "auth read gang_sheets" on gang_sheets for select to authenticated using (public.is_hh4us_admin());
create policy "auth update gang_sheets" on gang_sheets for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

create policy "public insert print3d" on print3d_orders for insert
  with check (
    status = 'new' and payment_status = 'unpaid'
    and stripe_checkout_session_id is null and paid_at is null
    and checkout_amount_cents is null and checkout_currency is null
    and checkout_description is null and checkout_idempotency_key is null
  );
create policy "auth read print3d" on print3d_orders for select to authenticated using (public.is_hh4us_admin());
create policy "auth update print3d" on print3d_orders for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

create policy "public insert subscribers" on subscribers for insert
  with check (char_length(email) between 3 and 254 and position('@' in email) > 1);
create policy "auth read subscribers" on subscribers for select to authenticated using (public.is_hh4us_admin());

create policy "public read products" on products for select using (true);
create policy "auth write products" on products for insert to authenticated with check (public.is_hh4us_admin());
create policy "auth update products" on products for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());
create policy "auth delete products" on products for delete to authenticated using (public.is_hh4us_admin());
create policy "auth write designs3d" on designs3d for insert to authenticated with check (public.is_hh4us_admin());
create policy "auth update designs3d" on designs3d for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());
create policy "auth delete designs3d" on designs3d for delete to authenticated using (public.is_hh4us_admin());
create policy "auth write portfolio" on portfolio for insert to authenticated with check (public.is_hh4us_admin());
create policy "auth update portfolio" on portfolio for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());
create policy "auth delete portfolio" on portfolio for delete to authenticated using (public.is_hh4us_admin());

-- ── Private customer artwork + separate public portfolio assets ──
insert into storage.buckets (id, name, public)
values ('artwork', 'artwork', false), ('portfolio', 'portfolio', true)
on conflict (id) do nothing;

create policy "public upload artwork" on storage.objects for insert
  with check (
    bucket_id = 'artwork'
    and coalesce((metadata ->> 'size')::bigint, 0) between 1 and 26214400
    and lower(storage.extension(name)) = any (array[
      'png', 'jpg', 'jpeg', 'webp', 'gif', 'pdf', 'ai', 'eps', 'svg',
      'stl', '3mf', 'obj', 'step', 'stp'
    ])
  );
create policy "auth read artwork" on storage.objects for select to authenticated
  using (public.is_hh4us_admin() and bucket_id = 'artwork');
create policy "public read portfolio images" on storage.objects for select
  using (bucket_id = 'portfolio');
create policy "auth upload portfolio images" on storage.objects for insert to authenticated
  with check (
    public.is_hh4us_admin()
    and bucket_id = 'portfolio'
    and coalesce((metadata ->> 'size')::bigint, 0) between 1 and 26214400
    and lower(storage.extension(name)) = any (array['png', 'jpg', 'jpeg', 'webp', 'gif'])
  );

-- Narrow public order-tracking projection; no email, phone, notes or file URLs.
create or replace function public.track_orders(lookup_email text)
returns json language sql security definer set search_path = public as $$
  select json_build_object(
    'quotes', coalesce((select json_agg(json_build_object('id', id, 'created_at', created_at, 'product', product, 'quantity', quantity, 'status', status))
      from public.quotes where lower(email) = lower(trim(lookup_email)) and char_length(lookup_email) between 3 and 254), '[]'::json),
    'gangSheets', coalesce((select json_agg(json_build_object('id', id, 'created_at', created_at, 'item_count', item_count, 'price', price, 'status', status))
      from public.gang_sheets where lower(email) = lower(trim(lookup_email)) and char_length(lookup_email) between 3 and 254), '[]'::json),
    'prints3d', coalesce((select json_agg(json_build_object('id', id, 'created_at', created_at, 'design_name', design_name, 'quantity', quantity, 'price', price, 'status', status))
      from public.print3d_orders where lower(email) = lower(trim(lookup_email)) and char_length(lookup_email) between 3 and 254), '[]'::json)
  );
$$;
revoke all on function public.track_orders(text) from public;
grant execute on function public.track_orders(text) to anon, authenticated;
