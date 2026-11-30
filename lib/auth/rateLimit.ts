import { headers } from 'next/headers';
import { connectToDatabase } from '@/database/mongoose';
import { AuthRateLimit } from '@/database/models/authRateLimit.model';

/**
 * Rate limits for the sign-in and sign-up server actions.
 *
 * better-auth's own limiter only runs in its HTTP handler, and these actions call auth.api directly,
 * so they need their own. Counters are stored in MongoDB (fixed windows, auto-deleted by a TTL index)
 * so the limit holds across serverless instances.
 */

export type RateLimitRule = { key: string; limit: number; windowMs: number };

/** The caller's IP as reported by the platform proxy (Vercel sets x-forwarded-for). */
export async function getClientIp(): Promise<string> {
    const h = await headers();
    const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim();
    return forwarded || h.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Counts one attempt against every rule. Returns false if any rule is already over its limit.
 * Each counter is incremented atomically, so concurrent requests can't slip past the limit.
 */
export async function consumeRateLimits(rules: RateLimitRule[]): Promise<boolean> {
    await connectToDatabase();
    const now = Date.now();
    const counts = await Promise.all(
        rules.map(async ({ key, windowMs }) => {
            const windowStart = Math.floor(now / windowMs) * windowMs;
            const doc = await AuthRateLimit.findOneAndUpdate(
                { key: `${key}:${windowStart}` },
                { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs) } },
                { upsert: true, new: true }
            ).lean();
            return doc?.count ?? 1;
        })
    );
    return rules.every((rule, i) => counts[i] <= rule.limit);
}
