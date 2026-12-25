"use client";

import React, { useMemo, useState } from "react";
import { X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { confirmAction, notify } from "@/components/Feedback";
import InfoTip from "@/components/InfoTip";
import { usePaged } from "@/components/Pager";
import StatusBadge, { accountStatus } from "@/components/StatusBadge";
import { bookAmount, bookUsd, clientLedgerOf } from "@/lib/books";
import { formatDate } from "@/lib/dateUtils";
import { FUNDS } from "@/lib/investments";
import { useAccounting } from "@/providers/AccountingProvider";
import { entryIcon } from "../entryIcon";
import PeriodSelect from "../PeriodSelect";

const NONE = "Not allocated";
const signed = (n: number) => n === 0 ? bookUsd(0) : `${n < 0 ? "−" : "+"} $ ${bookAmount(n)}`;
const toneOf = (n: number) => n > 0 ? "text-emerald-800" : n < 0 ? "text-red-700" : "text-slate-900";

/** One client's totals, fund and entries. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function ClientBooks({ client, onClose }: { client: any; onClose: () => void }) {
    const { everyEntry, period, updateUserFund } = useAccounting();
    const [busy, setBusy] = useState(false);
    const ledger = useMemo(() => clientLedgerOf(everyEntry.filter((e) => e.userId === client.id), period), [everyEntry, client.id, period]);
    const { pageRows, pager } = usePaged(ledger.rows, "en");
    const name = client.full_name || client.username || client.email;
    const fund = client.dividend_fund || NONE;
    const { totalDividends, totalBonuses, totalWithdrawals } = client.accounting;
    const status = accountStatus(client);

    const changeFund = async (next: string) => {
        if (!await confirmAction({
            title: "Change this client's fund?",
            body: "The fund decides which profit payments this client shares in.",
            rows: [["Client", name], ["From", fund], ["To", next]],
            confirmLabel: "Change fund",
        })) return;
        setBusy(true);
        const saved = await updateUserFund(client.id, next === NONE ? null : next);
        setBusy(false);
        if (saved) notify(`${name}: fund changed to ${next}.`, "success");
        else notify("Could not change the fund. Please try again.");
    };

    return (
        <Dialog label={name} onClose={onClose}>
            <div className="max-h-full w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-xs text-slate-600">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-slate-900 wrap-anywhere">{name}</h2>
                        <p className="wrap-anywhere">{client.email}</p>
                        {(status === "Suspended" || status === "Archived") && <div className="mt-1"><StatusBadge status={status} /></div>}
                    </div>
                    <button type="button" aria-label="Close" onClick={onClose} className="nav-press -m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-slate-50 lg:h-9 lg:w-9"><X aria-hidden className="h-4 w-4" /></button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <label>Fund
                        <select value={fund} disabled={busy} onChange={(e) => changeFund(e.target.value)} className="mt-1 w-full">
                            {[NONE, ...Object.values(FUNDS).map((f) => f.name)].map((f) => <option key={f}>{f}</option>)}
                        </select>
                    </label>
                    <div>Period<div className="mt-1 [&>select]:w-full!"><PeriodSelect /></div></div>
                </div>
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {([["Principal today", bookUsd(client.balance_usd || 0), "text-slate-900"], ["Dividends", signed(totalDividends), toneOf(totalDividends)], ["Bonuses", signed(totalBonuses), toneOf(totalBonuses)], ["Withdrawals paid", signed(-totalWithdrawals), toneOf(-totalWithdrawals)]]).map(([label, value, tone]) => (
                        <div key={label} className="rounded-xl bg-slate-50 px-3 py-2"><dt>{label}</dt><dd className={`font-semibold tabular-nums ${tone}`}>{value}</dd></div>
                    ))}
                </dl>
                <section>
                    <div className="flex flex-wrap items-center justify-between gap-x-3">
                        <h3 className="font-semibold text-slate-900">Entries ({ledger.rows.length.toLocaleString("en-US")})</h3>
                        <p className="flex items-center gap-1">Owed to client <span className={`font-semibold tabular-nums ${ledger.closing < -0.004 ? "text-red-700" : "text-slate-900"}`}>{bookUsd(ledger.closing)}</span><InfoTip text="Deposits, dividends and withdrawals not yet paid, from the entries in the books. Unverified deposits are not counted." /></p>
                    </div>
                    <ul className="mt-1 divide-y divide-slate-100">
                        {pageRows.map(({ entry: { entry }, change, balance }) => {
                            const [Icon, tone] = entryIcon(entry.type);
                            const moved = Math.abs(change) >= 0.005;
                            return (
                                <li key={entry.id} className="flex items-start gap-3 py-3">
                                    <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon className="h-4 w-4" strokeWidth={1.75} /></span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-semibold text-slate-900">{entry.type}</span>
                                        <span className="block wrap-anywhere">{formatDate(entry.date)}, {entry.refId}</span>
                                    </span>
                                    <span className="shrink-0 text-right tabular-nums">
                                        <span className={`block font-semibold ${moved ? toneOf(change) : "text-slate-900"}`}>{moved ? signed(change) : bookUsd(entry.principalAmount)}</span>
                                        <span className="block">{moved ? `Owed ${bookUsd(balance)}` : "Owed: no change"}</span>
                                    </span>
                                </li>
                            );
                        })}
                        {ledger.rows.length === 0 && <li className="py-4 text-center">No entries in this period.</li>}
                    </ul>
                    {pager}
                </section>
            </div>
        </Dialog>
    );
}
