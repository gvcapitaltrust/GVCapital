"use client";

import { useState, type ReactNode } from "react";
import { Banknote, CheckCircle2, Clock, ListFilter, XCircle } from "lucide-react";
import ReviewLayout from "@/components/ReviewLayout";
import { statusLabel } from "@/components/StatusBadge";
import { formatDate } from "@/lib/dateUtils";

const MARK = {
    Pending: [Clock, "bg-amber-100 text-amber-800"],
    "Pending Release": [Banknote, "bg-blue-100 text-blue-800"],
    Approved: [CheckCircle2, "bg-emerald-100 text-emerald-800"],
    Completed: [CheckCircle2, "bg-emerald-100 text-emerald-800"],
    Rejected: [XCircle, "bg-red-100 text-red-700"],
} as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any;

/** Staff review of deposits or withdrawals: status filter, and status, client, date and amount on each row. */
export default function TxReview({ txs, statuses, amount, note, lang, ...rest }: {
    lang: "en" | "zh"; title: string; tip: string; none: string; detailsLabel: string;
    txs: Tx[]; statuses: (keyof typeof MARK)[]; amount: (tx: Tx) => string; note: (tx: Tx) => string;
    children: (tx: Tx, close: () => void, closeButton?: ReactNode) => ReactNode;
}) {
    const [statusFilter, setStatusFilter] = useState("All");
    const filterLabel = lang === "zh" ? "按状态筛选" : "Filter by status";
    const allLabel = lang === "zh" ? "全部状态" : "All Status";

    return (
        <ReviewLayout
            {...rest}
            lang={lang}
            items={txs.filter((tx) => statusFilter === "All" || tx.status === statusFilter)}
            client={(tx) => tx.profiles}
            needsAction={(tx) => tx.status?.startsWith("Pending")}
            beside={
                // The native list lies unseen over the icon, so keyboard and phone pickers work.
                <div
                    title={`${filterLabel}: ${statusFilter === "All" ? allLabel : statusLabel(statusFilter, lang)}`}
                    className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold lg:h-[38px] lg:w-[38px] ${statusFilter === "All" ? "border-gray-400 text-gray-700" : "border-gv-gold bg-gv-gold/10 text-gv-gold"}`}
                >
                    <ListFilter aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                    <select aria-label={filterLabel} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0">
                        <option value="All">{allLabel}</option>
                        {statuses.map((status) => <option key={status} value={status}>{statusLabel(status, lang)}</option>)}
                    </select>
                </div>
            }
            row={(tx) => {
                const [Icon, colour] = MARK[tx.status as keyof typeof MARK] ?? MARK.Pending;
                return (
                    <>
                        <span title={statusLabel(tx.status, lang)} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${colour}`}>
                            <Icon aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                            <span className="sr-only">{statusLabel(tx.status, lang)}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-gray-900">{tx.profiles?.full_name || "-"}</span>
                            <span className="block truncate text-gray-600">{[formatDate(tx.created_at), note(tx)].filter(Boolean).join(", ")}</span>
                        </span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">{amount(tx)}</span>
                    </>
                );
            }}
        />
    );
}
