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
- Optional Supabase authentication and cloud workspace persistence across devices (portfolio, alerts, selected asset, recent activity and AI question history).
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
4. In **SQL Editor**, run the complete `supabase/schema.sql` script. It creates or upgrades the `user_workspace` table and row-level security policies so each signed-in user can access only their own portfolio, alerts, selected asset and activity history.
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
