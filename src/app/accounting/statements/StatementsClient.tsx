"use client";

import React, { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import PageSkeleton from "@/components/PageSkeleton";
import { bookAmount, bookUsd, type BookBalance } from "@/lib/books";
import { formatDate } from "@/lib/dateUtils";
import { useAccounting } from "@/providers/AccountingProvider";
import PeriodSelect from "../PeriodSelect";

type Row = { code?: string; name: string; value: number };
type Section = { title: string; rows: Row[]; empty: string; total: string };

const rowsOf = (balances: BookBalance[], sign = 1): Row[] => balances.map((b) => ({ code: b.account.code, name: b.account.name, value: sign * b.balance }));
const totalOf = (rows: Row[]) => rows.reduce((total, r) => total + r.value, 0);

function Statement({ title, dates, sections, result, resultName, bar = "bg-emerald-700", children }: { title: string; dates: string; sections: Section[]; result: number; resultName: string; bar?: string; children?: React.ReactNode }) {
    const longest = Math.max(...sections.flatMap((s) => s.rows.map((r) => Math.abs(r.value))), 0.01);
    return (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
                <p>{dates}</p>
            </div>
            {sections.map((section) => (
                <div key={section.title}>
                    <h3 className="pb-1 font-semibold">{section.title}</h3>
                    <ul className="divide-y divide-slate-100 border-y border-slate-100">
                        {section.rows.map((row) => (
                            <li key={row.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[minmax(0,1fr)_35%_8.5rem]">
                                <span>{row.code && <span className="mr-2 tabular-nums">{row.code}</span>}<span className="text-slate-900">{row.name}</span></span>
                                <span aria-hidden className="order-last col-span-2 h-2 overflow-hidden rounded-full bg-slate-100 sm:order-none sm:col-span-1">
                                    <span className={`block h-full rounded-full ${row.value < 0 ? "bg-red-600" : bar}`} style={{ width: `${(Math.abs(row.value) / longest) * 100}%` }} />
                                </span>
                                <span className="text-right tabular-nums text-slate-900">{bookUsd(row.value)}</span>
                            </li>
                        ))}
                        {section.rows.length === 0 && <li className="py-2">{section.empty}</li>}
                    </ul>
                    <p className="flex justify-between gap-3 py-2 font-semibold text-slate-900"><span>{section.total}</span><span className="tabular-nums">{bookUsd(totalOf(section.rows))}</span></p>
                </div>
            ))}
            <p className={`flex items-center justify-between gap-3 rounded-xl p-3 font-semibold ${result <= -0.005 ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}><span>{resultName}</span><span className="text-sm tabular-nums">{bookUsd(result)}</span></p>
            {children}
        </section>
    );
}

export default function StatementsClient() {
    const { profitAndLoss, balanceSheet, cashFlowStatement: cash, period, loading } = useAccounting();
    const [tab, setTab] = useState<"pnl" | "balance" | "cash">("pnl");
    if (loading) return <PageSkeleton />;

    const end = formatDate(period.endDate ?? new Date());
    const dates = period.startDate ? `${formatDate(period.startDate)} to ${end}` : `All records to ${end}`;
    const difference = Math.abs(balanceSheet.totalAssets - balanceSheet.totalLiabilitiesEquity);
    const balanced = difference < 0.01;
    const equity = rowsOf(balanceSheet.equity);
    if (Math.abs(balanceSheet.earlierIncome) >= 0.005) equity.push({ name: "Net income from earlier periods", value: balanceSheet.earlierIncome });
    equity.push({ name: "Net income for this period", value: profitAndLoss.netIncome });

    const tabs = [
        ["pnl", "Profit and loss", profitAndLoss.netIncome],
        ["balance", "Balance sheet", balanceSheet.totalAssets],
        ["cash", "Cash flow", cash.netCashFlow],
    ] as const;

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
                <h1 className="text-sm font-semibold text-slate-900">Financial Statements</h1>
                <PeriodSelect />
            </div>
            <div role="group" aria-label="Statement" className="grid grid-cols-3 gap-2 sm:gap-3">
                {tabs.map(([id, label, value]) => (
                    <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`nav-press min-w-0 rounded-2xl border p-2 text-left sm:p-3 ${tab === id ? "border-indigo-600 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
                        <span className="block font-semibold">{label}</span>
                        <span className={`mt-1 block whitespace-normal text-xs font-semibold tabular-nums wrap-anywhere sm:text-sm ${value <= -0.005 ? "text-red-700" : "text-slate-900"}`}>{bookUsd(value)}</span>
                    </button>
                ))}
            </div>

            {tab === "pnl" && (
                <Statement title="Profit and loss" dates={dates} result={profitAndLoss.netIncome} resultName={profitAndLoss.netIncome <= -0.005 ? "Net loss" : "Net income"} sections={[
                    { title: "Income", rows: rowsOf(profitAndLoss.revenue), empty: "No income in this period.", total: "Total income" },
                    { title: "Expenses", rows: rowsOf(profitAndLoss.expenses, -1), empty: "No expenses in this period.", total: "Total expenses" },
                ]} />
            )}
            {tab === "balance" && (
                <Statement title="Balance sheet" bar="bg-indigo-600" dates={`At ${end}`} result={balanceSheet.totalLiabilitiesEquity} resultName="Total liabilities and equity" sections={[
                    { title: "Assets", rows: rowsOf(balanceSheet.assets), empty: "No assets recorded.", total: "Total assets" },
                    { title: "Liabilities", rows: rowsOf(balanceSheet.liabilities), empty: "No liabilities recorded.", total: "Total liabilities" },
                    { title: "Equity", rows: equity, empty: "", total: "Total equity" },
                ]}>
                    <p className={`flex items-center gap-2 font-semibold ${balanced ? "text-emerald-800" : "text-red-700"}`}>
                        {balanced ? <Check aria-hidden className="h-4 w-4" /> : <AlertTriangle aria-hidden className="h-4 w-4" />}
                        {balanced ? "Balanced: total assets equal total liabilities and equity." : `Not balanced: $ ${bookAmount(difference)} difference.`}
                    </p>
                </Statement>
            )}
            {tab === "cash" && (
                <Statement title="Cash flow" dates={dates} result={cash.netCashFlow} resultName="Change in cash" sections={[
                    { title: "Operating activities", rows: [{ name: "Dividends and bonuses paid", value: cash.operating }], empty: "", total: "Net operating" },
                    { title: "Investing activities", rows: [{ name: "Net transfers from trading funds", value: cash.investing }], empty: "", total: "Net investing" },
                    { title: "Financing activities", rows: cash.details.map((d) => ({ name: d.label, value: d.amount })), empty: "", total: "Net financing" },
                ]} />
            )}
        </div>
    );
}
