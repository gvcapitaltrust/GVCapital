"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import Dialog from "@/components/Dialog";
import { notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import { BANKS, OTHER_BANK } from "@/lib/banks";
import { bankAccountNumber } from "@/lib/payoutMethods";
import { supabase } from "@/lib/supabaseClient";

export default function AddAccount({ userId, first, lang, onClose, onSaved }: {
    userId: string; first: boolean; lang: "en" | "zh"; onClose: () => void; onSaved: () => void;
}) {
    const zh = lang === "zh";
    const [bank, setBank] = useState("");
    const [otherBank, setOtherBank] = useState("");
    const [number, setNumber] = useState("");
    const [holder, setHolder] = useState("");
    const [main, setMain] = useState(first);
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);

    const errors: Record<string, string> = {
        bank: bank ? "" : (zh ? "请选择银行。" : "Select a bank."),
        other: bank !== OTHER_BANK || otherBank.trim() ? "" : (zh ? "请输入银行名称。" : "Enter the bank's name."),
        number: bankAccountNumber(number) ? "" : (zh ? "请输入 7 至 20 位数字的户口号码。" : "Enter an account number of 7 to 20 digits."),
        holder: holder.trim() ? "" : (zh ? "请输入户口持有人姓名。" : "Enter the account holder name."),
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setTried(true);
        if (busy || Object.values(errors).some(Boolean)) return;
        setBusy(true);
        const { error } = await supabase.from("withdrawal_methods").insert([{
            user_id: userId, type: "BANK", is_default: main,
            bank_name: bank === OTHER_BANK ? otherBank.trim() : bank, account_number: bankAccountNumber(number), bank_account_holder: holder.trim(),
        }]);
        setBusy(false);
        if (error) {
            console.error("[profile] add account:", error);
            return notify(zh ? "未能添加户口，请重试。" : "The account was not added. Please try again.");
        }
        notify(zh ? "提款户口已添加" : "Withdrawal account added", "success");
        onSaved();
    };

    const field = (id: string, label: string, input: React.ReactElement<React.InputHTMLAttributes<HTMLElement>>) => {
        const error = tried ? errors[id] : "";
        return (
            <div>
                <label htmlFor={`account-${id}`}>{label}</label>
                {React.cloneElement(input, { id: `account-${id}`, "aria-invalid": !!error, "aria-describedby": `account-${id}-error`, className: "mt-1 w-full" })}
                <p id={`account-${id}-error`} role="alert" className="mt-1 font-semibold text-red-700 empty:hidden">{error}</p>
            </div>
        );
    };

    return (
        <Dialog label={zh ? "添加提款户口" : "Add withdrawal account"} onClose={() => { if (!busy) onClose(); }}>
            <form noValidate onSubmit={save} className="max-h-full w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-xs text-gray-600">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-gray-900">{zh ? "添加提款户口" : "Add withdrawal account"}</h2>
                    <IconButton icon={X} label={zh ? "关闭" : "Close"} disabled={busy} onClick={onClose} />
                </div>
                {field("bank", zh ? "银行" : "Bank", (
                    <select value={bank} onChange={(e) => setBank(e.target.value)}>
                        <option value="">{zh ? "选择银行" : "Select a bank"}</option>
                        {BANKS.map(([name, chinese]) => <option key={name} value={name}>{zh && chinese ? `${name} (${chinese})` : name}</option>)}
                        <option value={OTHER_BANK}>{zh ? "其他" : "Other"}</option>
                    </select>
                ))}
                {bank === OTHER_BANK && field("other", zh ? "银行名称" : "Name of the bank", <input type="text" value={otherBank} onChange={(e) => setOtherBank(e.target.value)} />)}
                {field("number", zh ? "户口号码" : "Account number", <input type="text" inputMode="numeric" autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} />)}
                {field("holder", zh ? "户口持有人姓名（须与银行记录相同）" : "Account holder name (same as your bank records)", <input type="text" value={holder} onChange={(e) => setHolder(e.target.value)} />)}
                <label className="flex min-h-11 items-center gap-2 lg:min-h-9"><input type="checkbox" checked={main} disabled={first} onChange={(e) => setMain(e.target.checked)} className="h-4 w-4 accent-gv-gold" />{zh ? "设为主要提款户口" : "Use as my main withdrawal account"}</label>
                <button type="submit" disabled={busy} className="nav-press min-h-11 w-full rounded-lg bg-gv-gold px-4 font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{busy ? (zh ? "添加中…" : "Adding…") : (zh ? "添加户口" : "Add account")}</button>
            </form>
        </Dialog>
    );
}
