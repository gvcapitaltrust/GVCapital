"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Inbox, Medal, Search, Trophy, Users } from "lucide-react";
import { usd } from "@/app/admin/users/BalanceBar";
import Ring from "@/app/admin/users/Ring";
import Dialog from "@/components/Dialog";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { useIsWide } from "@/components/ReviewLayout";
import { rankReferrers, type Referrer } from "@/lib/referrals";
import { SHARES } from "@/lib/shareColours";
import { useAdmin } from "@/providers/AdminProvider";

/** Clients after the four largest. */
const OTHERS = { stroke: "stroke-gray-400", fill: "bg-gray-400" };

const PLACES = [
    { icon: Trophy, badge: "bg-gv-gold/10 text-gv-gold", bar: "border-t-gv-gold", colour: "text-gv-gold", at: "col-span-2 sm:order-2 sm:py-5" },
    { icon: Medal, badge: "bg-slate-200 text-slate-700", bar: "border-t-slate-500", colour: "text-slate-600", at: "sm:order-1 sm:py-3.5" },
    { icon: Medal, badge: "bg-orange-100 text-orange-900", bar: "border-t-orange-800", colour: "text-orange-800", at: "sm:order-3 sm:py-2" },
];

const card = "min-w-0 rounded-2xl border border-gray-200 bg-white";

function Rank({ rank }: { rank: number }) {
    return <span className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums ${PLACES[rank - 1]?.badge ?? "bg-gray-100 text-gray-700"}`}>{rank}</span>;
}

function Clients({ count, zh }: { count: number; zh: boolean }) {
    return <span className="inline-flex items-center gap-1 text-xs text-gray-600"><Users aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />{zh ? `${count} 位客户` : `${count} ${count === 1 ? "client" : "clients"}`}</span>;
}

function ReferrerDetails({ referrer, zh }: { referrer: Referrer; zh: boolean }) {
    const { clients, totalUSD } = referrer;
    const share = (amount: number) => totalUSD > 0 ? amount / totalUSD : 0;
    const others = clients.slice(SHARES.length);
    const parts: [number, string][] = [
        ...SHARES.map(({ stroke }, i): [number, string] => [share(clients[i]?.principalUSD ?? 0), stroke]),
        [share(others.reduce((sum, c) => sum + c.principalUSD, 0)), OTHERS.stroke],
    ];
    return (
        <>
            <div className="flex items-center gap-4">
                <Ring parts={parts} width={3.5} className="h-32 w-32">
                    <span className="relative text-center text-xs text-gray-600">{zh ? "本金" : "Principal"}<span className="block font-semibold tabular-nums text-gray-900">{usd(totalUSD)}</span></span>
                </Ring>
                <div className="min-w-0 space-y-1 text-xs text-gray-600">
                    <div className="flex items-center gap-2"><Rank rank={referrer.rank} /><h2 className="min-w-0 break-words text-sm font-semibold text-gray-900">{referrer.name}</h2></div>
                    <p className="break-all">@{referrer.username}</p>
                    <Clients count={clients.length} zh={zh} />
                    {others.length > 0 && <p className="flex items-center gap-1.5"><span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${OTHERS.fill}`} />{zh ? `其他：${others.length} 位` : `Others: ${others.length}`}</p>}
                </div>
            </div>
            <ul tabIndex={0} aria-label={zh ? "已推荐客户" : "Referred clients"} className="ml-6 text-xs lg:max-h-[26rem] lg:overflow-y-auto lg:pr-1">
                {clients.map((client, i) => (
                    // The branch: a line down from the referrer that stops at the last client.
                    <li key={client.id} className="relative pl-5 pt-2 before:absolute before:left-0 before:top-0 before:h-full before:w-0.5 before:bg-gv-gold/30 after:absolute after:left-0 after:top-[calc(50%+4px)] after:h-0.5 after:w-5 after:bg-gv-gold/30 last:before:h-[calc(50%+5px)]">
                        <span className="flex items-center gap-2.5 rounded-xl border border-gray-200 bg-white px-3 py-2">
                            <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-sm ${(SHARES[i] ?? OTHERS).fill}`} />
                            <span className="min-w-0 flex-1 break-words font-semibold text-gray-900">{client.name}</span>
                            <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">{usd(client.principalUSD)}</span>
                        </span>
                    </li>
                ))}
            </ul>
        </>
    );
}

export default function SalesClient({ lang }: { lang: "en" | "zh" }) {
    const router = useRouter();
    const zh = lang === "zh";
    const { users, loading } = useAdmin();
    const isWide = useIsWide();
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [isOpen, setIsOpen] = useState(false); // phone and tablet only

    const t = zh ? {
        title: "推荐人",
        subtitle: "推荐他人的客户，按被推荐客户的本金总额排列。金额不包括股息。",
        search: "按姓名或用户名搜索",
        none: "暂无推荐记录。",
        noMatch: "找不到推荐人。",
        details: "推荐人详情",
        back: "返回名单",
    } : {
        title: "Referrers",
        subtitle: "Clients who referred others, ranked by the total principal of the clients they referred. Dividends are not included.",
        search: "Search by name or username",
        none: "No referrals yet.",
        noMatch: "No referrers found.",
        details: "Referrer Details",
        back: "Back to list",
    };

    const referrers = useMemo(() => rankReferrers(users), [users]);
    const query = searchQuery.trim().toLowerCase();
    const matches = query ? referrers.filter((r) => [r.name, r.username].some((text) => text.toLowerCase().includes(query))) : referrers;
    const podium = query ? [] : referrers.slice(0, PLACES.length);
    const listed = matches.slice(podium.length);
    const { pageRows, pager } = usePaged(listed, lang);
    const selected = matches.find((r) => r.id === selectedId) ?? matches[0];
    const open = (id: string) => { setSelectedId(id); setIsOpen(true); };

    if (loading) return <PageSkeleton />;

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    aria-label="Back / 返回"
                    onClick={() => router.push(`/admin?lang=${lang}`)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9"
                >
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{t.title}</h1>
                <InfoTip text={t.subtitle} />
            </div>

            <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" />
                <input type="search" aria-label={t.search} placeholder={t.search} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full pl-9" />
            </div>

            {podium.length > 0 && (
                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end sm:gap-3">
                    {podium.map((r, i) => {
                        const { icon: Icon, bar, colour, at } = PLACES[i];
                        const active = isWide && r.id === selected?.id;
                        return (
                            <button key={r.id} type="button" aria-current={active || undefined} onClick={() => open(r.id)} className={`nav-press flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border border-t-4 bg-white px-2 py-3 text-center sm:flex-1 ${bar} ${at} ${active ? "border-x-gv-gold border-b-gv-gold ring-1 ring-gv-gold" : "border-x-gray-200 border-b-gray-200 hover:bg-gray-50"}`}>
                                <Icon aria-hidden className={`h-6 w-6 ${colour}`} strokeWidth={1.75} />
                                <span className="max-w-full break-words text-sm font-semibold text-gray-900">{r.rank}. {r.name}</span>
                                <Clients count={r.clients.length} zh={zh} />
                                <span className="text-sm font-semibold tabular-nums text-gray-900">{usd(r.totalUSD)}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            {matches.length === 0 && (
                <div className={`${card} flex flex-col items-center gap-3 py-8 text-xs text-gray-600`}>
                    <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100"><Inbox className="h-6 w-6" strokeWidth={1.5} /></span>
                    {query ? t.noMatch : t.none}
                </div>
            )}

            <div className={`grid items-start gap-3 ${listed.length > 0 ? "lg:grid-cols-[2fr_3fr]" : ""}`}>
                {listed.length > 0 && (
                    <section className={`${card} p-2`}>
                        <ul className="space-y-1">
                            {pageRows.map((r) => {
                                const active = isWide && r.id === selected?.id;
                                return (
                                    <li key={r.id}>
                                        <button type="button" aria-current={active || undefined} onClick={() => open(r.id)} className={`flex w-full items-center gap-3 rounded-lg p-2 text-left text-xs ${active ? "bg-gv-gold/10" : "hover:bg-gray-50"}`}>
                                            <Rank rank={r.rank} />
                                            <span className="min-w-0 flex-1">
                                                <span className="flex justify-between gap-3 font-semibold text-gray-900"><span className="min-w-0 truncate">{r.name}</span><span className="whitespace-nowrap tabular-nums">{usd(r.totalUSD)}</span></span>
                                                <span aria-hidden className="my-1.5 block h-2 overflow-hidden rounded bg-gray-100">
                                                    {r.totalUSD > 0 && <span className="block h-full min-w-1 rounded bg-gv-gold" style={{ width: `${(r.totalUSD / referrers[0].totalUSD) * 100}%` }} />}
                                                </span>
                                                <Clients count={r.clients.length} zh={zh} />
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        {pager}
                    </section>
                )}
                {isWide && selected && (
                    <section aria-label={t.details} className={`${card} p-4`}><ReferrerDetails key={selected.id} referrer={selected} zh={zh} /></section>
                )}
            </div>

            {!isWide && isOpen && selected && (
                <Dialog label={t.details} onClose={() => setIsOpen(false)} className="p-0! sm:p-4!">
                    <div className="h-full w-full overflow-y-auto bg-white p-4 sm:h-auto sm:max-h-full sm:max-w-xl sm:rounded-2xl">
                        <div className="mb-3 flex items-center gap-3 text-sm font-semibold text-gray-900"><IconButton icon={ArrowLeft} label={t.back} onClick={() => setIsOpen(false)} />{t.details}</div>
                        <ReferrerDetails referrer={selected} zh={zh} />
                    </div>
                </Dialog>
            )}
        </div>
    );
}
