"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowLeft, Check, Lock, Medal, Star, Table2, Trophy } from "lucide-react";
import ComparisonTable from "@/components/ComparisonTable";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { LONG_LOCK_MONTHS, TIERS, formatUSD, getTierByAmount, planFor, yearlyBonusFor, type Tier } from "@/lib/tierUtils";
import { useSettings } from "@/providers/SettingsProvider";
import { useUser } from "@/providers/UserProvider";
import { usd } from "../usd";

const ICONS: Record<string, typeof Star> = { silver: Medal, gold: Star, platinum: Star, vvip: Trophy };
const card = "rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";

export default function ProductsClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const { userProfile: user, loading } = useUser();
    const { forexRate } = useSettings();
    const [comparing, setComparing] = useState(false);
    const [picked, setPicked] = useState<number | null>(null);

    if (loading && !user) return <PageSkeleton />;

    const capital = Number(user?.total_investment_usd || 0);
    const plan = planFor(user?.tier, capital);
    const at = TIERS.indexOf(plan); // -1 when there is no plan yet
    const next = TIERS[at + 1] as Tier | undefined;
    const lockMonths = Number(user?.lock_months || 0);
    const setByStaff = TIERS.some((t) => t.name === user?.tier);

    const nextMonths = next?.id === "platinum" ? (zh ? "6 或 12" : "6 or 12") : next?.lockInMonths;

    const amount = picked ?? (capital > 0 ? capital : 1000);
    const estimate = planFor(user?.tier, amount);
    const sliderMax = Math.max(15000, Math.ceil(capital / 1000) * 1000);

    const upTo = (rate: number) => `${zh ? "最高" : "up to"} ${(rate * 100).toFixed(0)}%`;
    const planName = (t: Tier) => t.id === "none" ? (zh ? "暂无配套" : "No plan yet") : t.name;
    // Platinum: what this client has, or both choices when it is still ahead.
    const terms = (t: Tier, mine = false) => {
        const bonus = mine ? yearlyBonusFor(t, lockMonths) : t.yearlyBonus ?? 0;
        const choice = t.id === "platinum" && !mine;
        const months = choice ? (zh ? "6 或 12" : "6 or 12") : mine ? lockMonths || t.lockInMonths : t.lockInMonths;
        return (
        <ul className="mt-2 flex flex-wrap gap-2">
            {bonus > 0 && <li className="rounded-full bg-gv-gold/10 px-2 py-0.5 font-semibold text-gv-gold">+{(bonus * 100).toFixed(0)}% {zh ? "全年奖金" : "yearly bonus"}{choice && "*"}</li>}
            <li className="flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-gray-700"><Lock aria-hidden className="h-3 w-3" />{zh ? `锁定期 ${months} 个月` : `${months}-month lock-in`}</li>
        </ul>
        );
    };
    const planLine = (t: Tier) => (
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="text-sm font-semibold text-gray-900">{planName(t)}</span>
            {t.id !== "none" && <span className="font-semibold text-emerald-700">{upTo(t.maxDividend)} {zh ? "每月股息" : "monthly dividend"}</span>}
        </div>
    );

    return (
        <div className="mx-auto max-w-4xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <Link href={`/dashboard?lang=${lang}`} aria-label="Back / 返回" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </Link>
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "投资配套" : "Investment Plans"}</h1>
                <InfoTip text={zh ? "您的本金决定您的配套。" : "Your principal decides your plan."} />
                <Link href={`/dashboard/deposit?lang=${lang}`} className="nav-press ml-auto flex min-h-11 items-center gap-2 rounded-lg bg-gv-gold px-4 font-semibold text-white hover:bg-gv-gold/90 lg:min-h-9"><ArrowDownToLine aria-hidden className="h-4 w-4" />{zh ? "存款" : "Deposit"}</Link>
            </div>

            <section aria-label={zh ? "您的配套" : "Your plan"} className={card}>
                <div className="flex items-center justify-between gap-3">
                    <p>{zh ? "您的本金" : "Your principal"}<span className="block text-sm font-semibold tabular-nums text-gray-900">{usd(capital)}</span></p>
                    <span className="rounded-full bg-gv-gold/10 px-3 py-1 font-semibold text-gv-gold">{planName(plan)}</span>
                </div>
                <ol className="isolate mt-4 grid grid-cols-4 text-center">
                    {TIERS.map((t, i) => {
                        const Icon = i < at ? Check : ICONS[t.id];
                        return (
                            <li key={t.id} aria-current={i === at ? "step" : undefined} className="relative min-w-0">
                                {i > 0 && <span aria-hidden className={`absolute right-1/2 top-4 h-0.5 w-full ${i <= at ? "bg-gv-gold" : "bg-gray-200"}`} />}
                                <span className={`relative z-10 mx-auto flex h-8 w-8 items-center justify-center rounded-full ${i < at ? "bg-gv-gold text-white" : i === at ? "bg-gv-gold text-white ring-4 ring-gv-gold/20" : "border border-gray-300 bg-white text-gray-600"}`}><Icon aria-hidden className="h-4 w-4" /></span>
                                <span className={`mt-2 block font-semibold ${i === at ? "text-gv-gold" : "text-gray-900"}`}>{t.name}</span>
                                <span className="block tabular-nums">{zh ? `${formatUSD(t.minAmount)} 起` : `from ${formatUSD(t.minAmount)}`}</span>
                            </li>
                        );
                    })}
                </ol>
            </section>

            <div className="grid gap-3 md:grid-cols-2 [&>*]:min-w-0">
                <section className={card}>
                    <h2>{zh ? "目前配套" : "Your plan now"}</h2>
                    {planLine(plan)}
                    {plan.id === "none" ? <p className="mt-2">{zh ? "存款后即可获得配套。" : "Make a deposit to start a plan."}</p> : terms(plan, true)}
                    {getTierByAmount(capital).id === "platinum" && lockMonths < LONG_LOCK_MONTHS && <p className="mt-2">{zh ? "下次存款时选择 12 个月锁定期，可获 5% 全年奖金。" : "Choose the 12-month lock-in at your next deposit to earn the 5% yearly bonus."}</p>}
                </section>
                <section className={card}>
                    <h2>{zh ? "下一个配套" : "Next plan"}</h2>
                    {setByStaff ? (
                        <p className="mt-1">{zh ? "您的配套由本公司设定，新存款不会更改配套。" : "Your plan is set by our staff. A new deposit does not change it."}</p>
                    ) : !next ? (
                        <p className="mt-1">{zh ? "您已处于最高配套。" : "You are on the highest plan."}</p>
                    ) : (
                        <>
                            {planLine(next)}
                            <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200"><div className="h-full rounded-full bg-gv-gold" style={{ width: `${(capital / next.minAmount) * 100}%` }} /></div>
                            <p className="mt-2">{zh ? <>再存入 <strong className="font-semibold tabular-nums text-gray-900">{usd(next.minAmount - capital)}</strong> 即可达到</> : <>Add <strong className="font-semibold tabular-nums text-gray-900">{usd(next.minAmount - capital)}</strong> to reach this plan</>}</p>
                            {terms(next)}
                            {capital > 0 && (
                                <p className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                                    <Lock aria-hidden className="h-4 w-4 shrink-0" />
                                    <span>{zh ? `新存款会使全部本金的锁定期由存款日重新计算，为期 ${nextMonths} 个月。` : `A new deposit restarts the lock-in period for all your principal: ${nextMonths} months from the deposit date.`}</span>
                                </p>
                            )}
                        </>
                    )}
                </section>
            </div>

            <section className={card}>
                <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-gray-900">{zh ? "估算股息" : "Estimate your dividend"}</h2>
                    <InfoTip text={zh ? "移动滑杆，查看不同本金的配套与预计股息。" : "Move the slider to see the plan and estimated dividend for a different principal."} />
                </div>
                <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3">
                    <label htmlFor="plan-amount">{zh ? "本金 (USD)" : "Principal (USD)"}</label>
                    <p className="tabular-nums"><span className="text-sm font-semibold text-gv-gold">{usd(amount)}</span> ≈ RM {(amount * forexRate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </div>
                <input id="plan-amount" type="range" min={0} max={sliderMax} step={100} value={amount} aria-valuetext={`${usd(amount)}, ${planName(estimate)}`} onChange={(e) => setPicked(Number(e.target.value))} className="h-11 w-full cursor-pointer accent-gv-gold lg:h-8" />
                <div aria-hidden className="flex justify-between tabular-nums"><span>$0</span><span>{formatUSD(sliderMax)}</span></div>
                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-gray-100 pt-3">
                    <div><dt>{zh ? "配套" : "Plan"}</dt><dd className="text-sm font-semibold text-gray-900">{planName(estimate)}</dd></div>
                    <div className="text-right"><dt>{zh ? "预计每月股息" : "Estimated monthly dividend"}</dt><dd>{zh ? "最高 " : "up to "}<span className="text-sm font-semibold tabular-nums text-emerald-700">{usd(amount * estimate.maxDividend)}</span></dd></div>
                </dl>
            </section>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <button type="button" onClick={() => setComparing(true)} className="nav-press flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 font-semibold text-gray-700 hover:bg-gray-50 lg:min-h-9"><Table2 aria-hidden className="h-4 w-4" />{zh ? "比较配套" : "Compare Plans"}</button>
                <p>
                    {zh ? "股息率仅为目标，并非保证。" : "Dividend rates are targets and are not guaranteed."}
                    {!setByStaff && next?.id === "platinum" && (zh ? " * 须在存款时选择 12 个月锁定期。" : " * With the 12-month lock-in, which you choose when you deposit.")}
                </p>
            </div>

            {comparing && <ComparisonTable lang={lang} currentId={plan.id} onClose={() => setComparing(false)} />}
        </div>
    );
}
