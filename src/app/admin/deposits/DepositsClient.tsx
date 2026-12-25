"use client";

import PageSkeleton from "@/components/PageSkeleton";
import TxReview from "@/components/TxReview";
import { useAdmin } from "@/providers/AdminProvider";
import { methodLabel } from "@/lib/txDisplay";
import { useSettings } from "@/providers/SettingsProvider";
import DepositDetails from "./DepositDetails";

export default function DepositsClient({ lang }: { lang: "en" | "zh" }) {
    const { deposits, loading, handleApproveDeposit, handleRejectDeposit } = useAdmin();
    const { forexRate } = useSettings();
    const t = {
        en: {
            title: "Deposits",
            tip: "Check the payment slip against the bank record before you approve.",
            none: "No deposits found.",
            detailsLabel: "Deposit Details",
        },
        zh: {
            title: "存款",
            tip: "批准前，请将付款单据与银行记录核对。",
            none: "没有存款记录。",
            detailsLabel: "存款详情",
        },
    }[lang];

    if (loading) return <PageSkeleton />;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const amount = (tx: any) => `$ ${Number(tx.original_currency_amount || Number(tx.amount || 0) / forexRate).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    return (
        <TxReview
            {...t}
            lang={lang}
            txs={deposits}
            statuses={["Pending", "Approved", "Rejected"]}
            amount={amount}
            note={(tx) => tx.metadata?.is_adjustment ? (lang === "zh" ? "由职员调整" : "By staff") : methodLabel(tx)}
        >
            {(tx, close, closeButton) => (
                <DepositDetails
                    tx={tx}
                    amount={amount(tx)}
                    lang={lang}
                    closeButton={closeButton}
                    onApprove={async () => { if (await handleApproveDeposit(tx)) close(); }}
                    onReject={async () => { if (await handleRejectDeposit(tx)) close(); }}
                />
            )}
        </TxReview>
    );
}
