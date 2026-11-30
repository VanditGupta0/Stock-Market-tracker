'use server';

import {auth} from "@/lib/better-auth/auth";
import {headers} from "next/headers";
import {consumeRateLimits, getClientIp} from "@/lib/auth/rateLimit";
import {inngest} from "@/lib/inngest/client";

const MINUTE = 60_000;
const TOO_MANY_ATTEMPTS = 'Too many attempts. Please wait a few minutes and try again.';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 80;
const MAX_PROFILE_FIELD_LENGTH = 100;

type AuthResult = { success: true } | { success: false; error: string };

const isString = (v: unknown): v is string => typeof v === 'string';
const normalizeEmail = (email: string) => email.trim().toLowerCase();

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
            email: cleanEmail, password, name, callbackURL: '/',
            country, investmentGoals, riskTolerance, preferredIndustry,
        };
        await auth.api.signUpEmail({ body });
    } catch (e) {
        console.log('Sign up failed', e)
        return { success: false, error: 'Sign up failed. The email may already be registered.' }
    }

    // The account exists and the user is signed in, so a failed welcome email shouldn't fail sign-up.
    try {
        await inngest.send({
            name: 'app/user.created',
            data: { email: cleanEmail, name, country, investmentGoals, riskTolerance, preferredIndustry },
        });
    } catch (e) {
        console.error('Could not queue the welcome email', e);
    }
    return { success: true };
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
        await auth.api.signInEmail({ body: { email: cleanEmail, password, callbackURL: '/' } })
        return { success: true }
    } catch (e) {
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
