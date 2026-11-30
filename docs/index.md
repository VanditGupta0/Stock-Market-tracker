![Signalist logo](assets/logo.svg){ width="160" }

**UCS503: Software Engineering (Project)**  
**TIET Patiala**

# Signalist: AI-Assisted Stock Market Tracker

**Author(s)**:

| Roll number | Name |
| --- | --- |
| 1024170307 | Vandit Gupta |
| 1024170305 | Sambhav Jain |
| 1024170306 | Abhinav |
| 1024170295 | Parth Gupta |
| 1024170296 | Jiya Mahajan |

Signalist is a full-stack stock market tracker. Users sign up, search any stock, read live charts and company data, build a personal watchlist, set email price alerts, practise trading with an AI paper trader and watch an autonomous AI agent trade its own paper portfolio.

**Live demo:** <https://agentic-trading-six-puce.vercel.app/>

## Highlights

- Market dashboard with an overview, heatmap, top stories and live quotes.
- Stock pages with TradingView charts, company profile, financials and an "Ask about this stock" Gemini chat.
- Watchlists and price alerts that email you once when a target is crossed.
- AI Paper Trader: Gemini buy and sell decisions executed against a virtual account at live prices, with stop-loss and take-profit rules.
- AI Trader agent: an autonomous agent whose every trade is checked in code before it runs.
- Background jobs (Inngest) for welcome emails, a daily news digest and a price check every 5 minutes.

## Where to go next

- [The application](application.md): features, architecture, project structure and setup, taken from `code/README.md`.
- [Journals](journals/index.md): each team member's weekly journal.

## Installation

``` shell
cd code
npm install
npm run dev
```

The app needs a `.env` file in `code/`; see [Getting started](application.md#getting-started).
