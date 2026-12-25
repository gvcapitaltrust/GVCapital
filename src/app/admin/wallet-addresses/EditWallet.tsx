"use client";

import React, { useState } from "react";
import { CircleCheck, LoaderCircle, TriangleAlert, UploadCloud, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import InfoTip from "@/components/InfoTip";
import { supabase } from "@/lib/supabaseClient";
import { isAddressFor, NETWORK_LABELS, type WalletNetwork } from "@/lib/walletAddresses";
import { Address, NetworkBadge } from "./WalletCard";

type Upload = { kind: "idle" } | { kind: "uploading" } | { kind: "decoded"; path: string; decoded: string } | { kind: "error"; message: string };

const Note = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => {
    const Icon = ok ? CircleCheck : TriangleAlert;
    return <p className={`mt-1 flex items-start gap-1.5 font-semibold ${ok ? "text-emerald-800" : "text-red-700"}`}><Icon aria-hidden className="h-4 w-4 shrink-0" /><span className="min-w-0 break-words">{children}</span></p>;
};

/** Changes one network's address. Nothing is saved unless the QR code holds the typed address. */
export default function EditWallet({ network, current, lang, onClose, onSaved }: {
    network: WalletNetwork; current?: string; lang: "en" | "zh"; onClose: () => void; onSaved: () => void;
}) {
    const zh = lang === "zh";
    const [typed, setTyped] = useState("");
    const [fileName, setFileName] = useState("");
    const [upload, setUpload] = useState<Upload>({ kind: "idle" });
    const [confirmCode, setConfirmCode] = useState("");
    const [reason, setReason] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const address = typed.trim();
    const lastSix = address.slice(-6);
    const validAddress = isAddressFor(network, address);
    const qrMatches = upload.kind === "decoded" && upload.decoded.trim() === address;
    const ready = validAddress && qrMatches && confirmCode === lastSix && !saving;
    const starts = network === "tron" ? (zh ? "以 T 开头，共 34 位" : "starts with T and has 34 characters")
        : network === "sol" ? (zh ? "共 32 至 44 位，不以 0x 开头" : "has 32 to 44 characters and does not start with 0x")
        : (zh ? "以 0x 开头，共 42 位" : "starts with 0x and has 42 characters");
    const failed = zh ? "请求失败，请重试。" : "The request failed. Please try again.";

    const post = async (path: string, body: BodyInit, headers: HeadersInit = {}) => {
        const { data: { session } } = await supabase.auth.getSession();
        const res = await fetch(`/api/admin/wallet-addresses/${path}`, { method: "POST", headers: { ...headers, Authorization: `Bearer ${session?.access_token ?? ""}` }, body });
        const json = await res.json().catch(() => null);
        if (!res.ok) throw new Error(json?.error || failed);
        return json;
    };

    const chooseFile = async (file?: File) => {
        if (!file) return;
        setFileName(file.name);
        setUpload({ kind: "uploading" });
        const form = new FormData();
        form.append("network", network);
        form.append("file", file);
        try {
            const { path, decoded } = await post("upload-qr", form);
            setUpload({ kind: "decoded", path, decoded });
        } catch (e) {
            setUpload({ kind: "error", message: zh ? "无法读取二维码。请上传清晰的 PNG 或 JPEG 图片（最大 2 MB）。" : e instanceof Error ? e.message : failed });
        }
    };

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!ready || upload.kind !== "decoded") return;
        setSaving(true);
        setError("");
        try {
            await post("update", JSON.stringify({ network, address, qrPath: upload.path, confirmCode, changeReason: reason.trim() || null }), { "Content-Type": "application/json" });
            onSaved();
        } catch (e) {
            setError(e instanceof Error ? e.message : failed);
            setSaving(false);
        }
    };

    const title = `${zh ? "更改收款地址：" : "Change address: "}${NETWORK_LABELS[network][lang]}`;
    return (
        <Dialog label={title} onClose={onClose} className="p-0! sm:p-4!">
            <form onSubmit={save} className="h-full w-full space-y-3 overflow-y-auto bg-white p-4 text-xs text-gray-600 sm:h-auto sm:max-h-full sm:max-w-lg sm:rounded-2xl">
                <div className="flex items-start gap-2">
                    <NetworkBadge network={network} />
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
                        {current && <p>{zh ? "目前：" : "Current: "}<Address value={current} /></p>}
                    </div>
                    <button type="button" aria-label="Close / 关闭" onClick={onClose} className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100"><X aria-hidden className="h-5 w-5" /></button>
                </div>

                <div>
                    <label htmlFor="wallet-address">{zh ? "新地址" : "New address"}</label>
                    <input id="wallet-address" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={typed} onChange={(e) => { setTyped(e.target.value); setConfirmCode(""); }} className="mt-1 w-full font-mono" />
                    {address && <Note ok={validAddress}>{validAddress ? (zh ? "地址格式正确" : "The address format is correct") : (zh ? `格式不正确。此网络的地址${starts}。` : `This is not a valid address. For this network it ${starts}.`)}</Note>}
                </div>

                <div>
                    <div className="mb-1 flex items-center gap-1.5">
                        <label htmlFor="wallet-qr">{zh ? "新地址的二维码（PNG 或 JPEG）" : "QR code for the new address (PNG or JPEG)"}</label>
                        <InfoTip text={zh ? "每次更改都必须上传。系统会核对二维码与您输入的地址，两者必须一致。" : "Needed for every change. The QR code is checked against the address you typed. It must be the same."} />
                    </div>
                    <div className="relative flex min-h-12 items-center justify-center gap-2 rounded-lg border border-dashed border-gray-400 bg-gray-50 px-3 text-gray-700 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold hover:bg-gray-100">
                        <UploadCloud aria-hidden className="h-4 w-4 shrink-0" /><span className="min-w-0 truncate">{fileName || (zh ? "选择文件" : "Choose file")}</span>
                        <input id="wallet-qr" type="file" accept="image/png,image/jpeg" onChange={(e) => { chooseFile(e.target.files?.[0]); e.target.value = ""; }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                    </div>
                    {upload.kind === "uploading" && <p className="mt-1 flex items-center gap-1.5"><LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />{zh ? "正在核对二维码…" : "Checking the QR code…"}</p>}
                    {upload.kind === "error" && <Note ok={false}>{upload.message}</Note>}
                    {upload.kind === "decoded" && <Note ok={qrMatches}>{qrMatches ? (zh ? "二维码与地址一致" : "The QR code matches the address") : (zh ? "二维码与地址不一致。二维码内为：" : "The QR code does not match the address. It holds: ")}{!qrMatches && <span className="break-all font-mono">{upload.decoded}</span>}</Note>}
                </div>

                <div>
                    <label htmlFor="wallet-confirm">{zh ? "输入新地址的最后 6 位（区分大小写）" : "Type the last 6 characters of the new address (capital and small letters must match)"}</label>
                    <input id="wallet-confirm" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={6} placeholder={lastSix} value={confirmCode} onChange={(e) => setConfirmCode(e.target.value)} className="mt-1 w-full font-mono" />
                    {confirmCode.length === 6 && confirmCode !== lastSix && <Note ok={false}>{zh ? "与地址不符" : "This does not match the address"}</Note>}
                </div>

                <label className="block">{zh ? "更改原因（选填）" : "Reason for the change (optional)"}
                    <textarea rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full" />
                </label>

                <div role="alert">{error && <Note ok={false}>{error}</Note>}</div>
                <div className="flex gap-2">
                    <button type="submit" disabled={!ready} className="nav-press min-h-11 flex-1 rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{saving ? (zh ? "保存中…" : "Saving…") : (zh ? "保存" : "Save")}</button>
                    <button type="button" onClick={onClose} className="nav-press min-h-11 rounded-lg border border-gray-300 px-4 font-semibold text-gray-700 hover:bg-gray-50 lg:min-h-9">{zh ? "取消" : "Cancel"}</button>
                </div>
            </form>
        </Dialog>
    );
}
