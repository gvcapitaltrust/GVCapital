"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import Dialog from "@/components/Dialog";

/** Reject button with its reason form. The form names the client and is the confirmation. */
export default function RejectButton({ lang, title, name, placeholder, onReject, children }: {
    lang: "en" | "zh"; title: string; name: string; placeholder: string;
    onReject: (reason: string) => Promise<void>; children?: React.ReactNode;
}) {
    const zh = lang === "zh";
    const [isOpen, setIsOpen] = useState(false);
    const [reason, setReason] = useState("");
    const [isBusy, setIsBusy] = useState(false);

    const reject = async () => {
        setIsBusy(true);
        try {
            await onReject(reason.trim());
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <>
            <button type="button" onClick={() => setIsOpen(true)} className="nav-press min-h-11 rounded-lg border border-red-300 bg-white text-xs font-semibold text-red-700 hover:bg-red-50 lg:min-h-9">{zh ? "拒绝" : "Reject"}</button>
            {isOpen && (
                <Dialog label={title} onClose={() => setIsOpen(false)}>
                    <div className="max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-2xl bg-white p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
                                <p className="break-words text-xs text-gray-600">{name}</p>
                            </div>
                            <button type="button" aria-label="Close / 关闭" onClick={() => setIsOpen(false)} className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100">
                                <X aria-hidden className="h-5 w-5" />
                            </button>
                        </div>
                        {children}
                        <label className="block text-xs text-gray-600">
                            {zh ? "拒绝原因" : "Reason for rejection"}
                            <textarea autoFocus rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={placeholder} className="mt-1 w-full" />
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                            <button type="button" onClick={() => setIsOpen(false)} className="nav-press min-h-11 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-900 hover:bg-gray-50 lg:min-h-9">{zh ? "取消" : "Cancel"}</button>
                            <button type="button" disabled={!reason.trim() || isBusy} onClick={reject} className="nav-press min-h-11 rounded-lg bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40 lg:min-h-9">
                                {isBusy ? (zh ? "处理中…" : "Processing…") : title}
                            </button>
                        </div>
                    </div>
                </Dialog>
            )}
        </>
    );
}
