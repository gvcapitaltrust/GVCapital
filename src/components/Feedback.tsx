"use client";

import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, XCircle, X } from "lucide-react";
import Dialog from "./Dialog";

type Tone = "success" | "error";
interface Toast { id: number; message: string; tone: Tone }
interface ConfirmOptions {
    title: string;
    body?: string;
    /** Facts to check before confirming, such as client, amount and result. */
    rows?: [string, string][];
    confirmLabel?: string;
    danger?: boolean;
}
interface ConfirmRequest extends ConfirmOptions { resolve: (ok: boolean) => void }

let pushToast: (message: string, tone: Tone) => void = () => {};
let openConfirm: (request: ConfirmRequest) => void = () => {};

/** Shows a short message on the page, in place of alert(). */
export const notify = (message: string, tone: Tone = "error") => pushToast(message, tone);

/** Asks before an action, in place of confirm(). */
export const confirmAction = (options: ConfirmOptions) =>
    new Promise<boolean>((resolve) => openConfirm({ ...options, resolve }));

/** Picks the text for the page language (?lang=zh). */
export const inLang = (en: string, zh: string) =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("lang") === "zh" ? zh : en;

let nextId = 0;

export function FeedbackHost() {
    const [toasts, setToasts] = useState<Toast[]>([]);
    const [request, setRequest] = useState<ConfirmRequest | null>(null);
    const toastBox = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const dismiss = (id: number) => setToasts((all) => all.filter((t) => t.id !== id));
        pushToast = (message, tone) => {
            const id = ++nextId;
            setToasts((all) => [...all.slice(-2), { id, message, tone }]);
            setTimeout(() => dismiss(id), tone === "error" ? 9000 : 5000);
        };
        openConfirm = (next) => setRequest((current) => { current?.resolve(false); return next; });
        return () => { pushToast = () => {}; openConfirm = () => {}; };
    }, []);

    // Re-opening the popover lifts messages above a dialog opened in the meantime.
    useEffect(() => {
        const box = toastBox.current;
        if (!box) return;
        if (box.matches(":popover-open")) box.hidePopover();
        if (toasts.length) box.showPopover();
    }, [toasts]);

    const answer = (ok: boolean) => {
        request?.resolve(ok);
        setRequest(null);
    };

    return (
        <>
            <div
                ref={toastBox}
                popover="manual"
                aria-live="polite"
                className="fixed inset-auto bottom-4 right-4 m-0 w-[min(24rem,calc(100vw-2rem))] space-y-2 border-0 bg-transparent p-0"
            >
                {toasts.map((t) => (
                    <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className="flex items-start gap-3 rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-900 shadow-lg">
                        {t.tone === "error"
                            ? <XCircle aria-hidden className="h-5 w-5 shrink-0 text-red-700" />
                            : <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-emerald-700" />}
                        <p className="flex-1 break-words">{t.message}</p>
                        <button type="button" aria-label={inLang("Dismiss", "关闭")} onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
                            <X className="h-4 w-4 text-gray-600" />
                        </button>
                    </div>
                ))}
            </div>

            {request && (
                <Dialog label={request.title} onClose={() => answer(false)}>
                    <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-lg">
                        <h2 className="text-sm font-bold">{request.title}</h2>
                        {request.body && <p className="text-sm text-gray-600">{request.body}</p>}
                        {request.rows && (
                            <dl className="divide-y divide-gray-100 rounded-2xl border border-gray-200 text-sm">
                                {request.rows.map(([label, value]) => (
                                    <div key={label} className="flex justify-between gap-4 px-4 py-3">
                                        <dt className="text-gray-600">{label}</dt>
                                        <dd className="text-right font-semibold tabular-nums">{value}</dd>
                                    </div>
                                ))}
                            </dl>
                        )}
                        <div className="flex justify-end gap-3">
                            <button type="button" autoFocus onClick={() => answer(false)} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-semibold">
                                {inLang("Cancel", "取消")}
                            </button>
                            <button type="button" onClick={() => answer(true)} className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${request.danger ? "bg-red-600 hover:bg-red-700" : "bg-slate-900 hover:bg-slate-800"}`}>
                                {request.confirmLabel ?? inLang("Confirm", "确认")}
                            </button>
                        </div>
                    </div>
                </Dialog>
            )}
        </>
    );
}
