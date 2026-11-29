'use server';

import { headers } from 'next/headers';
import { isValidObjectId } from 'mongoose';
import { auth } from '@/lib/better-auth/auth';
import { connectToDatabase } from '@/database/mongoose';
import { PriceAlert, type PriceAlertDoc } from '@/database/models/priceAlert.model';
import { getLiveQuote } from '@/lib/market/liveQuotes';
import { formatPrice } from '@/lib/alerts/format';

/** Most active alerts one user can have. */
const MAX_ACTIVE_ALERTS = 25;
/** Triggered alerts shown in the list, newest first. */
const TRIGGERED_ALERTS_SHOWN = 20;

export type SerializedPriceAlert = {
    id: string;
    symbol: string;
    company: string;
    condition: 'ABOVE' | 'BELOW';
    targetPrice: number;
    currency: string;
    priceAtCreation: number;
    status: 'ACTIVE' | 'TRIGGERED';
    createdAt: string;
    triggeredAt: string | null;
    triggeredPrice: number | null;
    emailed: boolean;
};

export type AlertQuote = { symbol: string; name: string | null; price: number; currency: string; asOf: string };

type AlertLike = Pick<
    PriceAlertDoc,
    | 'symbol'
    | 'company'
    | 'condition'
    | 'targetPrice'
    | 'currency'
    | 'priceAtCreation'
    | 'status'
    | 'createdAt'
    | 'triggeredAt'
    | 'triggeredPrice'
    | 'notifiedAt'
> & { _id: unknown };

function serialize(a: AlertLike): SerializedPriceAlert {
    return {
        id: String(a._id),
        symbol: a.symbol,
        company: a.company,
        condition: a.condition,
        targetPrice: a.targetPrice,
        currency: a.currency,
        priceAtCreation: a.priceAtCreation,
        status: a.status,
        createdAt: new Date(a.createdAt).toISOString(),
        triggeredAt: a.triggeredAt ? new Date(a.triggeredAt).toISOString() : null,
        triggeredPrice: a.triggeredPrice ?? null,
        emailed: Boolean(a.notifiedAt),
    };
}

async function getSessionUser() {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user?.id) return null;
    return { id: session.user.id, email: session.user.email };
}

/** Live price for the alert form, in the listing's own currency. */
export async function getAlertQuote(symbol: string): Promise<AlertQuote | null> {
    if (!(await getSessionUser())) return null;
    const quote = await getLiveQuote(symbol);
    if (!quote) return null;
    return {
        symbol: quote.symbol,
        name: quote.name ?? null,
        price: quote.price,
        currency: quote.currency,
        asOf: quote.asOf.toISOString(),
    };
}

/** The signed-in user's alerts: all active ones, then the most recent triggered ones. Optionally for one symbol. */
export async function getPriceAlerts(symbol?: string): Promise<SerializedPriceAlert[]> {
    const user = await getSessionUser();
    if (!user) return [];

    await connectToDatabase();
    const filter = { userId: user.id, ...(symbol ? { symbol: symbol.trim().toUpperCase() } : {}) };
    const [active, triggered] = await Promise.all([
        PriceAlert.find({ ...filter, status: 'ACTIVE' }).sort({ createdAt: -1 }).lean(),
        PriceAlert.find({ ...filter, status: 'TRIGGERED' }).sort({ triggeredAt: -1 }).limit(TRIGGERED_ALERTS_SHOWN).lean(),
    ]);
    return [...active, ...triggered].map(serialize);
}

export type CreatePriceAlertResult = { ok: true; alert: SerializedPriceAlert } | { ok: false; error: string };

/**
 * Create an alert for `symbol` at `targetPrice` (listing currency). Whether it fires above or below
 * is decided from the live price: a target above it fires when the price rises to it, and so on.
 */
export async function createPriceAlert(symbol: string, targetPrice: number): Promise<CreatePriceAlertResult> {
    const user = await getSessionUser();
    if (!user) return { ok: false, error: 'Please sign in again.' };
    if (!user.email) return { ok: false, error: 'Your account has no email address to send alerts to.' };

    const normalized = typeof symbol === 'string' ? symbol.trim().toUpperCase() : '';
    if (!normalized) return { ok: false, error: 'Choose a stock.' };

    const target = Math.round(Number(targetPrice) * 100) / 100;
    if (!Number.isFinite(target) || target <= 0) return { ok: false, error: 'Enter a price above zero.' };

    await connectToDatabase();
    const activeCount = await PriceAlert.countDocuments({ userId: user.id, status: 'ACTIVE' });
    if (activeCount >= MAX_ACTIVE_ALERTS) {
        return { ok: false, error: `You can have up to ${MAX_ACTIVE_ALERTS} active alerts. Delete one to add another.` };
    }

    const quote = await getLiveQuote(normalized);
    if (!quote) {
        return { ok: false, error: `No live price is available for ${normalized} right now, so an alert can't be set.` };
    }
    if (target === Math.round(quote.price * 100) / 100) {
        return {
            ok: false,
            error: `${normalized} is already at ${formatPrice(quote.price, quote.currency)}. Enter a price above or below it.`,
        };
    }

    const doc = await PriceAlert.create({
        userId: user.id,
        email: user.email,
        symbol: normalized,
        company: quote.name || normalized,
        condition: target > quote.price ? 'ABOVE' : 'BELOW',
        targetPrice: target,
        currency: quote.currency,
        priceAtCreation: quote.price,
    });

    return { ok: true, alert: serialize(doc.toObject()) };
}

export async function deletePriceAlert(id: string): Promise<{ ok: boolean }> {
    const user = await getSessionUser();
    if (!user || !isValidObjectId(id)) return { ok: false };

    await connectToDatabase();
    // Filtering by userId means one user can never delete another user's alert.
    const result = await PriceAlert.deleteOne({ _id: id, userId: user.id });
    return { ok: result.deletedCount === 1 };
}
