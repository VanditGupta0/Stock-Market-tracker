'use server';

import { POPULAR_STOCK_SYMBOLS } from '@/lib/constants';
import { cache } from 'react';
import { FINNHUB_BASE_URL, fetchJSON, getFinnhubToken } from '@/lib/market/finnhub';

const POPULAR_STOCK_NAMES: Record<string, string> = {
    'HDFCBANK.NS': 'HDFC Bank Ltd.',
    'ICICIBANK.NS': 'ICICI Bank Ltd.',
    'SBIN.NS': 'State Bank of India',
    'AXISBANK.NS': 'Axis Bank Ltd.',
    'KOTAKBANK.NS': 'Kotak Mahindra Bank Ltd.',
    'BAJFINANCE.NS': 'Bajaj Finance Ltd.',
    'TCS.NS': 'Tata Consultancy Services Ltd.',
    'INFY.NS': 'Infosys Ltd.',
    'HCLTECH.NS': 'HCL Technologies Ltd.',
    'WIPRO.NS': 'Wipro Ltd.',
    'TECHM.NS': 'Tech Mahindra Ltd.',
    'LTIM.NS': 'LTIMindtree Ltd.',
    'RELIANCE.NS': 'Reliance Industries Ltd.',
    'ONGC.NS': 'Oil & Natural Gas Corp. Ltd.',
    'NTPC.NS': 'NTPC Ltd.',
    'POWERGRID.NS': 'Power Grid Corp. of India Ltd.',
    'ADANIENT.NS': 'Adani Enterprises Ltd.',
    'ITC.NS': 'ITC Ltd.',
};

export const searchStocks = cache(async (query?: string): Promise<StockWithWatchlistStatus[]> => {
    try {
        const token = getFinnhubToken();
        if (!token) {
            // If no token, log and return empty to avoid throwing per requirements
            console.error('Error in stock search:', new Error('FINNHUB API key is not configured'));
            return [];
        }

        const trimmed = typeof query === 'string' ? query.trim() : '';

        let results: FinnhubSearchResult[] = [];

        if (!trimmed) {
            // Default list: top 10 popular symbols with static names.
            // Finnhub's free plan returns 403 for /stock/profile2 on NSE (.NS) symbols,
            // so we don't call it here.
            results = POPULAR_STOCK_SYMBOLS.slice(0, 10).map((sym) => {
                const symbol = sym.toUpperCase();
                return {
                    symbol,
                    description: POPULAR_STOCK_NAMES[symbol] ?? symbol.replace(/\.NS$/, ''),
                    displaySymbol: symbol,
                    type: 'Common Stock',
                };
            });
        } else {
            const url = `${FINNHUB_BASE_URL}/search?q=${encodeURIComponent(trimmed)}&token=${token}`;
            const data = await fetchJSON<FinnhubSearchResponse>(url, 1800);
            results = Array.isArray(data?.result) ? data.result : [];
        }

        const mapped: StockWithWatchlistStatus[] = results
            .map((r) => {
                const upper = (r.symbol || '').toUpperCase();
                const name = r.description || upper;
                const exchangeFromDisplay = (r.displaySymbol as string | undefined) || undefined;
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const exchangeFromProfile = (r as any).__exchange as string | undefined;
                const exchange = exchangeFromDisplay || exchangeFromProfile || 'NSE';
                const type = r.type || 'Stock';
                const item: StockWithWatchlistStatus = {
                    symbol: upper,
                    name,
                    exchange,
                    type,
                    isInWatchlist: false,
                };
                return item;
            })
            .slice(0, 15);

        return mapped;
    } catch (err) {
        console.error('Error in stock search:', err);
        return [];
    }
});