"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, Check, ChevronDown, ChevronRight } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { bookAmount as amount, bookUsd as usd, type BookBalance } from "@/lib/books";
import { formatDate } from "@/lib/dateUtils";
import { SHARES } from "@/lib/shareColours";
import { useAccounting } from "@/providers/AccountingProvider";
import PeriodSelect from "./PeriodSelect";

const card = "rounded-2xl border border-slate-200 bg-white p-3 sm:p-4";

const COLOUR: Record<string, string> = {
    "1000": SHARES[0].fill, "1300": SHARES[1].fill, "1310": SHARES[2].fill, "1320": SHARES[3].fill,
    "2000": SHARES[0].fill, "2100": SHARES[1].fill, "2200": SHARES[2].fill, "2300": SHARES[3].fill,
};
type Part = { name: string; value: number; colour: string };
const partsOf = (balances: BookBalance[]): Part[] => balances.filter((b) => Math.abs(b.balance) >= 0.005)
    .map((b) => ({ name: b.account.name, value: b.balance, colour: COLOUR[b.account.code] ?? "bg-slate-400" }));
/** Only amounts above zero have a length; the list under the bar shows the rest. */
const lengthOf = (parts: Part[]) => parts.reduce((total, p) => total + Math.max(0, p.value), 0);

function Side({ title, total, parts, scale }: { title: string; total: number; parts: Part[]; scale: number }) {
    return (
        <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h3 className="text-xs text-slate-700">{title}</h3>
                <span className="text-sm font-semibold tabular-nums text-slate-900">{usd(total)}</span>
            </div>
            <div aria-hidden className="my-2 flex h-6 gap-0.5 overflow-hidden rounded-lg bg-slate-100">
                {parts.filter((p) => p.value > 0).map((p) => <span key={p.name} className={p.colour} style={{ width: `${(p.value / scale) * 100}%` }} />)}
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {parts.map((p) => (
                    <li key={p.name} className="flex items-baseline gap-2">
                        <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-sm ${p.value > 0 ? p.colour : "border border-red-700"}`} />
                        <span>{p.name} <span className={`font-semibold tabular-nums ${p.value < 0 ? "text-red-700" : "text-slate-900"}`}>{usd(p.value)}</span></span>
                    </li>
                ))}
                {parts.length === 0 && <li>Nothing recorded yet.</li>}
            </ul>
        </div>
    );
}

function Lines({ label, total, rows, expense }: { label: string; total: number; rows: BookBalance[]; expense?: boolean }) {
    return (
        <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 lg:min-h-9 [&::-webkit-details-marker]:hidden">
                <ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" />
                <span className="flex-1">{label}</span>
                <span className={`font-semibold tabular-nums ${expense ? "text-red-700" : "text-emerald-800"}`}>{usd(expense ? -total : total)}</span>
            </summary>
            <ul className="space-y-1 pb-2 pl-6">
                {rows.map((b) => <li key={b.account.code} className="flex justify-between gap-3"><span>{b.account.name}</span><span className="tabular-nums">{usd(expense ? -b.balance : b.balance)}</span></li>)}
                {rows.length === 0 && <li>None in this period.</li>}
            </ul>
        </details>
    );
}

const open = "nav-press -my-2 inline-flex min-h-11 items-center gap-1 font-semibold text-indigo-700 hover:underline lg:min-h-8";

export default function AccountingDashboard() {
    const { trialBalance, profitAndLoss, balanceSheet, cashFlowStatement, journalEntries, loading, period } = useAccounting();
    if (loading) return <PageSkeleton />;

    const debits = trialBalance.reduce((total, b) => total + b.totalDebit, 0);
    const credits = trialBalance.reduce((total, b) => total + b.totalCredit, 0);
    const difference = Math.max(Math.abs(debits - credits), Math.abs(balanceSheet.totalAssets - balanceSheet.totalLiabilitiesEquity));
    const balanced = difference < 0.01;
    const own = partsOf(balanceSheet.assets);
    const owe = partsOf(balanceSheet.liabilities);
    if (Math.abs(balanceSheet.companyShare) >= 0.005) owe.push({ name: "Company's own share", value: balanceSheet.companyShare, colour: "bg-slate-700" });
    const scale = Math.max(lengthOf(own), lengthOf(owe), 1);

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
                <h1 className="text-sm font-semibold text-slate-900">Accounting Summary</h1>
                <PeriodSelect />
            </div>

            <section className={`${card} space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                        <h2 className="text-sm font-semibold text-slate-900">Balance sheet at {formatDate(period.endDate ?? new Date())}</h2>
                        <InfoTip text="Everything recorded up to this date, whichever period is selected. The company's own share is what is left after all amounts due to clients." />
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold ${balanced ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
                        {balanced ? <Check aria-hidden className="h-3.5 w-3.5" /> : <AlertTriangle aria-hidden className="h-3.5 w-3.5" />}
                        {balanced ? "Balanced" : `Not balanced: $ ${amount(difference)} difference`}
                    </span>
                </div>
                <Side title="What the company owns" total={balanceSheet.totalAssets} parts={own} scale={scale} />
                <Side title="What it owes, plus its own share" total={balanceSheet.totalLiabilitiesEquity} parts={owe} scale={scale} />
                {balanceSheet.companyShare <= -0.005 && (
                    <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-amber-900"><AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />The books show $ {amount(balanceSheet.companyShare)} less than the amounts due. Check that all fund gains are recorded.</p>
                )}
            </section>

            <div className="grid items-start gap-3 md:grid-cols-2">
                <section className={card}>
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold text-slate-900">Profit and loss <span className="text-xs font-normal text-slate-600">{period.label}</span></h2>
                        <Link href="/accounting/statements" className={open}>Statements<ChevronRight aria-hidden className="h-4 w-4" /></Link>
                    </div>
                    <div className="mt-2 divide-y divide-slate-100">
                        <Lines label="Income" total={profitAndLoss.totalRevenue} rows={profitAndLoss.revenue} />
                        <Lines label="Expenses" total={profitAndLoss.totalExpenses} rows={profitAndLoss.expenses} expense />
                        <p className="flex items-center justify-between gap-3 py-2 font-semibold text-slate-900"><span>Net income</span><span className={`text-sm tabular-nums ${profitAndLoss.netIncome < 0 ? "text-red-700" : "text-emerald-800"}`}>{usd(profitAndLoss.netIncome)}</span></p>
                        <p className="flex items-center justify-between gap-3 pt-2"><span>Change in cash</span><span className="font-semibold tabular-nums text-slate-900">{usd(cashFlowStatement.netCashFlow)}</span></p>
                    </div>
                </section>

                <section className={card}>
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold text-slate-900">Latest entries <span className="text-xs font-normal text-slate-600">{journalEntries.length.toLocaleString("en-US")} in total</span></h2>
                        <Link href="/accounting/journal" className={open}>Journal<ChevronRight aria-hidden className="h-4 w-4" /></Link>
                    </div>
                    <ul className="mt-2 divide-y divide-slate-100">
                        {journalEntries.slice(0, 5).map((entry) => (
                            <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                                <span className="min-w-0">
                                    <span className="block font-semibold text-slate-900">{entry.type}</span>
                                    <span className="block wrap-anywhere">{formatDate(entry.date)}, {entry.userName || entry.description}</span>
                                </span>
                                <span className="shrink-0 font-semibold tabular-nums text-slate-900">{usd(entry.principalAmount)}</span>
                            </li>
                        ))}
                        {journalEntries.length === 0 && <li className="py-4 text-center">No entries in this period.</li>}
                    </ul>
                </section>
            </div>

            <details className={`${card} group`}>
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 lg:min-h-8 [&::-webkit-details-marker]:hidden">
                    <h2 className="flex-1 text-sm font-semibold text-slate-900">Trial balance <span className="text-xs font-normal text-slate-600">{period.label}</span></h2>
                    <ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" />
                </summary>
                <table className="mt-2 w-full text-left">
                    <thead><tr className="border-b border-slate-200 [&>th]:py-2 [&>th]:font-semibold"><th>Account</th><th className="hidden text-right sm:table-cell">Debit</th><th className="hidden text-right sm:table-cell">Credit</th><th className="text-right">Balance</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                        {trialBalance.map((b) => (
                            <tr key={b.account.code} className="[&>td]:py-2">
                                <td className="pr-3"><span className="tabular-nums">{b.account.code}</span> <span className="text-slate-900">{b.account.name}</span></td>
                                <td className="hidden text-right tabular-nums sm:table-cell">{b.totalDebit > 0 && amount(b.totalDebit)}</td>
                                <td className="hidden text-right tabular-nums sm:table-cell">{b.totalCredit > 0 && amount(b.totalCredit)}</td>
                                <td className={`text-right font-semibold tabular-nums ${b.balance < -0.004 ? "text-red-700" : "text-slate-900"}`}>{usd(b.balance)}</td>
                            </tr>
                        ))}
                        <tr className="font-semibold text-slate-900 [&>td]:py-2"><td>Total</td><td className="hidden text-right tabular-nums sm:table-cell">{amount(debits)}</td><td className="hidden text-right tabular-nums sm:table-cell">{amount(credits)}</td><td className="text-right">{Math.abs(debits - credits) < 0.01 ? "Debit = credit" : `$ ${amount(debits - credits)} difference`}</td></tr>
                    </tbody>
                </table>
                <Link href="/accounting/ledger" className={`${open} mt-1`}>General Ledger<ChevronRight aria-hidden className="h-4 w-4" /></Link>
            </details>
        </div>
    );
}
