"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, CircleCheck, Copy, FileText, Gift, LoaderCircle, Lock, TriangleAlert, UploadCloud } from "lucide-react";
import { sendDepositEmailsAction } from "@/app/actions/email";
import DepositAgreementModal from "@/components/DepositAgreementModal";
import { inLang, notify } from "@/components/Feedback";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import TxTracker from "@/components/TxTracker";
import { useQrMatch } from "@/hooks/useQrMatch";
import { useWalletForNetwork } from "@/hooks/useWalletAddresses";
import { formatDate } from "@/lib/dateUtils";
import { addMonths, choseLongLock } from "@/lib/ledger";
import { supabase } from "@/lib/supabaseClient";
import { LONG_LOCK_MONTHS, TIERS, getTierByAmount, lockMonthsFor, planFor } from "@/lib/tierUtils";
import { NETWORK_LABELS, WALLET_NETWORKS, type WalletNetwork } from "@/lib/walletAddresses";
import { useSettings } from "@/providers/SettingsProvider";
import { useUser } from "@/providers/UserProvider";
import { usd } from "../usd";

const QUICK_AMOUNTS = [500, 1000, 3000, 5000];
const MAX_RECEIPT_MB = 10;

const chip = (on: boolean) => `nav-press min-h-11 rounded-full border px-3 text-xs font-semibold lg:min-h-9 ${on ? "border-gv-gold bg-gv-gold/10 text-gv-gold" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`;
const primary = "nav-press flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gv-gold px-4 text-xs font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40";
const secondary = "nav-press min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40";
const warning = "flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900";

export default function DepositClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const router = useRouter();
    const { userProfile: user, transactions, refreshData, requiresDepositAgreement } = useUser();
    const { depositRate } = useSettings();
    const [agreementOpen, setAgreementOpen] = useState(true); // shown only while an agreement is needed
    const [step, setStep] = useState(0);
    const [amountText, setAmountText] = useState("");
    const [longLock, setLongLock] = useState(false); // Platinum only
    const [network, setNetwork] = useState<WalletNetwork>("tron");
    const [sentTo, setSentTo] = useState(""); // the address on screen when the client sent the USDT
    const [receipt, setReceipt] = useState<File | null>(null);
    const [remark, setRemark] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState<{ ref: string; at: string } | null>(null);
    const heading = useRef<HTMLHeadingElement>(null);

    const { address, qrUrl, loading: addressLoading } = useWalletForNetwork(network);
    const qrMatch = useQrMatch(qrUrl, address);
    const preview = useMemo(() => receipt?.type.startsWith("image/") ? URL.createObjectURL(receipt) : null, [receipt]);
    useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

    const amount = Math.round(Number(amountText || 0) * 100) / 100;
    const validAmount = Number.isFinite(amount) && amount > 0;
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

    const copyAddress = () => navigator.clipboard.writeText(address).then(
        () => notify(inLang("Address copied.", "地址已复制。"), "success"),
        () => notify(inLang("Could not copy. Please select the address and copy it.", "无法复制，请手动选择地址复制。")));

    const chooseReceipt = (file?: File) => {
        if (!file) return;
        if (!file.type.startsWith("image/") && file.type !== "application/pdf") return notify(inLang("Please choose a JPG, PNG or PDF file.", "请选择 JPG、PNG 或 PDF 文件。"));
        if (file.size > MAX_RECEIPT_MB * 1024 * 1024) return notify(inLang("The receipt is larger than 10 MB.", "收据文件超过 10 MB。"));
        setReceipt(file);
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
                    payment_method: `usdt_${network}`,
                    payment_address: sentTo || null,
                    payment_network: network,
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

    const steps = zh ? ["金额", "转账", "收据"] : ["Amount", "Transfer", "Receipt"];
    const titles = zh ? ["您想存入多少？", `请转账 ${usd(amount)} 等值的 USDT`, "上传您的收据"] : ["How much would you like to deposit?", `Send ${usd(amount)} in USDT`, "Upload your receipt"];
    const networkName = NETWORK_LABELS[network][lang];
    const planName = planFor(user?.tier, after).name;

    return (
        <div className="mx-auto max-w-4xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button type="button" aria-label="Back / 返回" onClick={() => router.push(`/dashboard?lang=${lang}`)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9">
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{zh ? "存款" : "Deposit"}</h1>
                <InfoTip text={zh ? "请先转账，再上传收据。我们核对后入账，一般在 24 小时内完成。" : "Transfer the amount, then upload your receipt. We credit your account after checking it, usually within 24 hours."} />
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
                    onSubmit={(e) => { e.preventDefault(); if (step === 0) { if (validAmount) goTo(1); } else if (step === 1) { setSentTo(address); goTo(2); } else submit(); }}
                    className="space-y-3 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4"
                >
                    <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold text-gray-900 outline-none">{titles[step]}</h2>

                    {step === 0 && (
                        <>
                            <div>
                                <label htmlFor="deposit-amount">{zh ? "金额 (USD)" : "Amount (USD)"}</label>
                                <input id="deposit-amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={amountText} onChange={(e) => setAmountText(e.target.value)} className="mt-1 w-full tabular-nums" />
                                <p className="mt-1 min-h-4 tabular-nums">{validAmount && `${zh ? "约" : "About"} RM ${(amount * depositRate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {QUICK_AMOUNTS.map((n) => <button key={n} type="button" aria-pressed={amount === n} onClick={() => setAmountText(String(n))} className={chip(amount === n)}>$ {n.toLocaleString("en-US")}</button>)}
                            </div>
                            <div>
                                <p className="mb-1">{zh ? "付款方式" : "Payment method"}</p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="flex min-h-9 items-center gap-1.5 rounded-full border border-gv-gold bg-gv-gold/10 px-3 font-semibold text-gv-gold"><Check aria-hidden className="h-3.5 w-3.5" />USDT</span>
                                    <span className="flex min-h-9 items-center rounded-full border border-gray-200 bg-gray-50 px-3 text-gray-600">{zh ? "FPX 网上银行（暂未开放）" : "FPX Online Banking (not available yet)"}</span>
                                </div>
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
                            <div className="flex"><button type="submit" disabled={!validAmount} className={primary}>{zh ? "下一步" : "Next"}</button></div>
                        </>
                    )}

                    {step === 1 && (
                        <>
                            <div role="group" aria-label={zh ? "网络" : "Network"}>
                                <p className="mb-1">{zh ? "网络" : "Network"}</p>
                                <div className="flex flex-wrap gap-2">
                                    {WALLET_NETWORKS.map((n) => <button key={n} type="button" aria-pressed={n === network} onClick={() => setNetwork(n)} className={chip(n === network)}>{NETWORK_LABELS[n][lang]}</button>)}
                                </div>
                            </div>
                            <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                                <div className="flex h-40 w-40 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white p-2 text-center">
                                    {qrUrl && qrMatch === "match"
                                        // eslint-disable-next-line @next/next/no-img-element
                                        ? <img src={qrUrl} alt={zh ? `${networkName} 收款二维码` : `QR code for ${networkName}`} className="h-full w-full object-contain" />
                                        : <p>{qrUrl && qrMatch === "checking" ? (zh ? "载入中…" : "Loading…") : (zh ? "暂无二维码，请复制收款地址。" : "No QR code. Please copy the address.")}</p>}
                                </div>
                                <div className="w-full min-w-0 flex-1 space-y-2">
                                    <p>{zh ? "收款地址" : "Wallet address"}</p>
                                    <p className="select-all break-all font-mono text-sm text-gray-900">{address || "-"}</p>
                                    {!address && !addressLoading && <p role="alert" className="text-red-700">{zh ? "无法加载此网络的收款地址，请刷新页面或选择其他网络。" : "Could not load the address for this network. Refresh the page or choose another network."}</p>}
                                    <button type="button" disabled={!address} onClick={copyAddress} className={`${secondary} inline-flex items-center gap-2`}><Copy aria-hidden className="h-4 w-4" />{zh ? "复制地址" : "Copy address"}</button>
                                </div>
                            </div>
                            <p className={warning}>
                                <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
                                <span>{zh ? `只可使用 ${networkName} 网络发送 USDT。使用其他网络转账将无法追回。请从您本人名下的钱包转账。` : `Send only USDT, and only on ${networkName}. Transfers on another network cannot be recovered. Please send from a wallet in your own name.`}</span>
                            </p>
                            <div className="flex gap-2">
                                <button type="button" onClick={() => goTo(0)} className={secondary}>{zh ? "返回" : "Back"}</button>
                                <button type="submit" disabled={!address} className={primary}>{zh ? "我已转账" : "I have sent the USDT"}</button>
                            </div>
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <div className="relative flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-gray-400 bg-gray-50 p-3 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold hover:bg-gray-100">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                {preview ? <img src={preview} alt="" className="max-h-48 max-w-full rounded object-contain" /> : receipt ? <FileText aria-hidden className="h-6 w-6 text-gv-gold" /> : <UploadCloud aria-hidden className="h-6 w-6 text-gv-gold" />}
                                <label htmlFor="deposit-receipt" className="max-w-full break-words font-semibold text-gray-900">{receipt ? receipt.name : (zh ? "上传转账收据" : "Upload transfer receipt")}</label>
                                <p>{receipt ? (zh ? "点击可更换文件" : "Select again to change the file") : (zh ? "JPG、PNG 或 PDF，最大 10 MB" : "JPG, PNG or PDF, up to 10 MB")}</p>
                                <input id="deposit-receipt" type="file" accept="image/*,.pdf" onChange={(e) => { chooseReceipt(e.target.files?.[0]); e.target.value = ""; }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                            </div>
                            <label className="block">{zh ? "备注（选填）" : "Remark (optional)"}
                                <textarea rows={2} maxLength={500} value={remark} onChange={(e) => setRemark(e.target.value)} placeholder={zh ? "给职员的备注" : "Add a note for our staff"} className="mt-1 w-full" />
                            </label>
                            <div className="flex gap-2">
                                <button type="button" disabled={submitting} onClick={() => goTo(1)} className={secondary}>{zh ? "返回" : "Back"}</button>
                                <button type="submit" disabled={submitting || !receipt} className={primary}>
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
                            ...(step > 0 ? [[zh ? "网络" : "Network", networkName]] : []),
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
