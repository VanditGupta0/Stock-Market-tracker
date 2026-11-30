import { connectToDatabase } from '@/database/mongoose';
import { Watchlist } from '@/database/models/watchlist.model';

/**
 * Watchlist symbols for a user id the caller already trusts (the session user, or a user loaded by
 * the Inngest job). Server-only: deliberately not in a 'use server' file, so clients can't call it.
 */
export async function getWatchlistSymbolsByUserId(userId: string): Promise<string[]> {
    if (typeof userId !== 'string' || !userId) return [];

    try {
        await connectToDatabase();
        const items = await Watchlist.find({ userId }, { symbol: 1 }).lean();
        return items.map((i) => String(i.symbol));
    } catch (err) {
        console.error('getWatchlistSymbolsByUserId error:', err);
        return [];
    }
}
