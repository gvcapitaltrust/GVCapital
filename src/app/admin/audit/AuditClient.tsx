"use client";

import React, { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, Coins, Search, UserCog, X, type LucideIcon } from "lucide-react";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { auditLabel } from "@/lib/auditLabel";
import type { AuditEntry, AuditGroup } from "@/lib/auditLog";
import { formatDate } from "@/lib/dateUtils";
import { localToday } from "@/lib/fundCalendar";
import { useAdmin } from "@/providers/AdminProvider";

const ICON: Record<AuditGroup, [icon: LucideIcon, tone: string]> = {
    deposit: [ArrowDownLeft, "bg-emerald-50 text-emerald-800"],
    withdrawal: [ArrowUpRight, "bg-gv-gold/10 text-gv-gold"],
    dividend: [Coins, "bg-gv-gold/10 text-gv-gold"],
    kyc: [Check, "bg-emerald-50 text-emerald-800"],
    account: [UserCog, "bg-slate-100 text-slate-700"],
};
const dayOf = (entry: AuditEntry) => localToday(new Date(entry.at));
const usd = (n: number) => `$ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AuditClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const { combinedAuditLogs, loading } = useAdmin();
    const [search, setSearch] = useState("");
    const [group, setGroup] = useState<AuditGroup | "all">("all");

    const groups: [AuditGroup | "all", string][] = [
        ["all", zh ? "全部" : "All"], ["deposit", zh ? "存款" : "Deposits"], ["withdrawal", zh ? "提款" : "Withdrawals"],
        ["dividend", zh ? "股息" : "Dividends"], ["kyc", "KYC"], ["account", zh ? "户口更改" : "Account changes"],
    ];
    const staffOf = (e: AuditEntry) => e.staff === "System" ? (zh ? "系统" : "System") : e.staff ?? (zh ? "未记录" : "not recorded");
    const query = search.trim().toLowerCase();
    const found = combinedAuditLogs.filter((e) => (group === "all" || e.group === group)
        && (!query || [e.client, e.email, staffOf(e), auditLabel(e.action, lang), e.reason, e.ref].some((text) => text.toLowerCase().includes(query))));
    const perDay = new Map<string, number>();
    found.forEach((e) => perDay.set(dayOf(e), (perDay.get(dayOf(e)) ?? 0) + 1));
    const { pageRows, pager } = usePaged(found, lang);
    const days = [...new Set(pageRows.map(dayOf))];
    const today = localToday();

    if (loading) return <PageSkeleton />;

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "操作记录" : "Audit Log"}</h1>
                <InfoTip text={zh ? "职员的操作：批准、拒绝、付款与户口更改。时间为职员操作的时间；如未保存，则显示客户提交的时间并注明。" : "Actions taken by staff: approvals, rejections, payments and account changes. The time is when staff acted. Where it was not saved, the client's submission time is shown and marked."} />
            </div>
            <div className="relative">
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
                <input type="search" aria-label={zh ? "搜索记录" : "Search records"} placeholder={zh ? "搜索客户、职员、操作或参考号码" : "Search client, staff, action or reference"} value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-10!" />
            </div>
            <div role="group" aria-label={zh ? "记录类型" : "Record type"} className="flex flex-wrap gap-2">
                {groups.map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={group === id} onClick={() => setGroup(id)} className={`nav-press min-h-11 rounded-full border px-3 lg:min-h-8 ${group === id ? "border-gv-gold bg-gv-gold/10 font-semibold text-gv-gold" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`}>{label}</button>
                ))}
            </div>

            {found.length === 0 && <p className="rounded-2xl border border-gray-200 bg-white py-8 text-center">{combinedAuditLogs.length ? (zh ? "没有符合的记录。" : "No matching records.") : (zh ? "暂无记录。" : "No records yet.")}</p>}
            {days.map((day) => (
                <section key={day} className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                    <div className="flex items-center justify-between gap-3">
                        <h2 className="font-semibold text-gray-900">{day === today && (zh ? "今天，" : "Today, ")}{formatDate(`${day}T00:00`)}</h2>
                        <p>{zh ? `${perDay.get(day)} 条记录` : `${perDay.get(day)} ${perDay.get(day) === 1 ? "record" : "records"}`}</p>
                    </div>
                    <ul className="mt-1 divide-y divide-gray-100">
                        {pageRows.filter((e) => dayOf(e) === day).map((e) => {
                            const [Icon, colour] = e.rejected ? [X, "bg-red-50 text-red-700"] as const : ICON[e.group];
                            return (
                                <li key={e.id} className="flex items-start gap-3 py-3">
                                    <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${colour}`}><Icon className="h-4 w-4" strokeWidth={1.75} /></span>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold text-gray-900">{auditLabel(e.action, lang)}</p>
                                        <p className="wrap-anywhere">{e.client || e.email || (zh ? "客户未记录" : "Client not recorded")}{e.client && e.email && ` (${e.email})`}</p>
                                        <p className="wrap-anywhere">{zh ? "职员：" : e.staff ? "By " : "Staff "}{staffOf(e)}{e.ref && `${zh ? "，参考号码：" : ", ref "}${e.ref}`}</p>
                                        {e.reason && <p className={`wrap-anywhere ${e.rejected ? "text-red-700" : ""}`}>{zh ? "原因：" : "Reason: "}{e.reason}</p>}
                                    </div>
                                    <div className="shrink-0 text-right tabular-nums">
                                        {e.amount > 0 && <p className={`font-semibold ${e.flow === "in" ? "text-emerald-800" : e.flow === "out" ? "text-red-700" : "text-gray-900"}`}>{e.flow === "in" ? "+" : e.flow === "out" ? "-" : ""}{usd(e.amount)}</p>}
                                        <p>{new Date(e.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
                                        {e.submittedTime && <p>{zh ? "提交时间" : "Submitted"}</p>}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ))}
            {pager}
        </div>
    );
}
