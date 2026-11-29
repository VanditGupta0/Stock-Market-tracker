const CURRENCY_SYMBOLS: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };

/** Format a price in its listing currency: "₹1,750.50", "$212.40", or "JPY 1,200" for others. */
export function formatPrice(amount: number, currency: string): string {
    const locale = currency === 'INR' ? 'en-IN' : 'en-US';
    const number = amount.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const symbol = CURRENCY_SYMBOLS[currency];
    return symbol ? `${symbol}${number}` : `${currency} ${number}`;
}
