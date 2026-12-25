"use client";

import React, { useMemo, useState } from "react";
import { ListFilter } from "lucide-react";
import { usd } from "@/app/admin/users/BalanceBar";
import PageSkeleton from "@/components/PageSkeleton";
import ReviewLayout from "@/components/ReviewLayout";
import TierMedal from "@/components/TierMedal";
import { platformName, platformTotals } from "@/lib/platforms";
import { SHARES } from "@/lib/shareColours";
import { getTierByAmount } from "@/lib/tierUtils";
import { useAdmin } from "@/providers/AdminProvider";
import AllocationForm from "./AllocationForm";

const NONE = "bg-gray-300";
const OTHERS = "bg-slate-600";

export default function PortfolioClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const { users, loading } = useAdmin();
    const [filter, setFilter] = useState<string | null>(null); // null is all, "" is not allocated

    const t = zh ? {
        title: "资金分配", tip: "每位客户的本金所在的交易平台。金额不包括股息。", details: "交易平台户口",
        total: "客户本金总额", none: "未分配", others: "其他平台", all: "所有平台", filter: "交易平台", empty: "找不到客户。",
        clients: (n: number) => `${n} 位客户`,
    } : {
        title: "Fund Allocation", tip: "Which trading platform each client's principal is placed with. Dividends are not included.", details: "Trading platform account",
        total: "Total client principal", none: "Not allocated", others: "Other platforms", all: "All platforms", filter: "Trading platform", empty: "No clients found.",
        clients: (n: number) => `${n} ${n === 1 ? "client" : "clients"}`,
    };

    const { items, platforms, unallocated } = useMemo(() => {
        const clients = users.filter((u) => (u.balance_usd || 0) > 0);
        const totals = platformTotals(clients);
        const names = totals.map((p) => p.name).filter(Boolean);
        return {
            platforms: totals.filter((p) => p.name),
            unallocated: totals.find((p) => !p.name),
            items: clients
                .map((u) => ({ ...u, platform: platformName(u.portfolio_platform_name, names) }))
                .sort((a, b) => Number(!!a.platform) - Number(!!b.platform)), // not allocated first
        };
    }, [users]);

    if (loading) return <PageSkeleton />;

    const total = items.reduce((sum, u) => sum + u.balance_usd, 0);
    const colour = (name: string) => !name ? NONE : SHARES[platforms.findIndex((p) => p.name === name)]?.fill ?? OTHERS;
    const rest = platforms.slice(SHARES.length);
    const shares: { id?: string; label: string; fill: string; principalUSD: number; clients: number }[] = [
        ...platforms.slice(0, SHARES.length).map((p) => ({ ...p, id: p.name, label: p.name, fill: colour(p.name) })),
        ...(rest.length ? [{ label: t.others, fill: OTHERS, principalUSD: rest.reduce((s, p) => s + p.principalUSD, 0), clients: rest.reduce((s, p) => s + p.clients, 0) }] : []),
        ...(unallocated ? [{ ...unallocated, id: "", label: t.none, fill: NONE }] : []),
    ];

    return (
        <ReviewLayout
            title={t.title}
            tip={t.tip}
            detailsLabel={t.details}
            none={t.empty}
            lang={lang}
            items={filter === null ? items : items.filter((u) => u.platform === filter)}
            client={(user) => user}
            needsAction={(user) => !user.platform}
            top={
                <section className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                    <p className="flex justify-between gap-3 text-xs text-gray-600">{t.total}<span className="text-sm font-semibold tabular-nums text-gray-900">{usd(total)}</span></p>
                    <div aria-hidden className="my-3 flex h-3.5 gap-0.5 overflow-hidden rounded bg-gray-100">
                        {shares.map((s) => <span key={s.label} className={`min-w-1 ${s.fill}`} style={{ flex: `${s.principalUSD} 1 0` }} />)}
                    </div>
                    <div role="group" aria-label={t.filter} className="grid grid-cols-2 gap-1 sm:grid-cols-3 lg:flex lg:flex-wrap">
                        {shares.map((s) => {
                            const text = (
                                <>
                                    <span className="flex items-center gap-1.5 text-gray-600"><span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-sm ${s.fill}`} /><span className="min-w-0 break-words">{s.label}</span></span>
                                    <span className="block font-semibold tabular-nums text-gray-900">{usd(s.principalUSD)}</span>
                                    <span className="block tabular-nums text-gray-600">{Math.round((s.principalUSD / total) * 100)}%, {t.clients(s.clients)}</span>
                                </>
                            );
                            const box = "min-w-0 rounded-lg px-2 py-1.5 text-left text-xs lg:flex-1";
                            return s.id === undefined ? <div key="others" className={box}>{text}</div> : (
                                <button key={s.id} type="button" aria-pressed={filter === s.id} onClick={() => setFilter(filter === s.id ? null : s.id!)} className={`${box} ${filter === s.id ? "bg-gv-gold/10 ring-1 ring-gv-gold" : "hover:bg-gray-50"}`}>{text}</button>
                            );
                        })}
                    </div>
                </section>
            }
            beside={
                // The native list lies unseen over the icon, so keyboard and phone pickers work.
                <div
                    title={`${t.filter}: ${filter === null ? t.all : filter || t.none}`}
                    className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold lg:h-[38px] lg:w-[38px] ${filter === null ? "border-gray-400 text-gray-700" : "border-gv-gold bg-gv-gold/10 text-gv-gold"}`}
                >
                    <ListFilter aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                    <select aria-label={t.filter} value={filter === null ? "all" : `is:${filter}`} onChange={(e) => setFilter(e.target.value === "all" ? null : e.target.value.slice(3))} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
                        <option value="all">{t.all}</option>
                        <option value="is:">{t.none}</option>
                        {platforms.map((p) => <option key={p.name} value={`is:${p.name}`}>{p.name}</option>)}
                    </select>
                </div>
            }
            row={(user) => (
                <>
                    <TierMedal tierId={getTierByAmount(user.balance_usd || 0).name} size="xs" />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-gray-900">{user.full_name || user.username}</span>
                        <span className="flex items-center gap-1.5 text-gray-600"><span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-sm ${colour(user.platform)}`} /><span className="truncate">{user.platform || t.none}</span></span>
                    </span>
                    <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">{usd(user.balance_usd || 0)}</span>
                </>
            )}
        >
            {(user, close, closeButton) => <AllocationForm user={user} lang={lang} closeButton={closeButton} onSaved={close} />}
        </ReviewLayout>
    );
}
