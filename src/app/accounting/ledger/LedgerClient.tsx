"use client";

import React, { useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { balancesOf, bookAmount, bookUsd, inPeriod, ledgerOf } from "@/lib/books";
import { formatDate } from "@/lib/dateUtils";
import { CHART_OF_ACCOUNTS, useAccounting, type Account } from "@/providers/AccountingProvider";
import PeriodSelect from "../PeriodSelect";

const card = "rounded-2xl border border-slate-200 bg-white p-3 sm:p-4";
const GROUPS = [["Assets", "Asset"], ["Liabilities", "Liability"], ["Equity", "Equity"], ["Revenue", "Revenue"], ["Expenses", "Expense"]];

function AccountPanel({ account }: { account: Account }) {
    const { everyEntry, period } = useAccounting();
    const ledger = useMemo(() => ledgerOf(account, everyEntry, period), [account, everyEntry, period]);
    const { pageRows, pager } = usePaged(ledger.rows, "en");
    // The side that adds to this account comes first, so the strip reads as a sum.
    const debit = ["Debit", ledger.debit] as const;
    const credit = ["Credit", ledger.credit] as const;
    const [adds, takes] = account.normalBalance === "Debit" ? [debit, credit] : [credit, debit];
    const strip = [
        { label: "Opening balance", value: bookUsd(ledger.opening), minus: ledger.opening < -0.004 },
        { label: adds[0], sign: "+", value: bookUsd(adds[1]) },
        { label: takes[0], sign: "−", value: bookUsd(takes[1]) },
        { label: "Closing balance", sign: "=", value: bookUsd(ledger.closing), minus: ledger.closing < -0.004 },
    ];

    return (
        <>
            <div className="flex items-center gap-1">
                <h2 className="text-sm font-semibold text-slate-900">{account.code} {account.name}</h2>
                <InfoTip text={`The opening balance is everything recorded before this period. A ${account.normalBalance.toLowerCase()} adds to this account.`} />
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {strip.map(({ label, sign, value, minus }) => (
                    <div key={label} className={`rounded-xl px-3 py-2 ${sign === "=" ? "bg-indigo-50" : "bg-slate-50"}`}>
                        <dt>{sign && <span aria-hidden className="mr-1 font-semibold text-indigo-700">{sign}</span>}{label}</dt>
                        <dd className={`font-semibold tabular-nums ${minus ? "text-red-700" : "text-slate-900"}`}>{value}</dd>
                    </div>
                ))}
            </dl>
            <h3 className="mt-4 flex flex-wrap justify-between gap-x-3 font-semibold text-slate-900">
                Entries ({ledger.rows.length.toLocaleString("en-US")}) <span className="font-normal text-slate-600">Newest first</span>
            </h3>
            <ul className="mt-1 divide-y divide-slate-100">
                {pageRows.map(({ entry, debit: dr, credit: cr, change, balance }) => (
                    <li key={entry.id} className="flex items-start justify-between gap-3 py-2">
                        <span className="min-w-0">
                            <span className="block font-semibold text-slate-900">{entry.type}</span>
                            <span className="block wrap-anywhere">{formatDate(entry.date)}, {entry.userName || entry.description}</span>
                            <span className="block wrap-anywhere">{entry.refId}</span>
                        </span>
                        <span className="shrink-0 text-right tabular-nums">
                            <span className="block">{dr > 0 && "Debit"}{dr > 0 && cr > 0 && " / "}{cr > 0 && "Credit"} <span className="font-semibold text-slate-900">{change < 0 ? "−" : "+"} $ {bookAmount(change)}</span></span>
                            <span className={`block ${balance < -0.004 ? "text-red-700" : ""}`}>Balance {bookUsd(balance)}</span>
                        </span>
                    </li>
                ))}
                {ledger.rows.length === 0 && <li className="py-4 text-center">No entries in this period.</li>}
            </ul>
            {pager}
        </>
    );
}

export default function LedgerClient() {
    const { everyEntry, period, loading } = useAccounting();
    const [selected, setSelected] = useState(CHART_OF_ACCOUNTS[0]);
    const panel = useRef<HTMLElement>(null);
    const balances = useMemo(() => new Map(
        balancesOf(CHART_OF_ACCOUNTS, everyEntry.filter((e) => inPeriod(e, { startDate: null, endDate: period.endDate }))).map((b) => [b.account.code, b.balance]),
    ), [everyEntry, period]);

    if (loading) return <PageSkeleton />;

    const largest = Math.max(1, ...[...balances.values()].map(Math.abs));
    const unused = CHART_OF_ACCOUNTS.filter((a) => !balances.has(a.code));
    const open = (account: Account) => {
        setSelected(account);
        // On a phone the entries sit under the list, so bring them into view.
        if (!window.matchMedia("(min-width: 1024px)").matches) panel.current?.scrollIntoView({ block: "start" });
    };
    const row = (account: Account) => {
        const balance = balances.get(account.code) ?? 0;
        const minus = balance < -0.004;
        return (
            <li key={account.code}>
                <button type="button" aria-pressed={selected.code === account.code} onClick={() => open(account)}
                    className={`nav-press min-h-11 w-full rounded-xl px-3 py-2 text-left lg:min-h-9 ${selected.code === account.code ? "bg-indigo-50" : "hover:bg-slate-50"}`}>
                    <span className="flex items-baseline justify-between gap-3">
                        <span><span className="tabular-nums">{account.code}</span> <span className="text-slate-900">{account.name}</span></span>
                        <span className={`font-semibold tabular-nums ${minus ? "text-red-700" : "text-slate-900"}`}>{bookUsd(balance)}</span>
                    </span>
                    {balances.has(account.code) && (
                        <span aria-hidden className="mt-1 block h-1 rounded-full bg-slate-100">
                            <span className={`block h-1 rounded-full ${minus ? "bg-red-600" : "bg-indigo-500"}`} style={{ width: `${(Math.abs(balance) / largest) * 100}%` }} />
                        </span>
                    )}
                </button>
            </li>
        );
    };

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
                <h1 className="text-sm font-semibold text-slate-900">General Ledger</h1>
                <PeriodSelect />
            </div>
            <div className="grid items-start gap-3 lg:grid-cols-[20rem_minmax(0,1fr)]">
                <section className={card}>
                    <h2 className="text-sm font-semibold text-slate-900">Balances at {formatDate(period.endDate ?? new Date())}</h2>
                    {GROUPS.map(([label, type]) => {
                        const used = CHART_OF_ACCOUNTS.filter((a) => a.type === type && balances.has(a.code));
                        return used.length > 0 && (
                            <div key={type} className="mt-3">
                                <h3 className="px-3 font-semibold text-indigo-700">{label}</h3>
                                <ul className="mt-1">{used.map(row)}</ul>
                            </div>
                        );
                    })}
                    {unused.length > 0 && (
                        <details className="group mt-3 border-t border-slate-100 pt-1">
                            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 lg:min-h-9 [&::-webkit-details-marker]:hidden">
                                <span className="flex-1">Accounts with no entries ({unused.length})</span>
                                <ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" />
                            </summary>
                            <ul>{unused.map(row)}</ul>
                        </details>
                    )}
                </section>
                <section ref={panel} aria-label="Account entries" className={`${card} scroll-mt-20`}>
                    <AccountPanel key={`${selected.code} ${period.label}`} account={selected} />
                </section>
            </div>
        </div>
    );
}
