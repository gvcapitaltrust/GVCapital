"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { notify } from "@/components/Feedback";
import InfoTip from "@/components/InfoTip";
import { usePaged } from "@/components/Pager";
import PageSkeleton from "@/components/PageSkeleton";
import { formatDateTime } from "@/lib/dateUtils";
import { ratePoints } from "@/lib/rateHistory";
import { useAdmin } from "@/providers/AdminProvider";
import MarketRate from "./MarketRate";
import RateChart, { RATE_LINES } from "./RateChart";

const CARD = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";
const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

export default function ForexClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const { users, forexHistory, loading, forexRate, forexSpread, handleUpdateExchangeRate } = useAdmin();
    // null until typed in, so the boxes follow the saved values.
    const [rateText, setRateText] = useState<string | null>(null);
    const [spreadText, setSpreadText] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [now] = useState(() => Date.now());
    const { pageRows, pager } = usePaged(forexHistory, lang);
    const points = useMemo(
        () => ratePoints(forexHistory, forexRate, forexSpread, Math.max(now, new Date(forexHistory[0]?.created_at ?? 0).getTime())),
        [forexHistory, forexRate, forexSpread, now]);

    const t = zh ? {
        title: "汇率", tip: "所有存款与提款所用的 USD 兑 MYR 汇率。存款汇率为汇率加点差，提款汇率为汇率减点差。", chart: "目前客户汇率",
        chartTip: "较早的更改没有记录点差，图表以其后首个已知点差计算。", change: "更改汇率", rate: "汇率 (1 USD = RM)", spread: "点差 (RM)",
        deposit: "存款汇率", withdrawal: "提款汇率", income: "每存入及提取 USD 1,000 的点差收入", review: "检查更改", history: "汇率记录", none: "暂无汇率更改记录。",
        bad: "汇率必须大于点差，且点差不能为负数。", same: "汇率与点差没有更改。",
    } : {
        title: "Exchange Rate", tip: "The USD to MYR rate used for all deposits and withdrawals. The spread is added for deposits and deducted for withdrawals.", chart: "Current client rates",
        chartTip: "Older changes did not record the spread. The chart uses the first known spread after them.", change: "Change rate", rate: "Rate (1 USD = RM)", spread: "Spread (RM)",
        deposit: "Deposit rate", withdrawal: "Withdrawal rate", income: "Spread income per USD 1,000 deposited and withdrawn", review: "Review change", history: "Rate history", none: "No rate changes yet.",
        bad: "The rate must be higher than the spread, and the spread cannot be negative.", same: "The rate and spread have not changed.",
    };

    if (loading) return <PageSkeleton />;

    const current = { deposit: forexRate + forexSpread, rate: forexRate, withdrawal: forexRate - forexSpread };
    const rate = round4(parseFloat(rateText ?? String(forexRate)));
    const spread = round4(parseFloat(spreadText ?? String(forexSpread)));
    const valid = spread >= 0 && rate > spread;

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!valid) return notify(t.bad);
        if (rate === forexRate && spread === forexSpread) return notify(t.same);
        setBusy(true);
        if (await handleUpdateExchangeRate(rate, spread)) { setRateText(null); setSpreadText(null); }
        setBusy(false);
    };
    const line = (label: string, value: string) => <p className="flex items-end justify-between gap-3">{label}<span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">{value}</span></p>;
    const moved = (from: number, to: number) => (
        <span className="flex items-center justify-end gap-1.5 tabular-nums">{from.toFixed(4)}<ArrowRight aria-hidden className="h-3 w-3" /><span className="font-semibold text-gray-900">{to.toFixed(4)}</span></span>
    );

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/admin?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{t.title}</h1>
                <InfoTip text={t.tip} />
            </div>

            <MarketRate ourRate={forexRate} lang={lang} />

            <div className="grid items-start gap-3 lg:grid-cols-[3fr_2fr]">
                <section className={CARD}>
                    <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">{t.chart}{forexHistory.some((h) => h.new_spread == null) && <InfoTip text={t.chartTip} />}</h2>
                    <dl className="mb-3 grid grid-cols-3 gap-2 text-xs text-gray-600">
                        {RATE_LINES.map((l) => (
                            <div key={l.key} className="min-w-0">
                                <dt className="flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: l.colour }} />{l[lang]}</dt>
                                <dd className="text-sm font-semibold tabular-nums text-gray-900">RM {current[l.key].toFixed(4)}</dd>
                            </div>
                        ))}
                    </dl>
                    {points.length > 1 && <RateChart points={points} lang={lang} />}
                </section>

                <form onSubmit={save} className={`${CARD} space-y-3 text-xs text-gray-600`}>
                    <h2 className="text-sm font-semibold text-gray-900">{t.change}</h2>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
                        <label className="min-w-0">{t.rate}<input required type="number" inputMode="decimal" min="0" step="0.0001" value={rateText ?? forexRate.toFixed(4)} onChange={(e) => setRateText(e.target.value)} className="mt-1 w-full" /></label>
                        <label className="min-w-0">{t.spread}<input required type="number" inputMode="decimal" min="0" step="0.0001" value={spreadText ?? forexSpread.toFixed(4)} onChange={(e) => setSpreadText(e.target.value)} className="mt-1 w-full" /></label>
                    </div>
                    <div className="space-y-1 rounded-lg bg-gray-50 p-3">
                        {line(t.deposit, valid ? `RM ${(rate + spread).toFixed(4)}` : "-")}
                        {line(t.withdrawal, valid ? `RM ${(rate - spread).toFixed(4)}` : "-")}
                        {line(t.income, valid ? `RM ${(2000 * spread).toFixed(2)}` : "-")}
                    </div>
                    <button type="submit" disabled={busy} className="nav-press min-h-11 w-full rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{t.review}</button>
                </form>
            </div>

            <section className={CARD}>
                <h2 className="mb-1 text-sm font-semibold text-gray-900">{t.history}</h2>
                {forexHistory.length === 0 ? <p className="py-6 text-center text-xs text-gray-600">{t.none}</p> : (
                    <ul className="divide-y divide-gray-100 text-xs text-gray-600">
                        {pageRows.map((h) => {
                            const from = Number(h.old_rate), to = Number(h.new_rate), pct = (to - from) / from * 100;
                            const spreadMoved = h.new_spread != null && Number(h.old_spread) !== Number(h.new_spread);
                            return (
                                <li key={h.id} className="flex items-start gap-3 py-2">
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-900">{formatDateTime(h.created_at)}</p>
                                        <p className="break-words">{users.find((u) => u.id === h.changed_by)?.full_name || "-"}</p>
                                    </div>
                                    <div className="space-y-0.5 text-right">
                                        {from !== to && <div className="flex flex-wrap justify-end gap-x-3">{moved(from, to)}<span className={`font-semibold tabular-nums ${pct < 0 ? "text-red-700" : "text-emerald-800"}`}>{pct < 0 ? "-" : "+"}{Math.abs(pct).toFixed(2)}%</span></div>}
                                        {spreadMoved && <div className="flex flex-wrap justify-end gap-x-2">{zh ? "点差" : "Spread"} {moved(Number(h.old_spread), Number(h.new_spread))}</div>}
                                        {from === to && !spreadMoved && <span className="tabular-nums">{to.toFixed(4)}</span>}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {pager}
            </section>
        </div>
    );
}
