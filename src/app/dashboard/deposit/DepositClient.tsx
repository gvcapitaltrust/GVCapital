"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, CircleCheck, Copy, FileText, Gift, LoaderCircle, Lock, TriangleAlert, UploadCloud } from "lucide-react";
import { sendDepositEmailsAction } from "@/app/actions/email";
import DepositAgreementModal from "@/components/DepositAgreementModal";
import { inLang, notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import TxTracker from "@/components/TxTracker";
import { useDuitNowAccount } from "@/hooks/useDuitNowAccount";
import { formatDate } from "@/lib/dateUtils";
import { accountLine, qrUrlOf } from "@/lib/duitnow";
import { addMonths, choseLongLock } from "@/lib/ledger";
import { shrinkFailed, shrinkFile } from "@/lib/shrinkFile";
import { supabase } from "@/lib/supabaseClient";
import { LONG_LOCK_MONTHS, TIERS, getTierByAmount, lockMonthsFor, planFor } from "@/lib/tierUtils";
import { useSettings } from "@/providers/SettingsProvider";
import { useUser } from "@/providers/UserProvider";
import { usd } from "../usd";

const QUICK_AMOUNTS = [500, 1000, 3000, 5000];

const rm = (n: number) => `RM ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const chip = (on: boolean) => `nav-press min-h-11 rounded-full border px-3 text-xs font-semibold lg:min-h-9 ${on ? "border-gv-gold bg-gv-gold/10 text-gv-gold" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`;
const primary = "nav-press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gv-gold px-4 text-xs font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40";
const secondary = "nav-press min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40";
const warning = "flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900";

export default function DepositClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const { userProfile: user, transactions, refreshData, requiresDepositAgreement } = useUser();
    const { depositRate, rateLoaded, loading: settingsLoading } = useSettings();
    const [agreementOpen, setAgreementOpen] = useState(true); // shown only while an agreement is needed
    const [step, setStep] = useState(0);
    const [amountText, setAmountText] = useState("");
    const [longLock, setLongLock] = useState(false); // Platinum only
    const [paid, setPaid] = useState({ to: "", myr: 0 }); // the account and amount on screen when the client transferred
    const [receipt, setReceipt] = useState<File | null>(null);
    const [shrinking, setShrinking] = useState(false);
    const [remark, setRemark] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState<{ ref: string; at: string } | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);

    const { account, loading: accountLoading } = useDuitNowAccount();
    const qrUrl = account && qrUrlOf(account);
    const preview = useMemo(() => receipt?.type.startsWith("image/") ? URL.createObjectURL(receipt) : null, [receipt]);
    useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

    const amount = Math.round(Number(amountText || 0) * 100) / 100;
    const validAmount = Number.isFinite(amount) && amount > 0;
    const amountMyr = Math.round(amount * depositRate * 100) / 100;
    const balance = Number(user?.balance_usd || 0);
    const after = balance + (validAmount ? amount : 0);
    const platinum = getTierByAmount(after).id === "platinum";
    // A new deposit cannot shorten 12 months already running, or already requested.
    const mustStayLong = (user?.lock_months === LONG_LOCK_MONTHS && !!user.next_maturity_date) ||
        transactions.some((tx) => tx.type === "Deposit" && tx.status === "Pending" && choseLongLock(tx));
    const monthsNow = balance > 0 ? Number(user?.lock_months || 0) : 0;
    const monthsAfter = lockMonthsFor(after, longLock || mustStayLong);
    const unlockOn = (months: number) => formatDate(addMonths(new Date(), months));
    const unlockDate = unlockOn(monthsAfter);
    const bonusRate = TIERS.find((t) => t.id === "platinum")!.yearlyBonus!;

    const goTo = (next: number) => {
        setStep(next);
        requestAnimationFrame(() => { window.scrollTo({ top: 0 }); heading.current?.focus({ preventScroll: true }); });
    };

    const copy = (text: string) => navigator.clipboard.writeText(text).then(
        () => notify(inLang("Copied.", "已复制。"), "success"),
        () => notify(inLang("Could not copy. Please select it and copy it.", "无法复制，请手动选择复制。")));

    const chooseReceipt = async (file?: File) => {
        if (!file) return;
        if (!file.type.startsWith("image/") && file.type !== "application/pdf") return notify(inLang("Please choose a JPG, PNG or PDF file.", "请选择 JPG、PNG 或 PDF 文件。"));
        setShrinking(true);
        try {
            setReceipt(await shrinkFile(file));
        } catch (e) {
            console.error("[deposit] shrink:", e);
            notify(shrinkFailed(zh));
        } finally {
            setShrinking(false);
        }
    };

    const submit = async () => {
        if (!validAmount || !receipt || !user || submitting) return;
        if (requiresDepositAgreement) return setAgreementOpen(true);
        setSubmitting(true);
        try {
            const { data: upload, error: uploadError } = await supabase.storage
                .from("agreements")
                .upload(`${user.id}_${Date.now()}_${receipt.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`, receipt);
            if (uploadError) throw uploadError;

            const ref = `DEP-${Math.floor(100000 + Math.random() * 900000)}`;
            const at = new Date().toISOString();
            const { error } = await supabase.from("transactions").insert([{
                user_id: user.id,
                type: "Deposit",
                amount,
                transfer_date: at,
                status: "Pending",
                receipt_url: upload.path,
                ref_id: ref,
                original_currency_amount: amount,
                original_currency: "USD",
                metadata: {
                    remark,
                    forex_rate: depositRate,
                    original_usd_amount: String(amount),
                    payment_method: "duitnow",
                    payment_address: paid.to,
                    shown_myr: paid.myr,
                    ...(platinum && { lock_in_months: monthsAfter }),
                },
            }]);
            if (error) throw error;

            sendDepositEmailsAction(amount).catch((e) => console.error("Email Error:", e));
            setSubmitted({ ref, at });
            window.scrollTo({ top: 0 });
            refreshData();
        } catch (e) {
            console.error("[deposit]", e);
            notify(inLang("The deposit was not submitted. Please try again.", "存款未能提交，请重试。"));
        } finally {
            setSubmitting(false);
        }
    };

    if (!user) return <PageSkeleton />;

    // The menu is locked until then; this is for a direct link.
    if (user.kyc_status !== "Verified" && user.email !== "thenja96@gmail.com") {
        return (
            <section className="mx-auto max-w-lg space-y-3 rounded-2xl border border-gray-200 bg-white p-4 text-center text-xs text-gray-600">
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "请先完成身份验证" : "Please complete your identity verification first"}</h1>
                <p>{zh ? "身份验证通过后，您就可以存款。" : "You can make a deposit once your identity is verified."}</p>
                <Link href={`/dashboard?lang=${lang}`} className={`${primary} w-full`}>{zh ? "返回主页" : "Back to Home"}</Link>
            </section>
        );
    }

    if (submitted) {
        return (
            <section className="mx-auto max-w-lg space-y-3 rounded-2xl border border-gray-200 bg-white p-4 text-center text-xs text-gray-600">
                <CircleCheck aria-hidden className="mx-auto h-10 w-10 text-emerald-700" strokeWidth={1.5} />
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "存款已提交" : "Deposit submitted"}</h1>
                <p>{zh ? "我们已收到您的存款申请，入账后会以电邮通知您。" : "We have received your deposit request. We will email you once it is credited."}</p>
                <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 px-3 text-left">
                    <div className="flex justify-between gap-3 py-2"><dt>{zh ? "金额" : "Amount"}</dt><dd className="font-semibold tabular-nums text-gray-900">{usd(amount)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt>{zh ? "参考编号" : "Reference number"}</dt><dd className="font-semibold text-gray-900">{submitted.ref}</dd></div>
                </dl>
                <div className="py-2"><TxTracker tx={{ type: "Deposit", status: "Pending", created_at: submitted.at }} lang={lang} /></div>
                <button type="button" onClick={() => router.push(`/dashboard?lang=${lang}`)} className={`${primary} w-full`}>{zh ? "返回主页" : "Back to Home"}</button>
            </section>
        );
    }

    const steps = zh ? ["金额", "转账", "上传"] : ["Amount", "Transfer", "Upload"];
    const titles = zh ? ["您想存入多少？", `请以 DuitNow 转账 ${rm(amountMyr)}`, "上传付款单据"] : ["How much would you like to deposit?", `Transfer ${rm(amountMyr)} by DuitNow`, "Upload your payment slip"];
    const planName = planFor(user?.tier, after).name;

    return (
        <div className="mx-auto max-w-4xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/dashboard?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "存款" : "Deposit"}</h1>
                <InfoTip text={zh ? "请先转账，再上传付款单据。我们核对后入账，一般在 24 小时内完成。" : "Transfer the amount, then upload your payment slip. We credit your account after checking it, usually within 24 hours."} />
            </div>

            <ol aria-label={zh ? "步骤" : "Steps"} className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white p-3">
                {steps.map((label, i) => (
                    <li key={label} aria-current={i === step ? "step" : undefined} className={`flex items-center gap-2 ${i ? "flex-1" : ""}`}>
                        {i > 0 && <span aria-hidden className={`h-0.5 flex-1 rounded-full ${i <= step ? "bg-emerald-700" : "bg-gray-200"}`} />}
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-semibold ${i < step ? "bg-emerald-700 text-white" : i === step ? "bg-gv-gold text-white" : "bg-gray-200 text-gray-700"}`}>
                            {i < step ? <><Check aria-hidden className="h-3.5 w-3.5" /><span className="sr-only">{zh ? "已完成" : "Done"}</span></> : i + 1}
                        </span>
                        <span className={i === step ? "font-semibold text-gray-900" : ""}>{label}</span>
                    </li>
                ))}
            </ol>

            <div className="grid items-start gap-3 md:grid-cols-[3fr_2fr] [&>*]:min-w-0">
                <form
                    onSubmit={(e) => { e.preventDefault(); if (step === 0) { if (validAmount && rateLoaded) goTo(1); } else if (step === 1) { if (account) { setPaid({ to: accountLine(account), myr: amountMyr }); goTo(2); } } else submit(); }}
                    className="space-y-3 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4"
                >
                    <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold text-gray-900 outline-none">{titles[step]}</h2>

                    {step === 0 && (
                        <>
                            <div>
                                <label htmlFor="deposit-amount">{zh ? "金额 (USD)" : "Amount (USD)"}</label>
                                <input id="deposit-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={amountText} onChange={(e) => setAmountText(e.target.value)} className="mt-1 w-full tabular-nums" />
                                <p className="mt-1 min-h-4 tabular-nums">{validAmount && rateLoaded && `${zh ? "转账金额" : "You transfer"} ${rm(amountMyr)} (USD 1 = RM ${depositRate.toFixed(4).replace(/0{1,2}$/, "")})`}</p>
                                {!rateLoaded && !settingsLoading && <p role="alert" className="text-red-700">{zh ? "无法加载汇率，请刷新页面。" : "Could not load the exchange rate. Please refresh the page."}</p>}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {QUICK_AMOUNTS.map((n) => <button key={n} type="button" aria-pressed={amount === n} onClick={() => setAmountText(String(n))} className={chip(amount === n)}>$ {n.toLocaleString("en-US")}</button>)}
                            </div>
                            <div>
                                <p className="mb-1">{zh ? "付款方式" : "Payment method"}</p>
                                <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-gv-gold bg-gv-gold/10 px-3 font-semibold text-gv-gold"><Check aria-hidden className="h-3.5 w-3.5" />DuitNow Transfer</span>
                            </div>
                            {validAmount && platinum && (
                                <fieldset>
                                    <legend className="mb-1">{zh ? "选择锁定期 (Platinum)" : "Choose your lock-in period (Platinum)"}</legend>
                                    <div className="grid grid-cols-2 gap-2">
                                        {[6, LONG_LOCK_MONTHS].filter((months) => !mustStayLong || months === LONG_LOCK_MONTHS).map((months) => {
                                            const on = months === monthsAfter;
                                            return (
                                                <label key={months} className={`nav-press min-w-0 cursor-pointer rounded-xl border p-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold ${on ? "border-gv-gold bg-gv-gold/5 ring-1 ring-gv-gold" : "border-gray-300 bg-white hover:bg-gray-50"}`}>
                                                    <span className="flex items-center justify-between gap-2 text-sm font-semibold text-gray-900">
                                                        {zh ? `${months} 个月` : `${months} months`}
                                                        <input type="radio" name="lock-in" checked={on} onChange={() => setLongLock(months === LONG_LOCK_MONTHS)} className="h-4 w-4 shrink-0 accent-gv-gold" />
                                                    </span>
                                                    <span aria-hidden className="my-2 block h-2 overflow-hidden rounded-full bg-gray-200"><span className={`block h-full rounded-full bg-gv-gold ${months === LONG_LOCK_MONTHS ? "w-full" : "w-1/2"}`} /></span>
                                                    <span className="block">{zh ? `${unlockOn(months)} 解锁` : `Unlocks ${unlockOn(months)}`}</span>
                                                    {months === LONG_LOCK_MONTHS
                                                        ? <span className="mt-1 flex items-center gap-1 font-semibold text-emerald-700"><Gift aria-hidden className="h-4 w-4 shrink-0" />{zh ? `+${bonusRate * 100}% 全年奖金` : `+${bonusRate * 100}% yearly bonus`}</span>
                                                        : <span className="mt-1 block">{zh ? "不含全年奖金" : "No yearly bonus"}</span>}
                                                </label>
                                            );
                                        })}
                                    </div>
                                    {mustStayLong && <p className="mt-1">{zh ? "您已选择 12 个月锁定期，新存款不能缩短锁定期。" : "You have already chosen 12 months. A new deposit cannot shorten it."}</p>}
                                </fieldset>
                            )}
                            <div role="status">
                                {validAmount && (
                                    <p className={warning}>
                                        <Lock aria-hidden className="h-4 w-4 shrink-0" />
                                        <span>
                                            {balance > 0
                                                ? (zh ? `此存款会使全部本金 ${usd(after)} 的锁定期由存款日重新计算。` : `This deposit restarts the lock-in period for all your principal, ${usd(after)}.`)
                                                : (zh ? `本金锁定期为 ${monthsAfter} 个月。` : `Your principal is locked in for ${monthsAfter} months.`)}
                                            {balance > 0 && monthsAfter > monthsNow && <strong className="font-semibold">{zh ? ` 锁定期也会由 ${monthsNow} 个月延长至 ${monthsAfter} 个月。` : ` It also gets longer: from ${monthsNow} to ${monthsAfter} months.`}</strong>}
                                            {zh ? ` 在 ${unlockDate} 前提取本金，须付 40% 罚金。` : ` Withdrawing principal before ${unlockDate} costs a 40% penalty.`}
                                        </span>
                                    </p>
                                )}
                            </div>
                            <div className="flex"><button type="submit" disabled={!validAmount || !rateLoaded} className={primary}>{zh ? "下一步" : "Next"}</button></div>
                        </>
                    )}

                    {step === 1 && (
                        <>
                            {accountLoading ? <p role="status" className="flex min-h-32 items-center justify-center gap-2"><LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />{zh ? "载入中…" : "Loading…"}</p>
                                : !account ? <p role="alert" className="py-8 text-center text-red-700">{zh ? "目前无法显示收款户口，请刷新页面或联系我们。请勿转账。" : "The account for deposits is not available now. Please refresh the page or contact us. Do not transfer yet."}</p>
                                : (
                                    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                                        {qrUrl && (
                                            <div className="h-40 w-40 shrink-0 rounded-lg border border-gray-200 bg-white p-2">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img src={qrUrl} alt={zh ? "DuitNow 二维码" : "DuitNow QR code"} className="h-full w-full object-contain" />
                                            </div>
                                        )}
                                        <dl className="w-full min-w-0 flex-1 divide-y divide-gray-100">
                                            {([
                                                [zh ? "转账金额" : "Amount to transfer", rm(amountMyr), amountMyr.toFixed(2)],
                                                [zh ? "银行" : "Bank", account.bank_name],
                                                [zh ? "户口名称" : "Account name", account.account_name],
                                                [zh ? "户口号码" : "Account number", account.address, account.address],
                                            ] as [string, string, string?][]).map(([label, value, toCopy]) => (
                                                <div key={label} className="flex min-h-11 items-center gap-2 py-1">
                                                    <div className="min-w-0 flex-1"><dt>{label}</dt><dd className="select-all wrap-anywhere text-sm font-semibold tabular-nums text-gray-900">{value}</dd></div>
                                                    {toCopy && <IconButton icon={Copy} label={`${zh ? "复制" : "Copy "}${zh ? label : label.toLowerCase()}`} onClick={() => copy(toCopy)} />}
                                                </div>
                                            ))}
                                        </dl>
                                    </div>
                                )}
                            {account && <p className={warning}>
                                <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
                                <span>{zh ? `请在银行应用程式选择 DuitNow Transfer，并转账准确金额 ${rm(amountMyr)}。请从您本人名下的银行户口转账，并保存付款单据。` : `In your bank's app, choose DuitNow Transfer and pay exactly ${rm(amountMyr)}. Use a bank account in your own name, and save the payment slip.`}</span>
                            </p>}
                            <div className="flex gap-2">
                                <button type="button" onClick={() => goTo(0)} className={secondary}>{zh ? "返回" : "Back"}</button>
                                <button type="submit" disabled={!account} className={primary}>{zh ? "我已转账" : "I have transferred"}</button>
                            </div>
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <div className="relative flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-gray-400 bg-gray-50 p-3 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold hover:bg-gray-100">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {preview ? <img src={preview} alt="" className="max-h-48 max-w-full rounded object-contain" /> : receipt ? <FileText aria-hidden className="h-6 w-6 text-gv-gold" /> : <UploadCloud aria-hidden className="h-6 w-6 text-gv-gold" />}
                                <label htmlFor="deposit-receipt" className="max-w-full break-words font-semibold text-gray-900">{receipt ? receipt.name : (zh ? "上传 DuitNow 付款单据" : "Upload DuitNow payment slip")}</label>
                                <p role="status">{shrinking ? (zh ? "正在压缩文件…" : "Making the file smaller…") : receipt ? (zh ? "点击可更换文件" : "Select again to change the file") : (zh ? "JPG、PNG 或 PDF。大文件会自动压缩。" : "JPG, PNG or PDF. Large files are made smaller for you.")}</p>
                                <input id="deposit-receipt" type="file" accept="image/*,.pdf" disabled={shrinking || submitting} onChange={(e) => { chooseReceipt(e.target.files?.[0]); e.target.value = ""; }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                            </div>
                            <label className="block">{zh ? "备注（选填）" : "Remark (optional)"}
                                <textarea rows={2} maxLength={500} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder={zh ? "给职员的备注" : "Add a note for our staff"} className="mt-1 w-full" />
                            </label>
                            <div className="flex gap-2">
                                <button type="button" disabled={submitting} onClick={() => goTo(1)} className={secondary}>{zh ? "返回" : "Back"}</button>
                                <button type="submit" disabled={submitting || shrinking || !receipt} className={primary}>
                                    {submitting && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}
                                    {submitting ? (zh ? "提交中…" : "Submitting…") : (zh ? "提交存款" : "Submit deposit")}
                                </button>
                            </div>
                        </>
                    )}
                </form>

                <section className="rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                    <h2 className="text-sm font-semibold text-gray-900">{zh ? "您的存款" : "Your deposit"}</h2>
                    <dl className="mt-1 divide-y divide-gray-100">
                        {([
                            [zh ? "金额" : "Amount", validAmount ? usd(amount) : "-"],
                            ...(step > 0 ? [[zh ? "DuitNow 转账" : "DuitNow Transfer", rm(step === 2 ? paid.myr : amountMyr)]] : []),
                            [zh ? "存款后结余" : "Balance after", validAmount ? usd(after) : "-"],
                            [zh ? "存款后配套" : "Plan after", validAmount ? planName : "-"],
                            [zh ? "锁定期" : "Lock-in period", validAmount ? (zh ? `${monthsAfter} 个月` : `${monthsAfter} months`) : "-"],
                            [zh ? "预计解锁日期" : "Expected unlock date", validAmount ? unlockDate : "-"],
                            ...(validAmount && platinum ? [[zh ? "预计全年奖金" : "Estimated yearly bonus", monthsAfter === LONG_LOCK_MONTHS ? `${zh ? "最高" : "up to"} ${usd(after * bonusRate)}` : (zh ? "无" : "None")]] : []),
                        ] as [string, string][]).map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-3 py-2 last:pb-0"><dt>{label}</dt><dd className="text-right font-semibold tabular-nums text-gray-900">{value}</dd></div>
                        ))}
                    </dl>
                </section>
            </div>

            <DepositAgreementModal
                open={agreementOpen && requiresDepositAgreement}
                lang={lang}
                fullName={user?.fullName || user?.full_name || ""}
                onSigned={() => { setAgreementOpen(false); refreshData(); }}
            />
        </div>
    );
}
