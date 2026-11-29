'use client';

import { useState } from 'react';
import PriceAlertsList, { NoAlertsHint } from '@/components/alerts/PriceAlertsList';
import type { SerializedPriceAlert } from '@/lib/actions/priceAlert.actions';

/** All of the user's price alerts, for the watchlist page. */
export default function PriceAlertsSection({ initialAlerts }: { initialAlerts: SerializedPriceAlert[] }) {
    const [alerts, setAlerts] = useState(initialAlerts);
    const active = alerts.filter((a) => a.status === 'ACTIVE');
    const triggered = alerts.filter((a) => a.status === 'TRIGGERED');
    const remove = (id: string) => setAlerts((prev) => prev.filter((a) => a.id !== id));

    return (
        <section className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
                <h2 className="text-lg md:text-xl font-bold text-gray-100">Price Alerts</h2>
                <span className="text-sm text-gray-500">{active.length} active</span>
            </div>
            <p className="text-sm text-gray-500 -mt-2">
                Checked every 5 minutes while the market is open. Each alert emails you once, then moves to
                &ldquo;Reached&rdquo;.
            </p>

            {alerts.length === 0 ? (
                <NoAlertsHint />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="flex flex-col gap-2">
                        <h3 className="text-sm font-semibold text-gray-400">Active</h3>
                        {active.length === 0 ? (
                            <p className="text-sm text-gray-500">None right now.</p>
                        ) : (
                            <PriceAlertsList alerts={active} onDeleted={remove} showSymbol />
                        )}
                    </div>
                    {triggered.length > 0 && (
                        <div className="flex flex-col gap-2">
                            <h3 className="text-sm font-semibold text-gray-400">Reached</h3>
                            <PriceAlertsList alerts={triggered} onDeleted={remove} showSymbol />
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
