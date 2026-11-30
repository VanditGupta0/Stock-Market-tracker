'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw, Send, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StockChatMessage, StockChatResponse, StockChatSource } from '@/lib/stock-chat/types';

type ChatEntry = StockChatMessage & { sources?: StockChatSource[] };

const MAX_QUESTION_CHARS = 500;

const SUGGESTIONS = [
    'What does this company do?',
    'How has the stock performed this year?',
    'Is there any important news this week?',
    'Is it expensive compared to its earnings?',
];

/** "Ask about this stock" chat on a stock page. Answers come from /api/stock-chat. */
export default function StockChat({ symbol }: { symbol: string }) {
    const [entries, setEntries] = useState<ChatEntry[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [gaps, setGaps] = useState<string[]>([]);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = scrollRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [entries, loading]);

    const ask = async (question: string) => {
        const text = question.trim();
        if (!text || loading) return;

        const next: ChatEntry[] = [...entries, { role: 'user', content: text }];
        setEntries(next);
        setInput('');
        setError('');
        setLoading(true);
        try {
            const res = await fetch('/api/stock-chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    symbol,
                    messages: next.map(({ role, content }) => ({ role, content })),
                }),
            });
            const data = (await res.json().catch(() => ({}))) as Partial<StockChatResponse> & { error?: string };
            if (!res.ok || !data.answer) {
                throw new Error(data.error || 'Something went wrong. Please try again.');
            }
            setEntries([...next, { role: 'assistant', content: data.answer, sources: data.sources ?? [] }]);
            setGaps(data.gaps ?? []);
        } catch (err) {
            // Drop the unanswered question and put it back in the box so it can be retried.
            setEntries(entries);
            setInput(text);
            setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const reset = () => {
        setEntries([]);
        setError('');
        setGaps([]);
    };

    return (
        <section className="flex flex-col rounded-lg border border-gray-700 bg-gray-900/60">
            <header className="flex items-start justify-between gap-3 border-b border-gray-700 px-4 py-3">
                <div>
                    <h2 className="flex items-center gap-2 text-base font-semibold text-gray-100">
                        <Sparkles className="h-4 w-4 text-yellow-400" />
                        Ask about {symbol}
                    </h2>
                    <p className="mt-0.5 text-xs text-gray-500">
                        Gemini answers from this company&apos;s profile, financials, price history and last week&apos;s
                        news. Not investment advice.
                    </p>
                </div>
                {entries.length > 0 && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={reset}
                        disabled={loading}
                        aria-label="Start a new chat"
                        title="Start a new chat"
                        className="text-gray-400 hover:text-gray-100"
                    >
                        <RotateCcw />
                    </Button>
                )}
            </header>

            <div ref={scrollRef} className="flex max-h-[28rem] flex-col gap-3 overflow-y-auto px-4 py-3" aria-live="polite">
                {entries.length === 0 && (
                    <div className="flex flex-wrap gap-2">
                        {SUGGESTIONS.map((s) => (
                            <button
                                key={s}
                                type="button"
                                onClick={() => ask(s)}
                                disabled={loading}
                                className="cursor-pointer rounded-full border border-gray-600 px-3 py-1.5 text-left text-sm text-gray-300 transition-colors hover:border-gray-500 hover:text-gray-100 disabled:opacity-50"
                            >
                                {s}
                            </button>
                        ))}
                    </div>
                )}

                {entries.map((e, i) =>
                    e.role === 'user' ? (
                        <div key={i} className="max-w-[85%] self-end rounded-lg bg-gray-700 px-3 py-2 text-sm text-gray-100 whitespace-pre-wrap">
                            {e.content}
                        </div>
                    ) : (
                        <div key={i} className="max-w-[95%] self-start rounded-lg bg-gray-800 px-3 py-2 text-sm text-gray-200">
                            <p className="whitespace-pre-wrap leading-relaxed">{e.content}</p>
                            {e.sources && e.sources.length > 0 && (
                                <ol className="mt-2 flex flex-col gap-1 border-t border-gray-700 pt-2 text-xs text-gray-400">
                                    {e.sources.map((s) => (
                                        <li key={s.n}>
                                            [{s.n}]{' '}
                                            <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-200">
                                                {s.headline}
                                            </a>{' '}
                                            <span className="text-gray-500">
                                                · {s.source} · {new Date(s.publishedAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}
                                            </span>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </div>
                    )
                )}

                {loading && (
                    <div className="flex items-center gap-2 self-start text-sm text-gray-400">
                        <Loader2 className="h-4 w-4 animate-spin" /> Looking at {symbol}&apos;s data…
                    </div>
                )}
            </div>

            {gaps.length > 0 && (
                <p className="px-4 pb-2 text-xs text-gray-500">Not available for {symbol}: {gaps.join('; ')}.</p>
            )}
            {error && <p className="px-4 pb-2 text-sm text-red-400">{error}</p>}

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void ask(input);
                }}
                className="flex gap-2 border-t border-gray-700 px-4 py-3"
            >
                <label htmlFor="stock-chat-input" className="sr-only">
                    Ask a question about {symbol}
                </label>
                <input
                    id="stock-chat-input"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    maxLength={MAX_QUESTION_CHARS}
                    placeholder={`Ask anything about ${symbol}…`}
                    disabled={loading}
                    autoComplete="off"
                    className="h-11 flex-1 rounded-lg border border-gray-600 bg-gray-800 px-3 text-sm text-gray-100 placeholder:text-gray-500 outline-none focus:border-gray-500 disabled:opacity-60"
                />
                <Button type="submit" disabled={loading || !input.trim()} className="yellow-btn h-11 px-4 shrink-0" aria-label="Send">
                    <Send className="h-4 w-4" />
                </Button>
            </form>
        </section>
    );
}
