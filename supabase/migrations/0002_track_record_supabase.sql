-- Durable storage for Crypto Sentinel's public AI forecast track record.
-- Apply this migration to the existing Supabase project (safe additive migration).
create table if not exists public.track_kv (
  key text primary key,
  value text not null,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.track_zset (
  set_key text not null,
  member text not null,
  score double precision not null,
  created_at timestamptz not null default now(),
  primary key (set_key, member)
);

create index if not exists track_zset_score_idx
  on public.track_zset (set_key, score asc);
create index if not exists track_zset_score_desc_idx
  on public.track_zset (set_key, score desc);

alter table public.track_kv enable row level security;
alter table public.track_zset enable row level security;

-- Only the server's service-role client can access these tables. No anon/authenticated policies.
revoke all on public.track_kv, public.track_zset from anon, authenticated;
grant select, insert, update, delete on public.track_kv, public.track_zset to service_role;

-- Atomic SET-if-absent, with optional expiry, for forecast de-duplication locks.
create or replace function public.track_kv_set_nx(
  p_key text,
  p_value text,
  p_ttl_seconds integer default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_key text;
begin
  insert into public.track_kv(key, value, expires_at, updated_at)
  values (
    p_key,
    p_value,
    case when p_ttl_seconds is null then null else now() + make_interval(secs => greatest(1, p_ttl_seconds)) end,
    now()
  )
  on conflict (key) do update
    set value = excluded.value,
        expires_at = excluded.expires_at,
        updated_at = now()
    where public.track_kv.expires_at is not null
      and public.track_kv.expires_at <= now()
  returning key into inserted_key;

  return inserted_key is not null;
end;
$$;

revoke all on function public.track_kv_set_nx(text, text, integer) from public, anon, authenticated;
grant execute on function public.track_kv_set_nx(text, text, integer) to service_role;

notify pgrst, 'reload schema';
