'use client';

import { useState } from 'react';
import { BellPlus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import PriceAlertsList from '@/components/alerts/PriceAlertsList';
import {
    createPriceAlert,
    getAlertQuote,
    type AlertQuote,
    type SerializedPriceAlert,
} from '@/lib/actions/priceAlert.actions';
import { formatPrice } from '@/lib/alerts/format';

type Props = {
    symbol: string;
    initialAlerts: SerializedPriceAlert[];
};

/** "Set price alert" button for a stock page. Opens a dialog with the live price, a form and this stock's alerts. */
export default function PriceAlertButton({ symbol, initialAlerts }: Props) {
    const [open, setOpen] = useState(false);
    const [alerts, setAlerts] = useState(initialAlerts);
    const [quote, setQuote] = useState<AlertQuote | null>(null);
    const [quoteState, setQuoteState] = useState<'idle' | 'loading' | 'error'>('idle');
    const [target, setTarget] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    const activeCount = alerts.filter((a) => a.status === 'ACTIVE').length;

    const loadQuote = async () => {
        setQuoteState('loading');
        try {
            const q = await getAlertQuote(symbol);
            setQuote(q);
            setQuoteState(q ? 'idle' : 'error');
        } catch {
            setQuoteState('error');
        }
    };

    const handleOpenChange = (next: boolean) => {
        setOpen(next);
        if (next) {
            setError('');
            setMessage('');
            void loadQuote();
        }
    };

    const targetNumber = Number(target);
    const validTarget = target !== '' && Number.isFinite(targetNumber) && targetNumber > 0;
    const direction = quote && validTarget ? (targetNumber > quote.price ? 'ABOVE' : targetNumber < quote.price ? 'BELOW' : null) : null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validTarget) return;
        setSaving(true);
        setError('');
        setMessage('');
        try {
            const res = await createPriceAlert(symbol, targetNumber);
            if (res.ok) {
                setAlerts((prev) => [res.alert, ...prev]);
                setTarget('');
                setMessage(
                    `Alert set. We'll email you once if ${symbol} ${res.alert.condition === 'ABOVE' ? 'rises' : 'falls'} to ${formatPrice(res.alert.targetPrice, res.alert.currency)}.`
                );
            } else {
                setError(res.error);
            }
        } catch {
            setError('Could not set the alert. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    className="w-full h-11 gap-2 text-base text-gray-300 border-gray-600 hover:text-gray-100 hover:border-gray-500"
                >
                    <BellPlus className="h-4 w-4" />
                    Set price alert
                    {activeCount > 0 && <span className="text-sm text-gray-500">({activeCount} active)</span>}
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md bg-gray-900 border border-gray-700 text-gray-100">
                <DialogHeader>
                    <DialogTitle>Price alert for {symbol}</DialogTitle>
                    <DialogDescription className="text-gray-400">
                        We check prices every 5 minutes while the market is open and email you once when your price is
                        reached.
                    </DialogDescription>
                </DialogHeader>

                <div className="rounded-lg bg-gray-800 px-3 py-2.5 text-sm">
                    {quoteState === 'loading' && (
                        <span className="flex items-center gap-2 text-gray-400">
                            <Loader2 className="h-4 w-4 animate-spin" /> Getting the live price…
                        </span>
                    )}
                    {quoteState === 'error' && (
                        <span className="text-red-400">
                            No live price is available for {symbol} right now, so alerts can&apos;t be set.{' '}
                            <button type="button" onClick={loadQuote} className="underline cursor-pointer">
                                Try again
                            </button>
                        </span>
                    )}
                    {quoteState === 'idle' && quote && (
                        <span className="text-gray-400">
                            Current price{' '}
                            <span className="font-semibold text-gray-100">{formatPrice(quote.price, quote.currency)}</span>
                            <span className="text-gray-500">
                                {' '}
                                · as of{' '}
                                {new Date(quote.asOf).toLocaleString([], {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                })}
                            </span>
                        </span>
                    )}
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col gap-2">
                    <label htmlFor="alert-target" className="text-sm text-gray-400">
                        Alert me when the price reaches{quote ? ` (${quote.currency})` : ''}
                    </label>
                    <div className="flex gap-2">
                        <Input
                            id="alert-target"
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            step="0.01"
                            placeholder={quote ? quote.price.toFixed(2) : 'Price'}
                            value={target}
                            onChange={(e) => setTarget(e.target.value)}
                            disabled={!quote}
                            className="h-11 bg-gray-800 border-gray-600 text-gray-100"
                        />
                        <Button
                            type="submit"
                            disabled={!quote || !validTarget || !direction || saving}
                            className="yellow-btn h-11 px-5 shrink-0"
                        >
                            {saving ? 'Setting…' : 'Set alert'}
                        </Button>
                    </div>
                    {quote && validTarget && (
                        <p className="text-xs text-gray-500">
                            {direction === 'ABOVE' &&
                                `Fires when ${symbol} rises to ${formatPrice(targetNumber, quote.currency)} or higher.`}
                            {direction === 'BELOW' &&
                                `Fires when ${symbol} falls to ${formatPrice(targetNumber, quote.currency)} or lower.`}
                            {direction === null && 'That is the current price. Enter a price above or below it.'}
                        </p>
                    )}
                    {error && <p className="text-sm text-red-400">{error}</p>}
                    {message && <p className="text-sm text-teal-400">{message}</p>}
                </form>

                {alerts.length > 0 && (
                    <div className="flex flex-col gap-2 border-t border-gray-700 pt-3">
                        <h3 className="text-sm font-semibold text-gray-300">Your alerts for {symbol}</h3>
                        <div className="max-h-60 overflow-y-auto">
                            <PriceAlertsList
                                alerts={alerts}
                                onDeleted={(id) => setAlerts((prev) => prev.filter((a) => a.id !== id))}
                            />
                        </div>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
