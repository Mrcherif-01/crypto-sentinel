# Crypto Sentinel
It's available here : https://crypto-sentinel-4xsc.vercel.app/

AI-assisted cryptocurrency market monitoring built with Next.js, Binance public market data, publisher RSS feeds and Groq.

## Project package

The full application package is provided in the repository's downloadable release archive. Extract the `crypto-sentinel` folder and run it locally.

## Features in this version

- Live BTC, ETH, SOL, BNB, XRP and ADA market data from Binance Spot.
- Selectable price chart and market candles.
- Watchlist, portfolio tracker and threshold alerts.
- Publisher RSS headlines.
- Multi-agent market analysis using Groq: Market, News, Risk, Scenario and Coordinator roles.
- A small keyword-based retrieval knowledge base for the AI assistant.
- Optional Supabase authentication and cloud workspace persistence.
- Server-side API routes keep the Groq key out of browser code.

## Requirements

- Node.js 20.9+
- A Groq API key for AI analysis and chat.
- Optional Supabase project for account-based cloud sync.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Environment variables

```env
GROQ_API_KEY=your_server_side_groq_key
GROQ_MODEL=openai/gpt-oss-20b
AI_AGENT_MODE=multi
NEXT_PUBLIC_SITE_URL=https://your-deployed-domain.vercel.app
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Never commit `.env.local` or expose `GROQ_API_KEY` in a `NEXT_PUBLIC_` variable.

## Supabase authentication and per-user workspace

1. Create a Supabase project.
2. In **Project Settings → API**, copy the Project URL and publishable key.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to Vercel Environment Variables, then redeploy.
4. In **SQL Editor**, run the complete `supabase/schema.sql` script. It creates the `user_workspace` table and row-level security policies so each signed-in user can access only their own portfolio and alerts.
5. In **Authentication → Providers**, enable **Email** and **Google**.
6. For Google, create a Google OAuth Web application in Google Cloud Console. Add the Supabase OAuth callback URL shown in the Supabase Google provider settings to the Google client Authorized redirect URIs, then paste the Google Client ID and Client Secret into Supabase.
7. In **Authentication → URL Configuration**, set the Site URL to `https://crypto-sentinel-4xsc.vercel.app` and add that URL plus `http://localhost:3000` to the allowed redirect URLs.
8. Redeploy the Vercel project after setting environment variables. Email sign-up may require email confirmation depending on your Supabase Auth settings.

## Deploy

Import the repository into Vercel, keep the Next.js preset and root directory `./`, add the environment variables, and deploy.

## Important limitations

- Market data is Binance Spot only, not all exchanges or derivatives.
- RSS claims are not independently verified.
- Retrieval is keyword-based, not a vector database.
- Price alerts run in the open browser tab; they are not background push notifications.
- The in-memory request limiter is best-effort per serverless instance. Add shared rate limiting and monitoring before broad public traffic.
- Portfolio values are estimates, not brokerage or trading execution.
- AI scenarios are informational, not personalized investment advice or guaranteed forecasts.

## Stocks & AI forecast

Worldwide stocks next to crypto, and one AI forecast per stock.

- `/stocks`: 24 featured stocks (US, Europe, Asia and more) with live prices, plus a search bar over every listed stock (Yahoo Finance symbols such as `AAPL`, `MC.PA`, `7203.T`).
- `/stocks/<TICKER>`: live chart and a **Forecast** button (1, 3, 6 or 12 months). Google Gemini and Groq read the stock's whole price history, its company story (Wikipedia) and 90 days of headlines, then vote up, down or stable. Every number an AI quotes is checked against the real data; invented claims are hidden. The card gives a plain-words summary, a trader view (trend, RSI, support/resistance, invalidation), a track-record check of simple rules, and each AI's answer.
- `/track-record`: the public track record. Every real forecast is saved when it is made and scored by a daily job once its horizon ends: hit rate overall and per AI, compared with the momentum rule and "always up", with sample sizes and 95% ranges. Empty until the first forecast matures; never filled with made-up numbers. Each forecast card shows a small track-record strip.
- `/welcome`: animated landing page presenting the whole platform.
- The dashboard has a new "Stocks & AI forecast" section and the top navigation has "Stocks & forecast" and "Discover".

**The AI makes an estimate. The decision is yours.** Forecasts are not financial advice; the warning is shown on every page and must be acknowledged before the first forecast.

Credits: the stocks and forecast concept and design are by **Cherif**; the code was written with Claude under Cherif's direction. Details: [docs/CREDITS-STOCKS-FORECAST.md](docs/CREDITS-STOCKS-FORECAST.md).

### Extra environment variables (Vercel → Project → Settings → Environment Variables)

| Variable | Needed | What for |
|---|---|---|
| `GEMINI_API_KEY` | yes | Gemini, one of the two forecast AIs |
| `GROQ_API_KEY` | already set | Groq, used by the crypto AI desk and the forecast |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | recommended, **required for the track record** | shared cache and rate limits across Vercel instances, and the durable store for saved forecasts (free Upstash Redis) |
| `CRON_SECRET` | for the track record | random string, 16+ characters. Vercel Cron sends it to the daily jobs (`vercel.json`); it also unlocks the owner check page `/track-record/check` |
| `AUTO_FORECAST`, `AUTO_FORECAST_HORIZONS`, `AUTO_FORECAST_PER_RUN` | optional | daily auto-forecast of the 24 featured stocks (on by default, `0` = off; `1,3` months; 4 per run) |
| `FORECAST_DAILY_LIMIT` | optional | max new forecasts per day for the whole site (default 300) |
| `GEMINI_MODEL`, `FORECAST_GROQ_MODELS` | optional | model lists, tried in order |
| `LOGO_DEV_TOKEN` | optional | sharper company logos |

Never put these in `NEXT_PUBLIC_` variables. `DEMO_MODE=1` (simulated data, fake AIs) is for local previews only.

### How it runs on Vercel

- The forecast route (`/api/forecast`) streams progress and finishes within 60 seconds (`maxDuration = 60`): 18 s per AI, slow AIs skipped, company history summaries finished in the background with `after()`.
- Nothing is written to disk: caches and rate limits live in memory, or in Upstash when configured. A stock forecast is reused for the rest of the day by every visitor.
- Every new API route is rate-limited per visitor and refuses cross-site POSTs; `/api/ai` and `/api/brief` got the same limits. See [docs/SECURITY-STOCKS-FORECAST.md](docs/SECURITY-STOCKS-FORECAST.md).

### Public track record

Setup guide for the site owner (Upstash, Vercel variables, cron jobs, how to check it works today): [docs/TRACK-RECORD-SETUP.md](docs/TRACK-RECORD-SETUP.md).

- Storage: Upstash Redis (the same database as the cache; Supabase is untouched). Records have no expiry. Keys start with `ms:track:`.
- Saved: ticker, date and price of the forecast, horizon and end date, stable band, combined verdict and confidence, each AI's answer, and the momentum rule's answer. Only forecasts made by the server with at least one AI answer; demo forecasts never. No API writes records.
- One open forecast per stock and horizon: while one is waiting for its result, new ones for the same stock and horizon are shown but not counted (no pumping, no overlapping results).
- Auto-forecast (`/api/track/auto`, weekdays 21:30 UTC): up to 4 forecasts of the featured stocks per run, so results build up without visitors. Uses at most half of `FORECAST_DAILY_LIMIT`.
- Owner tools (`CRON_SECRET`): `/track-record/check` page with a status check (`/api/track/health`) and an end-to-end self-test (`/api/track/selftest`) that stores a test forecast with separate keys and scores it on real prices.
- Daily job (`/api/track/score`, Vercel Cron 06:30 UTC): for each forecast whose end date has passed, downloads daily prices from Yahoo (split/dividend adjusted, start and end from one download), labels the real move with the same stable band, saves the outcome and recomputes the stats. A ticker with no end price after 21 days is listed as "not scored", never hidden.
- Stats: Wilson 95% interval per rate; AI vs rule compared with a paired sign test, and no conclusion below 30 results.
- `/api/track/stats` (JSON) and `/api/track/export` (CSV of every scored forecast) are public, read-only and rate-limited.
- Preview with made-up data: `DEMO_MODE=1` shows a clearly labelled demo record.

### Tests

```bash
npm test         # Vitest: forecaster, security, API routes, safe rendering
npm run typecheck
npm run build
```
