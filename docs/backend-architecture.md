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


## Authentication API

- `POST /api/auth/signup` — create an email/password account; returns whether email confirmation is required.
- `POST /api/auth/login` — verify email/password and establish the SSR cookie session.
- `POST /api/auth/logout` — revoke the current session.
- `GET /api/auth/me` — return the minimal current-user profile.
- `POST /api/auth/oauth` — initiate Google OAuth and return the provider authorization URL.
- `GET /auth/callback` — exchange the PKCE authorization code for a session.

The browser should call these same-origin endpoints. Do not send access tokens or user IDs in request bodies. The server derives identity from the Supabase session.

## Supabase Auth dashboard configuration

For local development, set the Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the allowed redirect URLs. For production, add the exact deployed domain's `/auth/callback` URL and set the production Site URL. Do not use a wildcard redirect in production unless there is a deliberate reason.

To enable Google sign-in:
1. Enable Google in Supabase Authentication -> Sign In / Providers.
2. Add the OAuth client ID and secret issued by Google.
3. Register the Supabase project's Auth callback URL shown in the Supabase provider settings as an authorized redirect URI in Google Cloud.
4. Keep the application redirect URL in Supabase's allowed redirect list.

Email confirmation behavior is controlled by the Supabase Auth email settings. Test signup with confirmation enabled before production.
