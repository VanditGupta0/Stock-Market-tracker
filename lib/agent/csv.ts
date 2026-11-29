import type { IAgentPosition, IAgentTrade } from '@/database/models/agentPortfolio.model';
import { toCsv } from '@/lib/csv';

/** The agent's trade log, newest first, with the reasoning behind each trade. */
export function agentTradesToCsv(trades: IAgentTrade[]): string {
    const sorted = [...trades].sort(
        (a, b) => new Date(b.executedAt).getTime() - new Date(a.executedAt).getTime()
    );
    return toCsv(
        [
            'Executed At (UTC)',
            'Trade ID',
            'Symbol',
            'Company',
            'Action',
            'Currency',
            'Shares',
            'Price',
            'Total Amount',
            'Realized P&L',
            'Realized P&L %',
            'Confidence',
            'Sentiment',
            'Sentiment Score',
            'Target Price',
            'Stop Loss',
            'Thesis',
            'News Catalyst',
            'News Source',
            'News URL',
            'Market Trend',
            'Risk Assessment',
            'Allocation Reason',
        ],
        sorted.map((t) => {
            const r = t.reasoning;
            return [
                new Date(t.executedAt),
                t.id,
                t.symbol,
                t.name,
                t.action,
                t.currency,
                t.shares,
                t.price,
                t.totalAmount,
                t.action === 'SELL' ? t.realizedPnL : null,
                t.action === 'SELL' ? t.realizedPnLPercent : null,
                r?.confidence,
                r?.sentimentLabel,
                r?.sentimentScore,
                r?.targetPrice || null,
                r?.stopLoss || null,
                r?.thesis,
                r?.newsCatalyst,
                r?.newsSource,
                r?.newsUrl,
                r?.marketTrend,
                r?.riskAssessment,
                r?.allocationReason,
            ];
        })
    );
}

/** The agent's open positions, valued at the price from its last cycle. */
export function agentPositionsToCsv(positions: IAgentPosition[]): string {
    return toCsv(
        [
            'Symbol',
            'Company',
            'Sector',
            'Currency',
            'Shares',
            'Avg Buy Price',
            'Current Price',
            'Price As Of (UTC)',
            'Total Cost',
            'Market Value',
            'Unrealized P&L',
            'Unrealized P&L %',
            'Target Price',
            'Stop Loss',
            'Bought At (UTC)',
            'Thesis',
        ],
        positions.map((p) => {
            const marketValue = p.shares * p.currentPrice;
            const pnl = marketValue - p.totalCost;
            return [
                p.symbol,
                p.name,
                p.sector,
                p.currency,
                p.shares,
                p.averageBuyPrice,
                p.currentPrice,
                p.priceUpdatedAt ? new Date(p.priceUpdatedAt) : null,
                p.totalCost,
                marketValue,
                pnl,
                p.totalCost > 0 ? (pnl / p.totalCost) * 100 : 0,
                p.targetPrice || null,
                p.stopLoss || null,
                new Date(p.boughtAt),
                p.thesis,
            ];
        })
    );
}
