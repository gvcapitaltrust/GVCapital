"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleCheck, Coins, Eye, EyeOff, Landmark, LoaderCircle, Lock, LockOpen, TriangleAlert, Wallet, type LucideIcon } from "lucide-react";
import { sendWithdrawalEmailsAction } from "@/app/actions/email";
import DepositAgreementModal from "@/components/DepositAgreementModal";
import Dialog from "@/components/Dialog";
import { notify } from "@/components/Feedback";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import TxTracker from "@/components/TxTracker";
import { formatDate } from "@/lib/dateUtils";
import { quoteWithdrawal } from "@/lib/ledger";
import { payoutMethods } from "@/lib/payoutMethods";
import { supabase } from "@/lib/supabaseClient";
import { useUser } from "@/providers/UserProvider";
import { usd } from "../usd";

type Source = "Dividends" | "Capital";

const ERRORS: Record<string, [en: string, zh: string]> = {
    ACCOUNT_INACTIVE: ["This account is suspended. Please contact us.", "此户口已暂停，请联系我们。"],
    KYC_REQUIRED: ["Please verify your identity first.", "请先完成身份验证再提款。"],
    PIN_NOT_SET: ["No PIN is set for this account. Please contact us.", "此户口尚未设置安全密码，请联系我们。"],
    PIN_LOCKED: ["Too many wrong PINs. Try again in 15 minutes.", "安全密码错误次数过多，请 15 分钟后再试。"],
    PIN_INVALID: ["Incorrect PIN.", "安全密码不正确。"],
    METHOD_INVALID: ["This withdrawal account is not available. Please choose another one.", "此提款户口不可用，请选择其他户口。"],
    AMOUNT_INVALID: ["Enter an amount above zero.", "请输入大于零的金额。"],
    INSUFFICIENT: ["The amount is higher than your available balance.", "金额超过可用结余。"],
    LOCKED_PARTIAL: ["Principal in the lock-in period can only be withdrawn in full.", "锁定期内的本金只能全数提取。"],
};

const primary = "nav-press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gv-gold px-4 text-xs font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40";
const secondary = "nav-press min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40";
const choice = "relative block min-w-0 cursor-pointer rounded-2xl border border-gray-200 bg-white p-3 hover:border-gv-gold/50 has-checked:border-gv-gold has-checked:bg-gv-gold/5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gv-gold";

const Badge = ({ icon: Icon }: { icon: LucideIcon }) => <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><Icon aria-hidden className="h-4 w-4" /></span>;
const Tick = ({ on }: { on: boolean }) => <CircleCheck aria-hidden className={`h-5 w-5 shrink-0 text-gv-gold ${on ? "" : "invisible"}`} />;

export default function WithdrawClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const { userProfile: user, withdrawalMethods, refreshData, requiresDepositAgreement } = useUser();
    const [agreementOpen, setAgreementOpen] = useState(true); // shown only while an agreement is needed
    const [source, setSource] = useState<Source>("Dividends");
    const [amountText, setAmountText] = useState("");
    const [chosenMethod, setChosenMethod] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);
    const [pin, setPin] = useState("");
    const [pinVisible, setPinVisible] = useState(false);
    const [pinError, setPinError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState<{ ref: string; payout: number; at: string } | null>(null);
    const [now] = useState(() => Date.now());

    if (!user) return <PageSkeleton />;

    const errorText = (code?: string) => (code && ERRORS[code]?.[zh ? 1 : 0]) || (zh ? "提款未能提交，请重试。" : "The withdrawal was not submitted. Please try again.");
    const dividends = Number(user.dividend_withdrawable_usd || 0);
    const principal = Number(user.balance_usd || 0);
    const unlockDate: Date | null = user.next_maturity_date;
    const locked = !!unlockDate;
    const start = new Date(user.last_deposit_date ?? now).getTime();
    const end = new Date(unlockDate ?? now).getTime();
    const passed = locked ? Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100))) : 100;
    const daysLeft = Math.ceil((end - now) / 86_400_000);

    const fullOnly = source === "Capital" && locked;
    const available = source === "Dividends" ? dividends : principal;
    const amount = fullOnly ? principal : parseFloat(amountText);
    const quote = quoteWithdrawal(amount, source, { profitUSD: dividends, balanceUSD: principal, isLocked: locked });

    const methods = payoutMethods(user, withdrawalMethods).map((m) => ({
        id: m.id,
        main: m.main,
        icon: m.kind === "BANK" ? Landmark : Wallet,
        name: m.name,
        detail: m.kind === "USDT" ? `${m.number.slice(0, 6)}…${m.number.slice(-6)}` : `**** ${m.number.slice(-4)}${m.verified ? `, ${zh ? "已验证" : "verified"}` : ""}`,
    }));
    const method = methods.find((m) => m.id === chosenMethod) ?? methods.find((m) => m.main);

    const choose = (next: Source) => { setSource(next); setAmountText(""); };
    const closeConfirm = () => { setConfirming(false); setPin(""); setPinError(""); setPinVisible(false); };

    const review = (e: React.FormEvent) => {
        e.preventDefault();
        if (requiresDepositAgreement) return setAgreementOpen(true);
        if (quote.ok && method) setConfirming(true);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting || pin.length !== 6 || !method) return;
        setSubmitting(true);
        setPinError("");
        // The database checks the PIN and limits and moves the money in one step.
        const { data: result, error } = await supabase.rpc("request_withdrawal", { p_amount: amount, p_source: source, p_method_id: method.id, p_pin: pin });
        setSubmitting(false);
        setPin("");

        if (error || !result?.ok) {
            if (error) console.error("Withdrawal failed:", error);
            if (result?.code === "PIN_INVALID") return setPinError(errorText(result.code));
            closeConfirm();
            notify(errorText(result?.code));
            refreshData();
            return;
        }

        sendWithdrawalEmailsAction(
            result.amount_usd,
            result.penalty_usd > 0 ? { grossAmount: result.amount_usd, penaltyAmount: result.penalty_usd, netPayout: result.payout_usd } : null
        ).catch((e) => console.error("Email Error:", e));
        closeConfirm();
        setSubmitted({ ref: result.ref_id, payout: Number(result.payout_usd), at: new Date().toISOString() });
        window.scrollTo({ top: 0 });
        refreshData();
    };

    if (submitted) {
        return (
            <section className="mx-auto max-w-lg space-y-3 rounded-2xl border border-gray-200 bg-white p-4 text-center text-xs text-gray-600">
                <CircleCheck aria-hidden className="mx-auto h-10 w-10 text-emerald-700" strokeWidth={1.5} />
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "提款已提交" : "Withdrawal submitted"}</h1>
                <p>{zh ? "我们会在 3 个工作日内处理，付款后以电邮通知您。" : "We will process your request within 3 working days and email you once it is paid."}</p>
                <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 px-3 text-left">
                    <div className="flex justify-between gap-3 py-2"><dt>{zh ? "实收金额" : "Amount you receive"}</dt><dd className="font-semibold tabular-nums text-gray-900">{usd(submitted.payout)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt>{zh ? "参考编号" : "Reference number"}</dt><dd className="font-semibold text-gray-900">{submitted.ref}</dd></div>
                </dl>
                <div className="py-2"><TxTracker tx={{ type: "Withdrawal", status: "Pending", created_at: submitted.at }} lang={lang} /></div>
                <button type="button" onClick={() => router.push(`/dashboard?lang=${lang}`)} className={`${primary} w-full`}>{zh ? "返回主页" : "Back to Home"}</button>
            </section>
        );
    }

    const sourceName = source === "Dividends" ? (zh ? "股息" : "Dividends") : (zh ? "本金" : "Principal");

    return (
        <div className="mx-auto max-w-4xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/dashboard?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "提款" : "Withdrawal"}</h1>
                <InfoTip text={zh ? "股息可随时提取。锁定期满后，本金可免罚金提取。处理时间最多 3 个工作日。" : "You can withdraw dividends at any time. Principal can be withdrawn without penalty after the lock-in period. Requests take up to 3 working days."} />
            </div>

            <form onSubmit={review} className="space-y-3">
                <fieldset className="grid gap-3 sm:grid-cols-2">
                    <legend className="sr-only">{zh ? "提款来源" : "Withdraw from"}</legend>
                    <label className={choice}>
                        <input type="radio" name="source" className="sr-only" checked={source === "Dividends"} onChange={() => choose("Dividends")} />
                        <span className="flex items-center gap-2"><Badge icon={Coins} /><span className="flex-1 text-sm font-semibold text-gray-900">{zh ? "股息" : "Dividends"}</span><Tick on={source === "Dividends"} /></span>
                        <span className="mt-2 block text-sm font-semibold tabular-nums text-gray-900">{usd(dividends)}</span>
                        <span className="mt-1 block">{zh ? "可随时提取" : "Withdraw at any time"}</span>
                        <span className="mt-1 block font-semibold text-emerald-800">{zh ? "无罚金" : "No penalty"}</span>
                    </label>
                    <label className={choice}>
                        <input type="radio" name="source" className="sr-only" checked={source === "Capital"} onChange={() => choose("Capital")} />
                        <span className="flex items-center gap-2"><Badge icon={locked ? Lock : LockOpen} /><span className="flex-1 text-sm font-semibold text-gray-900">{zh ? "本金" : "Principal"}</span><Tick on={source === "Capital"} /></span>
                        <span className="mt-2 block text-sm font-semibold tabular-nums text-gray-900">{usd(principal)}</span>
                        {locked ? (
                            <>
                                <span aria-hidden className="my-2 block h-2 overflow-hidden rounded-full bg-gray-200"><span className="block h-full rounded-full bg-gv-gold" style={{ width: `${passed}%` }} /></span>
                                <span className="flex items-center gap-1.5">
                                    {zh ? `锁定至 ${formatDate(unlockDate)}，还剩 ${daysLeft} 天` : `Locked until ${formatDate(unlockDate)}, ${daysLeft} days left`}
                                    <InfoTip text={zh ? "锁定期由最近一次存款起计算。" : "The lock-in period is counted from your latest deposit."} />
                                </span>
                            </>
                        ) : principal > 0 && <span className="mt-1 block font-semibold text-emerald-800">{zh ? "锁定期已满，无罚金" : "Lock-in period completed, no penalty"}</span>}
                    </label>
                </fieldset>

                <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                    <div>
                        <div className="flex items-center justify-between gap-3">
                            <label htmlFor="withdraw-amount">{zh ? `提取${sourceName} (USD)` : `Amount from ${sourceName.toLowerCase()} (USD)`}</label>
                            {fullOnly ? <span>{zh ? "只可全数提取" : "Full amount only"}</span>
                                : <button type="button" disabled={available <= 0} onClick={() => setAmountText(available.toFixed(2))} className="-my-3 py-3 font-semibold text-gv-gold hover:underline disabled:opacity-40">{zh ? "提取全部" : "Withdraw all"}</button>}
                        </div>
                        <input id="withdraw-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" aria-describedby="withdraw-quote" readOnly={fullOnly} value={fullOnly ? principal.toFixed(2) : amountText} onChange={(e) => setAmountText(e.target.value)} className="mt-1 w-full tabular-nums read-only:bg-gray-100" />
                    </div>

                    <div id="withdraw-quote" aria-live="polite">
                        {!quote.ok ? amountText && <p className="flex items-start gap-1.5 font-semibold text-red-700"><TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />{errorText(quote.reason)}</p>
                            : quote.penaltyUSD > 0 && (
                                <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                                    <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
                                    <span>{zh ? <>您的本金仍在锁定期内，将扣除 40% 罚金 <strong className="font-semibold">{usd(quote.penaltyUSD)}</strong>。{formatDate(end)} 起可免罚金提取。</>
                                        : <>Your principal is still in the lock-in period. A 40% penalty of <strong className="font-semibold">{usd(quote.penaltyUSD)}</strong> will be deducted. You can withdraw without penalty from {formatDate(end)}.</>}</span>
                                </p>
                            )}
                    </div>

                    <fieldset>
                        <legend className="mb-1">{zh ? "收款户口" : "Pay to"}</legend>
                        {methods.length === 0 ? (
                            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                                {zh ? "您尚未添加收款户口。" : "You have no withdrawal account yet. "}
                                <Link href={`/dashboard/profile?lang=${lang}`} className="font-semibold underline">{zh ? "前往个人资料添加" : "Add one in your profile"}</Link>
                            </p>
                        ) : (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {methods.map((m) => (
                                    <label key={m.id} className={choice}>
                                        <input type="radio" name="method" className="sr-only" checked={m.id === method?.id} onChange={() => setChosenMethod(m.id)} />
                                        <span className="flex items-center gap-2">
                                            <Badge icon={m.icon} />
                                            <span className="min-w-0 flex-1"><span className="block break-words font-semibold text-gray-900">{m.name}</span><span className="block break-words">{m.detail}</span></span>
                                            <Tick on={m.id === method?.id} />
                                        </span>
                                    </label>
                                ))}
                            </div>
                        )}
                    </fieldset>

                    <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
                        <span>{zh ? "实收金额" : "Amount you receive"}</span>
                        <span className="text-sm font-semibold tabular-nums text-gray-900">{quote.ok ? usd(quote.payoutUSD) : "-"}</span>
                    </div>
                    <div className="flex"><button type="submit" disabled={!quote.ok || !method} className={primary}>{zh ? "继续" : "Continue"}</button></div>
                </section>
            </form>

            {confirming && quote.ok && method && (
                <Dialog label={zh ? "确认提款" : "Confirm withdrawal"} onClose={() => { if (!submitting) closeConfirm(); }}>
                    <form onSubmit={submit} className="max-h-full w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-xs text-gray-600">
                        <h2 className="text-sm font-semibold text-gray-900">{quote.penaltyUSD > 0 ? (zh ? "确认提前提款" : "Confirm early withdrawal") : (zh ? "确认提款" : "Confirm withdrawal")}</h2>
                        <dl className="divide-y divide-gray-100">
                            {([
                                [zh ? "提款来源" : "Withdraw from", sourceName],
                                [zh ? "提款金额" : "Withdrawal amount", usd(amount)],
                                ...(quote.penaltyUSD > 0 ? [[zh ? "提前提款罚金 (40%)" : "Early withdrawal penalty (40%)", `- ${usd(quote.penaltyUSD)}`]] : []),
                                [zh ? "收款户口" : "Pay to", `${method.name} ${method.detail}`],
                                [zh ? "实收金额" : "Amount you receive", usd(quote.payoutUSD)],
                            ] as [string, string][]).map(([label, value]) => (
                                <div key={label} className={`flex justify-between gap-3 py-2 ${value.startsWith("-") ? "text-red-700" : ""}`}><dt>{label}</dt><dd className={`min-w-0 break-words text-right font-semibold tabular-nums ${value.startsWith("-") ? "" : "text-gray-900"}`}>{value}</dd></div>
                            ))}
                        </dl>
                        <div>
                            <label htmlFor="withdraw-pin">{zh ? "请输入 6 位安全密码以确认" : "Enter your 6-digit PIN to confirm"}</label>
                            <div className="relative mt-1">
                                <input id="withdraw-pin" type={pinVisible ? "text" : "password"} inputMode="numeric" autoComplete="off" autoFocus maxLength={6} aria-invalid={!!pinError} aria-describedby="withdraw-pin-error" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className="w-full pr-12 text-center tracking-[0.5em]" />
                                <button type="button" aria-label={pinVisible ? (zh ? "隐藏安全密码" : "Hide PIN") : (zh ? "显示安全密码" : "Show PIN")} onClick={() => setPinVisible(!pinVisible)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-gray-600">{pinVisible ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}</button>
                            </div>
                            <p id="withdraw-pin-error" role="alert" className="mt-1 font-semibold text-red-700">{pinError}</p>
                        </div>
                        <div className="flex gap-2">
                            <button type="button" disabled={submitting} onClick={closeConfirm} className={secondary}>{zh ? "返回" : "Go back"}</button>
                            <button type="submit" disabled={submitting || pin.length !== 6} className={primary}>{submitting && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}{submitting ? (zh ? "提交中…" : "Submitting…") : (zh ? "确认提款" : "Confirm withdrawal")}</button>
                        </div>
                    </form>
                </Dialog>
            )}

            <DepositAgreementModal
                open={agreementOpen && requiresDepositAgreement}
                lang={lang}
                fullName={user.fullName || user.full_name || ""}
                onSigned={() => { setAgreementOpen(false); refreshData(); }}
            />
        </div>
    );
}
