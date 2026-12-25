import { Check, X } from "lucide-react";
import { formatDateTime } from "@/lib/dateUtils";
import type { LedgerTx } from "@/lib/ledger";

/** Where a deposit or withdrawal is now: submitted, reviewed, credited or released. */
export default function TxTracker({ tx, lang }: { tx: LedgerTx; lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const m = tx.metadata || {};
    const isWithdrawal = tx.type === "Withdrawal";
    const rejected = tx.status === "Rejected";
    const reviewed = tx.status !== "Pending";
    const finished = tx.status === "Completed" || tx.status === "Approved";

    const steps: { label: string; done: boolean; at?: string | null; bad?: boolean }[] = [
        { label: zh ? "已提交" : "Submitted", done: true, at: tx.created_at },
        rejected
            ? { label: zh ? "已拒绝" : "Rejected", done: true, at: m.rejected_at ?? m.approved_at, bad: true }
            : { label: zh ? "已批准" : "Approved", done: reviewed, at: m.approved_at },
    ];
    if (!rejected) {
        steps.push(isWithdrawal
            ? { label: zh ? "已付款" : "Paid", done: finished, at: m.released_at ?? m.completed_at }
            : { label: zh ? "已入账" : "Credited", done: finished, at: m.approved_at });
    }
    const current = steps.findIndex((s) => !s.done);

    return (
        <div className="space-y-3">
            <ol className="flex items-start">
                {steps.map((step, i) => (
                    <li key={step.label} aria-current={i === current ? "step" : undefined} className="relative flex-1 text-center">
                        {i > 0 && <span aria-hidden className={`absolute right-1/2 top-3 h-0.5 w-full ${step.done ? (step.bad ? "bg-red-600" : "bg-emerald-600") : "bg-gray-200"}`} />}
                        <span className={`relative z-10 mx-auto flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs ${
                            !step.done ? "border-gray-300 bg-white text-gray-600"
                                : step.bad ? "border-red-600 bg-red-600 text-white" : "border-emerald-600 bg-emerald-700 text-white"}`}>
                            {!step.done ? i + 1 : step.bad ? <X aria-hidden className="h-3.5 w-3.5" /> : <Check aria-hidden className="h-3.5 w-3.5" />}
                        </span>
                        <span className="mt-2 block text-xs font-semibold text-gray-900">{step.label}</span>
                        <span className="block text-xs text-gray-600">
                            {step.done ? (step.at ? formatDateTime(step.at) : "") : i === current ? (zh ? "处理中" : "In progress") : ""}
                        </span>
                    </li>
                ))}
            </ol>
            {rejected && m.reason && (
                <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">{zh ? "原因：" : "Reason: "}{m.reason}</p>
            )}
        </div>
    );
}
