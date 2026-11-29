import mongoose from 'mongoose';
import { connectToDatabase } from '@/database/mongoose';
import { PaperTrader } from '@/database/models/paperTrader.model';
import { applyRiskRules } from '@/lib/paper-trader/riskRules';
import { getLiveQuotes } from '@/lib/market/liveQuotes';
import {
    ensureBaselineSnapshot,
    loadRiskSettingsFor,
    recordSnapshot,
    refreshPositionPrices,
} from '@/lib/paper-trader/execution';

export interface BackgroundRulesSummary {
    accountsChecked: number;
    accountsUpdated: number;
    positionsClosed: number;
    /** Accounts skipped because the user saved them while this check ran. The next run picks them up. */
    conflicts: number;
    symbolsWithoutQuote: string[];
}

/**
 * Revalue every paper trader account that has open positions and stop-loss / take-profit rules
 * turned on, and close positions that crossed their levels. Runs from the `check-prices` job.
 *
 * Only quotes newer than a position's last price are used, so this does nothing while the market
 * is closed. A performance chart point is recorded only when a rule closes a position; recording
 * one every few minutes would crowd out the chart's history.
 */
export async function enforcePaperTraderRules(): Promise<BackgroundRulesSummary> {
    await connectToDatabase();

    const accounts = await PaperTrader.find({ 'positions.0': { $exists: true } });
    const summary: BackgroundRulesSummary = {
        accountsChecked: 0,
        accountsUpdated: 0,
        positionsClosed: 0,
        conflicts: 0,
        symbolsWithoutQuote: [],
    };
    if (accounts.length === 0) return summary;

    const riskByUser = await loadRiskSettingsFor(accounts.map((a) => a.userId));
    const active = accounts.filter((a) => riskByUser.get(a.userId)?.enabled);
    summary.accountsChecked = active.length;
    if (active.length === 0) return summary;

    // One quote per symbol, shared by every account that holds it.
    const quotes = await getLiveQuotes(active.flatMap((a) => a.positions.map((p) => p.symbol)));
    const missing = new Set<string>();

    for (const account of active) {
        try {
            const risk = riskByUser.get(account.userId)!;
            await ensureBaselineSnapshot(account.userId, account);

            const { updated, stale } = refreshPositionPrices(account, quotes, { onlyNewer: true });
            stale.forEach((s) => missing.add(s));
            if (updated.length === 0) continue;

            const exits = applyRiskRules(account, risk);
            account.lastScanAt = new Date();
            await account.save();

            summary.accountsUpdated += 1;
            summary.positionsClosed += exits.length;
            if (exits.length > 0) await recordSnapshot(account.userId, account);
        } catch (err) {
            if (err instanceof mongoose.Error.VersionError) {
                summary.conflicts += 1;
                continue;
            }
            // One bad account shouldn't stop the others from being checked.
            console.error(`Background rules failed for paper trader account ${account._id}:`, err);
        }
    }

    summary.symbolsWithoutQuote = [...missing];
    return summary;
}
