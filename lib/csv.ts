export type Cell = string | number | Date | null | undefined;

/**
 * Format one CSV cell (RFC 4180). Text that starts with a formula character is
 * prefixed with a quote so spreadsheets don't run it. Numbers are left as they
 * are, so negative values stay numeric.
 */
function toCell(value: Cell): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'number') return Number.isFinite(value) ? String(Math.round(value * 10000) / 10000) : '';

    let text = value instanceof Date ? value.toISOString() : String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
    return text;
}

/** Build a CSV document. Starts with a UTF-8 BOM so Excel reads ₹ and other non-ASCII text correctly. */
export function toCsv(header: string[], rows: Cell[][]): string {
    const lines = [header, ...rows].map((row) => row.map(toCell).join(','));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
