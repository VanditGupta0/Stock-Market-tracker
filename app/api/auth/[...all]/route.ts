import { toNextJsHandler } from 'better-auth/next-js';
import { auth } from '@/lib/better-auth/auth';

/**
 * better-auth's HTTP endpoints. The app signs users in and up through server actions; this route
 * exists so the email-verification link (/api/auth/verify-email) works. better-auth's own rate
 * limiter applies to every request that comes through here.
 */
export const { GET, POST } = toNextJsHandler(auth);
