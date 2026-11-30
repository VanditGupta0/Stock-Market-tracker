/** A plain-text Gemini call. The AI Trader agent has its own JSON-mode call in `lib/agent/engine.ts`. */

export const GEMINI_TEXT_MODEL = 'gemini-3.5-flash-lite';

export interface GeminiTurn {
    role: 'user' | 'model';
    text: string;
}

export interface GeminiTextRequest {
    system: string;
    turns: GeminiTurn[];
    temperature?: number;
    maxOutputTokens?: number;
    timeoutMs?: number;
}

export type GeminiTextResult = { ok: true; text: string } | { ok: false; error: string };

export async function generateGeminiText(req: GeminiTextRequest): Promise<GeminiTextResult> {
    const key = process.env.GEMINI_API_KEY ?? '';
    if (!key) return { ok: false, error: 'GEMINI_API_KEY is not set' };

    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TEXT_MODEL}:generateContent`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: req.system }] },
                    contents: req.turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
                    generationConfig: {
                        temperature: req.temperature ?? 0.3,
                        maxOutputTokens: req.maxOutputTokens ?? 1024,
                    },
                }),
                cache: 'no-store',
                signal: AbortSignal.timeout(req.timeoutMs ?? 30000),
            }
        );
        if (!res.ok) return { ok: false, error: `Gemini returned HTTP ${res.status}` };

        const data = await res.json();
        const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? [];
        const text = parts.map((p) => p.text ?? '').join('').trim();
        if (!text) return { ok: false, error: 'Gemini returned an empty reply' };
        return { ok: true, text };
    } catch (err) {
        console.error('Gemini text request failed', err);
        return { ok: false, error: 'Gemini request failed' };
    }
}
