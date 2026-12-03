import { betterAuth } from "better-auth";
import { mongodbAdapter} from "better-auth/adapters/mongodb";
import { connectToDatabase} from "@/database/mongoose";
import { nextCookies} from "better-auth/next-js";
import { inngest } from "@/lib/inngest/client";
import { sendVerificationEmail } from "@/lib/nodemailer";

let authInstance: ReturnType<typeof betterAuth> | null = null;

/** Profile answers from the sign-up form, stored on the user until the welcome email is sent. */
const profileField = { type: "string", required: false, input: true } as const;

/**
 * The address links in auth emails point to. On a Vercel production deployment this is the
 * production domain, so a BETTER_AUTH_URL copied from a local .env (http://localhost:3000) can't
 * send users a confirmation link they can't open. Everywhere else BETTER_AUTH_URL is used.
 */
const getBaseURL = () => {
    const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    if (process.env.VERCEL_ENV === "production" && productionHost) return `https://${productionHost}`;
    return process.env.BETTER_AUTH_URL;
};

export const getAuth = async () => {
    if(authInstance) return authInstance;

    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;

    if(!db) throw new Error('MongoDB connection not found');

    authInstance = betterAuth({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        database: mongodbAdapter(db as any),
        secret: process.env.BETTER_AUTH_SECRET,
        baseURL: getBaseURL(),
        emailAndPassword: {
            enabled: true,
            disableSignUp: false,
            // Accounts can't sign in, and receive no other mail, until the address is confirmed.
            requireEmailVerification: true,
            minPasswordLength: 8,
            maxPasswordLength: 128,
            autoSignIn: true,
        },
        emailVerification: {
            sendOnSignUp: true,
            // Signing in to an unconfirmed account sends a fresh link.
            sendOnSignIn: true,
            autoSignInAfterVerification: true,
            expiresIn: 60 * 60, // the link is valid for one hour
            sendVerificationEmail: async ({ user, url }) => {
                // Not rethrown: the account already exists, and signing in sends a new link.
                try {
                    await sendVerificationEmail({ email: user.email, name: user.name, url });
                } catch (e) {
                    console.error('Could not send the confirmation email', e);
                }
            },
            // The welcome email goes out only once the address is proven to belong to the user.
            afterEmailVerification: async (user) => {
                const profile = user as typeof user & Record<string, unknown>;
                const field = (key: string) => (typeof profile[key] === 'string' && profile[key]) || 'Not provided';
                // The address is already confirmed at this point. If the welcome email can't be
                // queued (for example Inngest is unreachable), log it rather than failing the link.
                try {
                    await inngest.send({
                        name: 'app/user.created',
                        data: {
                            email: user.email,
                            name: user.name,
                            country: field('country'),
                            investmentGoals: field('investmentGoals'),
                            riskTolerance: field('riskTolerance'),
                            preferredIndustry: field('preferredIndustry'),
                        },
                    });
                } catch (e) {
                    console.error('Could not queue the welcome email', e);
                }
            },
        },
        user: {
            additionalFields: {
                country: profileField,
                investmentGoals: profileField,
                riskTolerance: profileField,
                preferredIndustry: profileField,
            },
        },
        // Applies to requests through app/api/auth/[...all]. Stored in MongoDB so it holds across instances.
        rateLimit: { enabled: true, storage: "database" },
        plugins: [nextCookies()],
    });

    return authInstance;
}

export const auth = await getAuth();
