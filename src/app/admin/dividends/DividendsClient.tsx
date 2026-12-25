"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Clock, Minus, Users } from "lucide-react";
import { confirmAction, notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import { usePaged } from "@/components/Pager";
import TierMedal from "@/components/TierMedal";
import { formatDateTime } from "@/lib/dateUtils";
import { supabase } from "@/lib/supabaseClient";
import { TIERS } from "@/lib/tierUtils";
import { useAdmin } from "@/providers/AdminProvider";

interface PreviewRow { user_id: string; full_name: string | null; tier: string; balance_usd: number; rate: number; dividend_usd: number }
interface Run { month: string; rates: Record<string, number> | null; client_count: number; total_usd: number; created_at: string }

const copy = {
    en: {
        title: "Monthly Dividends",
        subtitle: "Choose a month, preview the list, check the total, then pay. Dividends are worked out on each client's principal today. Each month can be paid only once. Suspended clients are not paid.",
        previousYear: "Previous year", nextYear: "Next year",
        paid: "Paid", unpaid: "Not paid", unknown: "No record",
        unknownTip: "No dividend was paid through this page for this month.",
        preview: "Preview", pay: "Pay Dividends",
        rate: "Rate", clients: "Clients", total: "Total", month: "Month",
        beforePreview: "Preview to see the clients and total.",
        list: (n: number) => `View ${n} ${n === 1 ? "client" : "clients"}`,
        empty: "No client qualifies for this month.",
        confirm: "Pay dividends for this month?",
        warning: "Check that this month was not already paid another way. All clients listed will be credited. This cannot be undone.",
        done: "Dividends paid.",
        paidOn: "Paid on",
    },
    zh: {
        title: "每月股息",
        subtitle: "先选择月份，预览名单并核对总额，再派发。股息按客户今天的本金计算。每个月只能派发一次。已暂停的客户不获派发。",
        previousYear: "上一年", nextYear: "下一年",
        paid: "已派发", unpaid: "未派发", unknown: "无记录",
        unknownTip: "此月份没有通过本页派发股息。",
        preview: "预览", pay: "派发股息",
        rate: "股息率", clients: "客户数", total: "总额", month: "月份",
        beforePreview: "点击预览以查看客户及总额。",
        list: (n: number) => `查看 ${n} 位客户`,
        empty: "没有符合条件的客户。",
        confirm: "确认派发本月股息？",
        warning: "请确认本月股息未曾以其他方式派发。名单中的所有客户将会入账，此操作无法撤销。",
        done: "股息已派发。",
        paidOn: "派发日期",
    },
};

// Checked for colour blindness side by side. The tier name is always shown too.
const TIER_COLOUR: Record<string, string> = { silver: "#3B7FC4", gold: "#A07D0D", platinum: "#8E44AD", vvip: "#00968F" };
const usd = (n: number) => `$ ${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const cents = (n: number) => Math.round(n * 100) / 100;
const percent = (rate: number) => `${Number((rate * 100).toFixed(2))}%`;
const card = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";

const STATE = {
    paid: { icon: CircleCheck, tile: "border-emerald-200 bg-emerald-50", text: "text-emerald-800", badge: "bg-emerald-50 text-emerald-800 border-emerald-200" },
    unpaid: { icon: Clock, tile: "border-amber-200 bg-amber-50", text: "text-amber-800", badge: "bg-amber-50 text-amber-800 border-amber-200" },
    unknown: { icon: Minus, tile: "border-gray-200 bg-white", text: "text-gray-600", badge: "bg-gray-50 text-gray-600 border-gray-200" },
};

export default function DividendsClient({ lang }: { lang: "en" | "zh" }) {
    const t = copy[lang];
    const locale = lang === "zh" ? "zh-CN" : "en-GB";
    const { refreshData } = useAdmin();
    const [thisMonth] = useState(() => new Date().toLocaleDateString("en-CA").slice(0, 7));
    const [month, setMonth] = useState(thisMonth);
    const [year, setYear] = useState(Number(thisMonth.slice(0, 4)));
    const [percents, setPercents] = useState<Record<string, number>>(
        () => Object.fromEntries(TIERS.map((tier) => [tier.id, tier.minDividend * 100])));
    const [rows, setRows] = useState<PreviewRow[] | null>(null);
    const [runs, setRuns] = useState<Run[]>([]);
    const [busy, setBusy] = useState(false);
    const { pageRows, pager } = usePaged(rows ?? [], lang);

    const loadRuns = useCallback(async () => {
        const { data, error } = await supabase.from("dividend_runs").select("*").order("month", { ascending: false });
        if (error) notify(error.message);
        else setRuns(data);
    }, []);
    useEffect(() => { void loadRuns(); }, [loadRuns]);

    const runOf = (key: string) => runs.find((run) => run.month.slice(0, 7) === key);
    const firstPaid = runs.at(-1)?.month.slice(0, 7);
    // Months before the first payment on this page may have been paid another way.
    const stateOf = (key: string): keyof typeof STATE =>
        runOf(key) ? "paid" : key === thisMonth || (firstPaid && key > firstPaid) ? "unpaid" : "unknown";
    const monthName = (key: string, style: "short" | "long") =>
        new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1)
            .toLocaleDateString(locale, style === "long" ? { month: "long", year: "numeric" } : { month: "short" });

    const run = runOf(month);
    const state = stateOf(month);
    const StateIcon = STATE[state].icon;
    const rates = Object.fromEntries(TIERS.map((tier) => [tier.id, Number((percents[tier.id] / 100).toFixed(6))]));
    const total = cents((rows ?? []).reduce((sum, row) => sum + Number(row.dividend_usd), 0));
    const tiers = TIERS.map((tier) => {
        const own = (rows ?? []).filter((row) => row.tier === tier.id);
        return { ...tier, clients: own.length, dividend: cents(own.reduce((sum, row) => sum + Number(row.dividend_usd), 0)) };
    });
    const setRate = (id: string, value: number) => { setPercents({ ...percents, [id]: value }); setRows(null); };

    const preview = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const { data, error } = await supabase.rpc("admin_preview_dividends", { p_rates: rates });
        setBusy(false);
        if (error) return notify(error.message);
        // shortcut: Supabase returns at most 1,000 rows, page the preview once there are more clients.
        // Until then a cut-off total cannot be paid: the database refuses any total but its own.
        setRows(data);
    };

    const pay = async () => {
        const confirmed = await confirmAction({
            title: t.confirm,
            body: t.warning,
            rows: [[t.month, monthName(month, "long")], [t.clients, String(rows?.length)], [t.total, usd(total)]],
            confirmLabel: t.pay,
        });
        if (!confirmed) return;
        setBusy(true);
        const { error } = await supabase.rpc("admin_run_dividends", {
            p_month: `${month}-01`, p_rates: rates, p_expected_total: total,
        });
        setBusy(false);
        if (error) return notify(error.message);
        notify(t.done, "success");
        setRows(null);
        loadRuns();
        refreshData(true);
    };

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-gray-900">{t.title}</h1>
                <InfoTip text={t.subtitle} />
            </div>

            <div className="grid items-start gap-3 lg:grid-cols-[2fr_3fr]">
                <section aria-label={t.month} className={card}>
                    <div className="mb-3 flex items-center justify-between">
                        <IconButton icon={ChevronLeft} label={t.previousYear} onClick={() => setYear(year - 1)} />
                        <h2 className="text-sm font-semibold tabular-nums text-gray-900">{year}</h2>
                        <IconButton icon={ChevronRight} label={t.nextYear} disabled={year >= Number(thisMonth.slice(0, 4))} onClick={() => setYear(year + 1)} />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                        {Array.from({ length: 12 }, (_, i) => {
                            const key = `${year}-${String(i + 1).padStart(2, "0")}`;
                            const isFuture = key > thisMonth;
                            const look = STATE[stateOf(key)];
                            const paid = runOf(key);
                            return (
                                <button
                                    key={key}
                                    type="button"
                                    disabled={isFuture || busy}
                                    aria-pressed={key === month}
                                    onClick={() => { if (key !== month) { setMonth(key); setRows(null); } }}
                                    className={`flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-xs ${isFuture ? "border-gray-100 bg-gray-50 text-gray-500" : `${look.tile} hover:border-gv-gold`} ${key === month ? "ring-2 ring-gv-gold" : ""}`}
                                >
                                    <span className={isFuture ? "" : "font-semibold text-gray-900"}>{monthName(key, "short")}</span>
                                    {!isFuture && (
                                        <>
                                            <look.icon aria-hidden className={`h-4 w-4 ${look.text}`} strokeWidth={1.75} />
                                            <span className={`max-w-full tabular-nums ${look.text}`}>
                                                {paid ? <><span className="sr-only">{t.paid} </span>${Math.round(Number(paid.total_usd)).toLocaleString("en-US")}</> : t[stateOf(key)]}
                                            </span>
                                        </>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section aria-label={monthName(month, "long")} className={card}>
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <h2 className="text-xs text-gray-600">{monthName(month, "long")}</h2>
                            <p className="text-sm font-semibold tabular-nums text-gray-900">{run ? usd(run.total_usd) : rows?.length ? usd(total) : "$ –"}</p>
                        </div>
                        <span className="flex items-center gap-1.5">
                            <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${STATE[state].badge}`}>
                                <StateIcon aria-hidden className="h-3.5 w-3.5" />
                                {t[state]}
                            </span>
                            {state === "unknown" && <InfoTip text={t.unknownTip} />}
                        </span>
                    </div>

                    {run ? (
                        <>
                            <dl className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-3 text-xs">
                                <div><dt className="text-gray-600">{t.clients}</dt><dd className="text-sm font-semibold tabular-nums text-gray-900">{run.client_count}</dd></div>
                                <div><dt className="text-gray-600">{t.paidOn}</dt><dd className="font-semibold text-gray-900">{formatDateTime(run.created_at)}</dd></div>
                            </dl>
                            {run.rates && (
                                <ul className="mt-2 divide-y divide-gray-100 text-xs">
                                    {TIERS.map((tier) => (
                                        <li key={tier.id} className="flex items-center gap-3 py-2.5">
                                            <TierMedal tierId={tier.id} size="xs" />
                                            <span className="flex-1 font-semibold text-gray-900">{tier.name}</span>
                                            <span className="tabular-nums text-gray-900">{run.rates?.[tier.id] == null ? "-" : percent(Number(run.rates[tier.id]))}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </>
                    ) : (
                        <form onSubmit={preview}>
                            <div aria-hidden className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded bg-gray-100">
                                {tiers.filter((tier) => tier.dividend > 0).map((tier) => (
                                    <span key={tier.id} title={`${tier.name}: ${usd(tier.dividend)}`} className="min-w-1" style={{ flex: `${tier.dividend} 1 0`, background: TIER_COLOUR[tier.id] }} />
                                ))}
                            </div>
                            <ul className="mt-1 divide-y divide-gray-100 text-xs">
                                {tiers.map((tier) => {
                                    const isFixed = tier.minDividend === tier.maxDividend;
                                    const min = tier.minDividend * 100;
                                    const max = tier.maxDividend * 100;
                                    return (
                                        <li key={tier.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                                            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: TIER_COLOUR[tier.id] }} />
                                            <TierMedal tierId={tier.id} size="xs" />
                                            <span className="min-w-16 flex-1">
                                                <span className="block font-semibold text-gray-900">{tier.name}</span>
                                                {rows && <span className="block text-gray-600">{t.clients}: {tier.clients}</span>}
                                            </span>
                                            {isFixed ? (
                                                <span className="tabular-nums text-gray-700">{percent(tier.minDividend)}</span>
                                            ) : (
                                                <span className="order-last flex w-full items-center gap-2 pl-5 sm:order-none sm:w-auto sm:pl-0">
                                                    <input
                                                        type="range" step="0.01" min={min} max={max} disabled={busy}
                                                        aria-label={`${tier.name} ${t.rate}`}
                                                        value={Number.isNaN(percents[tier.id]) ? min : percents[tier.id]}
                                                        onChange={(e) => setRate(tier.id, e.target.valueAsNumber)}
                                                        className="h-8 min-w-0 flex-1 cursor-pointer accent-gv-gold sm:w-28 sm:flex-none"
                                                    />
                                                    <input
                                                        type="number" step="0.01" required min={min} max={max} disabled={busy}
                                                        aria-label={`${tier.name} ${t.rate} (%)`}
                                                        value={Number.isNaN(percents[tier.id]) ? "" : percents[tier.id]}
                                                        onChange={(e) => setRate(tier.id, e.target.valueAsNumber)}
                                                        className="w-20 tabular-nums"
                                                    />
                                                    <span aria-hidden>%</span>
                                                </span>
                                            )}
                                            {rows && <span className="min-w-20 text-right font-semibold tabular-nums text-gray-900">{usd(tier.dividend)}</span>}
                                        </li>
                                    );
                                })}
                            </ul>

                            {!rows ? <p className="py-2 text-xs text-gray-600">{t.beforePreview}</p>
                                : rows.length === 0 ? <p className="py-2 text-xs text-gray-600">{t.empty}</p>
                                    : (
                                        <details className="group border-t border-gray-100 text-xs">
                                            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-gray-900 [&::-webkit-details-marker]:hidden">
                                                <Users aria-hidden className="h-4 w-4 text-gv-gold" strokeWidth={1.75} />
                                                {t.list(rows.length)}
                                                <ChevronDown aria-hidden className="ml-auto h-4 w-4 text-gray-600 transition-transform group-open:rotate-180" />
                                            </summary>
                                            <ul className="divide-y divide-gray-100">
                                                {pageRows.map((row) => (
                                                    <li key={row.user_id} className="flex items-center gap-3 py-2">
                                                        <TierMedal tierId={row.tier} size="xs" />
                                                        <span className="min-w-0 flex-1">
                                                            <span className="block break-words font-semibold text-gray-900">{row.full_name || row.user_id}</span>
                                                            <span className="block tabular-nums text-gray-600">{TIERS.find((x) => x.id === row.tier)?.name}, {usd(row.balance_usd)} × {percent(row.rate)}</span>
                                                        </span>
                                                        <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">{usd(row.dividend_usd)}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                            {pager}
                                        </details>
                                    )}

                            <div className="mt-2 grid grid-cols-2 gap-3">
                                <button type="submit" disabled={busy} className={`nav-press min-h-11 rounded-lg text-xs font-semibold disabled:opacity-40 lg:min-h-9 ${rows?.length ? "border border-gv-gold bg-white text-gv-gold hover:bg-gv-gold/5" : "bg-gv-gold text-white hover:bg-gv-gold/90"}`}>{t.preview}</button>
                                <button type="button" disabled={busy || !rows?.length} onClick={pay} className={`nav-press min-h-11 rounded-lg text-xs font-semibold lg:min-h-9 ${rows?.length ? "bg-gv-gold text-white hover:bg-gv-gold/90 disabled:opacity-40" : "border border-gray-200 bg-gray-50 text-gray-500"}`}>{t.pay}</button>
                            </div>
                        </form>
                    )}
                </section>
            </div>
        </div>
    );
}
