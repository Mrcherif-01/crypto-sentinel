-- Crypto Sentinel cloud workspace and account activity.
-- Run this script in Supabase Dashboard -> SQL Editor.
-- Safe to re-run: existing user_workspace rows are preserved.

create table if not exists public.user_workspace (
  user_id uuid primary key references auth.users(id) on delete cascade,
  portfolio jsonb not null default '[]'::jsonb,
  alerts jsonb not null default '[]'::jsonb,
  selected_asset text not null default 'BTCUSDT',
  activity_history jsonb not null default '[]'::jsonb,
  ai_history jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_workspace
  add column if not exists selected_asset text not null default 'BTCUSDT',
  add column if not exists activity_history jsonb not null default '[]'::jsonb,
  add column if not exists ai_history jsonb not null default '[]'::jsonb;

alter table public.user_workspace enable row level security;

drop policy if exists "Users can read their own workspace" on public.user_workspace;
create policy "Users can read their own workspace"
  on public.user_workspace for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own workspace" on public.user_workspace;
create policy "Users can insert their own workspace"
  on public.user_workspace for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own workspace" on public.user_workspace;
create policy "Users can update their own workspace"
  on public.user_workspace for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.user_workspace to authenticated;
