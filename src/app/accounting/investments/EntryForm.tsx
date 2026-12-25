"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowDownRight, ArrowLeftRight, ArrowUpLeft, TrendingDown, TrendingUp, Users, X, type LucideIcon } from "lucide-react";
import Dialog from "@/components/Dialog";
import { confirmAction, notify } from "@/components/Feedback";
import InfoTip from "@/components/InfoTip";
import { bookUsd } from "@/lib/books";
import { bookingOf, FUNDS, fundShares, type FundEntryType, type FundType } from "@/lib/investments";
import { CHART_OF_ACCOUNTS, useAccounting } from "@/providers/AccountingProvider";

export const ENTRY_TYPES: Record<FundEntryType, [label: string, icon: LucideIcon]> = {
    allocation: ["Place funds", ArrowDownRight],
    return: ["Gain", TrendingUp],
    loss: ["Loss", TrendingDown],
    withdrawal: ["Withdraw to cash", ArrowUpLeft],
    reallocation: ["Transfer", ArrowLeftRight],
    distribution: ["Pay clients", Users],
};
const fundList = Object.keys(FUNDS) as FundType[];
const accountName = (code: string) => `${code} ${CHART_OF_ACCOUNTS.find((a) => a.code === code)?.name}`;

export default function EntryForm({ onClose }: { onClose: () => void }) {
    const { investmentSummary, users, recordFundTransaction, distributeFundProfits } = useAccounting();
    const [type, setType] = useState<FundEntryType>("allocation");
    const [fund, setFund] = useState<FundType>("forex");
    const [chosenTarget, setTarget] = useState<FundType>("stock");
    const [amountText, setAmount] = useState("");
    const [description, setDescription] = useState("");
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);

    const others = fundList.filter((f) => f !== fund);
    // A fund cannot be transferred to itself, so fall back to the first one in the list.
    const target = others.includes(chosenTarget) ? chosenTarget : others[0];
    const amount = Math.round((Number(amountText) || 0) * 100) / 100;
    const paying = type === "distribution";
    const balanceOf = (f: FundType) => investmentSummary.find((s) => s.fundType === f)?.currentBalance ?? 0;
    const after = balanceOf(fund) + (type === "allocation" || type === "return" ? amount : -amount);
    const shares = paying ? fundShares(fund, amount, users) : [];
    const paid = shares.filter((s) => s.share > 0);
    const clients = `${paid.length} ${paid.length === 1 ? "client" : "clients"}`;
    const largest = Math.max(0.01, ...shares.map((s) => s.share));

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setFailed(false);
        if (paying && !await confirmAction({
            title: `Pay ${clients}?`,
            body: "The amount is added to each client's dividends straight away. It cannot be undone on this page.",
            rows: [["Fund", FUNDS[fund].name], ["Total to pay", bookUsd(amount)], ["Clients", String(paid.length)], ["Fund balance after", bookUsd(after)]],
            confirmLabel: `Pay ${bookUsd(amount)}`,
        })) return;
        setBusy(true);
        const saved = paying
            ? await distributeFundProfits(fund, amount)
            : await recordFundTransaction({
                fund_type: fund, transaction_type: type, amount_usd: amount, description: description.trim() || undefined,
                target_fund_type: type === "reallocation" ? target : undefined,
            });
        setBusy(false);
        if (saved) {
            notify(paying ? `${bookUsd(amount)} paid to ${clients}.` : `${ENTRY_TYPES[type][0]}: ${bookUsd(amount)} saved.`, "success");
            onClose();
        } else setFailed(!paying); // a failed payment already shows its own message
    };

    return (
        <Dialog label="New entry" onClose={onClose}>
            <form onSubmit={save} className="max-h-full w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-xs text-slate-600">
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">New entry</h2>
                    <button type="button" aria-label="Close" onClick={onClose} className="nav-press -m-2 flex h-11 w-11 items-center justify-center rounded-lg hover:bg-slate-50 lg:h-9 lg:w-9"><X aria-hidden className="h-4 w-4" /></button>
                </div>
                <div role="group" aria-label="Entry type" className="grid grid-cols-3 gap-2">
                    {(Object.entries(ENTRY_TYPES) as [FundEntryType, [string, LucideIcon]][]).map(([id, [label, Icon]]) => (
                        <button key={id} type="button" aria-pressed={type === id} onClick={() => setType(id)}
                            className={`nav-press flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center ${type === id ? "border-indigo-600 bg-indigo-50 font-semibold text-indigo-700" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}>
                            <Icon aria-hidden className="h-4 w-4" strokeWidth={1.75} />{label}
                        </button>
                    ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <label>{type === "reallocation" ? "From fund" : "Fund"}
                        <select value={fund} onChange={(e) => setFund(e.target.value as FundType)} className="mt-1 w-full">{fundList.map((f) => <option key={f} value={f}>{FUNDS[f].name}</option>)}</select>
                    </label>
                    {type === "reallocation" && (
                        <label>To fund
                            <select value={target} onChange={(e) => setTarget(e.target.value as FundType)} className="mt-1 w-full">{others.map((f) => <option key={f} value={f}>{FUNDS[f].name}</option>)}</select>
                        </label>
                    )}
                    <label>{paying ? "Total profit to pay (USD)" : "Amount (USD)"}
                        <input required type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" value={amountText} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full tabular-nums" />
                    </label>
                </div>
                {!paying && <label className="block">Description (optional)<input type="text" placeholder="e.g. March forex trading profit" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full" /></label>}

                {amount > 0 && (
                    <dl className="space-y-1 rounded-xl bg-slate-50 p-3">
                        {([[fund, after], ...(type === "reallocation" ? [[target, balanceOf(target) + amount]] : [])] as [FundType, number][]).map(([f, next]) => (
                            <div key={f} className="flex flex-wrap justify-between gap-x-3">
                                <dt>{FUNDS[f].name} balance</dt>
                                <dd className="ml-auto tabular-nums">{bookUsd(balanceOf(f))} to <span className={`font-semibold ${next < -0.004 ? "text-red-700" : "text-slate-900"}`}>{bookUsd(next)}</span></dd>
                            </div>
                        ))}
                    </dl>
                )}
                {amount > 0 && after < -0.004 && <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-amber-900"><AlertTriangle aria-hidden className="h-4 w-4 shrink-0" />This is more than the fund holds. Check the amount before you save.</p>}

                {paying && (
                    <section aria-label="Client shares">
                        <div className="flex items-center gap-1"><h3 className="font-semibold text-slate-900">Each client&apos;s share</h3><InfoTip text="Divided by each client's balance in this fund. Suspended clients are not paid." /></div>
                        {shares.length === 0 && <p className="mt-1">No active client with a balance is in this fund.</p>}
                        <ul className="mt-1 max-h-48 space-y-2 overflow-y-auto">
                            {shares.map(({ client, share }) => (
                                <li key={client.id}>
                                    <span className="flex justify-between gap-3"><span className="wrap-anywhere">{client.full_name || client.username || client.email}</span><span className="font-semibold tabular-nums text-slate-900">{bookUsd(share)}</span></span>
                                    <span aria-hidden className="mt-1 block h-1 rounded-full bg-slate-100"><span className="block h-1 rounded-full bg-indigo-500" style={{ width: `${(share / largest) * 100}%` }} /></span>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {amount > 0 && (
                    <section>
                        <h3 className="font-semibold text-slate-900">How it is recorded</h3>
                        {bookingOf(type, fund, target).map(([debit, credit]) => (
                            <dl key={debit} className="mt-1 grid grid-cols-[3rem_minmax(0,1fr)] gap-x-2 border-t border-slate-100 pt-1">
                                <dt>Debit</dt><dd className="text-slate-900">{accountName(debit)}</dd>
                                <dt>Credit</dt><dd className="text-slate-900">{accountName(credit)}</dd>
                            </dl>
                        ))}
                    </section>
                )}
                {failed && <p role="alert" className="text-red-700">Could not save. Please try again.</p>}
                <button type="submit" disabled={busy || (paying && shares.length === 0)} className="nav-press min-h-11 w-full rounded-lg bg-indigo-700 font-semibold text-white hover:bg-indigo-800 disabled:opacity-40 lg:min-h-9">
                    {busy ? "Saving…" : paying ? (amount > 0 && shares.length > 0 ? `Pay ${bookUsd(amount)} to ${clients}` : "Pay clients") : "Save entry"}
                </button>
            </form>
        </Dialog>
    );
}
