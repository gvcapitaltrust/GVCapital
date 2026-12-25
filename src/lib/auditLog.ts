export type AuditGroup = "deposit" | "withdrawal" | "dividend" | "kyc" | "account";

export interface AuditEntry {
    id: string;
    /** When staff acted. */
    at: string;
    /** The staff time was never saved, so `at` is when the client submitted. */
    submittedTime: boolean;
    group: AuditGroup;
    action: string;
    /** null: nobody is recorded. "System": credited without staff. */
    staff: string | null;
    userId: string | null;
    email: string;
    client: string;
    reason: string;
    ref: string;
    /** USD. 0 when no money is involved. */
    amount: number;
    /** What the entry did to the client's money; "none" for a step or a refusal. */
    flow: "in" | "out" | "none";
    rejected: boolean;
    /** The current state of an accepted transaction: one entry for each transaction. */
    current: boolean;
}

interface Tx {
    id: string; user_id?: string | null; type: string; status: string; created_at: string; ref_id?: string | null;
    amount?: number | string | null; original_currency_amount?: number | string | null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    metadata?: any;
    profiles?: { email?: string | null; full_name?: string | null } | null;
}
interface KycLog {
    id: string; user_id?: string | null; user_email?: string | null; admin_username?: string | null;
    action_taken: string; rejection_reason?: string | null; created_at: string;
}

/** Every staff action, newest first. A withdrawal that was approved and paid gives two entries. */
export function auditEntries(txs: Tx[], kycLogs: KycLog[], names: Map<string, { full_name?: string | null }>, forexRate: number): AuditEntry[] {
    const entries: AuditEntry[] = kycLogs.map((l) => ({
        id: l.id, at: l.created_at, submittedTime: false, group: "kyc", action: l.action_taken, staff: l.admin_username || null,
        userId: l.user_id ?? null, email: l.user_email || "", client: names.get(l.user_id ?? "")?.full_name || "",
        reason: l.rejection_reason || "", ref: "", amount: 0, flow: "none", rejected: /Rejected/.test(l.action_taken), current: false,
    }));

    for (const t of txs) {
        const m = t.metadata || {};
        const usd = Number(t.original_currency_amount || Number(t.amount) / forexRate) || 0;
        const automated = /^Automated/.test(m.description || "");
        const add = (step: string, at: string | null | undefined, rest: Pick<AuditEntry, "group" | "action"> & Partial<AuditEntry>) => entries.push({
            id: step ? `${t.id}:${step}` : t.id, at: at || t.created_at, submittedTime: false,
            staff: m.processed_by_name || (automated ? "System" : null), userId: t.user_id ?? null,
            email: t.profiles?.email || "", client: t.profiles?.full_name || "",
            // An audit row's description only repeats the action with internal ids.
            reason: m.reason || (t.type === "Audit" ? "" : m.description) || "",
            ref: t.ref_id || t.id, amount: Math.abs(usd), flow: "none", rejected: false, current: false, ...rest,
        });

        const isPenalty = t.type === "Penalty" || !!m.is_penalty || !!m.parent_withdrawal_id;
        const requested = !m.is_adjustment && !isPenalty && (t.type === "Deposit" || t.type === "Withdrawal");
        if (requested && t.type === "Withdrawal") {
            const paid = t.status === "Completed" || t.status === "Approved";
            const rejected = t.status === "Rejected";
            // Before this version a rejection saved its time as approved_at.
            const approvedAt = rejected && !m.rejected_at ? null : m.approved_at;
            // A rejection replaces the approver's name, unless it was kept apart.
            if (approvedAt || t.status === "Pending Release" || paid) add("approved", approvedAt, {
                group: "withdrawal", action: "Withdrawal Accepted", submittedTime: !approvedAt, reason: "",
                staff: m.approved_by_name || (rejected ? null : m.processed_by_name) || null, current: t.status === "Pending Release",
            });
            const paidAt = m.released_at || m.completed_at;
            if (paid) add("paid", paidAt, {
                group: "withdrawal", action: "Withdrawal Released", submittedTime: !paidAt, reason: "",
                staff: m.released_by_name || null, flow: "out", current: true,
            });
            const rejectedAt = m.rejected_at || m.approved_at;
            if (rejected) add("rejected", rejectedAt, { group: "withdrawal", action: "Withdrawal Rejected", submittedTime: !rejectedAt, rejected: true });
        } else if (t.status === "Rejected") {
            const at = m.rejected_at || m.approved_at;
            if (requested) add("", at, { group: "deposit", action: "Deposit Rejected", submittedTime: !at, rejected: true });
        } else if (["Approved", "Pending Release", "Completed"].includes(t.status)) {
            const flow = usd < 0 || isPenalty || t.type === "Withdrawal" ? "out" : "in";
            if (t.type === "Audit") add("", null, { group: "account", action: m.action || "", amount: 0, current: true });
            else if (isPenalty) add("", m.released_at, { group: "withdrawal", action: "Withdrawal Penalty", flow, current: true });
            else if (requested) add("", m.approved_at, {
                group: "deposit", action: "Deposit Approved", flow, current: true,
                submittedTime: !m.approved_at && !automated,
            });
            else if (m.is_adjustment && (usd < 0 || t.type === "Deposit" || t.type === "Withdrawal")) add("", null, { group: "account", action: `Adjustment (${m.adjustment_category ?? t.type})`, flow, current: true });
            else if (t.type === "Dividend" || t.type === "Bonus") add("", null, { group: "dividend", action: t.type === "Dividend" ? "Dividend Received" : "Bonus Awarded", flow, current: true });
            else add("", null, { group: "account", action: "Adjustment", flow, current: true });
        }
    }
    return entries.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}
