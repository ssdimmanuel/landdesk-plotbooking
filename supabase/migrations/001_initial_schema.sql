-- BhoomiPlot: Plot Booking Platform Schema & Atomic Locking RPCs
-- All tables and RPCs are prefixed with plbk_ for clean isolation

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABLES (plbk_layouts, plbk_plots, plbk_bookings)
-- ============================================================================

create table if not exists public.plbk_layouts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  developer_name text not null,
  location text not null,
  city text not null,
  state text not null,
  approval_type text not null default 'DTCP & RERA Approved',
  rera_number text not null,
  total_acres numeric(6,2) not null default 5.0,
  base_price_per_sqft numeric(10,2) not null default 2500,
  description text not null default '',
  amenities text[] not null default '{}',
  svg_width integer not null default 960,
  svg_height integer not null default 640,
  features jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active', 'upcoming', 'sold_out')),
  created_at timestamptz not null default now()
);

create table if not exists public.plbk_plots (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.plbk_layouts(id) on delete cascade,
  plot_number text not null,
  block text not null default 'A',
  area_sqft numeric(10,2) not null,
  dimensions text not null,
  facing text not null check (facing in ('East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West')),
  is_corner boolean not null default false,
  road_width_ft integer not null default 30,
  price_per_sqft numeric(10,2) not null,
  total_price numeric(14,2) generated always as (round(area_sqft * price_per_sqft, 2)) stored,
  status text not null default 'available' check (status in ('available', 'held', 'booked', 'blocked')),
  hold_expires_at timestamptz,
  held_by_session text,
  hold_token uuid,
  svg_x numeric(8,2) not null,
  svg_y numeric(8,2) not null,
  svg_width numeric(8,2) not null,
  svg_height numeric(8,2) not null,
  svg_points text,
  updated_at timestamptz not null default now(),
  unique (layout_id, plot_number)
);

create table if not exists public.plbk_bookings (
  id uuid primary key default gen_random_uuid(),
  booking_ref text not null unique,
  layout_id uuid not null references public.plbk_layouts(id) on delete cascade,
  plot_id uuid not null references public.plbk_plots(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null default '',
  customer_address text not null default '',
  id_proof_last4 text not null default '',
  token_amount numeric(12,2) not null default 50000,
  total_price numeric(14,2) not null,
  notes text not null default '',
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 2. INDEXES & CONSTRAINTS (Double-booking prevention at DB constraint level)
-- ============================================================================

create index if not exists idx_plbk_plots_layout_id on public.plbk_plots(layout_id);
create index if not exists idx_plbk_plots_status on public.plbk_plots(layout_id, status);
create index if not exists idx_plbk_plots_active_holds on public.plbk_plots(hold_expires_at) where status = 'held';

create index if not exists idx_plbk_bookings_layout_id on public.plbk_bookings(layout_id);
create index if not exists idx_plbk_bookings_plot_id on public.plbk_bookings(plot_id);
create index if not exists idx_plbk_bookings_created_at on public.plbk_bookings(created_at desc);

-- Hard guarantee: a plot can have at most ONE confirmed booking at any time.
create unique index if not exists uq_plbk_bookings_one_confirmed_per_plot
  on public.plbk_bookings(plot_id)
  where status = 'confirmed';

-- Enable full replica identity for complete Supabase Realtime payloads
alter table public.plbk_plots replica identity full;
alter table public.plbk_layouts replica identity full;
alter table public.plbk_bookings replica identity full;

-- Add tables to Supabase Realtime publication
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'plbk_plots'
    ) then
      alter publication supabase_realtime add table public.plbk_plots;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'plbk_layouts'
    ) then
      alter publication supabase_realtime add table public.plbk_layouts;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'plbk_bookings'
    ) then
      alter publication supabase_realtime add table public.plbk_bookings;
    end if;
  end if;
end $$;

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.plbk_layouts enable row level security;
alter table public.plbk_plots enable row level security;
alter table public.plbk_bookings enable row level security;

drop policy if exists "plbk_layouts_public_select" on public.plbk_layouts;
create policy "plbk_layouts_public_select"
  on public.plbk_layouts for select
  to anon, authenticated
  using (true);

drop policy if exists "plbk_plots_public_select" on public.plbk_plots;
create policy "plbk_plots_public_select"
  on public.plbk_plots for select
  to anon, authenticated
  using (true);

drop policy if exists "plbk_bookings_public_select" on public.plbk_bookings;
create policy "plbk_bookings_public_select"
  on public.plbk_bookings for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated;
grant select on public.plbk_layouts, public.plbk_plots, public.plbk_bookings to anon, authenticated;

-- ============================================================================
-- 4. ATOMIC LOCKING & BOOKING RPC FUNCTIONS (SELECT ... FOR UPDATE)
-- ============================================================================

create or replace function public.plbk_release_expired_holds()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.plbk_plots
  set
    status = 'available',
    hold_expires_at = null,
    held_by_session = null,
    hold_token = null,
    updated_at = now()
  where status = 'held'
    and hold_expires_at is not null
    and hold_expires_at <= now();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.plbk_hold_plot(
  p_plot_id uuid,
  p_session_id text,
  p_hold_minutes integer default 5
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plot public.plbk_plots%rowtype;
  v_token uuid;
  v_expires timestamptz;
begin
  if p_session_id is null or length(trim(p_session_id)) = 0 then
    return jsonb_build_object('success', false, 'error', 'Invalid session identifier.');
  end if;

  select * into v_plot
  from public.plbk_plots
  where id = p_plot_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Plot not found.');
  end if;

  if v_plot.status = 'booked' then
    return jsonb_build_object('success', false, 'error', 'This plot has already been booked by another buyer.');
  end if;

  if v_plot.status = 'blocked' then
    return jsonb_build_object('success', false, 'error', 'This plot is reserved by the promoter.');
  end if;

  if v_plot.status = 'held'
     and v_plot.hold_expires_at is not null
     and v_plot.hold_expires_at > now()
     and v_plot.held_by_session is distinct from p_session_id then
    return jsonb_build_object(
      'success', false,
      'error', 'Plot is currently held by another buyer. Please try another plot or wait for the hold timer to expire.',
      'hold_expires_at', v_plot.hold_expires_at
    );
  end if;

  v_token := coalesce(
    case when v_plot.held_by_session = p_session_id and v_plot.status = 'held' then v_plot.hold_token else null end,
    gen_random_uuid()
  );
  v_expires := now() + make_interval(mins => greatest(1, least(p_hold_minutes, 15)));

  update public.plbk_plots
  set
    status = 'held',
    held_by_session = p_session_id,
    hold_token = v_token,
    hold_expires_at = v_expires,
    updated_at = now()
  where id = p_plot_id
  returning * into v_plot;

  return jsonb_build_object(
    'success', true,
    'hold_token', v_token,
    'hold_expires_at', v_expires,
    'plot', to_jsonb(v_plot)
  );
end;
$$;

create or replace function public.plbk_release_plot_hold(
  p_plot_id uuid,
  p_session_id text,
  p_hold_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plot public.plbk_plots%rowtype;
begin
  select * into v_plot
  from public.plbk_plots
  where id = p_plot_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Plot not found.');
  end if;

  if v_plot.status <> 'held' then
    return jsonb_build_object('success', true, 'plot', to_jsonb(v_plot));
  end if;

  if v_plot.held_by_session <> p_session_id
     and (v_plot.hold_expires_at is null or v_plot.hold_expires_at > now()) then
    return jsonb_build_object('success', false, 'error', 'You do not own the active hold on this plot.');
  end if;

  if p_hold_token is not null and v_plot.hold_token is distinct from p_hold_token
     and (v_plot.hold_expires_at is null or v_plot.hold_expires_at > now()) then
    return jsonb_build_object('success', false, 'error', 'Hold token mismatch.');
  end if;

  update public.plbk_plots
  set
    status = 'available',
    held_by_session = null,
    hold_token = null,
    hold_expires_at = null,
    updated_at = now()
  where id = p_plot_id
  returning * into v_plot;

  return jsonb_build_object('success', true, 'plot', to_jsonb(v_plot));
end;
$$;

create or replace function public.plbk_confirm_plot_booking(
  p_plot_id uuid,
  p_session_id text,
  p_hold_token uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text default '',
  p_customer_address text default '',
  p_id_proof_last4 text default '',
  p_token_amount numeric default 50000,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plot public.plbk_plots%rowtype;
  v_booking public.plbk_bookings%rowtype;
  v_ref text;
begin
  if length(trim(coalesce(p_customer_name, ''))) < 2 then
    return jsonb_build_object('success', false, 'error', 'Customer name is required.');
  end if;

  if length(trim(coalesce(p_customer_phone, ''))) < 10 then
    return jsonb_build_object('success', false, 'error', 'Valid 10-digit mobile number is required.');
  end if;

  select * into v_plot
  from public.plbk_plots
  where id = p_plot_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Plot not found.');
  end if;

  if v_plot.status = 'booked' then
    return jsonb_build_object('success', false, 'error', 'This plot is already booked.');
  end if;

  if v_plot.status <> 'held'
     or v_plot.held_by_session is distinct from p_session_id
     or v_plot.hold_token is distinct from p_hold_token then
    return jsonb_build_object('success', false, 'error', 'Your hold on this plot is no longer valid. Please re-select the plot.');
  end if;

  if v_plot.hold_expires_at is null or v_plot.hold_expires_at <= now() then
    update public.plbk_plots
    set status = 'available', held_by_session = null, hold_token = null, hold_expires_at = null, updated_at = now()
    where id = p_plot_id;
    return jsonb_build_object('success', false, 'error', 'Your 5-minute hold expired before confirmation. Please hold the plot again.');
  end if;

  v_ref := 'BP-' || to_char(now(), 'YYYY') || '-' || upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.plbk_bookings (
    booking_ref, layout_id, plot_id,
    customer_name, customer_phone, customer_email,
    customer_address, id_proof_last4, token_amount,
    total_price, notes, status
  )
  values (
    v_ref, v_plot.layout_id, v_plot.id,
    trim(p_customer_name), trim(p_customer_phone), trim(coalesce(p_customer_email, '')),
    trim(coalesce(p_customer_address, '')), trim(coalesce(p_id_proof_last4, '')),
    greatest(0, coalesce(p_token_amount, 0)),
    v_plot.total_price, trim(coalesce(p_notes, '')), 'confirmed'
  )
  returning * into v_booking;

  update public.plbk_plots
  set
    status = 'booked',
    held_by_session = null,
    hold_token = null,
    hold_expires_at = null,
    updated_at = now()
  where id = p_plot_id
  returning * into v_plot;

  return jsonb_build_object(
    'success', true,
    'booking', to_jsonb(v_booking),
    'plot', to_jsonb(v_plot)
  );
exception
  when unique_violation then
    return jsonb_build_object('success', false, 'error', 'This plot was just booked by another user.');
end;
$$;

create or replace function public.plbk_admin_update_plot(
  p_plot_id uuid,
  p_new_status text default null,
  p_new_price_per_sqft numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plot public.plbk_plots%rowtype;
begin
  select * into v_plot
  from public.plbk_plots
  where id = p_plot_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Plot not found.');
  end if;

  if p_new_status is not null and p_new_status not in ('available', 'blocked') then
    return jsonb_build_object('success', false, 'error', 'Admin can only set status to available or blocked.');
  end if;

  if p_new_status in ('available', 'blocked') and v_plot.status = 'booked' then
    update public.plbk_bookings
    set status = 'cancelled'
    where plot_id = p_plot_id and status = 'confirmed';
  end if;

  update public.plbk_plots
  set
    status = coalesce(p_new_status, status),
    price_per_sqft = coalesce(p_new_price_per_sqft, price_per_sqft),
    held_by_session = case when p_new_status is not null then null else held_by_session end,
    hold_token = case when p_new_status is not null then null else hold_token end,
    hold_expires_at = case when p_new_status is not null then null else hold_expires_at end,
    updated_at = now()
  where id = p_plot_id
  returning * into v_plot;

  return jsonb_build_object('success', true, 'plot', to_jsonb(v_plot));
end;
$$;

create or replace function public.plbk_admin_cancel_booking(p_booking_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.plbk_bookings%rowtype;
begin
  select * into v_booking
  from public.plbk_bookings
  where id = p_booking_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'Booking not found.');
  end if;

  update public.plbk_bookings
  set status = 'cancelled'
  where id = p_booking_id
  returning * into v_booking;

  update public.plbk_plots
  set
    status = 'available',
    held_by_session = null,
    hold_token = null,
    hold_expires_at = null,
    updated_at = now()
  where id = v_booking.plot_id;

  return jsonb_build_object('success', true, 'booking', to_jsonb(v_booking));
end;
$$;

create or replace function public.plbk_admin_create_layout(
  p_layout jsonb,
  p_plots jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_layout public.plbk_layouts%rowtype;
  v_plot jsonb;
begin
  insert into public.plbk_layouts (
    name, slug, developer_name, location, city, state,
    approval_type, rera_number, total_acres, base_price_per_sqft,
    description, amenities, svg_width, svg_height, features, status
  )
  values (
    p_layout->>'name',
    p_layout->>'slug',
    coalesce(p_layout->>'developer_name', 'Stone & Acres Plot Developers'),
    p_layout->>'location',
    p_layout->>'city',
    p_layout->>'state',
    coalesce(p_layout->>'approval_type', 'DTCP & RERA Approved'),
    coalesce(p_layout->>'rera_number', 'RERA/2026/001'),
    coalesce((p_layout->>'total_acres')::numeric, 5.0),
    coalesce((p_layout->>'base_price_per_sqft')::numeric, 2500),
    coalesce(p_layout->>'description', ''),
    coalesce(array(select jsonb_array_elements_text(p_layout->'amenities')), '{}'),
    coalesce((p_layout->>'svg_width')::integer, 960),
    coalesce((p_layout->>'svg_height')::integer, 640),
    coalesce(p_layout->'features', '[]'::jsonb),
    coalesce(p_layout->>'status', 'active')
  )
  returning * into v_layout;

  for v_plot in select * from jsonb_array_elements(p_plots) loop
    insert into public.plbk_plots (
      layout_id, plot_number, block, area_sqft, dimensions,
      facing, is_corner, road_width_ft, price_per_sqft, status,
      svg_x, svg_y, svg_width, svg_height
    )
    values (
      v_layout.id,
      v_plot->>'plot_number',
      coalesce(v_plot->>'block', 'A'),
      (v_plot->>'area_sqft')::numeric,
      v_plot->>'dimensions',
      v_plot->>'facing',
      coalesce((v_plot->>'is_corner')::boolean, false),
      coalesce((v_plot->>'road_width_ft')::integer, 30),
      (v_plot->>'price_per_sqft')::numeric,
      coalesce(v_plot->>'status', 'available'),
      (v_plot->>'svg_x')::numeric,
      (v_plot->>'svg_y')::numeric,
      (v_plot->>'svg_width')::numeric,
      (v_plot->>'svg_height')::numeric
    );
  end loop;

  return jsonb_build_object('success', true, 'layout', to_jsonb(v_layout));
end;
$$;

grant execute on function public.plbk_release_expired_holds() to anon, authenticated;
grant execute on function public.plbk_hold_plot(uuid, text, integer) to anon, authenticated;
grant execute on function public.plbk_release_plot_hold(uuid, text, uuid) to anon, authenticated;
grant execute on function public.plbk_confirm_plot_booking(uuid, text, uuid, text, text, text, text, text, numeric, text) to anon, authenticated;
grant execute on function public.plbk_admin_update_plot(uuid, text, numeric) to anon, authenticated;
grant execute on function public.plbk_admin_cancel_booking(uuid) to anon, authenticated;
grant execute on function public.plbk_admin_create_layout(jsonb, jsonb) to anon, authenticated;
