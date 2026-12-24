# Signalist

A full-stack stock market tracker. Sign up, search any stock, read live charts and company data, build a personal watchlist, practise trading with virtual money, watch an AI agent trade its own portfolio, and get an AI-written market news email every day based on what you follow.

**Live demo:** https://agentic-trading-six-puce.vercel.app/

## What it does

- **Market dashboard.** Market overview, stock heatmap, top stories and live market quotes on the home page, plus an FAQ on stock market basics.
- **Stock detail pages.** Each symbol gets a candlestick chart, a baseline chart, technical analysis, company profile and financials.
- **Search.** Press `Ctrl/Cmd + K` to open a command-palette search backed by the Finnhub API. Input is debounced by 300ms to keep API calls down.
- **Watchlist.** Add or remove stocks with one click. Each watchlist belongs to the signed-in user and is stored in MongoDB.
- **Price alerts.** Set "email me when INFY falls to ₹1,800" from any stock page. Whether it fires above or below is worked out from the live price. Alerts are checked every 5 minutes while markets are open, each one emails you once, and you manage them on the watchlist page. You can have up to 25 active alerts.
- **Ask about this stock.** A Gemini chat on every stock page that answers from the company's profile, financial ratios, a year of price history and the last 7 days of company news, and cites the articles it uses. It says what data it doesn't have instead of guessing, and doesn't give buy/sell calls. On Finnhub's free plan, profile, financials and news are only available for US listings, so NSE stocks get price data, sector and industry only. Limited to 8 questions a minute per user, and 500 characters per question.
- **Authentication.** Email and password sign up and sign in with session cookies. You must confirm your email address before you can sign in: the link is valid for one hour, and trying to sign in to an unconfirmed account sends a new one. Sign up also collects country, investment goals, risk tolerance and preferred industry.
- **Personalized emails.** Once your email is confirmed, a welcome email written by Gemini from your sign-up profile, plus a daily news digest built from the stocks on your watchlist (it falls back to general market news if your watchlist is empty).
- **Paper Trader** (`/paper-trader`). Start a virtual account with a budget of your choice and place your own buy and sell orders. You pick from a list of 12 NSE large caps, and orders fill at the live price fetched by the server (Yahoo Finance). You make every trade; no AI is involved. Includes:
  - **Stop-loss and take-profit rules** you can turn on and tune (default 5% / 10%). They are checked automatically every 5 minutes while markets are open, as well as when you refresh prices, so a stop-loss fires even when the page is closed.
  - **Performance chart** of portfolio value over time, with a point saved after every order, price refresh, deposit and automatic exit.
  - **Add funds** (up to ₹1 crore at a time) without the deposit counting as profit, or **reset** the account to start again.
  - **CSV export** of your trades and open positions.
  - Open positions revalued at live prices, with the time of each price, plus trade history with a detail view for each trade.
  - Everything is stored per user in MongoDB, so it follows you across devices.
- **AI Trader agent** (`/agent`). An autonomous agent that trades its own paper portfolio of NSE large caps. Each cycle fetches live prices (Yahoo Finance) and live market news (Finnhub), closes positions that hit their stop-loss or take-profit, and asks Gemini for new trades. Every Gemini trade is checked in code before it runs: only stocks on the agent's list, 10-25% of cash per buy, a per-stock cap, news links must match an article that was actually fetched, no re-buying a stock just stopped out, and at most one trade per stock and three trades per cycle. If Gemini is unavailable the agent makes no new trades. Open positions are also revalued every 5 minutes on weekdays by a background job, which closes any that hit their stop-loss or take-profit even when the page is closed (no Gemini call; new trades still only happen when a cycle runs). The page shows the agent's step-by-step log for the last cycle. Pick a strategy (see the table below), set your starting capital, run cycles by hand or on auto-pilot (every 60 seconds), and send a hypothetical breaking-news headline to see how it reacts. Trades and open positions can be exported as CSV. The portfolio is stored per user in MongoDB, separate from the Paper Trader account.
- **Learn section.** A stock market basics guide with Indian market examples (NSE, BSE, NIFTY 50, Sensex).
- **Engineering page.** An in-app write-up of the architecture, trade-offs and optimizations, at `/engineering`.
- **Privacy page.** What data the app stores and how it is used, at `/privacy`.

AI Trader strategy limits, enforced in code:

| Strategy | Stop-loss | Take-profit | Most of total capital in one stock |
| --- | --- | --- | --- |
| Balanced | 4% | 11% | 22% |
| Aggressive | 5% | 14% | 28% |
| Value | 4% | 8% | 22% |

## Tech stack

| Area | Tools |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, shadcn/ui, Radix UI |
| Database | MongoDB with Mongoose |
| Auth | Better Auth (MongoDB adapter, email and password) |
| Background jobs | Inngest (event-driven functions and two crons) |
| AI | Google Gemini (through Inngest for emails, and directly for the AI Trader and stock chat) |
| Email | Nodemailer |
| Market data | Finnhub API (search, company news, profiles, US quotes), Yahoo Finance (NSE quotes and price history), TradingView embedded widgets (charts) |
| Forms | React Hook Form |

## How it works

```
Browser
   |
Next.js App Router (Server Components + Server Actions)
   |-- Better Auth ------> MongoDB (users, sessions, rate limits)
   |-- Watchlist actions -> MongoDB (watchlist collection)
   |-- Finnhub actions ---> Finnhub REST API
   |-- Inngest events ----> background functions
   |                           |-- Gemini (email copy and news summaries)
   |                           |-- Nodemailer (delivery)
   |-- /api/paper-trader/trade -> live quote -> your order -> MongoDB
   |-- /api/paper-trader/scan --> live quotes -> stop-loss / take-profit rules -> MongoDB
   |-- /api/agent -------------> live quotes (Yahoo Finance) + Finnhub news -> Gemini -> safety checks -> MongoDB
```

A few decisions worth pointing out:

- **Server Actions instead of REST endpoints.** Watchlist and auth mutations run as Server Actions. Each one re-checks the session with `auth.api.getSession()` before touching the database.
- **Per-user data isolation.** Watchlist queries always filter by the session's `userId`, and a compound unique index on `userId + symbol` stops duplicate entries.
- **Async emails with Inngest.** Confirming your email address fires an `app/user.created` event. Inngest generates and sends the welcome email in the background with retries, so a slow Gemini or mail call never blocks the confirmation. The confirmation email itself is sent directly during sign up.
- **Rate-limited sign in and sign up.** Sign in allows 20 attempts per IP and 10 per email every 15 minutes; sign up allows 5 per IP and 3 per email every hour. The counters live in MongoDB, so the limits hold across serverless instances, and a TTL index deletes them when they expire.
- **Daily digest cron.** A scheduled function runs at `0 12 * * *` (12:00 UTC). It loads users with a confirmed email address, fetches news for each user's watchlist symbols, summarizes it with Gemini and sends the email. Send the `app/send.daily.news` event to run it by hand.
- **Price check cron.** `check-prices` runs every 5 minutes on weekdays (`*/5 * * * 1-5`, UTC), which covers NSE and US trading hours. It revalues paper trader and AI Trader positions and applies their stop-loss / take-profit rules (no Gemini calls), then checks price alerts. It only uses prices that traded since the last check, so off-hours runs write nothing. Saves use optimistic concurrency, so a background update and a user's own order can't overwrite each other. Send the `app/check.prices` event to run it by hand.
- **Caching.** Finnhub requests use Next.js `revalidate` (30 minutes for search, 5 minutes for digest news). `searchStocks` is wrapped in React `cache()` to dedupe calls in one render.
- **Connection reuse.** The Mongoose connection is cached on `global` so serverless invocations don't open a new connection every time.
- **Risk rules before AI.** In each AI Trader cycle, stop-loss and take-profit exits run first, then Gemini proposes new trades, and each one is checked in code before it executes.
- **Live prices, never invented ones.** Orders, price refreshes and AI Trader cycles all use live quotes fetched by the server. NSE stocks come from Yahoo Finance because Finnhub's free plan returns 403 for them, and US stocks come from Finnhub and are converted to INR. If a quote can't be fetched, the position keeps its last known price and a trade in that stock doesn't go through, and the app says so.
- **One base currency.** Both portfolios are kept in INR, and any USD quote is converted before money moves. The stocks you can trade today are all NSE-listed.
- **Charts offloaded to TradingView.** Chart rendering and price streaming happen client-side through TradingView widgets, so none of that load hits this server.

## Project structure

Paths are relative to `code/`, where the app lives. The rest of the repository (docs, journals, reports) is described in the [top-level README](https://github.com/VanditGupta0/Stock-Market-tracker#readme).

```
app/
  (auth)/            sign-in and sign-up pages
  (root)/            dashboard, stocks/[symbol], watchlist, paper-trader, agent, learn, engineering, privacy
  api/inngest/       Inngest serve endpoint
  api/auth/          Better Auth handler
  api/paper-trader/  paper-trader endpoints: orders, live quote, price refresh (scan), CSV export
  api/agent/         AI trader agent endpoint and CSV export
  api/stock-chat/    "Ask about this stock" chat endpoint
components/          UI, forms, TradingView widget wrapper, search, watchlist
  paper-trader/      paper-trader dashboard, order form, positions, trades, risk rules, performance chart
  agent/             thought stream, trade reasoning cards, breaking-news simulator
  stock-chat/        "Ask about this stock" chat panel
  alerts/            price alert button and list
database/            Mongoose connection and models (watchlist, price alerts, paper trader, risk settings, snapshots, AI trader portfolio, auth rate limits)
hooks/               useDebounce, useTradingViewWidget
lib/
  actions/           server actions (auth, watchlist, price alerts, finnhub, paper trader, risk settings)
  agent/             AI trader engine (Gemini + safety checks), strategies, stock list, currency conversion
  ai/                plain-text Gemini helper
  stock-chat/        company data gathered for the stock chat (profile, financials, price history, news)
  alerts/            price alert checks
  auth/              sign-in and sign-up rate limits
  data/              database reads for users and watchlists
  market/            live stock quotes (Yahoo Finance for NSE, Finnhub for US) and Finnhub news
  paper-trader/      order execution, stop-loss / take-profit rules, tradable stock list
  better-auth/       auth config
  inngest/           client, functions, prompts
  nodemailer/        transporter and email templates
types/               global type declarations
```

## Getting started

**Prerequisites:** Node.js 20+, a MongoDB database (Atlas or local), a Finnhub API key, a Gemini API key and a Gmail account with an app password.

```bash
git clone https://github.com/VanditGupta0/Stock-Market-tracker.git
cd Stock-Market-tracker/code
npm install
```

Create a `.env` file in `code/`:

```env
MONGODB_URI=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
FINNHUB_API_KEY=                 # or NEXT_PUBLIC_FINNHUB_API_KEY
GEMINI_API_KEY=
NODEMAILER_EMAIL=
NODEMAILER_PASSWORD=
```

The Finnhub free plan does not cover NSE symbols (it returns 403). The Paper Trader, AI Trader and price alerts get NSE prices from Yahoo Finance's public chart endpoint instead, which needs no API key, and the dashboard's default Indian stocks use built-in names.

Run the app:

```bash
npm run dev
```

In a second terminal, start the Inngest dev server so background jobs run locally:

```bash
npx inngest-cli@latest dev
```

Open http://localhost:3000.

## Deployment

Deployed on Vercel at https://agentic-trading-six-puce.vercel.app/. In the Vercel project settings, set **Root Directory** to `code`. Add the same environment variables in the Vercel project settings, and connect the app to Inngest Cloud so the welcome email, daily digest and price check functions run in production. Confirmation links use the Vercel production domain automatically; links in price alert emails use `BETTER_AUTH_URL`, so set it to the production address.

## Known limitations

- NSE prices come from Yahoo Finance's unofficial chart endpoint. It has no API key or published rate limits and could change without notice. When the market is closed, prices are the last close.
- The AI Trader (`/agent`) and the Paper Trader (`/paper-trader`) are separate portfolios, both stored in MongoDB.
- The AI Trader trades whenever a cycle runs, including when the market is closed (at the last close).
- The USD/INR rate is a fixed reference value.
- The stock chat has no company news or financial ratios for NSE stocks, because Finnhub's free plan doesn't cover Indian listings. Its rate limit is kept in memory, so it isn't shared across server instances.

## Possible next steps

- Merge the AI Trader and Paper Trader into one portfolio
- Real-time prices over the Finnhub WebSocket
- Tests for the risk rules and currency conversion, and CI
- Optimistic UI updates for the watchlist with `useOptimistic`
- Redis for caching external API calls and rate limiting the AI endpoints
