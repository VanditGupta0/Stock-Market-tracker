import { Schema, model, models, type Document, type Model } from 'mongoose';

/**
 * One counter per rate-limit key and fixed time window (e.g. sign-in attempts for one IP in one
 * 15-minute window). MongoDB deletes each counter once its window has ended (TTL index).
 */
export interface AuthRateLimitDoc extends Document {
    key: string;
    count: number;
    expiresAt: Date;
}

const AuthRateLimitSchema = new Schema<AuthRateLimitDoc>({
    key: { type: String, required: true, unique: true },
    count: { type: Number, required: true, default: 0 },
    expiresAt: { type: Date, required: true },
});

AuthRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthRateLimit: Model<AuthRateLimitDoc> =
    (models?.AuthRateLimit as Model<AuthRateLimitDoc>) || model<AuthRateLimitDoc>('AuthRateLimit', AuthRateLimitSchema);
