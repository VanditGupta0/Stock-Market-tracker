'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BellRing, CheckCircle2, Loader2, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { deletePriceAlert, type SerializedPriceAlert } from '@/lib/actions/priceAlert.actions';
import { formatPrice } from '@/lib/alerts/format';

const formatDate = (iso: string) =>
    new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Props = {
    alerts: SerializedPriceAlert[];
    onDeleted: (id: string) => void;
    /** Show the symbol and link to its stock page (on the watchlist page, not inside a stock's own dialog). */
    showSymbol?: boolean;
};

export default function PriceAlertsList({ alerts, onDeleted, showSymbol = false }: Props) {
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [error, setError] = useState('');

    const handleDelete = async (id: string) => {
        setDeletingId(id);
        setError('');
        try {
            const res = await deletePriceAlert(id);
            if (res.ok) onDeleted(id);
            else setError('Could not delete that alert. Please try again.');
        } catch {
            setError('Could not delete that alert. Please try again.');
        } finally {
            setDeletingId(null);
        }
    };

    if (alerts.length === 0) return null;

    return (
        <div className="flex flex-col gap-2">
            {alerts.map((alert) => {
                const above = alert.condition === 'ABOVE';
                const triggered = alert.status === 'TRIGGERED';
                const Icon = triggered ? CheckCircle2 : above ? TrendingUp : TrendingDown;
                return (
                    <div
                        key={alert.id}
                        className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
                            triggered ? 'border-gray-700 bg-gray-800/40' : 'border-gray-600 bg-gray-800'
                        }`}
                    >
                        <Icon
                            className={`h-4 w-4 shrink-0 ${
                                triggered ? 'text-gray-500' : above ? 'text-teal-400' : 'text-red-400'
                            }`}
                        />
                        <div className="min-w-0 flex-1">
                            <p className={`text-sm ${triggered ? 'text-gray-400' : 'text-gray-100'}`}>
                                {showSymbol && (
                                    <Link href={`/stocks/${alert.symbol}`} className="font-semibold hover:text-yellow-500">
                                        {alert.symbol}{' '}
                                    </Link>
                                )}
                                {above ? 'Rises to' : 'Falls to'}{' '}
                                <span className="font-semibold">{formatPrice(alert.targetPrice, alert.currency)}</span>
                            </p>
                            <p className="text-xs text-gray-500 truncate">
                                {triggered && alert.triggeredAt
                                    ? `Reached ${formatDate(alert.triggeredAt)}${
                                          alert.triggeredPrice !== null
                                              ? ` at ${formatPrice(alert.triggeredPrice, alert.currency)}`
                                              : ''
                                      }${alert.emailed ? ' · emailed' : ' · email failed'}`
                                    : `Set ${formatDate(alert.createdAt)} at ${formatPrice(alert.priceAtCreation, alert.currency)}`}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleDelete(alert.id)}
                            disabled={deletingId === alert.id}
                            className="shrink-0 rounded p-1.5 text-gray-500 hover:bg-gray-700 hover:text-red-400 disabled:opacity-50 cursor-pointer"
                            title={triggered ? 'Remove from list' : 'Delete alert'}
                            aria-label={`Delete ${alert.symbol} alert at ${formatPrice(alert.targetPrice, alert.currency)}`}
                        >
                            {deletingId === alert.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Trash2 className="h-4 w-4" />
                            )}
                        </button>
                    </div>
                );
            })}
            {error && <p className="text-xs text-red-400">{error}</p>}
        </div>
    );
}

export function NoAlertsHint() {
    return (
        <div className="flex items-center gap-2 text-sm text-gray-500">
            <BellRing className="h-4 w-4 shrink-0" />
            <span>No price alerts yet. Open any stock and choose “Set price alert”.</span>
        </div>
    );
}
