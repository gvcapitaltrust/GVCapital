"use client";

import React, { useState } from "react";
import { Download, Search } from "lucide-react";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { bookAmount, bookUsd } from "@/lib/books";
import { csvOf } from "@/lib/csv";
import { formatDate } from "@/lib/dateUtils";
import { localToday } from "@/lib/fundCalendar";
import { useAccounting, type JournalEntry } from "@/providers/AccountingProvider";
import { entryIcon } from "../entryIcon";
import PeriodSelect from "../PeriodSelect";

const dayOf = (entry: JournalEntry) => localToday(new Date(entry.date));
const SHADES = { debit: ["bg-indigo-600", "bg-indigo-400", "bg-indigo-300"], credit: ["bg-teal-700", "bg-teal-500", "bg-teal-300"] };

function Side({ entry, side }: { entry: JournalEntry; side: "debit" | "credit" }) {
    const lines = entry.lines.filter((l) => l[side] > 0);
    return (
        <div className="min-w-0">
            <p>{side === "debit" ? "Debit" : "Credit"}</p>
            <div aria-hidden className="my-1 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
                {lines.map((l, i) => <span key={i} className={SHADES[side][i % 3]} style={{ flex: `${l[side]} 1 0%` }} />)}
            </div>
            <ul className="space-y-1">
                {lines.map((l, i) => (
                    <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span><span aria-hidden className={`mr-1.5 inline-block h-2 w-2 rounded-sm ${SHADES[side][i % 3]}`} />{l.accountCode} {l.accountName}</span>
                        <span className="ml-auto font-semibold tabular-nums text-slate-900">{bookAmount(l[side])}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export default function JournalClient() {
    const { journalEntries, loading } = useAccounting();
    const [search, setSearch] = useState("");
    const [type, setType] = useState("All");

    const types = [...new Set(journalEntries.map((e) => e.type))].sort();
    // A type chosen earlier stays in the list when the new period has none of it.
    if (type !== "All" && !types.includes(type)) types.push(type);
    const query = search.trim().toLowerCase();
    const found = journalEntries.filter((e) => (type === "All" || e.type === type)
        && (!query || [e.description, e.refId, e.userName ?? ""].some((text) => text.toLowerCase().includes(query))));
    const perDay = new Map<string, { count: number; total: number }>();
    found.forEach((e) => {
        const day = perDay.get(dayOf(e)) ?? { count: 0, total: 0 };
        perDay.set(dayOf(e), { count: day.count + 1, total: day.total + e.totalDebit });
    });
    const { pageRows, pager } = usePaged(found, "en");
    const days = [...new Set(pageRows.map(dayOf))];

    const downloadCsv = () => {
        const rows = found.flatMap((e) => e.lines.map((l, i) => [
            ...(i === 0 ? [dayOf(e), e.refId, e.type, e.userName ?? "", e.description] : ["", "", "", "", ""]),
            `${l.accountCode} - ${l.accountName}`, l.debit > 0 ? l.debit : "", l.credit > 0 ? l.credit : "",
        ]));
        const url = URL.createObjectURL(new Blob([csvOf([["Date", "Reference", "Type", "Client", "Description", "Account", "Debit", "Credit"], ...rows])], { type: "text/csv;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `journal_${localToday()}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    if (loading) return <PageSkeleton />;

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1">
                    <h1 className="text-sm font-semibold text-slate-900">General Journal</h1>
                    <InfoTip text="Every transaction recorded in the books. The debit and credit sides of each entry are always equal." />
                </div>
                <div className="flex items-center gap-2">
                    <PeriodSelect />
                    <IconButton icon={Download} label="Download CSV" onClick={downloadCsv} disabled={found.length === 0} />
                </div>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <input type="search" aria-label="Search entries" placeholder="Search client, reference or description" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10!" />
                </div>
                <select aria-label="Entry type" value={type} onChange={(e) => setType(e.target.value)} className="sm:w-auto!">
                    <option value="All">All types</option>
                    {types.map((t) => <option key={t}>{t}</option>)}
                </select>
            </div>

            {found.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white py-8 text-center">{journalEntries.length ? "No matching entries." : "No entries in this period."}</p>}
            {days.map((day) => {
                const { count, total } = perDay.get(day)!;
                return (
                    <section key={day} className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
                        <div className="flex flex-wrap items-center justify-between gap-x-3">
                            <h2 className="font-semibold text-slate-900">{formatDate(`${day}T00:00`)}</h2>
                            <p className="tabular-nums">{count} {count === 1 ? "entry" : "entries"}, {bookUsd(total)}</p>
                        </div>
                        <ul className="mt-1 divide-y divide-slate-100">
                            {pageRows.filter((e) => dayOf(e) === day).map((e) => {
                                const [Icon, tone] = entryIcon(e.type);
                                return (
                                    <li key={e.id} className="py-3">
                                        <div className="flex items-start gap-3">
                                            <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-4 w-4" strokeWidth={1.75} /></span>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-semibold text-slate-900">{e.type}</p>
                                                <p className="wrap-anywhere">{e.description}</p>
                                                <p className="wrap-anywhere">Ref {e.refId}</p>
                                            </div>
                                            <p className="shrink-0 font-semibold tabular-nums text-slate-900">{bookUsd(e.totalDebit)}</p>
                                        </div>
                                        <div className="mt-2 grid grid-cols-2 gap-4 sm:pl-11">
                                            <Side entry={e} side="debit" />
                                            <Side entry={e} side="credit" />
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                );
            })}
            {pager}
        </div>
    );
}
