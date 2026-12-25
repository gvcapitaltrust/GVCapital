import { Archive, Ban, CheckCircle2, CircleDashed, Clock, XCircle, type LucideIcon } from "lucide-react";

const good = "bg-emerald-50 text-emerald-800 border-emerald-200";
const waiting = "bg-amber-50 text-amber-800 border-amber-200";
const bad = "bg-red-50 text-red-700 border-red-200";
const neutral = "bg-gray-50 text-gray-600 border-gray-200";

const STATUSES: Record<string, [zh: string, className: string, icon: LucideIcon]> = {
    Pending: ["待处理", waiting, Clock],
    "Pending Release": ["待付款", "bg-blue-50 text-blue-800 border-blue-200", Clock],
    Approved: ["已批准", good, CheckCircle2],
    Completed: ["已完成", good, CheckCircle2],
    Verified: ["已验证", good, CheckCircle2],
    Active: ["正常", good, CheckCircle2],
    Rejected: ["已拒绝", bad, XCircle],
    Suspended: ["已暂停", bad, Ban],
    Archived: ["已归档", neutral, Archive],
    Draft: ["尚未提交", neutral, CircleDashed],
};

const EN: Record<string, string> = { "Pending Release": "Awaiting Payment", Draft: "Not submitted" };

/** A status in the reader's language. */
export const statusLabel = (status: string, lang: "en" | "zh") => (lang === "zh" ? STATUSES[status]?.[0] : EN[status]) ?? status;

/** Suspended and archived come before the KYC status. */
export const accountStatus = (user: { archived_at?: string | null; is_deactivated?: boolean | null; kyc_status?: string | null }) =>
    user.archived_at ? "Archived" : user.is_deactivated ? "Suspended" : user.kyc_status || "Draft";

export default function StatusBadge({ status, lang = "en" }: { status?: string | null; lang?: "en" | "zh" }) {
    const value = status || "Draft";
    const [, className, Icon] = STATUSES[value] ?? [value, neutral, CircleDashed];
    return (
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${className}`}>
            <Icon aria-hidden className="h-3.5 w-3.5" />
            {statusLabel(value, lang)}
        </span>
    );
}
