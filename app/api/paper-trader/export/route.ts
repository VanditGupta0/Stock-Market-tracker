import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { auth } from '@/lib/better-auth/auth';
import { connectToDatabase } from '@/database/mongoose';
import { PaperTrader } from '@/database/models/paperTrader.model';
import { positionsToCsv, tradesToCsv } from '@/lib/paper-trader/csv';

/** Download the signed-in user's trade history (`?type=trades`) or open positions (`?type=positions`) as CSV. */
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
        const account = await PaperTrader.findOne({ userId: session.user.id }, { trades: 1, positions: 1 }).lean();
        if (!account) {
            return NextResponse.json({ error: 'No paper trading account found.' }, { status: 404 });
        }

        const csv = type === 'trades' ? tradesToCsv(account.trades) : positionsToCsv(account.positions);
        const date = new Date().toISOString().slice(0, 10);

        return new Response(csv, {
            headers: {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="paper-trader-${type}-${date}.csv"`,
                'Cache-Control': 'no-store',
            },
        });
    } catch (err) {
        console.error('Paper trader export error:', err);
        return NextResponse.json({ error: 'Could not export. Please try again.' }, { status: 500 });
    }
}
