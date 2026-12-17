-- Crypto Sentinel clean initial schema. Intended for a NEW Supabase project.
create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.assets (
  symbol text primary key,
  name text not null,
  asset_type text not null default 'crypto' check (asset_type = 'crypto'),
  base_asset text,
  quote_asset text,
  provider text not null default 'binance',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Main portfolio',
  currency text not null default 'USD',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create unique index portfolios_one_default_per_user on public.portfolios(user_id) where is_default;

-- Ledger model: holdings are derived from buy/sell transactions, not mutable JSON.
create table public.portfolio_transactions (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_symbol text not null references public.assets(symbol),
  side text not null check (side in ('buy', 'sell')),
  quantity numeric(30,12) not null check (quantity > 0),
  unit_price numeric(30,12) not null check (unit_price >= 0),
  fee numeric(30,12) not null default 0 check (fee >= 0),
  executed_at timestamptz not null default now(),
  note text,
  created_at timestamptz not null default now(),
  constraint portfolio_transactions_owner_fk foreign key (user_id, portfolio_id)
    references public.portfolios(user_id, id) on delete cascade
);
create index portfolio_transactions_user_time_idx on public.portfolio_transactions(user_id, executed_at desc);
create index portfolio_transactions_portfolio_asset_idx on public.portfolio_transactions(portfolio_id, asset_symbol);

create table public.watchlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_symbol text not null references public.assets(symbol),
  created_at timestamptz not null default now(),
  unique (user_id, asset_symbol)
);

create table public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_symbol text not null references public.assets(symbol),
  condition text not null check (condition in ('above', 'below')),
  target_price numeric(30,12) not null check (target_price > 0),
  is_active boolean not null default true,
  triggered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index price_alerts_active_idx on public.price_alerts(asset_symbol, target_price) where is_active;

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null,
  title text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index activity_events_user_time_idx on public.activity_events(user_id, created_at desc);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  model text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint ai_messages_owner_fk foreign key (user_id, conversation_id)
    references public.ai_conversations(user_id, id) on delete cascade
);
create index ai_messages_conversation_time_idx on public.ai_messages(conversation_id, created_at asc);

create table public.news_articles (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_id text,
  title text not null,
  url text not null,
  summary text,
  source_name text,
  image_url text,
  published_at timestamptz,
  asset_symbols text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (provider, external_id)
);
create index news_articles_published_idx on public.news_articles(published_at desc);

-- Updated-at triggers.
do $$
declare t text;
begin
  foreach t in array array['profiles','assets','portfolios','price_alerts','ai_conversations'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', 'set_' || t || '_updated_at', t);
  end loop;
end $$;

-- Create a profile whenever Supabase Auth creates a user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  ) on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- RLS on every exposed table.
alter table public.profiles enable row level security;
alter table public.assets enable row level security;
alter table public.portfolios enable row level security;
alter table public.portfolio_transactions enable row level security;
alter table public.watchlist_items enable row level security;
alter table public.price_alerts enable row level security;
alter table public.activity_events enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.news_articles enable row level security;

create policy profiles_read_self on public.profiles for select to authenticated using (auth.uid() = id);
create policy profiles_update_self on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy assets_read on public.assets for select to anon, authenticated using (true);
create policy news_read on public.news_articles for select to anon, authenticated using (true);

create policy portfolios_read_self on public.portfolios for select to authenticated using (auth.uid() = user_id);
create policy portfolios_insert_self on public.portfolios for insert to authenticated with check (auth.uid() = user_id);
create policy portfolios_update_self on public.portfolios for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy portfolios_delete_self on public.portfolios for delete to authenticated using (auth.uid() = user_id);

create policy transactions_read_self on public.portfolio_transactions for select to authenticated using (auth.uid() = user_id);
create policy transactions_insert_self on public.portfolio_transactions for insert to authenticated with check (auth.uid() = user_id);
create policy transactions_update_self on public.portfolio_transactions for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy transactions_delete_self on public.portfolio_transactions for delete to authenticated using (auth.uid() = user_id);

create policy watchlist_read_self on public.watchlist_items for select to authenticated using (auth.uid() = user_id);
create policy watchlist_insert_self on public.watchlist_items for insert to authenticated with check (auth.uid() = user_id);
create policy watchlist_delete_self on public.watchlist_items for delete to authenticated using (auth.uid() = user_id);

create policy alerts_read_self on public.price_alerts for select to authenticated using (auth.uid() = user_id);
create policy alerts_insert_self on public.price_alerts for insert to authenticated with check (auth.uid() = user_id);
create policy alerts_update_self on public.price_alerts for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy alerts_delete_self on public.price_alerts for delete to authenticated using (auth.uid() = user_id);

create policy activity_read_self on public.activity_events for select to authenticated using (auth.uid() = user_id);
create policy activity_insert_self on public.activity_events for insert to authenticated with check (auth.uid() = user_id);

create policy conversations_read_self on public.ai_conversations for select to authenticated using (auth.uid() = user_id);
create policy conversations_insert_self on public.ai_conversations for insert to authenticated with check (auth.uid() = user_id);
create policy conversations_update_self on public.ai_conversations for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy conversations_delete_self on public.ai_conversations for delete to authenticated using (auth.uid() = user_id);

create policy messages_read_self on public.ai_messages for select to authenticated using (auth.uid() = user_id);
create policy messages_insert_self on public.ai_messages for insert to authenticated with check (auth.uid() = user_id);
create policy messages_delete_self on public.ai_messages for delete to authenticated using (auth.uid() = user_id);

grant select, update on public.profiles to authenticated;
grant select on public.assets, public.news_articles to anon, authenticated;
grant select, insert, update, delete on public.portfolios, public.portfolio_transactions, public.price_alerts, public.ai_conversations to authenticated;
grant select, insert, delete on public.watchlist_items, public.ai_messages to authenticated;
grant select, insert on public.activity_events to authenticated;
