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

## Track record integrity

- Records are written only by the server, inside the forecast pipeline, from its own result. There is no API that accepts a forecast, an outcome or any visitor text; the only visitor input in a record is the ticker, validated before the forecast ran. The company name from Yahoo is stripped of markup characters.
- Each record is written once (`SET NX`); the daily job only adds the outcome. One open forecast per stock and horizon stops anyone from inflating the numbers by repeating the same stock.
- `/api/track/score` runs only with `Authorization: Bearer $CRON_SECRET` (constant-time compare, 16+ characters); without the variable it refuses.
- `/api/track/stats` and `/api/track/export` are read-only, rate-limited and CDN-cached; the CSV escapes cells so they cannot run as spreadsheet formulas.
- Anyone with the Upstash token could edit records. Keep it server-side only.

## Security review, December 2026 (local build, attacks and fixes)

Tried against a local production build: forged cron and owner calls, rate-limit dodging, origin spoofing, ticker and query injection, oversized and malformed bodies, prototype-pollution keys, XSS through URLs, tickers and stored names, CSV formula injection, secrets in the client bundle and git history, and a dependency audit.

Fixed:
- **Fake `X-Forwarded-For` dodged every rate limit** when the app was not behind Vercel. Proxy headers are now trusted only on Vercel (`VERCEL=1`, which overwrites them) or with `TRUST_PROXY=1`. IPv6 addresses are counted per /64 block.
- **A spoofed `X-Forwarded-Host` passed the same-origin check** (scripts only, browsers cannot set it). Now it is only read behind a trusted proxy.
- **Made-up tickers used up the site-wide daily forecast quota.** The ticker is now checked against real prices before anything is counted.
- **Floods spent a shared-store (Upstash) command per request.** A local per-instance count now refuses obvious floods first.
- **Raw provider error text could reach the page.** Unknown errors now show a generic message, and anything shaped like an API key is redacted in stored details.
- **Without Upstash, cards said "saved" although nothing was kept.** They now say the forecast is not part of the track record.
- Extra headers: `Content-Security-Policy` (frame-ancestors, base-uri, object-src, form-action), `Strict-Transport-Security`, `Cross-Origin-Opener-Policy`. Custom quote lists have a tighter limit (20/min). The scoring job's timing now fits Vercel's 60 s with room to spare.

Held up already: cron/owner secret (constant-time, no query-string secret, wrong case or one character off refused), ticker validation, 2 KB body cap, cross-site and `Origin: null` refusal, React escaping, escaped chart SVG, `</script>`-safe JSON-LD, CSV formula escaping, no keys in the client bundle or git history.

Residual risks:
- Dependency audit: `postcss` (bundled inside Next.js 15, build time only, processes our own CSS) and `tinypool` (Vitest, dev only). The fixes need Next 16 / Vitest 5, which are breaking upgrades; neither is reachable by visitors.
- A full script-restricting CSP is not enabled (it could break TradingView and Supabase); see below.
- Many IP addresses can still share out the per-visitor limits; the site-wide daily cap bounds the cost to one day of free quota.
- AI text shown on cards can be steered by text in news or Wikipedia (prompt injection). It is shown as plain text, never as HTML or links, numbers are checked against our data, and the track record only stores UP/DOWN/STABLE and confidence.
- Yahoo prices are unofficial; a wrong or missing price would affect a score. Missing prices are listed as "not scored".

## Reporting

Please report security issues privately to the repository owner, not in a public issue.

## Optional hardening (not enabled)

A Content-Security-Policy that fits the current site, to add to `next.config.ts` after testing on a preview deployment:

```
default-src 'self'; script-src 'self' 'unsafe-inline' https://s3.tradingview.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-src https://*.tradingview.com https://www.tradingview-widget.com https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'
```
