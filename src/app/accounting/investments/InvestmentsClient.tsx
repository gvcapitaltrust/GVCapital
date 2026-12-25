"use client";

import React, { useState } from "react";
import { Briefcase, CandlestickChart, Landmark, Plus, type LucideIcon } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { bookAmount, bookUsd } from "@/lib/books";
import { formatDate } from "@/lib/dateUtils";
import { FUNDS, fundSteps, type FundType } from "@/lib/investments";
import { useAccounting } from "@/providers/AccountingProvider";
import EntryForm, { ENTRY_TYPES } from "./EntryForm";

const card = "rounded-2xl border border-slate-200 bg-white p-3 sm:p-4";
const ICON: Record<FundType, LucideIcon> = { forex: CandlestickChart, stock: Landmark, other: Briefcase };
const fundList = Object.keys(FUNDS) as FundType[];
const percent = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}%`;
const toneOf = (n: number) => n > 0 ? "text-emerald-800" : n < 0 ? "text-red-700" : "text-slate-600";
const signed = (n: number) => `${n < 0 ? "−" : "+"}${bookAmount(n)}`;

export default function InvestmentsClient() {
    const { investmentSummary, fundTransactions, loading } = useAccounting();
    const [adding, setAdding] = useState(false);
    const [filter, setFilter] = useState<FundType | "all">("all");
    const entries = fundTransactions
        .filter((t) => filter === "all" || t.fund_type === filter || t.target_fund_type === filter)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const { pageRows, pager } = usePaged(entries, "en");

    if (loading) return <PageSkeleton />;

    const total = (key: "totalAllocated" | "totalReturns" | "totalLosses" | "totalWithdrawn" | "currentBalance") => investmentSummary.reduce((sum, s) => sum + s[key], 0);
    const [placed, gains, losses, out, balance] = [total("totalAllocated"), total("totalReturns"), total("totalLosses"), total("totalWithdrawn"), total("currentBalance")];
    const overall = placed > 0 ? ((gains - losses) / placed) * 100 : 0;
    const funds = fundList.map((id) => ({ id, steps: fundSteps(id, fundTransactions), summary: investmentSummary.find((s) => s.fundType === id)! }));
    // One scale for every fund, so the bars can be compared.
    const points = funds.flatMap((f) => f.steps.map((s) => s.to));
    const low = Math.min(0, ...points);
    const span = Math.max(1, ...points) - low;
    const bar = (from: number, to: number) => ({ left: `${((Math.min(from, to) - low) / span) * 100}%`, width: `${(Math.abs(to - from) / span) * 100}%` });

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
                <h1 className="text-sm font-semibold text-slate-900">Investments</h1>
                <button type="button" onClick={() => setAdding(true)} className="nav-press inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-3 font-semibold text-white hover:bg-indigo-800 lg:min-h-9"><Plus aria-hidden className="h-4 w-4" />New entry</button>
            </div>

            <section className={card}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h2 className="flex items-center gap-1 text-sm font-semibold text-slate-900">All funds<InfoTip text="Return is gains less losses, divided by the funds placed. Transfers between funds are not counted as funds placed." /></h2>
                    <p className="text-sm font-semibold tabular-nums text-slate-900">{bookUsd(balance)} <span className={toneOf(overall)}>{percent(overall)}</span></p>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {([["Placed", bookUsd(placed), ""], ["Gains", signed(gains), "text-emerald-800"], ["Losses", signed(-losses), "text-red-700"], ["Paid out or withdrawn", bookUsd(out), ""]]).map(([label, value, tone]) => (
                        <div key={label} className="rounded-xl bg-slate-50 px-3 py-2"><dt>{label}</dt><dd className={`font-semibold tabular-nums ${tone || "text-slate-900"}`}>{value}</dd></div>
                    ))}
                </dl>
            </section>

            <div className="grid gap-3 md:grid-cols-3">
                {funds.map(({ id, steps, summary }) => {
                    const Icon = ICON[id];
                    return (
                        <section key={id} className={card}>
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Icon aria-hidden className="h-4 w-4 text-indigo-700" strokeWidth={1.75} />{FUNDS[id].name}</h2>
                                <span className={`font-semibold tabular-nums ${toneOf(summary.roi)}`}>{percent(summary.roi)}</span>
                            </div>
                            <p className={`mt-1 text-sm font-semibold tabular-nums ${summary.currentBalance < -0.004 ? "text-red-700" : "text-slate-900"}`}>{bookUsd(summary.currentBalance)}</p>
                            <ul className="mt-2 space-y-2">
                                {steps.map(({ label, amount, from, to }) => {
                                    const colour = label === "Gains" ? "bg-emerald-600" : label === "Losses" ? "bg-red-600" : amount > 0 ? "bg-indigo-600" : "bg-amber-600";
                                    return (
                                        <li key={label}>
                                            <span className="flex justify-between gap-3"><span>{label}</span><span className={`font-semibold tabular-nums ${label === "Gains" ? "text-emerald-800" : label === "Losses" ? "text-red-700" : "text-slate-900"}`}>{signed(amount)}</span></span>
                                            <span aria-hidden className="relative mt-1 block h-2 overflow-hidden rounded bg-slate-100"><span className={`absolute inset-y-0 min-w-0.5 rounded-sm ${colour}`} style={bar(from, to)} /></span>
                                        </li>
                                    );
                                })}
                                {steps.length > 0 && (
                                    <li>
                                        <span className="flex justify-between gap-3"><span>Balance</span><span className="font-semibold tabular-nums text-slate-900">{bookUsd(summary.currentBalance)}</span></span>
                                        <span aria-hidden className="relative mt-1 block h-2 overflow-hidden rounded bg-slate-100"><span className="absolute inset-y-0 rounded-sm bg-slate-700" style={bar(0, summary.currentBalance)} /></span>
                                    </li>
                                )}
                                {steps.length === 0 && <li>No entries yet.</li>}
                            </ul>
                        </section>
                    );
                })}
            </div>

            <section className={card}>
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-slate-900">Entries ({entries.length.toLocaleString("en-US")})</h2>
                    <select aria-label="Fund" value={filter} onChange={(e) => setFilter(e.target.value as FundType | "all")} className="w-auto!">
                        <option value="all">All funds</option>
                        {fundList.map((f) => <option key={f} value={f}>{FUNDS[f].name}</option>)}
                    </select>
                </div>
                <ul className="mt-1 divide-y divide-slate-100">
                    {pageRows.map((t) => {
                        const [label, Icon] = ENTRY_TYPES[t.transaction_type];
                        const change = t.transaction_type === "return" ? 1 : t.transaction_type === "loss" ? -1 : 0;
                        return (
                            <li key={t.id} className="flex items-start gap-3 py-3">
                                <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${change > 0 ? "bg-emerald-50 text-emerald-800" : change < 0 ? "bg-red-50 text-red-700" : "bg-indigo-50 text-indigo-700"}`}><Icon className="h-4 w-4" strokeWidth={1.75} /></span>
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold text-slate-900">{label}</span>
                                    <span className="block">{formatDate(t.created_at)}, {FUNDS[t.fund_type].name}{t.target_fund_type && t.target_fund_type in FUNDS && ` to ${FUNDS[t.target_fund_type].name}`}</span>
                                    {t.description && <span className="block wrap-anywhere">{t.description}</span>}
                                </span>
                                <span className={`shrink-0 font-semibold tabular-nums ${change ? toneOf(change) : "text-slate-900"}`}>{change ? `${change < 0 ? "−" : "+"} ` : ""}{bookUsd(Number(t.amount_usd))}</span>
                            </li>
                        );
                    })}
                    {entries.length === 0 && <li className="py-4 text-center">No entries yet. Select New entry to add one.</li>}
                </ul>
                {pager}
            </section>

            {adding && <EntryForm onClose={() => setAdding(false)} />}
        </div>
    );
}
