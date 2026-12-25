"use client";

import React, { useState } from "react";
import { CircleCheck, LoaderCircle, TriangleAlert, UploadCloud, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import { BANKS, OTHER_BANK, bankChoice } from "@/lib/banks";
import type { DuitNowAccount } from "@/lib/duitnow";
import { bankAccountNumber } from "@/lib/payoutMethods";
import { shrinkFile } from "@/lib/shrinkFile";
import { supabase } from "@/lib/supabaseClient";

type Upload = { kind: "none" } | { kind: "uploading" } | { kind: "ok"; path: string; name: string } | { kind: "error"; message: string };

const QR_ERRORS: Record<string, [en: string, zh: string]> = {
    "not-duitnow": ["This is not a DuitNow QR code.", "这不是 DuitNow 二维码。"],
    "single-use": ["This QR code works for one payment only. Please use a fixed DuitNow QR code from your bank.", "此二维码只可付款一次。请使用银行提供的固定 DuitNow 二维码。"],
    unreadable: ["No QR code found. Please upload a clear PNG or JPEG image.", "找不到二维码。请上传清晰的 PNG 或 JPEG 图片。"],
};

const Note = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => {
    const Icon = ok ? CircleCheck : TriangleAlert;
    return <p className={`mt-1 flex items-start gap-1.5 font-semibold ${ok ? "text-emerald-800" : "text-red-700"}`}><Icon aria-hidden className="h-4 w-4 shrink-0" /><span className="min-w-0 wrap-anywhere">{children}</span></p>;
};

/** Calls the staff API. Throws its message, or an empty one when it gave none. */
export async function postDuitNow(path: "upload-qr" | "update" | "use", body: object) {
    const { data: { session } } = await supabase.auth.getSession();
    const isForm = body instanceof FormData;
    const res = await fetch(`/api/admin/duitnow/${path}`, {
        method: "POST",
        headers: { ...(!isForm && { "Content-Type": "application/json" }), Authorization: `Bearer ${session?.access_token ?? ""}` },
        body: isForm ? body : JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error || "");
    return json;
}

/** Changes a saved bank account, or adds one when `current` is null. */
export default function EditAccount({ current, lang, onClose, onSaved }: { current: DuitNowAccount | null; lang: "en" | "zh"; onClose: () => void; onSaved: (active: boolean) => void }) {
    const zh = lang === "zh";
    const saved = bankChoice(current?.bank_name ?? "");
    const [bank, setBank] = useState(saved.bank);
    const [otherBank, setOtherBank] = useState(saved.typed);
    const [name, setName] = useState(current?.account_name ?? "");
    const [number, setNumber] = useState(current?.address ?? "");
    const [upload, setUpload] = useState<Upload>({ kind: "none" });
    const [confirmCode, setConfirmCode] = useState("");
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const accountNumber = bankAccountNumber(number);
    const bankName = bank === OTHER_BANK ? otherBank.trim() : bank;
    const ready = bankName && name.trim() && accountNumber && confirmCode === accountNumber.slice(-6) && upload.kind !== "uploading" && upload.kind !== "error" && !saving;
    const failed = zh ? "请求失败，请重试。" : "The request failed. Please try again.";

    const chooseFile = async (file?: File) => {
        if (!file) return;
        setUpload({ kind: "uploading" });
        try {
            const form = new FormData();
            form.append("file", await shrinkFile(file));
            const { path, name: owner } = await postDuitNow("upload-qr", form);
            setUpload({ kind: "ok", path, name: owner });
        } catch (e) {
            const known = QR_ERRORS[e instanceof Error ? e.message : ""];
            setUpload({ kind: "error", message: known ? known[zh ? 1 : 0] : failed });
        }
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!ready) return;
        setSaving(true);
        setError("");
        try {
            const { active } = await postDuitNow("update", { id: current?.id, bankName, accountName: name.trim(), accountNumber, qrPath: upload.kind === "ok" ? upload.path : null, confirmCode, changeReason: reason.trim() });
            onSaved(active);
        } catch (e) {
            setError((e instanceof Error && e.message) || failed);
            setSaving(false);
        }
    };

    const title = current ? (zh ? "更改收款户口" : "Change account") : (zh ? "添加收款户口" : "Add account");
    return (
        <Dialog label={title} onClose={() => { if (!saving) onClose(); }}>
            <form onSubmit={save} className="max-h-full w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-4 text-xs text-gray-600">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
                    <IconButton icon={X} label={zh ? "关闭" : "Close"} disabled={saving} onClick={onClose} />
                </div>
                <label className="block">{zh ? "银行" : "Bank"}
                    <select value={bank} onChange={(e) => setBank(e.target.value)} className="mt-1 w-full">
                        <option value="">{zh ? "选择银行" : "Select a bank"}</option>
                        {BANKS.map(([en, chinese]) => <option key={en} value={en}>{zh && chinese ? `${en} (${chinese})` : en}</option>)}
                        <option value={OTHER_BANK}>{zh ? "其他" : "Other"}</option>
                    </select>
                </label>
                {bank === OTHER_BANK && <label className="block">{zh ? "银行名称" : "Name of the bank"}<input type="text" maxLength={100} value={otherBank} onChange={(e) => setOtherBank(e.target.value)} className="mt-1 w-full" /></label>}
                <label className="block">{zh ? "户口名称（须与银行记录相同）" : "Account name (same as the bank record)"}<input type="text" maxLength={150} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full" /></label>
                <div>
                    <label htmlFor="duitnow-number">{zh ? "户口号码" : "Account number"}</label>
                    <input id="duitnow-number" type="text" inputMode="numeric" autoComplete="off" value={number} onChange={(e) => { setNumber(e.target.value); setConfirmCode(""); }} className="mt-1 w-full tabular-nums" />
                    {number && !accountNumber && <Note ok={false}>{zh ? "请输入 7 至 20 位数字的户口号码。" : "Enter an account number of 7 to 20 digits."}</Note>}
                </div>
                <div>
                    <label htmlFor="duitnow-confirm">{zh ? "再次输入户口号码的最后 6 位" : "Type the last 6 digits of the account number again"}</label>
                    <input id="duitnow-confirm" type="text" inputMode="numeric" autoComplete="off" maxLength={6} value={confirmCode} onChange={(e) => setConfirmCode(e.target.value)} className="mt-1 w-full tabular-nums" />
                    {accountNumber && confirmCode.length === 6 && confirmCode !== accountNumber.slice(-6) && <Note ok={false}>{zh ? "与户口号码不符" : "This does not match the account number"}</Note>}
                </div>
                <div>
                    <div className="mb-1 flex items-center gap-1.5">
                        <label htmlFor="duitnow-qr">{zh ? "DuitNow 二维码（选填）" : "DuitNow QR code (optional)"}</label>
                        {current?.qr_path && <InfoTip text={zh ? "若不上传，原有的二维码会被移除，以免客户转入旧户口。" : "Without a new upload, the old QR code is removed, so that no client pays into an old account."} />}
                    </div>
                    <div className="relative flex min-h-12 items-center justify-center gap-2 rounded-lg border border-dashed border-gray-400 bg-gray-50 px-3 text-gray-700 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold hover:bg-gray-100">
                        {upload.kind === "uploading" ? <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" /> : <UploadCloud aria-hidden className="h-4 w-4 shrink-0" />}
                        <span>{upload.kind === "uploading" ? (zh ? "正在核对二维码…" : "Checking the QR code…") : (zh ? "选择图片" : "Choose image")}</span>
                        <input id="duitnow-qr" type="file" accept="image/png,image/jpeg" disabled={upload.kind === "uploading"} onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ""; }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                    </div>
                    <div role="status">
                        {upload.kind === "error" && <Note ok={false}>{upload.message}</Note>}
                        {upload.kind === "ok" && <Note ok>{zh ? `二维码内的户口名称：${upload.name}。请核对是否为同一户口。` : `Account name in the QR code: ${upload.name}. Check that it is the same account.`}</Note>}
                    </div>
                </div>
                {current && <label className="block">{zh ? "更改原因（选填）" : "Reason for the change (optional)"}
                    <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full" />
                </label>}
                <div role="alert">{error && <Note ok={false}>{error}</Note>}</div>
                <button type="submit" disabled={!ready} className="nav-press min-h-11 w-full rounded-lg bg-gv-gold px-4 font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{saving ? (zh ? "保存中…" : "Saving…") : (zh ? "保存" : "Save")}</button>
            </form>
        </Dialog>
    );
}
