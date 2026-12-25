"use client";

import React from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, ChevronRight, IdCard, UsersRound } from "lucide-react";
import FlowsChart from "@/components/FlowsChart";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { useAdmin } from "@/providers/AdminProvider";

const CARD = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";
const RING = 2 * Math.PI * 20;
const usd = (n: number) => `$ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminDashboardClient({ lang }: { lang: "en" | "zh" }) {
    const { platformStats, kycQueue, deposits, withdrawals, loading, forexRate } = useAdmin();
    const { userCount, verifiedCount, totalAssetsUSD, totalBalanceUSD, totalProfitUSD } = platformStats;

    const t = {
        en: {
            title: "Home",
            total: "Total client balance",
            totalTip: "Principal and dividends of all clients.",
            principal: "Principal",
            dividends: "Dividends payable",
            clients: "Clients",
            verified: "Verified clients",
            waiting: "Waiting for action",
            none: "None",
            deposits: "Deposits",
            kyc: "KYC",
            withdrawals: "Withdrawals",
        },
        zh: {
            title: "主页",
            total: "客户总结余",
            totalTip: "全部客户的本金与股息。",
            principal: "本金",
            dividends: "应付股息",
            clients: "客户人数",
            verified: "已验证客户",
            waiting: "待处理事项",
            none: "无",
            deposits: "存款",
            kyc: "KYC",
            withdrawals: "提款",
        },
    }[lang];

    if (loading) return <PageSkeleton />;

    const verifiedShare = userCount > 0 ? verifiedCount / userCount : 0;
    const split = [
        { label: t.principal, value: totalBalanceUSD, color: "bg-gv-gold" },
        { label: t.dividends, value: totalProfitUSD, color: "bg-emerald-600" },
    ];
    const queue = [
        { id: "deposits", label: t.deposits, icon: ArrowDownToLine, count: deposits.filter((d) => d.status === "Pending").length },
        { id: "kyc", label: t.kyc, icon: IdCard, count: kycQueue.length },
        { id: "withdrawals", label: t.withdrawals, icon: ArrowUpFromLine, count: withdrawals.filter((w) => w.status === "Pending" || w.status === "Pending Release").length },
    ];

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <h1 className="text-sm font-semibold text-gray-900">{t.title}</h1>

            <div className="grid gap-3 md:grid-cols-[3fr_2fr]">
                <section className={CARD}>
                    <h2 className="flex items-center gap-1.5 text-xs text-gray-600">{t.total}<InfoTip text={t.totalTip} /></h2>
                    <p className="text-sm font-semibold tabular-nums text-gray-900">{usd(totalAssetsUSD)}</p>
                    <div aria-hidden className="my-3 flex h-3 gap-0.5 overflow-hidden rounded bg-gray-100">
                        {split.filter((s) => s.value > 0).map((s) => <span key={s.label} className={`min-w-1 ${s.color}`} style={{ flex: `${s.value} 1 0` }} />)}
                    </div>
                    <dl className="flex flex-wrap gap-x-6 gap-y-1 text-xs">
                        {split.map((s) => (
                            <div key={s.label} className="flex items-center gap-1.5">
                                <span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${s.color}`} />
                                <dt className="text-gray-600">{s.label}</dt>
                                <dd className="font-semibold tabular-nums text-gray-900">{usd(s.value)}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <dl className={`${CARD} grid grid-cols-2 items-center gap-3`}>
                    <div className="flex items-center gap-3">
                        <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><UsersRound className="h-5 w-5" strokeWidth={1.75} /></span>
                        <div className="flex min-w-0 flex-col-reverse">
                            <dt className="text-xs text-gray-600">{t.clients}</dt>
                            <dd className="text-sm font-semibold tabular-nums text-gray-900">{userCount}</dd>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <svg aria-hidden viewBox="0 0 48 48" className="h-12 w-12 shrink-0 -rotate-90" fill="none" strokeWidth="6">
                            <circle cx="24" cy="24" r="20" className="stroke-gray-200" />
                            {verifiedShare > 0 && <circle cx="24" cy="24" r="20" className="stroke-emerald-600" strokeDasharray={`${verifiedShare * RING} ${RING}`} />}
                        </svg>
                        <div className="flex min-w-0 flex-col-reverse">
                            <dt className="text-xs text-gray-600">{t.verified}</dt>
                            <dd className="text-sm font-semibold tabular-nums text-gray-900">{(verifiedShare * 100).toFixed(0)}%</dd>
                        </div>
                    </div>
                </dl>
            </div>

            <div className="grid items-start gap-3 md:grid-cols-[3fr_2fr]">
                <section className={`${CARD} md:order-last`}>
                    <h2 className="mb-2 text-sm font-semibold text-gray-900">{t.waiting}</h2>
                    <ul className="divide-y divide-gray-100">
                        {queue.map(({ id, label, icon: Icon, count }) => (
                            <li key={id}>
                                <Link href={`/admin/${id}?lang=${lang}`} className="group flex min-h-14 items-center gap-3 text-xs hover:bg-gray-50">
                                    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gv-gold/10 text-gv-gold"><Icon className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                                    <span className="flex-1 font-semibold text-gray-900">{label}</span>
                                    {count > 0
                                        ? <span className="min-w-6 rounded-full bg-red-600 px-2 py-0.5 text-center font-semibold tabular-nums text-white">{count}</span>
                                        : <span className="text-gray-600">{t.none}</span>}
                                    <ChevronRight aria-hidden className="h-4 w-4 text-gray-500 transition-transform group-hover:translate-x-0.5" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
                <FlowsChart deposits={deposits} withdrawals={withdrawals} forexRate={forexRate} lang={lang} />
            </div>
        </div>
    );
}
