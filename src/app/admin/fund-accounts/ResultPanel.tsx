"use client";

import React, { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import IconButton from "@/components/IconButton";
import { formatDate } from "@/lib/dateUtils";
import { localToday, money, percent, signed } from "@/lib/fundCalendar";
import { useAdmin } from "@/providers/AdminProvider";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Result = any;
export const gainText = (n: number) => n < 0 ? "text-red-700" : "text-emerald-800";

export function ResultForm({ fundId, currency, result, date, type, lang, onSaved, onCancel }: {
    fundId: string; currency: string; result?: Result; date: string; type: "daily" | "monthly"; lang: "en" | "zh";
    onSaved: (date: string, type: string) => void; onCancel?: () => void;
}) {
    const zh = lang === "zh";
    const { handleAddPerformanceSnapshot, handleEditPerformanceSnapshot } = useAdmin();
    const [busy, setBusy] = useState(false);
    const [form, setForm] = useState({
        snapshot_date: result?.snapshot_date ?? date, snapshot_type: result?.snapshot_type ?? type,
        opening_capital: String(result?.opening_capital ?? ""), closing_capital: String(result?.closing_capital ?? ""), notes: result?.notes ?? "",
    });
    const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [field]: e.target.value });
    const open = Number(form.opening_capital), close = Number(form.closing_capital);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const saved = result ? await handleEditPerformanceSnapshot(result.id, fundId, form) : await handleAddPerformanceSnapshot(fundId, form);
        setBusy(false);
        if (saved) onSaved(form.snapshot_date, form.snapshot_type);
    };

    return (
        <form onSubmit={save} className="space-y-3 text-xs text-gray-600">
            <p className="font-semibold text-gray-900">{result ? (zh ? "编辑表现记录" : "Edit result") : (zh ? "新增表现记录" : "Add result")}</p>
            <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0">{zh ? "日期" : "Date"}<input required type="date" max={localToday()} value={form.snapshot_date} onChange={set("snapshot_date")} className="mt-1 w-full" /></label>
                <label className="min-w-0">{zh ? "类型" : "Type"}
                    <select value={form.snapshot_type} onChange={set("snapshot_type")} className="mt-1 w-full">
                        <option value="daily">{zh ? "每日" : "Daily"}</option>
                        <option value="monthly">{zh ? "每月" : "Monthly"}</option>
                    </select>
                </label>
                <label className="min-w-0">{zh ? "期初总值" : "Opening value"} ({currency})<input required type="number" inputMode="decimal" min="0.01" step="0.01" value={form.opening_capital} onChange={set("opening_capital")} className="mt-1 w-full" /></label>
                <label className="min-w-0">{zh ? "期末总值" : "Closing value"} ({currency})<input required type="number" inputMode="decimal" min="0.01" step="0.01" value={form.closing_capital} onChange={set("closing_capital")} className="mt-1 w-full" /></label>
            </div>
            {open > 0 && close > 0 && (
                <p className="flex justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2">{zh ? "盈亏" : "Gain or loss"}<span className={`font-semibold tabular-nums ${gainText(close - open)}`}>{signed(close - open, currency)} ({percent((close - open) / open * 100)})</span></p>
            )}
            <label className="block">{zh ? "备注（选填）" : "Notes (optional)"}<input type="text" value={form.notes} onChange={set("notes")} className="mt-1 w-full" /></label>
            <div className="flex gap-2">
                <button type="submit" disabled={busy} className="nav-press min-h-11 flex-1 rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{zh ? "保存" : "Save"}</button>
                {onCancel && <button type="button" onClick={onCancel} className="nav-press min-h-11 rounded-lg border border-gray-300 px-4 font-semibold text-gray-700 hover:bg-gray-50 lg:min-h-9">{zh ? "取消" : "Cancel"}</button>}
            </div>
        </form>
    );
}

/** One saved result: figures, notes and who entered or changed it. */
export function ResultCard({ result, currency, lang, onEdit }: { result: Result; currency: string; lang: "en" | "zh"; onEdit: () => void }) {
    const zh = lang === "zh";
    const { handleDeletePerformanceSnapshot } = useAdmin();
    const gain = Number(result.gain_loss_amount);
    const figure = (label: string, value: number, original: number | null) => (
        <div className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="text-right tabular-nums text-gray-900">
                {original != null && Number(original) !== Number(value) && <span className="block text-gray-600"><span className="sr-only">{zh ? "原数" : "Original"} </span><s>{money(Number(original), currency)}</s></span>}
                {money(Number(value), currency)}
            </dd>
        </div>
    );
    return (
        <article className="space-y-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
            <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold text-gray-900">{formatDate(`${result.snapshot_date}T00:00`)}, {result.snapshot_type === "daily" ? (zh ? "每日" : "daily") : (zh ? "每月" : "monthly")}</h3>
                <p className={`text-right font-semibold tabular-nums ${gainText(gain)}`}>{signed(gain, currency)}<span className="block">{percent(Number(result.gain_loss_percent))}</span></p>
            </div>
            <dl className="space-y-1">
                {figure(zh ? "期初总值" : "Opening value", result.opening_capital, result.original_opening_capital)}
                {figure(zh ? "期末总值" : "Closing value", result.closing_capital, result.original_closing_capital)}
            </dl>
            {result.notes && <p className="break-words">{zh ? "备注：" : "Notes: "}{result.notes}</p>}
            <div className="flex items-end gap-2">
                <p className="min-w-0 flex-1 break-words">
                    {zh ? "录入人：" : "Entered by "}{result.entered_by_name || "-"}
                    {result.edited_at && <span className="block">{zh ? "修改人：" : "Edited by "}{result.edited_by}, {formatDate(result.edited_at)}</span>}
                </p>
                <IconButton icon={Pencil} label={zh ? "编辑记录" : "Edit result"} onClick={onEdit} />
                <IconButton icon={Trash2} label={zh ? "删除记录" : "Delete result"} onClick={() => handleDeletePerformanceSnapshot(result.id)} />
            </div>
        </article>
    );
}
