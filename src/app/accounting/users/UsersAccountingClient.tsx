"use client";

import React, { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import StatusBadge, { accountStatus } from "@/components/StatusBadge";
import TierMedal from "@/components/TierMedal";
import { bookUsd } from "@/lib/books";
import { FUNDS } from "@/lib/investments";
import { planFor, TIERS } from "@/lib/tierUtils";
import { useAccounting } from "@/providers/AccountingProvider";
import PeriodSelect from "../PeriodSelect";
import ClientBooks from "./ClientBooks";

export default function UsersAccountingClient() {
    const { users, period, loading } = useAccounting();
    const [search, setSearch] = useState("");
    const [plan, setPlan] = useState("All");
    const [fund, setFund] = useState("All");
    const [openId, setOpenId] = useState<string | null>(null);

    const query = search.trim().toLowerCase();
    const found = users.filter((u) => (plan === "All" || planFor(u.tier, u.balance_usd || 0).name === plan)
        && (fund === "All" || (u.dividend_fund || "None") === fund)
        && (!query || [u.full_name, u.username, u.email].some((text) => (text || "").toLowerCase().includes(query))));
    const { pageRows, pager } = usePaged(found, "en");

    if (loading) return <PageSkeleton />;

    const opened = users.find((u) => u.id === openId); // stays current after a fund change
    const sizeOf = (u: (typeof users)[number]) => Math.max(0, u.balance_usd || 0) + Math.max(0, u.accounting.totalDividends);
    const largest = Math.max(1, ...found.map(sizeOf));
    const columns = "sm:grid sm:grid-cols-[minmax(0,1.4fr)_8rem_minmax(0,1.2fr)_1rem] sm:items-center sm:gap-4";

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <div className="flex items-center justify-between gap-3">
                <h1 className="flex items-center gap-1 text-sm font-semibold text-slate-900">Client Accounts<InfoTip text="Principal is today's balance. Dividends are for the chosen period." /></h1>
                <PeriodSelect />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex">
                <div className="relative col-span-2 sm:flex-1">
                    <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                    <input type="search" aria-label="Search clients" placeholder="Search name, username or email" value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10!" />
                </div>
                <select aria-label="Plan" value={plan} onChange={(e) => setPlan(e.target.value)} className="sm:w-auto!">
                    <option value="All">All plans</option>
                    {TIERS.map((t) => <option key={t.id}>{t.name}</option>)}
                </select>
                <select aria-label="Fund" value={fund} onChange={(e) => setFund(e.target.value)} className="sm:w-auto!">
                    <option value="All">All funds</option>
                    {Object.values(FUNDS).map((f) => <option key={f.name}>{f.name}</option>)}
                    <option value="None">Not allocated</option>
                </select>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <h2 className="font-semibold text-slate-900">{found.length.toLocaleString("en-US")} {found.length === 1 ? "client" : "clients"}</h2>
                    <p className="flex gap-3">
                        <span><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-indigo-600" />Principal</span>
                        <span><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-sm bg-emerald-600" />Dividends, {period.label.toLowerCase()}</span>
                    </p>
                </div>
                <ul className="mt-1 divide-y divide-slate-100">
                    {pageRows.map((u) => {
                        const principal = u.balance_usd || 0;
                        const dividends = u.accounting.totalDividends;
                        const status = accountStatus(u);
                        const tier = planFor(u.tier, principal);
                        return (
                            <li key={u.id}>
                                <button type="button" onClick={() => setOpenId(u.id)} className={`block w-full space-y-2 rounded-lg px-1 py-3 text-left hover:bg-slate-50 sm:space-y-0 ${columns}`}>
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span title={tier.name}><TierMedal tierId={tier.id} size="xs" /><span className="sr-only">{tier.name}</span></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-semibold text-slate-900 wrap-anywhere">{u.full_name || u.username || u.email}</span>
                                            <span className="block wrap-anywhere">{u.email}</span>
                                        </span>
                                        {(status === "Suspended" || status === "Archived") && <StatusBadge status={status} />}
                                    </span>
                                    <span className="block"><span className={`inline-block rounded-full px-2.5 py-1 ${u.dividend_fund ? "bg-indigo-50 text-indigo-800" : principal > 0 ? "bg-amber-50 text-amber-900" : "bg-slate-100 text-slate-700"}`}>{u.dividend_fund || "Not allocated"}</span></span>
                                    <span className="block">
                                        <span className="flex flex-wrap justify-between gap-x-3 tabular-nums"><span className="font-semibold text-slate-900">{bookUsd(principal)}</span><span className={dividends > 0 ? "text-emerald-800" : dividends < 0 ? "text-red-700" : ""}>{bookUsd(dividends)}</span></span>
                                        <span aria-hidden className="mt-1 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-slate-100">
                                            {principal > 0 && <span className="min-w-0.5 bg-indigo-600" style={{ width: `${(principal / largest) * 100}%` }} />}
                                            {dividends > 0 && <span className="min-w-0.5 bg-emerald-600" style={{ width: `${(dividends / largest) * 100}%` }} />}
                                        </span>
                                    </span>
                                    <ChevronRight aria-hidden className="hidden h-4 w-4 sm:block" />
                                </button>
                            </li>
                        );
                    })}
                    {found.length === 0 && <li className="py-8 text-center">No clients found.</li>}
                </ul>
                {pager}
            </section>

            {opened && <ClientBooks key={opened.id} client={opened} onClose={() => setOpenId(null)} />}
        </div>
    );
}
