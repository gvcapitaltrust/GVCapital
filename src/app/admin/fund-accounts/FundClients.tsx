"use client";

import React, { useState } from "react";
import { UserMinus } from "lucide-react";
import { usd } from "@/app/admin/users/BalanceBar";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import { useAdmin } from "@/providers/AdminProvider";

/** The clients in a fund, with a form to add one. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function FundClients({ fundId, members, lang }: { fundId: string; members: any[]; lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const { users, handleAssignUserToFundAccount, handleRemoveUserFromFundAccount } = useAdmin();
    const [userId, setUserId] = useState("");
    const [amount, setAmount] = useState("");
    const [busy, setBusy] = useState(false);
    const inFund = new Set(members.map((m) => m.user_id));

    const add = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const added = await handleAssignUserToFundAccount(fundId, userId, Number(amount || 0));
        setBusy(false);
        if (added) { setUserId(""); setAmount(""); }
    };

    return (
        <div className="space-y-3 text-xs text-gray-600">
            <form onSubmit={add} className="grid gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-[1fr_9rem_auto] sm:items-end">
                <label className="min-w-0">{zh ? "客户" : "Client"}
                    <select required value={userId} onChange={(e) => setUserId(e.target.value)} className="mt-1 w-full">
                        <option value="">{zh ? "选择客户" : "Select client"}</option>
                        {users.filter((u) => !inFund.has(u.id)).map((u) => <option key={u.id} value={u.id}>{u.full_name || u.username}, {u.email} ({usd(Number(u.balance_usd || 0))})</option>)}
                    </select>
                </label>
                <label>{zh ? "金额 (USD)" : "Amount (USD)"}<input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full" /></label>
                <div className="flex items-center gap-2">
                    <button type="submit" disabled={busy} className="nav-press min-h-11 flex-1 rounded-lg bg-gv-gold px-4 font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{zh ? "加入" : "Add"}</button>
                    <InfoTip text={zh ? "加入或移除客户时，系统会发送电邮通知客户。" : "The client is notified by email when added or removed."} />
                </div>
            </form>
            {members.length === 0 ? <p className="py-6 text-center">{zh ? "此基金暂无客户。" : "No clients in this fund yet."}</p> : (
                <ul className="divide-y divide-gray-100">
                    {members.map((m) => (
                        <li key={m.id} className="flex items-center gap-3 py-2">
                            <span className="min-w-0 flex-1">
                                <span className="block break-words font-semibold text-gray-900">{m.profiles?.full_name || m.profiles?.username}</span>
                                <span className="block break-all">{m.profiles?.email}</span>
                            </span>
                            <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900">{usd(Number(m.allocated_amount_usd || 0))}</span>
                            <IconButton icon={UserMinus} label={zh ? "移除客户" : "Remove client"} onClick={() => handleRemoveUserFromFundAccount(m.id)} />
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
