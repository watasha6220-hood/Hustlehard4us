-- Security remediation for an existing HH4US database.
-- Run AFTER backing up the database and reviewing the deployment checklist.
-- This migration does not delete customer rows or artwork objects.

-- Durable, unique Stripe Checkout Session binding and immutable attempt snapshots.
-- Existing session IDs are deliberately not backfilled from mutable order data;
-- reconcile any legacy unpaid bound sessions before resuming those checkouts.
alter table public.quotes add column if not exists approved_total numeric;
alter table public.quotes add column if not exists stripe_checkout_session_id text;
alter table public.quotes add column if not exists payment_status text;
alter table public.quotes add column if not exists paid_at timestamptz;
alter table public.quotes add column if not exists checkout_amount_cents integer;
alter table public.quotes add column if not exists checkout_currency text;
alter table public.quotes add column if not exists checkout_description text;
alter table public.quotes add column if not exists checkout_idempotency_key text;
alter table public.gang_sheets add column if not exists stripe_checkout_session_id text;
alter table public.gang_sheets add column if not exists payment_status text;
alter table public.gang_sheets add column if not exists paid_at timestamptz;
alter table public.gang_sheets add column if not exists checkout_amount_cents integer;
alter table public.gang_sheets add column if not exists checkout_currency text;
alter table public.gang_sheets add column if not exists checkout_description text;
alter table public.gang_sheets add column if not exists checkout_idempotency_key text;
alter table public.print3d_orders add column if not exists stripe_checkout_session_id text;
alter table public.print3d_orders add column if not exists payment_status text;
alter table public.print3d_orders add column if not exists paid_at timestamptz;
alter table public.print3d_orders add column if not exists checkout_amount_cents integer;
alter table public.print3d_orders add column if not exists checkout_currency text;
alter table public.print3d_orders add column if not exists checkout_description text;
alter table public.print3d_orders add column if not exists checkout_idempotency_key text;

update public.quotes set payment_status = 'unpaid' where payment_status is null;
update public.gang_sheets set payment_status = 'unpaid' where payment_status is null;
update public.print3d_orders set payment_status = 'unpaid' where payment_status is null;
alter table public.quotes alter column payment_status set default 'unpaid';
alter table public.gang_sheets alter column payment_status set default 'unpaid';
alter table public.print3d_orders alter column payment_status set default 'unpaid';
alter table public.quotes alter column payment_status set not null;
alter table public.gang_sheets alter column payment_status set not null;
alter table public.print3d_orders alter column payment_status set not null;

create unique index if not exists quotes_stripe_session_unique
  on public.quotes (stripe_checkout_session_id) where stripe_checkout_session_id is not null;
create unique index if not exists gang_sheets_stripe_session_unique
  on public.gang_sheets (stripe_checkout_session_id) where stripe_checkout_session_id is not null;
create unique index if not exists print3d_orders_stripe_session_unique
  on public.print3d_orders (stripe_checkout_session_id) where stripe_checkout_session_id is not null;

-- Leads and orders: anonymous customers can insert only new, unpaid records.
-- Only app_metadata.hh4us_admin=true grants administrative access. Set this
-- server-controlled claim on the intended owner user, then refresh that session.
create or replace function public.is_hh4us_admin()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' -> 'hh4us_admin') = 'true'::jsonb,
    false
  );
$$;

alter table public.quotes enable row level security;
alter table public.messages enable row level security;
alter table public.gang_sheets enable row level security;
alter table public.print3d_orders enable row level security;
alter table public.subscribers enable row level security;

drop policy if exists "public insert quotes" on public.quotes;
drop policy if exists "public read quotes" on public.quotes;
drop policy if exists "public update quotes" on public.quotes;
drop policy if exists "auth read quotes" on public.quotes;
drop policy if exists "auth update quotes" on public.quotes;
create policy "public insert quotes" on public.quotes for insert
  with check (
    status = 'new' and payment_status = 'unpaid'
    and stripe_checkout_session_id is null and paid_at is null
    and checkout_amount_cents is null and checkout_currency is null
    and checkout_description is null and checkout_idempotency_key is null
    and approved_total is null
  );
create policy "auth read quotes" on public.quotes for select to authenticated using (public.is_hh4us_admin());
create policy "auth update quotes" on public.quotes for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

drop policy if exists "public insert messages" on public.messages;
drop policy if exists "public read messages" on public.messages;
drop policy if exists "public update messages" on public.messages;
drop policy if exists "auth read messages" on public.messages;
drop policy if exists "auth update messages" on public.messages;
create policy "public insert messages" on public.messages for insert with check (status = 'new');
create policy "auth read messages" on public.messages for select to authenticated using (public.is_hh4us_admin());
create policy "auth update messages" on public.messages for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

drop policy if exists "public insert gang_sheets" on public.gang_sheets;
drop policy if exists "public read gang_sheets" on public.gang_sheets;
drop policy if exists "public update gang_sheets" on public.gang_sheets;
drop policy if exists "auth read gang_sheets" on public.gang_sheets;
drop policy if exists "auth update gang_sheets" on public.gang_sheets;
create policy "public insert gang_sheets" on public.gang_sheets for insert
  with check (
    status = 'new' and payment_status = 'unpaid'
    and stripe_checkout_session_id is null and paid_at is null
    and checkout_amount_cents is null and checkout_currency is null
    and checkout_description is null and checkout_idempotency_key is null
  );
create policy "auth read gang_sheets" on public.gang_sheets for select to authenticated using (public.is_hh4us_admin());
create policy "auth update gang_sheets" on public.gang_sheets for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

drop policy if exists "public insert print3d" on public.print3d_orders;
drop policy if exists "public read print3d" on public.print3d_orders;
drop policy if exists "public update print3d" on public.print3d_orders;
drop policy if exists "auth read print3d" on public.print3d_orders;
drop policy if exists "auth update print3d" on public.print3d_orders;
create policy "public insert print3d" on public.print3d_orders for insert
  with check (
    status = 'new' and payment_status = 'unpaid'
    and stripe_checkout_session_id is null and paid_at is null
    and checkout_amount_cents is null and checkout_currency is null
    and checkout_description is null and checkout_idempotency_key is null
  );
create policy "auth read print3d" on public.print3d_orders for select to authenticated using (public.is_hh4us_admin());
create policy "auth update print3d" on public.print3d_orders for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());

drop policy if exists "public insert subscribers" on public.subscribers;
drop policy if exists "public read subscribers" on public.subscribers;
drop policy if exists "auth read subscribers" on public.subscribers;
create policy "public insert subscribers" on public.subscribers for insert
  with check (char_length(email) between 3 and 254 and position('@' in email) > 1);
create policy "auth read subscribers" on public.subscribers for select to authenticated using (public.is_hh4us_admin());

-- Catalog content is publicly readable but only authenticated admins can mutate it.
alter table public.products enable row level security;
alter table public.designs3d enable row level security;
alter table public.portfolio enable row level security;

drop policy if exists "public write products" on public.products;
drop policy if exists "public update products" on public.products;
drop policy if exists "public delete products" on public.products;
drop policy if exists "auth write products" on public.products;
drop policy if exists "auth update products" on public.products;
drop policy if exists "auth delete products" on public.products;
create policy "auth write products" on public.products for insert to authenticated with check (public.is_hh4us_admin());
create policy "auth update products" on public.products for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());
create policy "auth delete products" on public.products for delete to authenticated using (public.is_hh4us_admin());

drop policy if exists "public write designs3d" on public.designs3d;
drop policy if exists "public update designs3d" on public.designs3d;
drop policy if exists "public delete designs3d" on public.designs3d;
drop policy if exists "auth write designs3d" on public.designs3d;
drop policy if exists "auth update designs3d" on public.designs3d;
drop policy if exists "auth delete designs3d" on public.designs3d;
create policy "auth write designs3d" on public.designs3d for insert to authenticated with check (public.is_hh4us_admin());
create policy "auth update designs3d" on public.designs3d for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());
create policy "auth delete designs3d" on public.designs3d for delete to authenticated using (public.is_hh4us_admin());

drop policy if exists "public write portfolio" on public.portfolio;
drop policy if exists "public update portfolio" on public.portfolio;
drop policy if exists "public delete portfolio" on public.portfolio;
drop policy if exists "auth write portfolio" on public.portfolio;
drop policy if exists "auth update portfolio" on public.portfolio;
drop policy if exists "auth delete portfolio" on public.portfolio;
create policy "auth write portfolio" on public.portfolio for insert to authenticated with check (public.is_hh4us_admin());
create policy "auth update portfolio" on public.portfolio for update to authenticated using (public.is_hh4us_admin()) with check (public.is_hh4us_admin());
create policy "auth delete portfolio" on public.portfolio for delete to authenticated using (public.is_hh4us_admin());

-- Customer files are private. Public anonymous uploads are limited to 25 MB
-- and known artwork/model extensions. Admins use short-lived signed URLs.
insert into storage.buckets (id, name, public)
values ('artwork', 'artwork', false)
on conflict (id) do nothing;
update storage.buckets set public = false where id = 'artwork';

drop policy if exists "public upload artwork" on storage.objects;
drop policy if exists "public read artwork" on storage.objects;
drop policy if exists "auth read artwork" on storage.objects;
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

-- Portfolio photos are intentionally public marketing assets, not customer PII.
insert into storage.buckets (id, name, public)
values ('portfolio', 'portfolio', true)
on conflict (id) do nothing;
update storage.buckets set public = true where id = 'portfolio';

drop policy if exists "public read portfolio images" on storage.objects;
drop policy if exists "auth upload portfolio images" on storage.objects;
create policy "public read portfolio images" on storage.objects for select
  using (bucket_id = 'portfolio');
create policy "auth upload portfolio images" on storage.objects for insert to authenticated
  with check (
    public.is_hh4us_admin()
    and bucket_id = 'portfolio'
    and coalesce((metadata ->> 'size')::bigint, 0) between 1 and 26214400
    and lower(storage.extension(name)) = any (array['png', 'jpg', 'jpeg', 'webp', 'gif'])
  );

-- Email-based tracking returns a narrow status projection, never contact details.
create or replace function public.track_orders(lookup_email text)
returns json
language sql
security definer
set search_path = public
as $$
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
