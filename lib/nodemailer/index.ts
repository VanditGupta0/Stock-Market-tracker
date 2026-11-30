import nodemailer from 'nodemailer';
import {
    WELCOME_EMAIL_TEMPLATE,
    NEWS_SUMMARY_EMAIL_TEMPLATE,
    STOCK_ALERT_UPPER_EMAIL_TEMPLATE,
    STOCK_ALERT_LOWER_EMAIL_TEMPLATE,
} from "@/lib/nodemailer/templates";

export const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.NODEMAILER_EMAIL!,
        pass: process.env.NODEMAILER_PASSWORD!,
    }
})

const INTRO_PARAGRAPH_OPEN =
    '<p class="mobile-text" style="margin: 0 0 30px 0; font-size: 16px; line-height: 1.6; color: #CCDADC;">';

/**
 * Gemini's welcome intro is untrusted text (sign-up profile fields go into its prompt). Keep only
 * its words and <strong> emphasis, escape everything else, and wrap it in our own paragraph markup.
 */
const sanitizeIntro = (intro: string) => {
    const text = intro
        .replace(/```(?:html)?/gi, '')
        .replace(/<(?!\/?strong>)[^>]*>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const safe = escapeHtml(text).replace(/&lt;(\/?)strong&gt;/g, '<$1strong>');
    return `${INTRO_PARAGRAPH_OPEN}${safe}</p>`;
};

export const sendWelcomeEmail = async ({ email, name, intro }: WelcomeEmailData) => {
    // Replacer functions so "$&"-style sequences in the values are not treated as patterns.
    const htmlTemplate = WELCOME_EMAIL_TEMPLATE
        .replace('{{name}}', () => escapeHtml(name))
        .replace('{{intro}}', () => sanitizeIntro(intro));

    const mailOptions = {
        from: `"Signalist" <signalist@jsmastery.pro>`,
        to: email,
        subject: `Welcome to Signalist - your stock market toolkit is ready!`,
        text: 'Thanks for joining Signalist',
        html: htmlTemplate,
    }

    await transporter.sendMail(mailOptions);
}

export const sendNewsSummaryEmail = async (
    { email, date, newsContent }: { email: string; date: string; newsContent: string }
): Promise<void> => {
    const htmlTemplate = NEWS_SUMMARY_EMAIL_TEMPLATE
        .replace('{{date}}', date)
        .replace('{{newsContent}}', newsContent);

    const mailOptions = {
        from: `"Signalist News" <signalist@jsmastery.pro>`,
        to: email,
        subject: `📈 Market News Summary Today - ${date}`,
        text: `Today's market news summary from Signalist`,
        html: htmlTemplate,
    };

    await transporter.sendMail(mailOptions);
};

function escapeHtml(text: string) {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export type PriceAlertEmailData = {
    email: string;
    symbol: string;
    company: string;
    condition: 'ABOVE' | 'BELOW';
    /** Already formatted with the currency, e.g. "₹1,750" or "$212.40". */
    currentPrice: string;
    targetPrice: string;
    /** When the price was traded, already formatted. */
    timestamp: string;
    alertsUrl: string;
};

/** Sent once when a price alert fires. */
export const sendPriceAlertEmail = async (data: PriceAlertEmailData): Promise<void> => {
    const template = data.condition === 'ABOVE' ? STOCK_ALERT_UPPER_EMAIL_TEMPLATE : STOCK_ALERT_LOWER_EMAIL_TEMPLATE;
    const values: Record<string, string> = {
        symbol: data.symbol,
        company: data.company,
        currentPrice: data.currentPrice,
        targetPrice: data.targetPrice,
        timestamp: data.timestamp,
        alertsUrl: data.alertsUrl,
    };
    const html = template.replace(/{{(\w+)}}/g, (match, key: string) =>
        key in values ? escapeHtml(values[key]) : match
    );

    const direction = data.condition === 'ABOVE' ? 'rose above' : 'fell below';
    await transporter.sendMail({
        from: `"Signalist Alerts" <signalist@jsmastery.pro>`,
        to: data.email,
        subject: `${data.symbol} ${direction} ${data.targetPrice}`,
        text: `${data.symbol} (${data.company}) ${direction} your alert price of ${data.targetPrice}. It last traded at ${data.currentPrice} (${data.timestamp}). Manage your alerts: ${data.alertsUrl}`,
        html,
    });
};
