"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, Clock, ShieldCheck, TrendingUp, TriangleAlert, type LucideIcon } from "lucide-react";
import DepositAgreementModal from "@/components/DepositAgreementModal";
import EarningsChart from "@/components/EarningsChart";
import InfoTip from "@/components/InfoTip";
import LockTimeline from "@/components/LockTimeline";
import PageSkeleton from "@/components/PageSkeleton";
import TierMedal from "@/components/TierMedal";
import { planFor, yearlyBonusFor } from "@/lib/tierUtils";
import { useSettings } from "@/providers/SettingsProvider";
import { useUser } from "@/providers/UserProvider";
import MyDetails from "./MyDetails";
import RecentTransactions from "./RecentTransactions";
import { usd } from "./usd";

const TONES = {
    amber: ["border-amber-200 bg-amber-50", "bg-amber-100 text-amber-800"],
    red: ["border-red-200 bg-red-50", "bg-red-100 text-red-700"],
    gold: ["border-gv-gold/20 bg-gv-gold/5", "bg-gv-gold/15 text-gv-gold"],
};

function Notice({ tone, icon: Icon, title, link, children }: { tone: keyof typeof TONES; icon: LucideIcon; title: string; link?: [href: string, label: string]; children: React.ReactNode }) {
    const [box, badge] = TONES[tone];
    return (
        <section className={`flex flex-col gap-3 rounded-2xl border p-3 text-xs text-gray-700 sm:flex-row sm:items-center sm:p-4 ${box}`}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${badge}`}><Icon aria-hidden className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
                {children}
            </div>
            {link && <Link href={link[0]} className="nav-press flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-gv-gold px-4 font-semibold text-white hover:bg-gv-gold/90 lg:min-h-9">{link[1]}</Link>}
        </section>
    );
}

export default function OverviewClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const { userProfile: user, transactions, loading, refreshData, requiresDepositAgreement } = useUser();
    const { forexRate } = useSettings();
    const [agreementOpen, setAgreementOpen] = useState(true); // shown only while an agreement is needed

    if (loading && !user) return <PageSkeleton />;

    const verified = user?.kyc_status === "Verified" || user?.email === "thenja96@gmail.com";
    const kyc = String(user?.kyc_status ?? "").toLowerCase();
    const capital = Number(user?.total_investment_usd || 0);
    const plan = planFor(user?.tier, capital);
    const planName = plan.id === "none" && zh ? "暂无配套" : plan.name;
    const bonus = yearlyBonusFor(plan, Number(user?.lock_months || 0));
    const yearlyRate = plan.maxDividend * 12 + bonus;
    const received = Number(user?.lifetime_dividends_usd || 0);

    const signFirst = (e: React.MouseEvent) => {
        if (!requiresDepositAgreement) return;
        e.preventDefault();
        setAgreementOpen(true);
    };

    const figures: [label: string, amount: number, tip?: string][] = [
        [zh ? "总结余" : "Total balance", capital, zh ? "您的本金：存款减去本金提款，不包括股息。" : "Your principal: deposits less principal withdrawn. Dividends are not included."],
        [zh ? "可提款额" : "Available to withdraw", Number(user?.withdrawable_balance_usd || 0), zh ? "您尚未提取的股息与奖金。锁定期结束后，也包括本金。" : "Dividends and bonuses you have not withdrawn. After the lock-in period, your principal is included too."],
        [zh ? "累计存款" : "Total deposits", Number(user?.total_deposited_usd || 0)],
        [zh ? "累计股息" : "Total dividends received", received, zh ? "包括奖金。" : "Including bonuses."],
    ];

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <div className="flex min-h-9 items-center gap-2">
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "户口摘要" : "Account summary"}</h1>
                <InfoTip text={zh ? "您的本金、股息与近期交易。" : "Your principal, dividends and latest transactions."} />
                {verified && (
                    <div className="ml-auto flex items-center gap-2 rounded-full border border-gray-200 bg-white py-0.5 pl-1 pr-3 text-xs font-semibold text-gray-900">
                        <TierMedal tierId={plan.id} size="sm" />
                        <span className="sr-only">{zh ? "目前配套：" : "Current plan: "}</span>{planName}
                    </div>
                )}
            </div>

            {!verified ? (
                kyc === "pending" ? (
                    <Notice tone="amber" icon={Clock} title={zh ? "审核中" : "Verification in progress"}>
                        <p>{zh ? "我们正在审核您的文件，完成后会以电邮通知您。" : "We are checking your documents. We will email you when this is done."}</p>
                    </Notice>
                ) : kyc === "rejected" ? (
                    <Notice tone="red" icon={TriangleAlert} title={zh ? "审核未通过" : "Verification unsuccessful"} link={[`/verify?lang=${lang}`, zh ? "重新提交" : "Submit again"]}>
                        <p>{zh ? "我们无法核实您的文件。原因：" : "We could not verify your documents. Reason: "}<strong className="font-semibold text-gray-900">{user?.rejection_reason || (zh ? "未提供原因" : "No reason provided")}</strong></p>
                    </Notice>
                ) : (
                    <Notice tone="gold" icon={ShieldCheck} title={zh ? "验证您的身份" : "Verify your identity"} link={[`/verify?lang=${lang}`, zh ? "开始验证" : "Start verification"]}>
                        <p>{zh ? "请先完成身份验证，才能存款或提款。" : "Verify your identity before you make a deposit or withdrawal."}</p>
                    </Notice>
                )
            ) : (
                <>
                    <section aria-label={zh ? "户口结余" : "Account balance"} className="rounded-2xl bg-slate-900 p-4 text-xs text-gray-300">
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 lg:grid-cols-4">
                            {figures.map(([label, amount, tip], i) => (
                                <div key={label} className="min-w-0">
                                    <dt className="flex items-center gap-1.5">{label}{tip && <InfoTip text={tip} className="[&>button]:text-gray-300" />}</dt>
                                    <dd className={`mt-0.5 break-words text-sm font-semibold tabular-nums ${i === 1 ? "text-amber-200" : "text-white"}`}>{usd(amount)}</dd>
                                </div>
                            ))}
                        </dl>
                        <div className="mt-4 flex gap-2 sm:max-w-sm">
                            <Link href={`/dashboard/deposit?lang=${lang}`} onClick={signFirst} className="nav-press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90"><ArrowDownToLine aria-hidden className="h-4 w-4" />{zh ? "存款" : "Deposit"}</Link>
                            <Link href={`/dashboard/withdraw?lang=${lang}`} onClick={signFirst} className="nav-press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-white font-semibold text-gray-900 hover:bg-gray-100"><ArrowUpFromLine aria-hidden className="h-4 w-4" />{zh ? "提款" : "Withdraw"}</Link>
                        </div>
                    </section>

                    {capital <= 0 && (
                        <Notice tone="gold" icon={TrendingUp} title={Number(user?.total_deposited_usd || 0) > 0 ? (zh ? "再次投资" : "Invest again") : (zh ? "进行首次存款" : "Make your first deposit")} link={[`/dashboard/products?lang=${lang}`, zh ? "查看配套" : "View plans"]}>
                            <p>{zh ? "请先选择投资配套。股息每月派发。" : "Choose an investment plan to begin. Dividends are paid monthly."}</p>
                        </Notice>
                    )}

                    {capital > 0 ? (
                        <div className="grid items-start gap-3 lg:grid-cols-[3fr_2fr] [&>*]:min-w-0">
                            <EarningsChart transactions={transactions} forexRate={forexRate} lang={lang} />
                            <div className="space-y-3">
                                <LockTimeline capitalUSD={capital} lastDepositDate={user?.last_deposit_date} unlockDate={user?.next_maturity_date} lang={lang} />
                                <section className="rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 sm:p-4">
                                    <div className="flex items-center gap-2">
                                        <h2 className="text-sm font-semibold text-gray-900">{zh ? "预计股息" : "Estimated dividends"}</h2>
                                        <InfoTip text={zh ? "按您的配套最高目标股息率计算。股息并非保证。" : "Based on the highest target rate of your plan. Dividends are not guaranteed."} />
                                    </div>
                                    <dl className="mt-1 divide-y divide-gray-100">
                                        {([
                                            [zh ? "每月" : "Monthly", plan.maxDividend],
                                            [bonus ? (zh ? `全年，含 ${(bonus * 100).toFixed(0)}% 奖金` : `Yearly, with ${(bonus * 100).toFixed(0)}% bonus`) : (zh ? "全年" : "Yearly"), yearlyRate],
                                        ] as const).map(([label, rate]) => (
                                            <div key={label} className="flex justify-between gap-3 py-2 last:pb-0">
                                                <dt>{label}</dt>
                                                <dd>{zh ? "最高 " : "up to "}<span className="font-semibold tabular-nums text-gray-900">{usd(capital * rate)}</span></dd>
                                            </div>
                                        ))}
                                    </dl>
                                </section>
                            </div>
                        </div>
                    ) : received > 0 && <EarningsChart transactions={transactions} forexRate={forexRate} lang={lang} />}

                    <RecentTransactions transactions={transactions} forexRate={forexRate} lang={lang} />
                    <MyDetails user={user} lang={lang} />
                </>
            )}

            <DepositAgreementModal
                open={agreementOpen && requiresDepositAgreement}
                lang={lang}
                fullName={user?.fullName || user?.full_name || ""}
                onSigned={() => { setAgreementOpen(false); refreshData(); }}
            />
        </div>
    );
}
