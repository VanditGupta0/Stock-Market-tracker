import { getLiveQuote, isIndianSymbol, QUOTE_SOURCE_LABEL } from '@/lib/market/liveQuotes';
import { getDateRange } from '@/lib/utils';

/**
 * What the "Ask about this stock" chat knows about one company.
 *
 * - Price and price history: the live quote (Finnhub or Yahoo) plus a year of daily closes from Yahoo.
 * - Profile and financials: Finnhub `profile2` and `metric`. Finnhub's free plan returns 403 for
 *   Indian listings, so for those only Yahoo's sector and industry are available.
 * - News: Finnhub company news from the last 7 days (also US listings only on the free plan).
 *
 * Every source is optional. Whatever could not be loaded is listed in `gaps`, so the model can
 * say what it doesn't know instead of guessing.
 */

const FINNHUB_BASE_URL = 'https://finnhub.io/api/v1';
const YAHOO_CHART_URL = 'https://query1.finance.yahoo.com/v8/finance/chart';
const YAHOO_SEARCH_URL = 'https://query1.finance.yahoo.com/v1/finance/search';
// Yahoo answers requests without a browser-style User-Agent with HTTP 429.
const YAHOO_HEADERS = { 'User-Agent': 'Mozilla/5.0' };
const REQUEST_TIMEOUT_MS = 8000;
const MAX_NEWS = 8;

export interface StockChatNews {
    /** 1-based number the model cites as [n]. */
    n: number;
    headline: string;
    summary: string;
    source: string;
    url: string;
    publishedAt: string;
}

export interface StockChatContext {
    symbol: string;
    name: string;
    /** Labelled facts, already formatted for the prompt. */
    facts: { section: string; label: string; value: string }[];
    news: StockChatNews[];
    gaps: string[];
    asOf: string;
}

function getFinnhubToken() {
    return process.env.FINNHUB_API_KEY ?? process.env.NEXT_PUBLIC_FINNHUB_API_KEY ?? '';
}

async function fetchJson(url: string, revalidateSeconds: number, headers?: Record<string, string>): Promise<unknown> {
    try {
        const res = await fetch(url, {
            headers,
            next: { revalidate: revalidateSeconds },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!res.ok) return null;
        return await res.json();
    } catch {
        return null;
    }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const fmt = (n: number, digits = 2) => n.toLocaleString('en-US', { maximumFractionDigits: digits });
const pct = (n: number) => `${n >= 0 ? '+' : ''}${fmt(n)}%`;

// ---- Price history (Yahoo, all listings) ----

interface PriceHistory {
    currency: string;
    name?: string;
    closes: { t: number; c: number }[];
    high52?: number;
    low52?: number;
}

async function fetchPriceHistory(symbol: string): Promise<PriceHistory | null> {
    const data = (await fetchJson(
        `${YAHOO_CHART_URL}/${encodeURIComponent(symbol)}?interval=1d&range=1y`,
        3600,
        YAHOO_HEADERS
    )) as { chart?: { result?: { meta?: Record<string, unknown>; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] } } | null;
    const result = data?.chart?.result?.[0];
    if (!result?.meta) return null;

    const timestamps = result.timestamp ?? [];
    const rawCloses = result.indicators?.quote?.[0]?.close ?? [];
    const closes = timestamps
        .map((t, i) => ({ t, c: rawCloses[i] }))
        .filter((p): p is { t: number; c: number } => isNum(p.c) && p.c > 0);

    const meta = result.meta;
    return {
        currency: typeof meta.currency === 'string' ? meta.currency : '',
        name: (meta.longName ?? meta.shortName) as string | undefined,
        closes,
        high52: isNum(meta.fiftyTwoWeekHigh) ? meta.fiftyTwoWeekHigh : undefined,
        low52: isNum(meta.fiftyTwoWeekLow) ? meta.fiftyTwoWeekLow : undefined,
    };
}

/** Percent change from the close nearest `daysAgo` days back to the latest close. */
function returnOver(closes: { t: number; c: number }[], daysAgo: number): number | null {
    if (closes.length < 2) return null;
    const last = closes[closes.length - 1];
    const cutoff = last.t - daysAgo * 86400;
    const start = closes.find((p) => p.t >= cutoff);
    if (!start || start === last) return null;
    // Not enough history to cover the period (for example, a recent listing).
    if (start.t - cutoff > 7 * 86400) return null;
    return ((last.c - start.c) / start.c) * 100;
}

// ---- Profile and financials ----

interface FinnhubProfile {
    name?: string;
    country?: string;
    currency?: string;
    exchange?: string;
    ipo?: string;
    marketCapitalization?: number;
    finnhubIndustry?: string;
    weburl?: string;
}

const METRICS: { key: string; label: string; unit?: '%' | 'x' }[] = [
    { key: 'peTTM', label: 'P/E (TTM)', unit: 'x' },
    { key: 'pbQuarterly', label: 'Price/book', unit: 'x' },
    { key: 'psTTM', label: 'Price/sales (TTM)', unit: 'x' },
    { key: 'epsTTM', label: 'EPS (TTM)' },
    { key: 'epsGrowthTTMYoy', label: 'EPS growth (TTM, year on year)', unit: '%' },
    { key: 'revenueGrowthTTMYoy', label: 'Revenue growth (TTM, year on year)', unit: '%' },
    { key: 'revenueGrowth5Y', label: 'Revenue growth (5-year average)', unit: '%' },
    { key: 'grossMarginTTM', label: 'Gross margin (TTM)', unit: '%' },
    { key: 'operatingMarginTTM', label: 'Operating margin (TTM)', unit: '%' },
    { key: 'netProfitMarginTTM', label: 'Net margin (TTM)', unit: '%' },
    { key: 'roeTTM', label: 'Return on equity (TTM)', unit: '%' },
    { key: 'totalDebt/totalEquityQuarterly', label: 'Debt/equity', unit: 'x' },
    { key: 'currentRatioQuarterly', label: 'Current ratio', unit: 'x' },
    { key: 'dividendYieldIndicatedAnnual', label: 'Dividend yield', unit: '%' },
    { key: 'beta', label: 'Beta' },
];

// ---- News ----

interface FinnhubCompanyNews {
    headline?: string;
    summary?: string;
    source?: string;
    url?: string;
    datetime?: number;
}

async function fetchCompanyNews(symbol: string, token: string): Promise<StockChatNews[] | null> {
    const { from, to } = getDateRange(7);
    const data = await fetchJson(
        `${FINNHUB_BASE_URL}/company-news?symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}&token=${token}`,
        900
    );
    if (!Array.isArray(data)) return null;

    const seen = new Set<string>();
    const news: StockChatNews[] = [];
    for (const a of (data as FinnhubCompanyNews[]).sort((x, y) => (y.datetime ?? 0) - (x.datetime ?? 0))) {
        const headline = a.headline?.trim();
        if (!headline || !a.url || !isNum(a.datetime) || seen.has(headline)) continue;
        seen.add(headline);
        news.push({
            n: news.length + 1,
            headline,
            summary: (a.summary ?? '').trim().slice(0, 400),
            source: a.source ?? 'Unknown',
            url: a.url,
            publishedAt: new Date(a.datetime * 1000).toISOString(),
        });
        if (news.length >= MAX_NEWS) break;
    }
    return news;
}

// ---- Putting it together ----

export async function getStockChatContext(symbol: string): Promise<StockChatContext> {
    const token = getFinnhubToken();
    const indian = isIndianSymbol(symbol);
    const useFinnhub = Boolean(token) && !indian;

    const [quote, history, profile, metricData, news, yahooSearch] = await Promise.all([
        getLiveQuote(symbol),
        fetchPriceHistory(symbol),
        useFinnhub
            ? (fetchJson(`${FINNHUB_BASE_URL}/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${token}`, 86400) as Promise<FinnhubProfile | null>)
            : Promise.resolve(null),
        useFinnhub
            ? (fetchJson(`${FINNHUB_BASE_URL}/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all&token=${token}`, 21600) as Promise<{ metric?: Record<string, unknown> } | null>)
            : Promise.resolve(null),
        useFinnhub ? fetchCompanyNews(symbol, token) : Promise.resolve(null),
        fetchJson(`${YAHOO_SEARCH_URL}?q=${encodeURIComponent(symbol)}&quotesCount=1&newsCount=0`, 86400, YAHOO_HEADERS) as Promise<{
            quotes?: { symbol?: string; longname?: string; sectorDisp?: string; industryDisp?: string; exchDisp?: string }[];
        } | null>,
    ]);

    const yq = yahooSearch?.quotes?.find((q) => q.symbol?.toUpperCase() === symbol);
    const hasProfile = Boolean(profile && profile.name);
    const name = (hasProfile ? profile!.name : undefined) ?? quote?.name ?? history?.name ?? yq?.longname ?? symbol;

    const facts: StockChatContext['facts'] = [];
    const gaps: string[] = [];
    const add = (section: string, label: string, value: string | undefined | null) => {
        if (value) facts.push({ section, label, value });
    };

    // Profile
    add('Profile', 'Company', name);
    add('Profile', 'Exchange', (hasProfile ? profile!.exchange : undefined) ?? yq?.exchDisp);
    add('Profile', 'Country', hasProfile ? profile!.country : indian ? 'India' : undefined);
    add('Profile', 'Sector', yq?.sectorDisp);
    add('Profile', 'Industry', yq?.industryDisp ?? (hasProfile ? profile!.finnhubIndustry : undefined));
    add('Profile', 'Listed since', hasProfile ? profile!.ipo : undefined);
    add('Profile', 'Website', hasProfile ? profile!.weburl : undefined);
    if (hasProfile && isNum(profile!.marketCapitalization)) {
        add('Profile', 'Market cap', `${fmt(profile!.marketCapitalization / 1000)} billion ${profile!.currency ?? ''}`.trim());
    }
    if (!hasProfile) gaps.push('company profile (description, market cap, website)');

    // Price
    const currency = quote?.currency ?? history?.currency ?? '';
    if (quote) {
        add('Price', 'Last price', `${fmt(quote.price)} ${quote.currency}`);
        if (quote.changePercent !== null) add('Price', 'Change today', pct(quote.changePercent));
        add('Price', 'Price as of', `${quote.asOf.toISOString()} (${QUOTE_SOURCE_LABEL[quote.source]})`);
    } else {
        gaps.push('live price');
    }
    if (history) {
        if (isNum(history.high52)) add('Price', '52-week high', `${fmt(history.high52)} ${currency}`);
        if (isNum(history.low52)) add('Price', '52-week low', `${fmt(history.low52)} ${currency}`);
        for (const [label, days] of [['1 month', 30], ['3 months', 91], ['6 months', 182], ['1 year', 365]] as const) {
            const r = returnOver(history.closes, days);
            if (r !== null) add('Price', `Return over ${label}`, pct(r));
        }
    } else {
        gaps.push('price history');
    }

    // Financials
    const metric = metricData?.metric ?? {};
    let metricCount = 0;
    for (const m of METRICS) {
        const v = metric[m.key];
        if (!isNum(v)) continue;
        metricCount++;
        add('Financials', m.label, m.unit === '%' ? `${fmt(v)}%` : m.unit === 'x' ? `${fmt(v)}x` : fmt(v));
    }
    if (metricCount === 0) gaps.push('financial ratios (P/E, margins, growth, debt)');

    if (!news) gaps.push('company news');
    else if (news.length === 0) gaps.push('company news (none published in the last 7 days)');

    return { symbol, name, facts, news: news ?? [], gaps, asOf: new Date().toISOString() };
}

/** The context as plain text for the prompt. */
export function formatStockChatContext(ctx: StockChatContext): string {
    const lines: string[] = [`Symbol: ${ctx.symbol}`, `Data gathered at: ${ctx.asOf}`];
    let section = '';
    for (const f of ctx.facts) {
        if (f.section !== section) {
            section = f.section;
            lines.push('', `## ${section}`);
        }
        lines.push(`- ${f.label}: ${f.value}`);
    }
    if (ctx.news.length) {
        lines.push('', '## News from the last 7 days (newest first)');
        for (const a of ctx.news) {
            lines.push(`[${a.n}] ${a.publishedAt.slice(0, 10)} · ${a.source} · ${a.headline}`);
            if (a.summary) lines.push(`    ${a.summary}`);
        }
    }
    if (ctx.gaps.length) {
        lines.push('', '## Not available', ...ctx.gaps.map((g) => `- ${g}`));
    }
    return lines.join('\n');
}
