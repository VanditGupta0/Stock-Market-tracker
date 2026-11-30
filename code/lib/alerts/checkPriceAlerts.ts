import { connectToDatabase } from '@/database/mongoose';
import { PriceAlert, type PriceAlertDoc } from '@/database/models/priceAlert.model';
import { getLiveQuotes, type LiveQuote } from '@/lib/market/liveQuotes';
import { sendPriceAlertEmail } from '@/lib/nodemailer';
import { formatPrice } from '@/lib/alerts/format';

const DEFAULT_APP_URL = 'https://agentic-trading-six-puce.vercel.app';

export interface PriceAlertsSummary {
    alertsChecked: number;
    triggered: number;
    emailsFailed: number;
    symbolsWithoutQuote: string[];
}

function isMet(alert: Pick<PriceAlertDoc, 'condition' | 'targetPrice'>, price: number) {
    return alert.condition === 'ABOVE' ? price >= alert.targetPrice : price <= alert.targetPrice;
}

function formatTradedAt(date: Date) {
    return (
        date.toLocaleString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        }) + ' IST'
    );
}

/**
 * Check every active price alert against live prices. An alert that has been reached is marked
 * as triggered (once, atomically) and its owner gets one email. Runs from the `check-prices` job.
 */
export async function checkPriceAlerts(): Promise<PriceAlertsSummary> {
    await connectToDatabase();

    const alerts = await PriceAlert.find({ status: 'ACTIVE' }).lean();
    const summary: PriceAlertsSummary = { alertsChecked: alerts.length, triggered: 0, emailsFailed: 0, symbolsWithoutQuote: [] };
    if (alerts.length === 0) return summary;

    const quotes = await getLiveQuotes(alerts.map((a) => a.symbol));
    const missing = new Set<string>();
    const alertsUrl = `${(process.env.BETTER_AUTH_URL || DEFAULT_APP_URL).replace(/\/$/, '')}/watchlist`;

    for (const alert of alerts) {
        const quote: LiveQuote | undefined = quotes.get(alert.symbol.toUpperCase());
        if (!quote) {
            missing.add(alert.symbol);
            continue;
        }
        // Targets are in the listing currency. If the quote came back in another currency, don't guess.
        if (quote.currency !== alert.currency) {
            console.warn(`Price alert ${alert._id}: quote for ${alert.symbol} is in ${quote.currency}, alert is in ${alert.currency}.`);
            continue;
        }
        if (!isMet(alert, quote.price)) continue;

        // Only the run that flips ACTIVE -> TRIGGERED sends the email, so it goes out once.
        const claimed = await PriceAlert.findOneAndUpdate(
            { _id: alert._id, status: 'ACTIVE' },
            { $set: { status: 'TRIGGERED', triggeredAt: new Date(), triggeredPrice: quote.price } },
            { new: true }
        );
        if (!claimed) continue;
        summary.triggered += 1;

        try {
            await sendPriceAlertEmail({
                email: alert.email,
                symbol: alert.symbol,
                company: alert.company,
                condition: alert.condition,
                currentPrice: formatPrice(quote.price, quote.currency),
                targetPrice: formatPrice(alert.targetPrice, alert.currency),
                timestamp: formatTradedAt(quote.asOf),
                alertsUrl,
            });
            await PriceAlert.updateOne({ _id: alert._id }, { $set: { notifiedAt: new Date() } });
        } catch (err) {
            // The alert stays triggered (shown on the watchlist page) even if the email failed.
            summary.emailsFailed += 1;
            console.error(`Price alert ${alert._id}: email failed:`, err);
        }
    }

    summary.symbolsWithoutQuote = [...missing];
    return summary;
}
