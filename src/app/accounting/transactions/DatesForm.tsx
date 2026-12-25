"use client";

import React, { useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { confirmAction, notify } from "@/components/Feedback";
import { formatDateTime } from "@/lib/dateUtils";
import { isCapitalDeposit } from "@/lib/ledger";
import { supabase } from "@/lib/supabaseClient";
import { changesBetween, dateHistoryOf, datesOf, dateWarnings, TX_DATES, type TxDateField, type TxDates } from "@/lib/txDates";
import { useAccounting } from "@/providers/AccountingProvider";

/** "2026-05-01T00:30" on the staff member's own clock, the form the input expects. */
const toLocal = (value?: string | null) => {
    if (!value) return "";
    const d = new Date(value);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const show = (value?: string | null) => value ? formatDateTime(value) : "Not set";

/** Corrects one transaction's dates. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function DatesForm({ tx, onClose }: { tx: any; onClose: () => void }) {
    const { refreshData } = useAccounting();
    const saved = datesOf(tx);
    const [edited, setEdited] = useState<Partial<Record<TxDateField, string>>>({});
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);

    // The input has no seconds, so a date put back as it was keeps its exact saved time.
    const next: TxDates = { ...saved };
    for (const [field, value] of Object.entries(edited) as [TxDateField, string][]) {
        if (value !== toLocal(saved[field])) next[field] = value ? new Date(value).toISOString() : null;
    }
    const changes = changesBetween(saved, next);
    const warnings = changes.length > 0 ? dateWarnings(next) : [];
    const movesLock = isCapitalDeposit(tx) && changes.some((c) => c.field === "transfer_date" || (c.field === "created_at" && !tx.transfer_date));
    const movesBooks = changes.some((c) => c.field === "created_at"); // the books use only this date
    const history = dateHistoryOf(tx);
    const name = tx.profiles?.full_name || tx.profiles?.username || tx.profiles?.email || "Client";
    const ref = tx.ref_id || tx.id.slice(0, 8);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setFailed(false);
        if (!await confirmAction({
            title: "Change these dates?",
            body: `${movesBooks ? "This moves the entry in the ledger and the financial statements." : "The ledger and the financial statements stay the same."}${movesLock ? " The client's lock-in period may change." : ""} The change is recorded under your name.`,
            rows: [["Client", `${name}, ${ref}`], ...changes.map((c): [string, string] => [c.label, `${show(c.from)} to ${show(c.to)}`])],
            confirmLabel: "Change dates",
        })) return;
        setBusy(true);
        try {
            // Read again first, so a status change made meanwhile is kept.
            const { data: before, error: readError } = await supabase.from("transactions").select("created_at, transfer_date, metadata").eq("id", tx.id).single();
            if (readError) throw readError;
            const { data: auth } = await supabase.auth.getUser();
            const columns: Record<string, string | null> = {};
            const metadata = {
                ...before.metadata,
                date_history: [...(before.metadata?.date_history ?? []), { at: new Date().toISOString(), by: auth.user?.email, ...datesOf(before) }],
            };
            for (const { field, to } of changes) (field === "created_at" || field === "transfer_date" ? columns : metadata)[field] = to;
            const { data: rows, error } = await supabase.from("transactions").update({ ...columns, metadata }).eq("id", tx.id).select("id");
            if (error) throw error;
            if (!rows?.length) throw new Error("No transaction was changed.");
            await refreshData();
            notify(`${ref}: dates changed.`, "success");
            onClose();
        } catch (err) {
            console.error("Error saving transaction dates:", err);
            setBusy(false);
            setFailed(true);
        }
    };

    return (
        <Dialog label="Correct dates" onClose={onClose}>
            <form onSubmit={save} className="max-h-full w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-xs text-slate-600">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-slate-900 wrap-anywhere">{name}</h2>
                        <p className="wrap-anywhere">{tx.type}, {ref}</p>
                    </div>
                    <button type="button" aria-label="Close" onClick={onClose} className="nav-press -m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-slate-50 lg:h-9 lg:w-9"><X aria-hidden className="h-4 w-4" /></button>
                </div>
                <ol>
                    {TX_DATES.map(([field, label], i) => {
                        const changed = changes.some((c) => c.field === field);
                        return (
                            <li key={field} className="relative flex gap-3 pb-3 last:pb-0">
                                {i < TX_DATES.length - 1 && <span aria-hidden className="absolute bottom-0 left-[5px] top-4 w-0.5 bg-slate-200" />}
                                <span aria-hidden className={`relative mt-1 h-3 w-3 shrink-0 rounded-full border-2 ${changed ? "border-amber-600 bg-amber-600" : next[field] ? "border-indigo-600 bg-indigo-600" : "border-slate-300 bg-white"}`} />
                                <label className="min-w-0 flex-1">{label}{changed && <span className="text-amber-900"> (was {saved[field] ? show(saved[field]) : "not set"})</span>}
                                    {/* A saved date can be corrected but not removed. */}
                                    <input type="datetime-local" required={!!saved[field]} value={edited[field] ?? toLocal(saved[field])} onChange={(e) => setEdited({ ...edited, [field]: e.target.value })} className="mt-1 w-full" />
                                </label>
                            </li>
                        );
                    })}
                </ol>
                {(warnings.length > 0 || movesLock) && (
                    <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-amber-900">
                        <AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />
                        <ul className="space-y-1">
                            {warnings.map((w) => <li key={w}>{w}</li>)}
                            {movesLock && <li>The lock-in period is counted from this date, so the client&apos;s withdrawal date may change.</li>}
                        </ul>
                    </div>
                )}
                {failed && <p role="alert" className="text-red-700">Could not save. Please try again.</p>}
                <button type="submit" disabled={busy || changes.length === 0} className="nav-press min-h-11 w-full rounded-lg bg-indigo-700 font-semibold text-white hover:bg-indigo-800 disabled:opacity-40 lg:min-h-9">{busy ? "Saving…" : "Save dates"}</button>
                {history.length > 0 && (
                    <section>
                        <h3 className="font-semibold text-slate-900">Earlier changes</h3>
                        <ul className="mt-1 divide-y divide-slate-100">
                            {history.map((h) => (
                                <li key={h.at} className="py-2">
                                    <p className="wrap-anywhere">{formatDateTime(h.at)}, by {h.by || "staff not recorded"}</p>
                                    {h.changes.map((c) => <p key={c.field} className="text-slate-900">{c.label}: {show(c.from)} to {show(c.to)}</p>)}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </form>
        </Dialog>
    );
}
