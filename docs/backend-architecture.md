# Crypto Sentinel — Backend v1

## Goal
Replace the legacy JSON workspace with a normalized, user-scoped backend. The frontend remains Next.js; backend responsibilities live in server-side Route Handlers and service modules.

## Stack
- Next.js 15 App Router + TypeScript
- Supabase Auth with cookie-based SSR sessions
- Supabase PostgreSQL with Row Level Security (RLS)
- Binance public market endpoints for crypto market data
- Groq API for server-side AI analysis
- Vercel deployment

## Request flow
1. Browser components call same-origin `/api/*` endpoints.
2. Each Route Handler creates a request-scoped Supabase server client.
3. The handler verifies the current user with Supabase Auth.
4. A service validates input and applies business rules.
5. Supabase queries run under the authenticated user and RLS.
6. The API returns typed JSON.

## Planned layout
```text
app/api/{health,market,portfolio,watchlist,alerts,news,ai}/
lib/{auth,validators,services,repositories,providers}/
lib/supabase/{client,server}.ts
supabase/migrations/0001_initial_schema.sql
```

## Data model
- profiles: public profile linked to auth.users.
- assets: canonical crypto-pair metadata.
- portfolios: one or more user-owned portfolio containers.
- portfolio_transactions: buy/sell ledger; holdings are derived from transactions.
- watchlist_items: unique user/asset pairs.
- price_alerts: user-owned price conditions.
- activity_events: cross-device activity timeline.
- ai_conversations and ai_messages: persistent AI history.
- news_articles: normalized public news cache.

## Security
- RLS enabled on every public table.
- User-owned rows are scoped to auth.uid().
- Public roles can read assets and cached news only.
- Never expose a service-role/secret key to browser code.
- Derive user_id from the verified session, never from request JSON.
- Provider calls and AI prompts execute server-side.
- Add rate limits to expensive AI and alert endpoints before production.

## Fresh database setup
1. Create a NEW Supabase project for the rebuild.
2. Run `supabase/migrations/0001_initial_schema.sql` in its SQL Editor.
3. Confirm tables and RLS policies exist.
4. Configure local and Vercel environment variables.
5. Configure Supabase Auth Site URL and redirect URLs.

Do not run this initial schema against the legacy database unless you explicitly intend to combine schemas. The rebuild assumes a separate, empty Supabase project.

## Implementation sequence
1. Foundation: environment, SSR clients, session refresh, schema.
2. Auth API and protected-route helpers.
3. Market data provider and API.
4. Portfolio ledger and derived balances.
5. Watchlist and alerts.
6. News ingestion/cache.
7. AI conversations and analysis.
8. Integration tests, rate limits, observability and deployment.

## Key decision
Portfolio holdings are not stored as mutable JSON. They are derived from the transaction ledger, which supports auditable history, realized/unrealized P&L, and reliable exports.
