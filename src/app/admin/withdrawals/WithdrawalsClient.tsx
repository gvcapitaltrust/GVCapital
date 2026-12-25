"use client";

import PageSkeleton from "@/components/PageSkeleton";
import TxReview from "@/components/TxReview";
import { withdrawalBreakdown } from "@/lib/ledger";
import { useAdmin } from "@/providers/AdminProvider";
import { useSettings } from "@/providers/SettingsProvider";
import WithdrawalDetails, { payTo } from "./WithdrawalDetails";

export default function WithdrawalsClient({ lang }: { lang: "en" | "zh" }) {
    const { withdrawals, loading, handleApproveWithdrawal, handleCompleteWithdrawal, handleRejectWithdrawal } = useAdmin();
    const { forexRate } = useSettings();
    const t = {
        en: {
            title: "Withdrawals",
            tip: "Approve the request, make the payment, then mark it as paid. The list shows the amount the client receives.",
            none: "No withdrawals found.",
            detailsLabel: "Withdrawal Details",
        },
        zh: {
            title: "提款",
            tip: "先批准申请，完成付款后再标记为已付款。列表显示客户实收金额。",
            none: "没有提款记录。",
            detailsLabel: "提款详情",
        },
    }[lang];

    if (loading) return <PageSkeleton />;

    return (
        <TxReview
            {...t}
            lang={lang}
            txs={withdrawals}
            statuses={["Pending", "Pending Release", "Completed", "Approved", "Rejected"]}
            amount={(tx) => `$ ${withdrawalBreakdown(tx, forexRate).netUSD.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            note={(tx) => tx.metadata?.is_adjustment ? (lang === "zh" ? "由职员调整" : "By staff") : payTo(tx).name}
        >
            {(tx, close, closeButton) => (
                <WithdrawalDetails
                    tx={tx}
                    forexRate={forexRate}
                    lang={lang}
                    closeButton={closeButton}
                    onApprove={async () => { if (await handleApproveWithdrawal(tx)) close(); }}
                    onPaid={async () => { if (await handleCompleteWithdrawal(tx)) close(); }}
                    onReject={async (reason) => { if (await handleRejectWithdrawal(tx, reason)) close(); }}
                />
            )}
        </TxReview>
    );
}
