import { Schema, model, models, type Document, type Model } from 'mongoose';

export type PriceAlertCondition = 'ABOVE' | 'BELOW';
export type PriceAlertStatus = 'ACTIVE' | 'TRIGGERED';

/**
 * "Email me when SYMBOL goes above/below a price." Checked by the `check-prices` Inngest job.
 * Prices are in the listing's own currency (₹ for NSE, $ for US), matching what the user sees.
 */
export interface PriceAlertDoc extends Document {
    userId: string;
    /** Where the alert email goes. Saved when the alert is created. */
    email: string;
    symbol: string;
    company: string;
    condition: PriceAlertCondition;
    targetPrice: number;
    currency: string;
    /** The price when the alert was set, for context. */
    priceAtCreation: number;
    status: PriceAlertStatus;
    triggeredAt?: Date;
    triggeredPrice?: number;
    /** When the alert email was sent. Missing if sending failed. */
    notifiedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const PriceAlertSchema = new Schema<PriceAlertDoc>(
    {
        userId: { type: String, required: true, index: true },
        email: { type: String, required: true },
        symbol: { type: String, required: true, uppercase: true, trim: true },
        company: { type: String, required: true },
        condition: { type: String, enum: ['ABOVE', 'BELOW'], required: true },
        targetPrice: { type: Number, required: true },
        currency: { type: String, required: true },
        priceAtCreation: { type: Number, required: true },
        status: { type: String, enum: ['ACTIVE', 'TRIGGERED'], default: 'ACTIVE', index: true },
        triggeredAt: { type: Date },
        triggeredPrice: { type: Number },
        notifiedAt: { type: Date },
    },
    { timestamps: true }
);

export const PriceAlert: Model<PriceAlertDoc> =
    (models?.PriceAlert as Model<PriceAlertDoc>) || model<PriceAlertDoc>('PriceAlert', PriceAlertSchema);
