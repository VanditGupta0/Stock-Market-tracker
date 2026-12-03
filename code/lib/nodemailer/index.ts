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

/** The "confirm your email" message better-auth asks us to send after sign-up or sign-in. */
export const sendVerificationEmail = async ({ email, name, url }: { email: string; name: string; url: string }) => {
    const safeName = escapeHtml(name);
    const safeUrl = escapeHtml(url);
    const html = `<!DOCTYPE html>
<html lang="en"><body style="margin:0;padding:24px;background:#050505;font-family:Arial,sans-serif;color:#CCDADC;">
  <div style="max-width:520px;margin:0 auto;background:#141414;border:1px solid #30333A;border-radius:8px;padding:32px;">
    <h1 style="margin:0 0 16px;font-size:22px;color:#FDD458;">Confirm your email</h1>
    <p style="margin:0 0 24px;font-size:16px;line-height:1.6;">Hi ${safeName}, click the button below to confirm your email address and finish setting up your Signalist account. The link expires in 1 hour.</p>
    <a href="${safeUrl}" style="display:inline-block;background:#FDD458;color:#000;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:6px;">Confirm email</a>
    <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#9095A1;">If you didn't sign up for Signalist, you can ignore this email.</p>
  </div>
</body></html>`;

    await transporter.sendMail({
        from: `"Signalist" <signalist@jsmastery.pro>`,
        to: email,
        subject: 'Confirm your Signalist email',
        text: `Hi ${name}, confirm your Signalist email address: ${url}

If you didn't sign up, ignore this email.`,
        html,
    });
};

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
