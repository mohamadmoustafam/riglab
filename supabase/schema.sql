-- RigLab on Supabase: the online database used by the site on GitHub Pages.
-- Run once in Supabase -> SQL Editor. Safe to run again (it only adds what is missing).
-- Security: Row Level Security (RLS) is on for every table. The browser only has the
-- public key, so every rule below is what really protects the data.

-- ============ ACCOUNTS (one row per user of Supabase Auth) ============
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  email text not null default '',
  username text unique,
  phone text not null default '',
  address text not null default '',
  role text not null default 'customer' check (role in ('customer','admin','coadmin','host')),
  perms jsonb not null default '[]',
  status text not null default 'active' check (status in ('active','suspended')),
  avatar text not null default '',
  created_at timestamptz not null default now(),
  last_login timestamptz
);

-- helpers used by the rules (security definer = can read profiles without looping on RLS)
create or replace function public.my_role() returns text language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and status = 'active' $$;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('admin','coadmin','host'), false) $$;
create or replace function public.is_owner() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce(my_role() = 'admin', false) $$;
-- has_perm('orders.view'): the Main Admin has everything, others only the switches the owner turned on
create or replace function public.has_perm(p text) returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and status = 'active'
     and (role = 'admin' or (role in ('coadmin','host') and perms ? p and p not in ('staff.manage','settings.manage')))) $$;

-- every new sign-up gets a profile (a customer)
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  insert into profiles (id, name, email) values (new.id, coalesce(new.raw_user_meta_data->>'name', ''), lower(new.email))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- nobody can give themselves a role or permissions: only the Main Admin can change those
create or replace function public.guard_profile() returns trigger language plpgsql security definer set search_path = public as
$$ begin
  if (new.role, new.perms, new.status, new.email) is distinct from (old.role, old.perms, old.status, old.email)
     and auth.uid() is not null and not is_owner() then
    raise exception 'Only the Main Admin can change roles, permissions or status.';
  end if;
  if old.role = 'admin' and new.role <> 'admin' and old.id = auth.uid() then
    raise exception 'Transfer ownership first.';
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

alter table public.profiles enable row level security;
drop policy if exists "read own or staff" on public.profiles;
create policy "read own or staff" on public.profiles for select using (id = auth.uid() or has_perm('customers.view') or is_owner());
drop policy if exists "update own or owner" on public.profiles;
create policy "update own or owner" on public.profiles for update using (id = auth.uid() or is_owner() or has_perm('customers.edit'));

-- ============ PRODUCTS ============
create table if not exists public.products (
  id text primary key,
  k text not null,
  name text not null,
  spec text not null default '',
  description text not null default '',
  price int not null,
  sale_price int not null default 0,
  sku text not null default '',
  stock int not null default 0,
  img text not null default '',
  images jsonb not null default '[]',
  custom boolean not null default false,
  active boolean not null default true,
  featured boolean not null default false,
  best_seller boolean not null default false,
  new_arrival boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.products enable row level security;
drop policy if exists "everyone reads products" on public.products;
create policy "everyone reads products" on public.products for select using (true);
drop policy if exists "staff add products" on public.products;
create policy "staff add products" on public.products for insert with check (has_perm('products.add'));
drop policy if exists "staff edit products" on public.products;
create policy "staff edit products" on public.products for update using (has_perm('products.edit') or has_perm('inventory.manage'));
drop policy if exists "staff delete products" on public.products;
create policy "staff delete products" on public.products for delete using (has_perm('products.delete') and custom);

-- ============ ORDERS ============
create table if not exists public.orders (
  no bigint generated by default as identity (start with 1001) primary key,
  user_id uuid references auth.users on delete set null,
  email text not null default '',
  name text not null,
  phone text not null default '',
  addr text not null default '',
  items jsonb not null default '[]',
  parts jsonb not null default '{}',
  subtotal int not null default 0,
  shipping int not null default 0,
  discount int not null default 0,
  coupon text not null default '',
  total int not null default 0,
  pay text not null default 'cod',
  paid boolean not null default false,
  card_last4 text not null default '',
  brand text not null default '',
  status text not null default 'Pending',
  assembly boolean not null default false,
  created_by text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders enable row level security;
drop policy if exists "own orders or staff" on public.orders;
create policy "own orders or staff" on public.orders for select using (user_id = auth.uid() or has_perm('orders.view'));
drop policy if exists "staff update orders" on public.orders;
create policy "staff update orders" on public.orders for update using (has_perm('orders.edit'));
drop policy if exists "staff delete orders" on public.orders;
create policy "staff delete orders" on public.orders for delete using (has_perm('orders.delete'));
-- (no insert policy: orders are only created by place_order() below, which checks prices and stock)

-- ============ STORE SETTINGS, CONTENT, CATEGORIES (key -> JSON value) ============
create table if not exists public.settings (k text primary key, v jsonb not null);
alter table public.settings enable row level security;
drop policy if exists "everyone reads settings" on public.settings;
create policy "everyone reads settings" on public.settings for select using (true);
drop policy if exists "owner writes settings" on public.settings;
create policy "owner writes settings" on public.settings for all
  using (is_owner() or (k = 'content' and has_perm('content.manage')) or (k = 'categories' and has_perm('categories.manage')))
  with check (is_owner() or (k = 'content' and has_perm('content.manage')) or (k = 'categories' and has_perm('categories.manage')));

-- ============ PLACE AN ORDER (prices and stock checked in the database) ============
create or replace function public.place_order(o jsonb, parts jsonb, kits int default 0) returns orders
language plpgsql security definer set search_path = public as
$$ declare
  me profiles; sub int := 0; ship int; fee int; free_over int; r orders; p products; pid text; q int; staff boolean;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.status <> 'active' then raise exception 'This account is suspended.'; end if;
  staff := me.role <> 'customer';
  if staff and not has_perm('orders.create') then raise exception 'You do not have permission to create orders.'; end if;
  if coalesce(trim(o->>'name'),'') = '' or coalesce(trim(o->>'phone'),'') = '' or coalesce(trim(o->>'addr'),'') = '' then
    raise exception 'Fill in the name, phone and address.'; end if;
  if parts is null or parts = '{}'::jsonb then raise exception 'The order is empty.'; end if;
  for pid, q in select key, value::int from jsonb_each_text(parts) loop
    select * into p from products where id = pid for update;
    if p.id is null then raise exception 'A product in your cart no longer exists.'; end if;
    if not p.active then raise exception '% is no longer sold.', p.name; end if;
    if p.stock < q then raise exception 'Not enough stock for %. Refresh and try again.', p.name; end if;
    sub := sub + (case when p.sale_price > 0 and p.sale_price < p.price then p.sale_price else p.price end) * q;
  end loop;
  sub := sub + 69 * greatest(kits, 0); -- RGB fan upgrade (KIT in js/catalogue.js)
  select coalesce((select (v #>> '{}')::int from settings where k = 'shipping_fee'), 15) into fee;
  select coalesce((select (v #>> '{}')::int from settings where k = 'free_shipping_over'), 1000) into free_over;
  ship := case when sub >= free_over then 0 else fee end;
  insert into orders (user_id, email, name, phone, addr, items, parts, subtotal, shipping, total, pay, paid, card_last4, brand, status, assembly, created_by)
  values (case when staff then null else me.id end, case when staff then coalesce(o->>'email','') else me.email end,
          o->>'name', o->>'phone', o->>'addr', coalesce(o->'items','[]'), parts, sub, ship, sub + ship,
          coalesce(o->>'pay','cod'), coalesce((o->>'paid')::boolean, false), right(regexp_replace(coalesce(o->>'card',''), '\D', '', 'g'), 4),
          left(coalesce(o->>'brand',''), 20), case when staff then coalesce(o->>'status','Pending') else 'Pending' end,
          coalesce((o->>'assembly')::boolean, false), case when staff then me.email else '' end)
  returning * into r;
  for pid, q in select key, value::int from jsonb_each_text(parts) loop
    update products set stock = stock - q where id = pid;
  end loop;
  if not staff then update profiles set phone = o->>'phone', address = o->>'addr' where id = me.id; end if;
  return r;
end $$;
grant execute on function public.place_order(jsonb, jsonb, int) to authenticated;

-- ============ LIVE UPDATES (the admin sees new orders and accounts instantly) ============
do $$ begin
  begin alter publication supabase_realtime add table public.orders; exception when others then null; end;
  begin alter publication supabase_realtime add table public.products; exception when others then null; end;
  begin alter publication supabase_realtime add table public.profiles; exception when others then null; end;
end $$;

grant select on public.products, public.settings to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, update, delete on public.orders to authenticated;
grant insert, update, delete on public.products to authenticated;
grant insert, update, delete on public.settings to authenticated;
