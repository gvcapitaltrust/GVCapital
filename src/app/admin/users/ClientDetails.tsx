"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Archive, Ban, Banknote, KeyRound, Landmark, LockOpen, PieChart, RotateCcw, SlidersHorizontal, User, Wallet, X } from "lucide-react";
import { Facts, idTypeName } from "@/app/admin/kyc/KycDetails";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import StatusBadge, { accountStatus } from "@/components/StatusBadge";
import TierMedal from "@/components/TierMedal";
import { auditLabel } from "@/lib/auditLabel";
import { formatDate, formatDateTime } from "@/lib/dateUtils";
import { TIERS, getTierByAmount, yearlyBonusFor } from "@/lib/tierUtils";
import { useAdmin } from "@/providers/AdminProvider";
import { useSettings } from "@/providers/SettingsProvider";
import { DIVIDENDS, PRINCIPAL, usd } from "./BalanceBar";
import Ring, { LockRing } from "./Ring";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

export const clientTier = (user: Row): string =>
    user.tier && user.tier !== "Standard" ? user.tier : getTierByAmount(user.total_investment_usd || 0).name;

const card = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";

/** One client's balances, actions, transactions and accounts. Mount with key={user.id}: a half-typed adjustment must never reach another client. */
export default function ClientDetails({ user, lang, onClose }: { user: Row; lang: "en" | "zh"; onClose: () => void }) {
    const zh = lang === "zh";
    const router = useRouter();
    const [now] = useState(() => Date.now());
    const [tab, setTab] = useState<"history" | "adjust" | "accounts" | "profile">("history");
    const { combinedAuditLogs, handleAdjustBalance, handleResetUserPassword, handleDeleteUser, handleToggleUserStatus, getUserWithdrawalMethods } = useAdmin();
    const { forexRate } = useSettings();
    const [methods, setMethods] = useState<Row[] | null>(null);
    const [amount, setAmount] = useState("");
    const [kind, setKind] = useState<"balance" | "profit">("balance");
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let current = true;
        getUserWithdrawalMethods(user.id).then((list) => { if (current) setMethods(list); });
        return () => { current = false; };
        // Only when another client opens, not on every refresh of the provider.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user.id]);

    const run = async (task: () => Promise<unknown>) => {
        setBusy(true);
        try {
            await task();
        } finally {
            setBusy(false);
        }
    };
    const adjust = (e: React.FormEvent) => {
        e.preventDefault();
        void run(async () => {
            if (await handleAdjustBalance(user, Number(amount), kind, reason.trim())) {
                setAmount("");
                setReason("");
            }
        });
    };

    const kyc = user.kyc_data ?? {};
    const tier = clientTier(user);
    const plan = TIERS.find((t) => t.name === tier);
    const bonus = plan ? yearlyBonusFor(plan, user.lock_months) : 0;
    const history = combinedAuditLogs.filter((log) => log.userId === user.id && log.current);
    const principal = user.total_investment_usd || 0;
    const dividends = user.profit_usd || 0;
    const total = principal + dividends;
    const daysLeft = user.next_maturity_date ? Math.ceil((new Date(user.next_maturity_date).getTime() - now) / 86_400_000) : 0;
    const balances = [
        { label: zh ? "本金" : "Principal", value: principal, color: PRINCIPAL },
        { label: zh ? "股息" : "Dividends", value: dividends, color: DIVIDENDS },
    ];
    const tabs = [
        { id: "history", label: zh ? "记录" : "History", icon: ArrowLeftRight },
        { id: "adjust", label: zh ? "调整" : "Adjust", icon: SlidersHorizontal },
        { id: "accounts", label: zh ? "户口" : "Accounts", icon: Landmark },
        { id: "profile", label: zh ? "资料" : "Profile", icon: User },
    ] as const;

    return (
        <div>
            <div className="sticky -top-4 z-10 -mx-4 -mt-4 flex items-start gap-3 bg-gray-50 px-4 pb-3 pt-4">
                <TierMedal tierId={tier} size="sm" />
                <div className="min-w-0 flex-1 text-xs text-gray-600">
                    <h2 className="break-words text-sm font-semibold text-gray-900">{user.full_name || user.username}</h2>
                    <p className="break-all">@{user.username}, {tier}</p>
                    <p className="break-all">{user.email}</p>
                </div>
                <StatusBadge status={accountStatus(user)} lang={lang} />
                <button type="button" aria-label="Close / 关闭" onClick={onClose} className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-200">
                    <X aria-hidden className="h-5 w-5" />
                </button>
            </div>

            <div className="grid items-start gap-3 md:grid-cols-[17rem_minmax(0,1fr)]">
                <section className={`${card} text-xs`}>
                    <Ring parts={total > 0 ? [[principal / total, "stroke-gv-gold"], [dividends / total, "stroke-emerald-600"]] : []} width={3.5} className="mx-auto h-36 w-36">
                        <span className="relative text-center text-gray-600">{zh ? "总结余" : "Total balance"}<span className="block text-sm font-semibold tabular-nums text-gray-900">{usd(user.total_assets_usd || 0)}</span></span>
                    </Ring>
                    <dl className="mt-3 space-y-1.5">
                        {balances.map((b) => (
                            <div key={b.label} className="flex items-center gap-2">
                                <span aria-hidden className={`h-2.5 w-2.5 rounded-sm ${b.color}`} />
                                <dt className="text-gray-600">{b.label}</dt>
                                <dd className="ml-auto font-semibold tabular-nums text-gray-900">{usd(b.value)}</dd>
                            </div>
                        ))}
                    </dl>
                    <div className="my-3 flex items-center gap-3 border-y border-gray-100 py-3">
                        {daysLeft > 0 ? (
                            <LockRing from={user.last_deposit_date} until={new Date(user.next_maturity_date)} now={now} className="h-14 w-14">
                                <span aria-hidden className="relative text-sm font-semibold tabular-nums text-gray-900">{daysLeft}</span>
                            </LockRing>
                        ) : (
                            <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-800"><LockOpen className="h-5 w-5" strokeWidth={1.75} /></span>
                        )}
                        <div className="min-w-0 text-gray-600">
                            <div className="flex items-center gap-1.5"><h3 className="font-semibold text-gray-900">{zh ? "本金锁定期" : "Lock-in Period"}</h3><InfoTip text={zh ? "每次新存款都会让全部本金的锁定期从该存款日重新计算。" : "Each new deposit restarts the lock-in period for all principal from the date of that deposit."} /></div>
                            {daysLeft > 0 ? (
                                <>
                                    <p>{zh ? `${user.lock_months} 个月` : `${user.lock_months} months`}</p>
                                    <p>{zh ? `还剩 ${daysLeft} 天` : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`}</p>
                                    {user.last_deposit_date && <p>{zh ? "最近存款：" : "Last deposit: "}{formatDate(user.last_deposit_date)}</p>}
                                    <p>{zh ? "到期日：" : "Ends: "}{formatDate(user.next_maturity_date)}</p>
                                </>
                            ) : <p>{zh ? "无锁定" : "No lock-in"}</p>}
                            {!!plan?.yearlyBonus && <p>{zh ? "全年奖金：" : "Yearly bonus: "}<span className="font-semibold text-gray-900">{bonus ? `${(bonus * 100).toFixed(0)}%` : (zh ? "无" : "None")}</span></p>}
                        </div>
                    </div>
                    <div className="flex justify-center gap-2">
                        <IconButton icon={PieChart} label={zh ? "资金分配" : "Fund Allocation"} onClick={() => router.push(`/admin/users/${user.id}/portfolio?lang=${lang}`)} />
                        <IconButton icon={KeyRound} label={zh ? "发送重置密码电邮" : "Send Password Reset"} disabled={busy} onClick={() => run(() => handleResetUserPassword(user.email))} />
                        <IconButton icon={user.is_deactivated ? RotateCcw : Ban} iconClassName={user.is_deactivated ? "" : "text-red-700"} label={user.is_deactivated ? (zh ? "重新启用" : "Reactivate") : (zh ? "暂停" : "Suspend")} disabled={busy} onClick={() => run(() => handleToggleUserStatus(user.id, !user.is_deactivated))} />
                        {!user.archived_at && <IconButton icon={Archive} iconClassName="text-red-700" label={zh ? "归档" : "Archive"} disabled={busy} onClick={() => run(async () => { if (await handleDeleteUser(user.id)) onClose(); })} />}
                    </div>
                </section>

                <div className="min-w-0 space-y-3">
                    <div className="flex items-center gap-3 rounded-2xl border border-gv-gold/20 bg-gv-gold/5 p-3">
                        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-gv-gold"><Banknote className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                        <p className="text-xs text-gray-600">{zh ? "可提款额" : "Can withdraw"}<span className="block text-sm font-semibold tabular-nums text-gray-900">{usd(user.withdrawable_balance_usd || 0)}</span></p>
                    </div>
                    <div role="group" aria-label={zh ? "客户资料" : "Client details"} className="grid grid-cols-4 gap-1 rounded-xl bg-gray-200/60 p-1">
                        {tabs.map(({ id, label, icon: Icon }) => (
                            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-xs sm:min-h-9 sm:flex-row sm:gap-1.5 ${tab === id ? "bg-white font-semibold text-gv-gold ring-1 ring-gray-200" : "text-gray-700 hover:text-gray-900"}`}>
                                <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />{label}
                            </button>
                        ))}
                    </div>
                    <div className={`${card} md:min-h-80`}>
                        {tab === "history" && (
                            history.length === 0 ? <p className="py-6 text-center text-xs text-gray-600">{zh ? "此客户没有交易记录。" : "No transactions yet."}</p> : (
                                <ul tabIndex={0} aria-label={zh ? "交易记录" : "Transactions"} className="max-h-80 divide-y divide-gray-100 overflow-y-auto pr-1 text-xs">
                                    {history.map((log) => {
                                        const isOut = log.flow === "out";
                                        const Arrow = isOut ? ArrowUpRight : ArrowDownLeft;
                                        return (
                                            <li key={log.id} className="flex items-start gap-3 py-2">
                                                <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${isOut ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}><Arrow className="h-4 w-4" strokeWidth={1.75} /></span>
                                                <span className="min-w-0 flex-1 text-gray-600">
                                                    <span className="block font-semibold text-gray-900">{auditLabel(log.action, lang)}</span>
                                                    <span className="block">{formatDateTime(log.at)}</span>
                                                    {log.reason && <span className="block break-words">{log.reason}</span>}
                                                    <span className="block break-all">{zh ? "职员：" : "Staff: "}{log.staff === "System" ? (zh ? "系统" : "System") : log.staff ?? (zh ? "未记录" : "not recorded")}</span>
                                                    <span className="block break-all">{zh ? "参考号码：" : "Ref: "}{log.ref}</span>
                                                </span>
                                                <span className={`whitespace-nowrap font-semibold tabular-nums ${isOut ? "text-red-700" : log.flow === "in" ? "text-emerald-800" : "text-gray-900"}`}>{log.amount > 0 && `${isOut ? "-" : log.flow === "in" ? "+" : ""}${usd(log.amount)}`}</span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )
                        )}
                        {tab === "adjust" && (
                            <form onSubmit={adjust} className="space-y-3 text-xs">
                                <div role="group" aria-label={zh ? "调整项目" : "Balance to adjust"} className="grid grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1">
                                    {([["balance", zh ? "本金" : "Principal"], ["profit", zh ? "股息" : "Dividends"]] as const).map(([id, label]) => (
                                        <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={`min-h-11 rounded-lg lg:min-h-8 ${kind === id ? "bg-white font-semibold text-gv-gold ring-1 ring-gray-200" : "text-gray-700 hover:text-gray-900"}`}>{label}</button>
                                    ))}
                                </div>
                                <label className="block text-gray-600">
                                    {zh ? "金额 (USD)，扣除请加负号" : "Amount (USD). Use a minus sign to deduct."}
                                    <input type="number" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="mt-1 w-full tabular-nums" />
                                    {kind === "balance" && !!Number(amount) && (
                                        <span className="mt-1 block tabular-nums">≈ RM {(Number(amount) * forexRate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        )}
                    </label>
                    <label className="block text-gray-600">
                        {zh ? "原因" : "Reason"}
                        <textarea required rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={zh ? "例如：更正 12 月存款" : "e.g. Correction for December deposit"} className="mt-1 w-full" />
                    </label>
                    <button type="submit" disabled={busy || !Number(amount) || !reason.trim()} className="nav-press min-h-11 w-full rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{zh ? "保存调整" : "Save Adjustment"}</button>
                </form>
                        )}
                        {tab === "accounts" && (
                            !methods ? (
                                <div className="flex justify-center py-6"><div className="h-6 w-6 animate-spin rounded-full border-2 border-gv-gold border-t-transparent" /></div>
                            ) : methods.length === 0 ? (
                                <p className="py-6 text-center text-xs text-gray-600">{zh ? "没有已保存的提款户口。" : "No withdrawal account saved."}</p>
                            ) : (
                                <ul className="space-y-2 text-xs">
                                    {methods.map((method) => {
                                        const isBank = method.type === "BANK";
                                        const Icon = isBank ? Landmark : Wallet;
                                        return (
                                            <li key={method.id} className="flex items-center gap-3 rounded-xl border border-gv-gold/20 bg-gv-gold/5 p-3">
                                                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><Icon className="h-4 w-4" strokeWidth={1.75} /></span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block font-semibold text-gray-900">{isBank ? method.bank_name : "USDT TRC20"}</span>
                                                    {isBank && <span className="block text-gray-600">{method.bank_account_holder}</span>}
                                                    <span className="block break-all font-mono text-gray-900">{isBank ? method.account_number : method.usdt_address}</span>
                                                </span>
                                                {method.is_default && <span className="rounded-full bg-gv-gold/10 px-2 py-0.5 font-semibold text-gv-gold">{zh ? "主要" : "Main"}</span>}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )
                        )}
                        {tab === "profile" && (
                            <Facts rows={[
                                [zh ? "证件类型" : "ID type", idTypeName(user, lang)],
                                [zh ? "电话号码" : "Phone", user.phone || kyc.phone],
                                [zh ? "国家" : "Country", user.country || kyc.country],
                                [zh ? "城市" : "City", kyc.city],
                                [zh ? "居住地址" : "Residential address", kyc.address],
                            ]} />
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
