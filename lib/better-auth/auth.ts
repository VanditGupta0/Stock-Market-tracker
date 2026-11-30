import { betterAuth } from "better-auth";
import { mongodbAdapter} from "better-auth/adapters/mongodb";
import { connectToDatabase} from "@/database/mongoose";
import { nextCookies} from "better-auth/next-js";
import { inngest } from "@/lib/inngest/client";
import { sendVerificationEmail } from "@/lib/nodemailer";

let authInstance: ReturnType<typeof betterAuth> | null = null;

/** Profile answers from the sign-up form, stored on the user until the welcome email is sent. */
const profileField = { type: "string", required: false, input: true } as const;

export const getAuth = async () => {
    if(authInstance) return authInstance;

    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;

    if(!db) throw new Error('MongoDB connection not found');

    authInstance = betterAuth({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        database: mongodbAdapter(db as any),
        secret: process.env.BETTER_AUTH_SECRET,
        baseURL: process.env.BETTER_AUTH_URL,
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
            sendOnSignIn: true,
            autoSignInAfterVerification: true,
            sendVerificationEmail: async ({ user, url }) => {
                await sendVerificationEmail({ email: user.email, name: user.name, url });
            },
            // The welcome email goes out only once the address is proven to belong to the user.
            afterEmailVerification: async (user) => {
                const profile = user as typeof user & Record<string, unknown>;
                const field = (key: string) => (typeof profile[key] === 'string' && profile[key]) || 'Not provided';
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
