"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ArrowLeft, Ban, ChevronRight, CircleCheck, Clock, Inbox, ListFilter, Search, Users } from "lucide-react";
import Dialog from "@/components/Dialog";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import StatusBadge, { accountStatus } from "@/components/StatusBadge";
import TierMedal from "@/components/TierMedal";
import { useAdmin } from "@/providers/AdminProvider";
import BalanceBar, { DIVIDENDS, PRINCIPAL, usd } from "./BalanceBar";
import ClientDetails, { clientTier } from "./ClientDetails";
import { LockRing } from "./Ring";

export default function UsersClient({ lang }: { lang: "en" | "zh" }) {
    const router = useRouter();
    const zh = lang === "zh";
    const { users, loading } = useAdmin();
    const [now] = useState(() => Date.now());
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("Open");
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
    const selectedUser = users.find((u) => u.id === selectedUserId); // stays current after each action

    const t = {
        en: {
            title: "Client Accounts",
            subtitle: "Client balances, status and transactions. Select a client to adjust a balance or suspend the account.",
            search: "Search by name, email or username",
            filter: "Account status",
            client: "Client", total: "Total balance (USD)", principal: "Principal", dividends: "Dividends",
            withdrawable: "Can withdraw (USD)", lock: "Lock-in period", status: "Status",
            none: "No clients found.", noLock: "No lock-in",
            days: (n: number) => `${n} ${n === 1 ? "day" : "days"} left`,
        },
        zh: {
            title: "客户户口",
            subtitle: "客户结余、状态与交易。选择客户以调整结余或暂停户口。",
            search: "按姓名、电邮或用户名搜索",
            filter: "户口状态",
            client: "客户", total: "总结余 (USD)", principal: "本金", dividends: "股息",
            withdrawable: "可提款额 (USD)", lock: "锁定期", status: "状态",
            none: "找不到客户。", noLock: "无锁定",
            days: (n: number) => `剩 ${n} 天`,
        },
    }[lang];
    const statuses: Record<string, string> = zh
        ? { Open: "所有有效户口", Verified: "已验证", Pending: "KYC 待审核", Draft: "KYC 尚未提交", Rejected: "KYC 已拒绝", Suspended: "已暂停", Archived: "已归档" }
        : { Open: "All open accounts", Verified: "Verified", Pending: "KYC pending", Draft: "KYC not submitted", Rejected: "KYC rejected", Suspended: "Suspended", Archived: "Archived" };
    const tiles = [
        { id: "Open", icon: Users, colour: "bg-gv-gold/10 text-gv-gold" },
        { id: "Verified", icon: CircleCheck, colour: "bg-emerald-100 text-emerald-800" },
        { id: "Pending", icon: Clock, colour: "bg-amber-100 text-amber-800" },
        { id: "Suspended", icon: Ban, colour: "bg-red-100 text-red-700" },
        { id: "Archived", icon: Archive, colour: "bg-gray-100 text-gray-700" },
    ];

    const inStatus = (id: string) => users.filter((u) => id === "Open" ? accountStatus(u) !== "Archived" : accountStatus(u) === id);
    const query = searchQuery.toLowerCase();
    const filtered = inStatus(statusFilter).filter((u) => [u.full_name, u.email, u.username].some((v) => (v || "").toLowerCase().includes(query)));
    const { pageRows, pager } = usePaged(filtered, lang);

    if (loading) return <PageSkeleton />;

    const columns = "lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_8.5rem_1rem] lg:items-center lg:gap-4";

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

            <div role="group" aria-label={t.filter} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 lg:gap-3">
                {tiles.map(({ id, icon: Icon, colour }) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={statusFilter === id}
                        onClick={() => setStatusFilter(id)}
                        className={`nav-press flex min-w-0 items-center gap-2.5 rounded-2xl border bg-white p-2.5 text-left first:col-span-2 sm:first:col-span-1 ${statusFilter === id ? "border-gv-gold ring-1 ring-gv-gold" : "border-gray-200 hover:border-gv-gold/50"}`}
                    >
                        <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${colour}`}><Icon className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                        <span className="min-w-0">
                            <span className="block text-sm font-semibold tabular-nums text-gray-900">{inStatus(id).length}</span>
                            <span className="block text-xs text-gray-600">{statuses[id]}</span>
                        </span>
                    </button>
                ))}
            </div>

            <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                <div className="mb-3 flex gap-2">
                    <div className="relative min-w-0 flex-1">
                        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" />
                        <input type="search" aria-label={t.search} placeholder={t.search} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full pl-9" />
                    </div>
                    {/* The native list lies unseen over the icon, so keyboard and phone pickers work. */}
                    <div
                        title={`${t.filter}: ${statuses[statusFilter]}`}
                        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold lg:h-[38px] lg:w-[38px] ${statusFilter === "Open" ? "border-gray-400 text-gray-700" : "border-gv-gold bg-gv-gold/10 text-gv-gold"}`}
                    >
                        <ListFilter aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                        <select aria-label={t.filter} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
                            {Object.entries(statuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                        </select>
                    </div>
                </div>

                <div className="mb-1 flex gap-4 text-xs text-gray-600">
                    <span className="flex items-center gap-1.5"><span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${PRINCIPAL}`} />{t.principal}</span>
                    <span className="flex items-center gap-1.5"><span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${DIVIDENDS}`} />{t.dividends}</span>
                </div>
                <div aria-hidden className={`hidden border-b border-gray-200 px-2 py-2 text-xs text-gray-600 ${columns}`}>
                    <span>{t.client}</span><span>{t.total}</span><span>{t.withdrawable}</span><span>{t.lock}</span><span>{t.status}</span><span />
                </div>

                <ul className="divide-y divide-gray-100">
                    {pageRows.map((user) => {
                        const daysLeft = user.next_maturity_date ? Math.ceil((new Date(user.next_maturity_date).getTime() - now) / 86_400_000) : 0;
                        return (
                            <li key={user.id}>
                                <button type="button" onClick={() => setSelectedUserId(user.id)} className={`group block w-full space-y-2 rounded-lg px-1 py-3 text-left text-xs hover:bg-gray-50 lg:space-y-0 lg:px-2 lg:py-2.5 ${columns}`}>
                                    <span className="flex min-w-0 items-center gap-3">
                                        <TierMedal tierId={clientTier(user)} size="xs" />
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-semibold text-gray-900">{user.full_name || user.username}</span>
                                            <span className="block truncate text-gray-600">{user.email}</span>
                                        </span>
                                        <span className="lg:hidden"><StatusBadge status={accountStatus(user)} lang={lang} /></span>
                                    </span>
                                    <span className="block min-w-0">
                                        <span className="mb-1 flex flex-wrap justify-between gap-x-3">
                                            <span className="font-semibold tabular-nums text-gray-900"><span className="sr-only">{t.total} </span>{usd(user.total_assets_usd || 0)}</span>
                                            <span className="tabular-nums text-gray-600">{t.principal} {usd(user.total_investment_usd || 0)}</span>
                                        </span>
                                        <BalanceBar principal={user.total_investment_usd || 0} dividends={user.profit_usd || 0} />
                                    </span>
                                    <span className="flex items-center justify-between gap-3 lg:contents">
                                        <span className="tabular-nums text-gray-900"><span className="text-gray-600 lg:sr-only">{t.withdrawable} </span>{usd(user.withdrawable_balance_usd || 0)}</span>
                                        <span className="flex items-center gap-2 text-gray-700">
                                            {daysLeft > 0 && <LockRing from={user.last_deposit_date} until={new Date(user.next_maturity_date)} now={now} className="h-7 w-7" />}
                                            {daysLeft > 0 ? t.days(daysLeft) : t.noLock}
                                        </span>
                                    </span>
                                    <span className="hidden lg:block"><StatusBadge status={accountStatus(user)} lang={lang} /></span>
                                    <ChevronRight aria-hidden className="hidden h-4 w-4 text-gray-500 transition-transform group-hover:translate-x-0.5 lg:block" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
                {filtered.length === 0 && (
                    <div className="flex flex-col items-center gap-3 py-8 text-xs text-gray-600">
                        <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100"><Inbox className="h-6 w-6" strokeWidth={1.5} /></span>
                        {t.none}
                    </div>
                )}
                {pager}
            </section>

            {selectedUser && (
                <Dialog label={selectedUser.full_name || t.client} onClose={() => setSelectedUserId(null)} className="p-0! sm:p-4!">
                    <div className="h-full w-full overflow-y-auto bg-gray-50 p-4 sm:h-auto sm:max-h-full sm:max-w-3xl sm:rounded-2xl">
                        <ClientDetails key={selectedUser.id} user={selectedUser} lang={lang} onClose={() => setSelectedUserId(null)} />
                    </div>
                </Dialog>
            )}
        </div>
    );
}
