'use server';

import {auth} from "@/lib/better-auth/auth";
import {headers} from "next/headers";
import {consumeRateLimits, getClientIp} from "@/lib/auth/rateLimit";

const MINUTE = 60_000;
const TOO_MANY_ATTEMPTS = 'Too many attempts. Please wait a few minutes and try again.';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 80;
const MAX_PROFILE_FIELD_LENGTH = 100;

type AuthResult = { success: true; needsVerification?: boolean } | { success: false; error: string };

/** Where the confirmation link lands. Errors arrive as ?error=token_expired and similar. */
const VERIFY_CALLBACK_URL = '/sign-in';

const isString = (v: unknown): v is string => typeof v === 'string';
const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** better-auth throws a 403 APIError ("Email not verified", code EMAIL_NOT_VERIFIED) for unconfirmed accounts. */
const isEmailNotVerified = (e: unknown) => {
    const err = e as { message?: unknown; status?: unknown; body?: { code?: unknown; message?: unknown } } | null;
    return (
        err?.body?.code === 'EMAIL_NOT_VERIFIED' ||
        (typeof err?.message === 'string' && /email not verified/i.test(err.message)) ||
        (typeof err?.body?.message === 'string' && /email not verified/i.test(err.body.message)) ||
        err?.status === 'FORBIDDEN'
    );
};

export const signUpWithEmail = async (data: SignUpFormData): Promise<AuthResult> => {
    const { email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry } = data ?? {};
    if (![email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry].every(isString)) {
        return { success: false, error: 'Please fill in every field.' };
    }
    const name = fullName.trim();
    const cleanEmail = normalizeEmail(email);
    if (name.length < 2 || name.length > MAX_NAME_LENGTH) {
        return { success: false, error: `Name must be 2–${MAX_NAME_LENGTH} characters.` };
    }
    if (!EMAIL_PATTERN.test(cleanEmail)) return { success: false, error: 'Enter a valid email address.' };
    if ([country, investmentGoals, riskTolerance, preferredIndustry].some((f) => f.length > MAX_PROFILE_FIELD_LENGTH)) {
        return { success: false, error: 'One of the profile answers is too long.' };
    }

    const ip = await getClientIp();
    const allowed = await consumeRateLimits([
        { key: `sign-up:ip:${ip}`, limit: 5, windowMs: 60 * MINUTE },
        { key: `sign-up:email:${cleanEmail}`, limit: 3, windowMs: 60 * MINUTE },
    ]);
    if (!allowed) return { success: false, error: TOO_MANY_ATTEMPTS };

    try {
        // Built as a variable so the extra profile fields (better-auth additionalFields) type-check.
        const body = {
            email: cleanEmail, password, name, callbackURL: VERIFY_CALLBACK_URL,
            country, investmentGoals, riskTolerance, preferredIndustry,
        };
        await auth.api.signUpEmail({ body });
        // better-auth has emailed a confirmation link; the welcome email follows once it's clicked.
        return { success: true, needsVerification: true };
    } catch (e) {
        console.log('Sign up failed', e)
        return { success: false, error: 'Sign up failed. The email may already be registered.' }
    }
}

export const signInWithEmail = async (data: SignInFormData): Promise<AuthResult> => {
    const { email, password } = data ?? {};
    if (!isString(email) || !isString(password)) return { success: false, error: 'Enter your email and password.' };
    const cleanEmail = normalizeEmail(email);

    const ip = await getClientIp();
    const allowed = await consumeRateLimits([
        { key: `sign-in:ip:${ip}`, limit: 20, windowMs: 15 * MINUTE },
        { key: `sign-in:email:${cleanEmail}`, limit: 10, windowMs: 15 * MINUTE },
    ]);
    if (!allowed) return { success: false, error: TOO_MANY_ATTEMPTS };

    try {
        await auth.api.signInEmail({ body: { email: cleanEmail, password, callbackURL: VERIFY_CALLBACK_URL } })
        return { success: true }
    } catch (e) {
        if (isEmailNotVerified(e)) {
            return { success: false, error: "Please confirm your email first. We've sent you a new confirmation link." };
        }
        console.log('Sign in failed', e)
        return { success: false, error: 'Incorrect email or password.' }
    }
}

export const signOut = async () => {
    try {
        await auth.api.signOut({ headers: await headers() });
    } catch (e) {
        console.log('Sign out failed', e)
        return { success: false, error: 'Sign out failed' }
    }
}
