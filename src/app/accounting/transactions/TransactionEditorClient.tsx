"use client";

import React, { useState } from "react";
import { ChevronRight, RefreshCcw, Search } from "lucide-react";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import StatusBadge, { statusLabel } from "@/components/StatusBadge";
import { bookUsd } from "@/lib/books";
import { formatDate } from "@/lib/dateUtils";
import { txUSD } from "@/lib/ledger";
import { datesOf, TX_DATES } from "@/lib/txDates";
import { useAccounting } from "@/providers/AccountingProvider";
import { entryIcon } from "../entryIcon";
import DatesForm from "./DatesForm";

export default function TransactionEditorClient() {
    const { transactions, forexRate, refreshData, loading } = useAccounting();
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("All");
    const [type, setType] = useState("All");
    const [refreshing, setRefreshing] = useState(false);
    const [openId, setOpenId] = useState<string | null>(null);

    const optionsOf = (key: "status" | "type") => [...new Set(transactions.map((tx) => tx[key]).filter(Boolean))].sort() as string[];
    const query = search.trim().toLowerCase();
    const found = transactions.filter((tx) => (status === "All" || tx.status === status) && (type === "All" || tx.type === type)
        && (!query || [tx.profiles?.full_name, tx.profiles?.username, tx.profiles?.email, tx.ref_id].some((text) => (text || "").toLowerCase().includes(query)))).reverse();
    const { pageRows, pager } = usePaged(found, "en");

    if (loading) return <PageSkeleton />;

    const opened = transactions.find((tx) => tx.id === openId);
    const refresh = async () => { setRefreshing(true); await refreshData(); setRefreshing(false); };

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
                <h1 className="flex items-center gap-1 text-sm font-semibold text-slate-900">Transaction Dates<InfoTip text="Correct a date only when it is wrong. The ledger and the financial statements use the Submitted date. Every change is recorded." /></h1>
                <IconButton icon={RefreshCcw} label="Refresh" onClick={refresh} disabled={refreshing} iconClassName={refreshing ? "animate-spin" : ""} />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
                <div className="relative col-span-2 sm:flex-1">
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <input type="search" aria-label="Search transactions" placeholder="Search client, email or reference" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10!" />
                </div>
                <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-auto!">
                    <option value="All">All statuses</option>
                    {optionsOf("status").map((s) => <option key={s} value={s}>{statusLabel(s, "en")}</option>)}
                </select>
                <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)} className="sm:w-auto!">
                    <option value="All">All types</option>
                    {optionsOf("type").map((t) => <option key={t}>{t}</option>)}
                </select>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
                <h2 className="font-semibold text-slate-900">{found.length.toLocaleString("en-US")} {found.length === 1 ? "transaction" : "transactions"}</h2>
                <ul className="mt-1 divide-y divide-slate-100">
                    {pageRows.map((tx) => {
                        const [Icon, tone] = entryIcon(tx.type || "");
                        const dates = datesOf(tx);
                        return (
                            <li key={tx.id}>
                                <button type="button" onClick={() => setOpenId(tx.id)} className="flex w-full items-start gap-3 rounded-lg px-1 py-3 text-left hover:bg-slate-50">
                                    <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-4 w-4" strokeWidth={1.75} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                                            <span className="min-w-0">
                                                <span className="block font-semibold text-slate-900 wrap-anywhere">{tx.profiles?.full_name || tx.profiles?.username || tx.profiles?.email || "Client not found"}</span>
                                                <span className="block wrap-anywhere">{tx.type}, {tx.ref_id || tx.id.slice(0, 8)}</span>
                                            </span>
                                            <span className="flex items-center gap-2"><span className="font-semibold tabular-nums text-slate-900">{bookUsd(Math.abs(txUSD(tx, forexRate)))}</span><StatusBadge status={tx.status} /></span>
                                        </span>
                                        <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                                            {TX_DATES.filter(([field]) => dates[field]).map(([field, label]) => (
                                                <span key={field} className="inline-flex items-center gap-1.5 whitespace-nowrap"><span aria-hidden className="h-2 w-2 rounded-full bg-indigo-600" />{label} <span className="text-slate-900">{formatDate(dates[field]!)}</span></span>
                                            ))}
                                            {tx.metadata?.date_history?.length > 0 && <span className="rounded-full bg-amber-50 px-2 text-amber-900">Date corrected</span>}
                                        </span>
                                    </span>
                                    <ChevronRight aria-hidden className="mt-2 h-4 w-4 shrink-0" />
                                </button>
                            </li>
                        );
                    })}
                    {found.length === 0 && <li className="py-8 text-center">No matching transactions.</li>}
                </ul>
                {pager}
            </section>

            {opened && <DatesForm key={opened.id} tx={opened} onClose={() => setOpenId(null)} />}
        </div>
    );
}
