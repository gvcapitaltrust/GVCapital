"use client";

import React, { useState } from "react";
import { useAdmin } from "@/providers/AdminProvider";

/** Adds a fund, or edits the one given. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function FundForm({ fund, lang, onDone }: { fund?: any; lang: "en" | "zh"; onDone: () => void }) {
    const zh = lang === "zh";
    const { handleCreateFundAccount, handleUpdateFundAccount } = useAdmin();
    const [busy, setBusy] = useState(false);
    const [form, setForm] = useState({
        account_name: fund?.account_name ?? "", account_code: fund?.account_code ?? "", platform_name: fund?.platform_name ?? "",
        description: fund?.description ?? "", initial_capital: String(fund?.initial_capital ?? ""), current_capital: String(fund?.current_capital ?? ""),
        is_active: fund?.is_active ?? true, fund_start_date: fund?.fund_start_date ?? "",
    });
    const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm({ ...form, [field]: e.target.value });

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const saved = fund ? await handleUpdateFundAccount(fund.id, form) : await handleCreateFundAccount(form);
        setBusy(false);
        if (saved) onDone();
    };
    const value = fund ? "current_capital" : "initial_capital";

    return (
        <form onSubmit={save} className="space-y-3 text-xs text-gray-600">
            <div className="grid gap-3 sm:grid-cols-2">
                <label>{zh ? "基金名称" : "Fund name"}<input required type="text" value={form.account_name} onChange={set("account_name")} className="mt-1 w-full" /></label>
                <label>{zh ? "基金代码" : "Fund code"}<input required type="text" placeholder="FA-001" value={form.account_code} onChange={(e) => setForm({ ...form, account_code: e.target.value.toUpperCase() })} className="mt-1 w-full" /></label>
                <label>{zh ? "平台" : "Platform"}<input type="text" value={form.platform_name} onChange={set("platform_name")} className="mt-1 w-full" /></label>
                <label>{zh ? "基金成立日期" : "Fund start date"}<input type="date" value={form.fund_start_date} onChange={set("fund_start_date")} className="mt-1 w-full" /></label>
                <label>{fund ? (zh ? "目前总值" : "Current value") : (zh ? "起始总值" : "Starting value")} ({fund?.base_currency || "USD"})
                    <input required type="number" inputMode="decimal" min="0" step="0.01" value={form[value]} onChange={set(value)} className="mt-1 w-full" />
                </label>
            </div>
            <label className="block">{zh ? "说明" : "Description"}<textarea rows={2} value={form.description} onChange={set("description")} className="mt-1 w-full" /></label>
            {fund && (
                <label className="flex min-h-11 items-center gap-2 lg:min-h-0">
                    <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="h-4 w-4 accent-gv-gold" />
                    {zh ? "运作中" : "Active"}
                </label>
            )}
            <button type="submit" disabled={busy} className="nav-press min-h-11 w-full rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{zh ? "保存" : "Save"}</button>
        </form>
    );
}
