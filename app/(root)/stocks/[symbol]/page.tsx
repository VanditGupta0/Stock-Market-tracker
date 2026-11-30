import TradingViewWidget from "@/components/TradingViewWidget";
import WatchlistButton from "@/components/WatchlistButton";
import {
    BASELINE_WIDGET_CONFIG,
    CANDLE_CHART_WIDGET_CONFIG,
    COMPANY_FINANCIALS_WIDGET_CONFIG,
    COMPANY_PROFILE_WIDGET_CONFIG,
    SYMBOL_INFO_WIDGET_CONFIG,
    TECHNICAL_ANALYSIS_WIDGET_CONFIG,
} from "@/lib/constants";
import { auth } from "@/lib/better-auth/auth";
import { headers } from "next/headers";
import { getWatchlistSymbolsByEmail } from "@/lib/actions/watchlist.actions";
import { getPriceAlerts } from "@/lib/actions/priceAlert.actions";
import PriceAlertButton from "@/components/alerts/PriceAlertButton";
import StockChat from "@/components/stock-chat/StockChat";

const StockDetails = async ({ params }: StockDetailsPageProps) => {
    const { symbol } = await params;
    const session = await auth.api.getSession({ headers: await headers() });
    const [watchlistSymbols, priceAlerts] = session?.user
        ? await Promise.all([
              session.user.email ? getWatchlistSymbolsByEmail(session.user.email) : Promise.resolve([]),
              getPriceAlerts(symbol),
          ])
        : [[], []];
    const isInWatchlist = watchlistSymbols.some(
        (s) => s.toUpperCase() === symbol.toUpperCase()
    );

    const scriptUrl = 'https://s3.tradingview.com/external-embedding/embed-widget-';

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full">
            <section className="flex flex-col gap-6">
                <TradingViewWidget
                    scriptUrl={`${scriptUrl}symbol-info.js`}
                    config={SYMBOL_INFO_WIDGET_CONFIG(symbol)}
                    height={170}
                />
                <TradingViewWidget
                    scriptUrl={`${scriptUrl}advanced-chart.js`}
                    config={CANDLE_CHART_WIDGET_CONFIG(symbol)}
                    height={600}
                />
                <TradingViewWidget
                    scriptUrl={`${scriptUrl}advanced-chart.js`}
                    config={BASELINE_WIDGET_CONFIG(symbol)}
                    height={600}
                />
            </section>
            <section className="flex flex-col gap-6">
                <WatchlistButton
                    symbol={symbol.toUpperCase()}
                    company={symbol.toUpperCase()}
                    isInWatchlist={isInWatchlist}
                />
                {session?.user && (
                    <PriceAlertButton symbol={symbol.toUpperCase()} initialAlerts={priceAlerts} />
                )}
                {session?.user && <StockChat symbol={symbol.toUpperCase()} />}
                <TradingViewWidget
                    scriptUrl={`${scriptUrl}technical-analysis.js`}
                    config={TECHNICAL_ANALYSIS_WIDGET_CONFIG(symbol)}
                    height={400}
                />
                <TradingViewWidget
                    scriptUrl={`${scriptUrl}symbol-profile.js`}
                    config={COMPANY_PROFILE_WIDGET_CONFIG(symbol)}
                    height={440}
                />
                <TradingViewWidget
                    scriptUrl={`${scriptUrl}financials.js`}
                    config={COMPANY_FINANCIALS_WIDGET_CONFIG(symbol)}
                    height={464}
                />
            </section>
        </div>
    );
};

export default StockDetails;
