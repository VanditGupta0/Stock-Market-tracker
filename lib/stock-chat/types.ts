/** Shared by the stock chat API route and the client component. */

export interface StockChatMessage {
    role: 'user' | 'assistant';
    content: string;
}

export interface StockChatSource {
    n: number;
    headline: string;
    source: string;
    url: string;
    publishedAt: string;
}

export interface StockChatResponse {
    answer: string;
    /** News items the answer cites, by their [n] number. */
    sources: StockChatSource[];
    /** Data that couldn't be loaded for this stock. */
    gaps: string[];
}
