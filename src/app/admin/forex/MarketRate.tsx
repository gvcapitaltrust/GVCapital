"use client";

import React, { useEffect, useState } from "react";
import InfoTip from "@/components/InfoTip";
import { formatDate } from "@/lib/dateUtils";
import type { ReferenceRate } from "@/lib/marketRate";
import { supabase } from "@/lib/supabaseClient";

const quote = (locale: string) => `https://s.tradingview.com/embed-widget/single-quote/?locale=${locale}#${encodeURIComponent(JSON.stringify({ symbol: "FX_IDC:USDMYR", width: "100%", height: 80, colorTheme: "light", isTransparent: true }))}`;

/** The live market rate, and our rate against Bank Negara's official one. For reference only: no price uses it. */
export default function MarketRate({ ourRate, lang }: { ourRate: number; lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const [official, setOfficial] = useState<ReferenceRate | "failed" | null>(null);

    useEffect(() => {
        (async () => {
            const { data: { session } } = await supabase.auth.getSession();
            const res = await fetch("/api/admin/market-rate", { headers: { Authorization: `Bearer ${session?.access_token ?? ""}` } });
            setOfficial(res.ok ? await res.json() : "failed");
        })().catch(() => setOfficial("failed"));
    }, []);

    const found = official && official !== "failed" ? official : null;
    const gap = found ? ourRate - found.rate : 0;
    const sign = gap < 0 ? "-" : "+";
    return (
        <section aria-label={zh ? "市场汇率" : "Market rate"} className="grid items-start gap-x-6 gap-y-3 rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 sm:grid-cols-2 sm:p-4 lg:grid-cols-[2fr_1fr_1fr]">
            <div className="min-w-0 sm:col-span-2 lg:col-span-1">
                <h2 className="flex items-center gap-1.5">
                    {zh ? "即时市场汇率" : "Live market rate"}
                    <InfoTip text={zh ? "由 TradingView 提供，市场开市时自动更新。仅供参考，不影响客户汇率。" : "Provided by TradingView. It updates by itself while the market is open. For reference only: it does not change client rates."} />
                </h2>
                {/* A frame, not TradingView's script, so it cannot reach the staff sign-in on this page. */}
                <iframe title={zh ? "即时 USD 兑 MYR 市场汇率" : "Live USD to MYR market rate"} src={quote(zh ? "zh_CN" : "en")} sandbox="allow-scripts allow-same-origin allow-popups" referrerPolicy="strict-origin" className="h-20 w-full" />
            </div>
            <div>
                <p className="flex items-center gap-1.5">
                    {zh ? "国家银行参考汇率" : "Bank Negara reference rate"}
                    <InfoTip text={zh ? "国家银行每个交易日下午公布一次的吉隆坡 USD/MYR 参考汇率。" : "The Kuala Lumpur USD/MYR reference rate, published by Bank Negara Malaysia once each trading day, in the afternoon."} />
                </p>
                <p className="text-sm font-semibold tabular-nums text-gray-900">{found ? `RM ${found.rate.toFixed(4)}` : official ? (zh ? "暂时无法取得" : "Not available") : (zh ? "载入中…" : "Loading…")}</p>
                {found && <p>{formatDate(found.date)}</p>}
            </div>
            {found && (
                <div>
                    <p>{zh ? "我们的汇率与参考汇率相差" : "Our rate against the reference"}</p>
                    <p className="text-sm font-semibold tabular-nums text-gray-900">{sign}RM {Math.abs(gap).toFixed(4)}</p>
                    <p className="tabular-nums">{sign}{Math.abs(gap / found.rate * 100).toFixed(2)}%</p>
                </div>
            )}
        </section>
    );
}
