"use client";

import type { ReactNode } from "react";
import { Copy, Landmark, ShieldCheck, Wallet } from "lucide-react";
import { notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import RejectButton from "@/components/RejectButton";
import StatusBadge from "@/components/StatusBadge";
import TierMedal from "@/components/TierMedal";
import TxTracker from "@/components/TxTracker";
import { formatDateTime } from "@/lib/dateUtils";
import { withdrawalBreakdown } from "@/lib/ledger";
import { getTierByAmount } from "@/lib/tierUtils";

const usd = (n: number) => `$ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Where the client asked to be paid. Older requests stored only a label such as "Bank (123)" or "USDT TRC20 (T...)". */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function payTo(tx: any): { name: string; holder?: string; account?: string | null } {
    const method = tx.metadata?.method_details;
    if (method) {
        const isBank = method.type === "BANK";
        return {
            name: isBank ? method.bank_name : "USDT TRC20",
            holder: method.bank_account_holder ?? method.account_holder,
            account: isBank ? method.account_number : method.usdt_address,
        };
    }
    const label = tx.metadata?.payout_method;
    return {
        name: label || tx.profiles?.bank_name || "N/A",
        holder: tx.profiles?.bank_account_holder,
        account: label ? null : tx.profiles?.account_number || tx.profiles?.kyc_data?.account_number,
    };
}

/** Payment split, account, progress and actions of one withdrawal. */
export default function WithdrawalDetails({ tx, forexRate, lang, onApprove, onPaid, onReject, closeButton }: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    tx: any; forexRate: number; lang: "en" | "zh"; closeButton?: ReactNode;
    onApprove: () => void; onPaid: () => void; onReject: (reason: string) => Promise<void>;
}) {
    const zh = lang === "zh";
    const { grossUSD, penaltyUSD, netUSD } = withdrawalBreakdown(tx, forexRate);
    const { name, holder, account } = payTo(tx);
    const isOneTime = tx.metadata?.payout_method?.startsWith("[ONE-TIME]");
    const BankIcon = /usdt/i.test(name) ? Wallet : Landmark;
    // A rejected withdrawal pays nothing, so it has no split.
    const rejected = tx.status === "Rejected";
    const split = rejected ? [] : [
        { label: zh ? "客户实收" : "Client receives", value: netUSD, color: "bg-emerald-700" },
        ...(tx.metadata?.penalty_applied
            ? [{ label: zh ? "提前提款罚金 (40%)" : "Early withdrawal penalty (40%)", value: penaltyUSD, color: "bg-red-600" }]
            : []),
    ];

    const copyAccount = () => navigator.clipboard.writeText(String(account)).then(
        () => notify(zh ? "户口号码或地址已复制。" : "Account number or address copied.", "success"),
        () => notify(zh ? "无法复制，请手动选取。" : "Could not copy. Please select it by hand."));

    return (
        <div className="space-y-4">
            <div className="flex items-start gap-3">
                <TierMedal tierId={tx.profiles?.tier?.toLowerCase() || getTierByAmount(tx.profiles?.balance_usd || 0).id} size="xs" />
                <div className="min-w-0 flex-1 text-xs text-gray-600">
                    <p className="text-sm font-semibold text-gray-900">{tx.profiles?.full_name || "-"}</p>
                    <p className="break-all">@{tx.profiles?.username}</p>
                    <p className="break-all">{zh ? "参考号码：" : "Ref: "}{tx.ref_id || tx.id}</p>
                    <p>{zh ? "申请日期：" : "Request date: "}{formatDateTime(tx.created_at)}</p>
                </div>
                <StatusBadge status={tx.status} lang={lang} />
                {closeButton}
            </div>

            <div>
                {!rejected && <div aria-hidden className="mb-3 flex h-3 gap-0.5 overflow-hidden rounded bg-gray-100">
                    {split.filter((s) => s.value > 0).map((s) => <span key={s.label} className={`min-w-1 ${s.color}`} style={{ flex: `${s.value} 1 0` }} />)}
                </div>}
                <dl className="space-y-1.5 text-xs">
                    {split.map((s) => (
                        <div key={s.label} className="flex items-center gap-2">
                            <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-sm ${s.color}`} />
                            <dt className="text-gray-600">{s.label}</dt>
                            <dd className="ml-auto whitespace-nowrap text-sm font-semibold tabular-nums text-gray-900">{usd(s.value)}</dd>
                        </div>
                    ))}
                    <div className="flex items-center gap-2 border-t border-gray-100 pt-1.5">
                        <dt className="text-gray-600">{rejected ? (zh ? "退回客户的金额" : "Amount returned to client") : (zh ? "提款金额" : "Withdrawal amount")}</dt>
                        <dd className="ml-auto whitespace-nowrap font-semibold tabular-nums text-gray-900">{usd(grossUSD)}</dd>
                    </div>
                </dl>
            </div>

            {tx.metadata?.is_adjustment ? <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">{zh ? "由职员调整结余，无需付款。" : "Balance change by staff. No payment is needed."}</p> : <section>
                <h2 className="mb-1.5 text-xs text-gray-600">{zh ? "收款户口" : "Pay to"}</h2>
                <div className="flex items-center gap-3 rounded-xl border border-gv-gold/20 bg-gv-gold/5 p-3">
                    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><BankIcon className="h-[18px] w-[18px]" strokeWidth={1.75} /></span>
                    <div className="min-w-0 flex-1 text-xs">
                        <p className="break-words font-semibold text-gray-900">
                            {name}
                            {isOneTime && <span className="ml-2 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">{zh ? "未存入个人资料" : "Not saved in profile"}</span>}
                        </p>
                        {holder && <p className="text-gray-600">{holder}</p>}
                        {account && <p className="select-all break-all font-mono text-sm font-semibold text-gray-900">{account}</p>}
                    </div>
                    {account && <IconButton icon={Copy} label={zh ? "复制户口号码或地址" : "Copy account number or address"} onClick={copyAccount} />}
                </div>
            </section>}

            <TxTracker tx={tx} lang={lang} />

            {["Pending", "Pending Release"].includes(tx.status) && (
                <div className="grid grid-cols-2 gap-3">
                    <RejectButton
                        lang={lang}
                        title={zh ? "拒绝提款" : "Reject Withdrawal"}
                        name={tx.profiles?.full_name || tx.profiles?.email}
                        placeholder={zh ? "例如：银行户口号码有误" : "e.g. The bank account number is wrong"}
                        onReject={onReject}
                    >
                        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs">
                            <div className="flex items-center justify-between gap-3">
                                <span className="text-gray-600">{zh ? "退回客户的金额" : "Amount returned to client"}</span>
                                <span className="text-sm font-semibold tabular-nums text-gray-900">{usd(grossUSD)}</span>
                            </div>
                            <p className="mt-1 text-gray-600">
                                {tx.metadata?.withdrawal_source === "Capital"
                                    ? (zh ? "金额将退回客户的本金" : "The amount goes back to the client's principal")
                                    : (zh ? "金额将退回客户的股息" : "The amount goes back to the client's dividends")}
                            </p>
                        </div>
                    </RejectButton>
                    {tx.status === "Pending" ? (
                        <button type="button" onClick={onApprove} className="nav-press min-h-11 rounded-lg bg-gv-gold text-xs font-semibold text-white hover:bg-gv-gold/90 lg:min-h-9">{zh ? "批准" : "Approve"}</button>
                    ) : (
                        <button type="button" onClick={onPaid} className="nav-press flex min-h-11 items-center justify-center gap-2 rounded-lg bg-gv-gold text-xs font-semibold text-white hover:bg-gv-gold/90 lg:min-h-9">
                            <ShieldCheck aria-hidden className="h-4 w-4" />
                            {zh ? "标记为已付款" : "Mark as Paid"}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
