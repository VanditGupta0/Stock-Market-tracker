import mongoose from 'mongoose';
import { connectToDatabase } from '@/database/mongoose';
import { AgentPortfolio } from '@/database/models/agentPortfolio.model';
import { getLiveQuotes } from '@/lib/market/liveQuotes';
import { applyAgentRiskExits, revalueAgentPositions } from '@/lib/agent/engine';

export interface AgentBackgroundSummary {
    portfoliosChecked: number;
    portfoliosUpdated: number;
    positionsClosed: number;
    /** Portfolios skipped because an agent cycle or reset saved them while this check ran. The next run picks them up. */
    conflicts: number;
    symbolsWithoutQuote: string[];
}

/**
 * Revalue every AI Trader portfolio that has open positions at live prices, and close positions
 * that crossed their stop-loss or take-profit. Runs from the `check-prices` job every 5 minutes on
 * weekdays, so exits happen even when nobody has the AI Trader page open. No Gemini calls: new
 * trades still only happen when an agent cycle runs.
 *
 * Only quotes newer than a position's last price are used, so this writes nothing while the
 * market is closed.
 */
export async function enforceAgentRules(): Promise<AgentBackgroundSummary> {
    await connectToDatabase();

    const portfolios = await AgentPortfolio.find({ 'positions.0': { $exists: true } });
    const summary: AgentBackgroundSummary = {
        portfoliosChecked: portfolios.length,
        portfoliosUpdated: 0,
        positionsClosed: 0,
        conflicts: 0,
        symbolsWithoutQuote: [],
    };
    if (portfolios.length === 0) return summary;

    // One quote per symbol, shared by every portfolio that holds it.
    const quotes = await getLiveQuotes(portfolios.flatMap((p) => p.positions.map((pos) => pos.symbol)));
    const missing = new Set<string>();

    for (const doc of portfolios) {
        try {
            const { updated, stale } = revalueAgentPositions(doc, quotes, { onlyNewer: true });
            stale.forEach((s) => missing.add(s));
            if (updated.length === 0) continue;

            // Only positions with a fresh price are eligible to be closed.
            const notFresh = doc.positions.map((p) => p.symbol).filter((s) => !updated.includes(s));
            const exits = applyAgentRiskExits(doc, { skip: notFresh, background: true });
            await doc.save();

            summary.portfoliosUpdated += 1;
            summary.positionsClosed += exits.length;
        } catch (err) {
            if (err instanceof mongoose.Error.VersionError) {
                summary.conflicts += 1;
                continue;
            }
            // One bad portfolio shouldn't stop the others from being checked.
            console.error(`Background rules failed for AI Trader portfolio ${doc._id}:`, err);
        }
    }

    summary.symbolsWithoutQuote = [...missing];
    return summary;
}
