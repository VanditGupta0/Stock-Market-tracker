import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { auth } from '@/lib/better-auth/auth';
import { connectToDatabase } from '@/database/mongoose';
import { AgentPortfolio } from '@/database/models/agentPortfolio.model';
import { agentPositionsToCsv, agentTradesToCsv } from '@/lib/agent/csv';

/** Download the signed-in user's AI Trader trade log (`?type=trades`) or open positions (`?type=positions`) as CSV. */
export async function GET(request: Request) {
    try {
        const session = await auth.api.getSession({ headers: await headers() });
        if (!session?.user?.id) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const type = new URL(request.url).searchParams.get('type') ?? 'trades';
        if (type !== 'trades' && type !== 'positions') {
            return NextResponse.json({ error: 'type must be "trades" or "positions".' }, { status: 400 });
        }

        await connectToDatabase();
        const portfolio = await AgentPortfolio.findOne(
            { userId: session.user.id },
            { tradeHistory: 1, positions: 1 }
        ).lean();
        if (!portfolio) {
            return NextResponse.json({ error: 'No AI Trader portfolio found.' }, { status: 404 });
        }

        const csv =
            type === 'trades' ? agentTradesToCsv(portfolio.tradeHistory) : agentPositionsToCsv(portfolio.positions);
        const date = new Date().toISOString().slice(0, 10);

        return new Response(csv, {
            headers: {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="ai-trader-${type}-${date}.csv"`,
                'Cache-Control': 'no-store',
            },
        });
    } catch (err) {
        console.error('AI Trader export error:', err);
        return NextResponse.json({ error: 'Could not export. Please try again.' }, { status: 500 });
    }
}
