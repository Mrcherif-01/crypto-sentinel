# Public track record: what it does and how to set it up

Concept and design: Cherif. Code written with Claude.

## What it does, in plain words

1. **Every real forecast is saved.** When the site makes a stock forecast (a visitor pressed *Forecast*, or the daily auto-forecast ran), the server saves it: the stock, the date, the price that day, the horizon (1, 3, 6 or 12 months), the end date, the verdict (UP / DOWN / STABLE), the confidence, what Gemini and Groq each said, and what a simple "momentum" rule said.
2. **It is scored automatically when its time is up.** Every morning a job (Vercel Cron) looks for forecasts whose end date has passed. It downloads the real prices, compares the price at the end date with the price on the forecast day, and marks the forecast right or wrong. It uses the same "stable" band the AIs were given (for example ±4%).
3. **The results are public.** `/track-record` shows how often the AIs were right overall and one by one. It compares them with two rules that use no AI ("momentum" and "always UP"), and shows how many results there are and how uncertain the numbers still are. Every win and loss is listed and can be downloaded as a CSV file. Each forecast card also says when that forecast will be scored.

**It is fully automatic.** Nobody has to do anything after the setup below. There is nothing to approve and no manual step.

### Why the page is empty at first, and what fills it

A forecast can only be judged after its horizon. So the page stays honestly empty until the first forecasts reach their end date. It never shows made-up numbers.

- To get results sooner, the **daily auto-forecast** forecasts the 24 featured stocks at **1 month and 3 months**. The first real results arrive about **one month** after setup, and 3-month results after about three months.
- Below 30 results the page says plainly that it is too early to judge.

### The rules that keep it honest

- Only forecasts made by the site's own server are saved. There is no way to send one in, edit one or delete one from the website.
- **One open forecast per stock and horizon.** While a 3-month AAPL forecast is waiting for its result, new 3-month AAPL forecasts are shown but not counted. Nobody can inflate the numbers by asking about the same stock again and again.
- Stocks that stop trading are listed as "not scored". They are never hidden.
- Demo forecasts (`DEMO_MODE`) are never saved.

## Setup on Vercel (about 10 minutes)

### 1. Create the free database (Upstash Redis)

Either way below works.

- **From Vercel:** open the project, go to **Storage**, click **Create Database** (or Marketplace), pick **Upstash for Redis**, choose the free plan and connect it to this project. Vercel adds the variables itself. They may be called `KV_REST_API_URL` and `KV_REST_API_TOKEN`, and the code accepts those names too.
- **From upstash.com:** create a free account, create a **Redis** database, open it and copy the **REST URL** and **REST TOKEN**. In Vercel, under **Settings → Environment Variables**, add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

The same database also holds the forecast cache and rate limits, so this one step improves the whole site.

### 2. Add the secret for the daily jobs

In Vercel, under **Settings → Environment Variables**, add:

| Name | Value |
|---|---|
| `CRON_SECRET` | a long random string, at least 16 characters (for example from a password generator) |

Vercel sends this secret to the daily jobs on its own. Without it, the jobs refuse to run, so nobody else can trigger them.

### 3. Optional settings

| Name | Default | What it does |
|---|---|---|
| `AUTO_FORECAST` | on | set to `0` to switch off the daily auto-forecast |
| `AUTO_FORECAST_HORIZONS` | `1,3` | horizons the auto-forecast uses |
| `AUTO_FORECAST_PER_RUN` | `4` | forecasts per daily run (maximum 8) |
| `FORECAST_DAILY_LIMIT` | `300` | site-wide new forecasts per day; the auto-forecast never uses more than half |

### 4. Redeploy

After adding variables, redeploy (Deployments → ⋯ → Redeploy) so they take effect. The two daily jobs come from `vercel.json`, and you can see them under **Settings → Cron Jobs**:

| Job | When (UTC) | What |
|---|---|---|
| `/api/track/score` | every day around 06:30 | scores forecasts whose end date has passed |
| `/api/track/auto` | Monday to Friday around 21:30, after the US close | auto-forecasts a few featured stocks |

On the free Hobby plan, Vercel runs each job once a day and can start it anywhere within that hour. That is fine here.

## Check that it works today (no need to wait 3 months)

1. Open **`/track-record/check`** on the site (it is hidden from search engines) and paste the `CRON_SECRET`.
2. Click **1. Check status.** It shows whether the database answers, which AI keys are set, how many forecasts are saved or waiting, and when each daily job last ran.
3. Click **2. Run the self-test.** It saves a *test* forecast dated 45 days ago with a 1-month horizon, downloads real prices, scores it, and saves and reads back the result. Each step shows ✅ or ❌. Test forecasts use separate keys, expire after one day and never appear in the public numbers.
4. To make sure real forecasts are being saved, open any stock page and press **Forecast**. The card should say *"This forecast is saved as it is and will be scored in public on …"*. `/track-record` should then count it under "Waiting for result".
5. The next day, **Check status** should show a "Last scoring run". After the first weekday evening it should show a "last run" for the auto-forecast too.

If something is wrong, the status check says what to fix in plain words. For example: "Upstash Redis is not set", "No AI key", or "the daily scoring job has not run yet".

## How much free AI quota it uses

One forecast is 2 AI votes plus 1 short write-up. The first time a stock is forecast there is also one company-history summary, which is then cached for 90 days. The auto-forecast makes at most 4 forecasts per weekday, so about 12 to 16 AI calls a day at most. That is under 3% of Gemini Flash-Lite's free ~500 requests a day and Groq's ~1,000. It also stops once the day's forecasts reach half of `FORECAST_DAILY_LIMIT`, so visitors always keep the other half. (Free-tier limits change; checked December 2026.)

Because of the one-open-forecast rule, each featured stock is forecast again only after its previous result is in. At first, the 48 pairs (24 stocks × 2 horizons) take about two to three weeks to fill. After that there are only a few new auto-forecasts a week.

## Where the data lives

- Upstash Redis, keys starting with `ms:track:`. Records never expire. The Supabase database is not touched.
- Public, read-only: `/api/track/stats` (JSON) and `/api/track/export` (CSV).
- Owner only (needs `CRON_SECRET`): `/api/track/score`, `/api/track/auto`, `/api/track/health`, `/api/track/selftest`.

Keep the Upstash token and `CRON_SECRET` secret. Anyone with the Upstash token could edit records directly.
