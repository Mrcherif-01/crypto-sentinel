# Security of the stocks & forecast additions

## What protects this site

- **Keys stay on the server.** `GEMINI_API_KEY`, `GROQ_API_KEY` and `UPSTASH_*` are only read inside API routes and `server-only` modules. They are never sent to the browser, never logged, and never included in forecast results. AI error messages shown to visitors are short, fixed sentences (raw provider replies stay on the server).
- **Abuse limits on every API route** (`lib/security.ts`): per-visitor limits per minute and per day, a site-wide daily cap on new forecasts (`FORECAST_DAILY_LIMIT`), and cross-site POSTs refused. The original `/api/ai` and `/api/brief` routes now have limits too. With Upstash configured, limits and caches are shared by all server instances.
- **Forecasts are cached for the day**, and concurrent requests for the same stock share one computation, so a popular stock costs one AI call per day.
- **Strict input validation:** tickers must match `^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$`, horizons are 1/3/6/12, search is 40 characters, request bodies are size-capped.
- **No SSRF:** the server only calls fixed hosts (Yahoo, Wikipedia, Wikidata, Google News, Gemini, Groq, Upstash). User input only appears URL-encoded in query strings or paths of those hosts.
- **No XSS:** AI text is rendered by React as text. The only HTML inserted is our own SVG chart built from numbers (dates escaped). Links from feeds must be `http(s)`.
- **Headers:** the existing next.config.ts headers (nosniff, X-Frame-Options DENY, referrer policy, Permissions-Policy) apply. A Content-Security-Policy is suggested below but not switched on, so the existing TradingView, YouTube and Supabase features keep working untouched.
- **Time limits:** every AI call, data fetch and the whole forecast have hard deadlines (forecast under 60 s).

## Known limits

- Without Upstash, limits and caches are per server instance (best effort on serverless).
- IP-based limits can be bypassed by someone rotating many IP addresses; the daily cap bounds the damage to one day of free quota.
- Yahoo Finance endpoints are unofficial and may block or rate-limit cloud servers.
- No code can be made impossible to copy once it is public. The licence, copyright notices and keeping keys server-side are the real protections. Keep the repository private if you do not want people to read it.

## Reporting

Please report security issues privately to the repository owner, not in a public issue.

## Optional hardening (not enabled)

A Content-Security-Policy that fits the current site, to add to `next.config.ts` after testing on a preview deployment:

```
default-src 'self'; script-src 'self' 'unsafe-inline' https://s3.tradingview.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-src https://*.tradingview.com https://www.tradingview-widget.com https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
```
