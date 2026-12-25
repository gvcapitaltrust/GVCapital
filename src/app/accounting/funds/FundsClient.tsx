"use client";

import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import StatusBadge, { accountStatus } from "@/components/StatusBadge";
import TierMedal from "@/components/TierMedal";
import { bookUsd } from "@/lib/books";
import { FUNDS } from "@/lib/investments";
import { SHARES } from "@/lib/shareColours";
import { planFor } from "@/lib/tierUtils";
import { useAccounting } from "@/providers/AccountingProvider";
import ClientBooks from "../users/ClientBooks";

const card = "rounded-2xl border border-slate-200 bg-white p-3 sm:p-4";
const NONE = "Not allocated";
// The same colours as these funds have on the Accounting Summary.
const COLOUR: Record<string, string> = { [FUNDS.forex.name]: SHARES[1].fill, [FUNDS.stock.name]: SHARES[2].fill, [FUNDS.other.name]: SHARES[3].fill, [NONE]: "bg-slate-400" };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;
const held = (clients: Client[]) => clients.reduce((sum, c) => sum + (c.balance_usd || 0), 0);
const share = (part: number, whole: number) => whole > 0 ? (part / whole) * 100 : 0;

export default function FundsClient() {
    const { fundAccounts, unallocatedUsers, users, loading } = useAccounting();
    const [chosen, setChosen] = useState<string | null>(null);
    const [openId, setOpenId] = useState<string | null>(null);

    const groups = [...Object.values(FUNDS).map((f) => f.name), NONE].map((name) => {
        const clients: Client[] = name === NONE ? unallocatedUsers : fundAccounts.find((f) => f.name === name)?.users ?? [];
        return { name, clients: [...clients].sort((a, b) => (b.balance_usd || 0) - (a.balance_usd || 0)), total: held(clients) };
    });
    const total = groups.reduce((sum, g) => sum + g.total, 0);
    const inFunds = groups.filter((g) => g.name !== NONE);
    const group = groups.find((g) => g.name === chosen) ?? groups.find((g) => g.clients.length > 0) ?? groups[0];
    const { pageRows, pager } = usePaged(group.clients, "en");

    if (loading) return <PageSkeleton />;

    const opened = users.find((u) => u.id === openId); // stays current after a fund change

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-slate-600 animate-in fade-in duration-300">
            <h1 className="flex items-center gap-1 text-sm font-semibold text-slate-900">Fund Accounts<InfoTip text="Which fund each client's principal is in today. Select a client to change the fund." /></h1>

            <section className={card}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h2 className="text-sm font-semibold text-slate-900">Client principal in funds</h2>
                    <p><span className="text-sm font-semibold tabular-nums text-slate-900">{bookUsd(inFunds.reduce((sum, g) => sum + g.total, 0))}</span> <span className="tabular-nums">of {bookUsd(total)}</span></p>
                </div>
                <div aria-hidden className="mt-2 flex h-6 gap-0.5 overflow-hidden rounded-lg bg-slate-100">
                    {groups.filter((g) => g.total > 0).map((g) => <span key={g.name} className={`min-w-0.5 ${COLOUR[g.name]}`} style={{ flex: `${g.total} 1 0%` }} />)}
                </div>
                <div role="group" aria-label="Fund" className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                    {groups.map((g) => (
                        <button key={g.name} type="button" aria-pressed={group.name === g.name} onClick={() => setChosen(g.name)}
                            className={`nav-press rounded-xl border px-3 py-2 text-left ${group.name === g.name ? "border-indigo-600 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}>
                            <span className="block text-slate-700"><span aria-hidden className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-sm ${COLOUR[g.name]}`} />{g.name}</span>
                            <span className="block text-sm font-semibold tabular-nums text-slate-900">{bookUsd(g.total)}</span>
                            <span className="block tabular-nums">{share(g.total, total).toFixed(1)}%, {g.clients.length} {g.clients.length === 1 ? "client" : "clients"}</span>
                        </button>
                    ))}
                </div>
            </section>

            <section className={card}>
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <h2 className="text-sm font-semibold text-slate-900">{group.name === NONE ? "Clients not in a fund" : `Clients in ${group.name}`} ({group.clients.length.toLocaleString("en-US")})</h2>
                    {group.name === NONE && group.clients.length > 0 && <p>Not paid when profit is paid to a fund&apos;s clients.</p>}
                </div>
                <ul key={group.name} className="mt-1 divide-y divide-slate-100">
                    {pageRows.map((u) => {
                        const principal = u.balance_usd || 0;
                        const part = share(principal, group.total);
                        const tier = planFor(u.tier, principal);
                        const status = accountStatus(u);
                        return (
                            <li key={u.id}>
                                <button type="button" onClick={() => setOpenId(u.id)} className="block w-full space-y-2 rounded-lg px-1 py-3 text-left hover:bg-slate-50 sm:grid sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_1rem] sm:items-center sm:gap-4 sm:space-y-0">
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span title={tier.name}><TierMedal tierId={tier.id} size="xs" /><span className="sr-only">{tier.name}</span></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block font-semibold text-slate-900 wrap-anywhere">{u.full_name || u.username || u.email}</span>
                                            <span className="block wrap-anywhere">{u.email}</span>
                                            {u.portfolio_account_id && <span className="block wrap-anywhere">Account ID {u.portfolio_account_id}</span>}
                                        </span>
                                        {(status === "Suspended" || status === "Archived") && <StatusBadge status={status} />}
                                    </span>
                                    <span className="block">
                                        <span className="flex flex-wrap justify-between gap-x-3 tabular-nums"><span className="font-semibold text-slate-900">{bookUsd(principal)}</span><span>{part.toFixed(1)}%</span></span>
                                        <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full ${COLOUR[group.name]}`} style={{ width: `${part}%` }} /></span>
                                    </span>
                                    <ChevronRight aria-hidden className="hidden h-4 w-4 sm:block" />
                                </button>
                            </li>
                        );
                    })}
                    {group.clients.length === 0 && <li className="py-8 text-center">{group.name === NONE ? "Every client with a balance is in a fund." : "No clients in this fund yet."}</li>}
                </ul>
                {pager}
            </section>

            {opened && <ClientBooks key={opened.id} client={opened} onClose={() => setOpenId(null)} />}
        </div>
    );
}
