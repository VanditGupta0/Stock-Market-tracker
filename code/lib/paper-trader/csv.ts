import type { IPaperPosition, IPaperTrade } from '@/database/models/paperTrader.model';
import { toCsv } from '@/lib/csv';

export function tradesToCsv(trades: IPaperTrade[]): string {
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
            'Shares',
            'Price (INR)',
            'Total Amount (INR)',
            'Realized P&L (INR)',
            'Realized P&L %',
            'Strategy',
            'Confidence',
            'Risk/Reward',
            'Notes',
        ],
        sorted.map((t) => [
            new Date(t.executedAt),
            t.tradeId,
            t.symbol,
            t.company,
            t.action,
            t.shares,
            t.price,
            t.totalAmount,
            t.action === 'SELL' ? t.profit : null,
            t.action === 'SELL' ? t.profitPercent : null,
            t.strategy,
            t.confidenceScore,
            t.riskReward,
            t.thoughtProcess,
        ])
    );
}

export function positionsToCsv(positions: IPaperPosition[]): string {
    return toCsv(
        [
            'Symbol',
            'Company',
            'Shares',
            'Avg Buy Price (INR)',
            'Current Price (INR)',
            'Price As Of (UTC)',
            'Cost Basis (INR)',
            'Market Value (INR)',
            'Unrealized P&L (INR)',
            'Unrealized P&L %',
            'Target Price (INR)',
            'Stop Loss (INR)',
            'Opened At (UTC)',
        ],
        positions.map((p) => [
            p.symbol,
            p.company,
            p.shares,
            p.avgBuyPrice,
            p.currentPrice,
            p.priceUpdatedAt ? new Date(p.priceUpdatedAt) : null,
            p.costBasis,
            p.marketValue,
            p.unrealizedProfit,
            p.unrealizedProfitPercent,
            p.targetPrice || null,
            p.stopLoss || null,
            new Date(p.openedAt),
        ])
    );
}
