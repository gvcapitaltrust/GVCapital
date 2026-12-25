"use client";

import React, { useEffect, useRef, useState } from "react";
import { ShieldCheck, AlertTriangle, CheckCircle2, FileText, X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import Dialog from "@/components/Dialog";
import {
    CURRENT_DEPOSIT_AGREEMENT_VERSION,
    DEPOSIT_AGREEMENT_TITLE,
    DEPOSIT_AGREEMENT_SUBTITLE,
    DepositAgreementBody,
} from "@/lib/depositAgreement";

interface DepositAgreementModalProps {
    open: boolean;
    lang: "en" | "zh";
    fullName: string;
    onSigned: () => void;
    onClose?: () => void;
}

export default function DepositAgreementModal({
    open,
    lang,
    fullName,
    onSigned,
    onClose,
}: DepositAgreementModalProps) {
    const [agreed, setAgreed] = useState(false);
    const [signedName, setSignedName] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const bodyRef = useRef<HTMLDivElement | null>(null);

    const t = {
        en: {
            agreeLabel: "I have read, understood, and unconditionally accept the terms above.",
            nameLabel: "Type your full legal name (must match the name on your account)",
            namePlaceholder: "e.g. John Tan Wei Ming",
            sign: "Sign and Continue",
            submitting: "Saving…",
            mandatoryNotice:
                "Your first deposit has been credited. Please sign this agreement before you make another deposit or withdrawal.",
            successTitle: "Agreement Signed",
            successDesc: "Thank you. You can now make deposits and withdrawals.",
            close: "Close",
            errorGeneric: "Your signature was not saved. Please try again.",
            errorNoSession: "You have been logged out. Please log in again.",
            viewOriginal: "View Agreement (PDF)",
            viewOriginalLoading: "Opening…",
            viewOriginalError: "The PDF is not available now. Please try again later.",
        },
        zh: {
            agreeLabel: "本人已阅读、理解并无条件接受上述全部条款。",
            nameLabel: "请输入您的法定全名（须与户口登记姓名一致）",
            namePlaceholder: "例如：陈伟明",
            sign: "签署并继续",
            submitting: "保存中…",
            mandatoryNotice: "您的首笔存款已入账。请先签署本协议，才能继续存款或提款。",
            successTitle: "签署成功",
            successDesc: "谢谢。您现在可以存款与提款。",
            close: "关闭",
            errorGeneric: "签名未能保存，请重试。",
            errorNoSession: "您已被登出，请重新登入。",
            viewOriginal: "查看协议 (PDF)",
            viewOriginalLoading: "正在打开…",
            viewOriginalError: "目前无法打开 PDF，请稍后再试。",
        },
    }[lang];

    const [viewingPdf, setViewingPdf] = useState(false);

    const handleViewOriginal = async () => {
        if (viewingPdf) return;
        setViewingPdf(true);
        setError(null);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) {
                setError(t.errorNoSession);
                return;
            }
            const res = await fetch("/api/agreements/pdf-url?type=master", {
                headers: { Authorization: `Bearer ${accessToken}` },
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json?.url) {
                setError(json?.error || t.viewOriginalError);
                return;
            }
            window.open(json.url, "_blank", "noopener,noreferrer");
        } catch (err: any) {
            setError(err?.message || t.viewOriginalError);
        } finally {
            setViewingPdf(false);
        }
    };

    useEffect(() => {
        if (!open) {
            setAgreed(false);
            setSignedName("");
            setError(null);
        }
    }, [open]);

    if (!open) return null;

    const normalizedSigned = signedName.trim().replace(/\s+/g, " ").toLowerCase();
    const normalizedExpected = (fullName || "").trim().replace(/\s+/g, " ").toLowerCase();
    const nameMatches = normalizedSigned.length > 0 && normalizedSigned === normalizedExpected;

    const canSubmit = agreed && nameMatches && !submitting;

    const handleSign = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        setError(null);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const accessToken = sessionData?.session?.access_token;
            if (!accessToken) {
                setError(t.errorNoSession);
                setSubmitting(false);
                return;
            }

            const res = await fetch("/api/agreements/sign-deposit", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({
                    signedName: signedName.trim(),
                    agreementVersion: CURRENT_DEPOSIT_AGREEMENT_VERSION,
                }),
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json?.success) {
                setError(json?.error || t.errorGeneric);
                setSubmitting(false);
                return;
            }
            onSigned();
        } catch (err: any) {
            setError(err?.message || t.errorGeneric);
            setSubmitting(false);
        }
    };

    return (
        <Dialog label={"Deposit agreement / 存款协议"} onClose={onClose ?? (() => {})}>
            <div className="bg-white border border-gray-200 rounded-2xl max-w-4xl w-full max-h-[95vh] overflow-hidden shadow-2xl relative flex flex-col">
                {onClose && (
                    <button
                        onClick={onClose}
                        className="absolute top-4 right-4 z-10 p-2 rounded-full border border-gray-200 bg-white hover:bg-gray-100 transition-all text-gray-600"
                        aria-label={t.close}
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}

                {/* Compact sticky header */}
                <div className="px-6 sm:px-10 pt-6 pb-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 pr-10">
                        <div className="h-9 w-9 rounded-xl bg-gv-gold/10 flex items-center justify-center shrink-0">
                            <ShieldCheck className="h-5 w-5 text-gv-gold" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm font-extrabold text-gray-900 uppercase tracking-tight truncate">
                                {DEPOSIT_AGREEMENT_TITLE[lang]}
                            </h2>
                            <p className="text-xs text-gray-600 font-medium truncate">
                                {DEPOSIT_AGREEMENT_SUBTITLE[lang]}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleViewOriginal}
                        disabled={viewingPdf}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 transition-all text-xs font-extrabold uppercase tracking-widest text-gray-700 disabled:opacity-50 shrink-0 self-start sm:self-auto"
                    >
                        <FileText className="h-3.5 w-3.5 text-gv-gold" />
                        {viewingPdf ? t.viewOriginalLoading : t.viewOriginal}
                    </button>
                </div>

                {/* Single scroll area: agreement body + sign block at the end */}
                <div
                    ref={bodyRef}
                    className="flex-1 overflow-y-auto"
                >
                    {/* Agreement content */}
                    <div className="px-6 sm:px-10 py-6 text-gray-700 leading-relaxed">
                        <div className="mb-5 flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl">
                            <AlertTriangle className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
                            <p className="text-xs text-amber-800 font-medium leading-relaxed">
                                {t.mandatoryNotice}
                            </p>
                        </div>
                        <DepositAgreementBody lang={lang} />
                    </div>

                    {/* Sign block — inline at the bottom of the scroll */}
                    <div className="border-t border-gray-200 bg-gray-50 px-6 sm:px-10 py-6 space-y-4">
                        <h3 className="text-sm font-extrabold uppercase tracking-wider text-gray-900">
                            {lang === "en" ? "Sign & Confirm" : "签署确认"}
                        </h3>

                        <label className="flex items-start gap-3 text-xs sm:text-sm font-medium text-gray-900 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={agreed}
                                onChange={(e) => setAgreed(e.target.checked)}
                                className="mt-0.5 h-4 w-4 accent-gv-gold"
                            />
                            <span>{t.agreeLabel}</span>
                        </label>

                        <div>
                            <label htmlFor="depositagreementmodal-field-1" className="block text-xs font-semibold text-gray-600 mb-1.5">
                                {t.nameLabel}
                            </label>
                            <input id="depositagreementmodal-field-1"
                                type="text"
                                value={signedName}
                                onChange={(e) => setSignedName(e.target.value)}
                                disabled={!agreed}
                                placeholder={t.namePlaceholder}
                                className={`w-full font-serif italic ${
                                    signedName.length > 0 && !nameMatches
                                        ? "border-red-300"
                                        : nameMatches
                                          ? "border-emerald-400"
                                          : ""
                                } disabled:opacity-50 disabled:cursor-not-allowed`}
                                autoComplete="off"
                                spellCheck={false}
                            />
                            {signedName.length > 0 && !nameMatches && (
                                <p className="mt-1 text-xs text-red-700 font-medium">
                                    {lang === "en"
                                        ? "This name does not match the name on your account."
                                        : "姓名与户口登记姓名不符。"}
                                </p>
                            )}
                        </div>

                        {error && (
                            <p className="text-xs text-red-700 font-medium">{error}</p>
                        )}

                        <button
                            onClick={handleSign}
                            disabled={!canSubmit}
                            className="w-full bg-slate-900 text-white font-extrabold py-4 rounded-2xl uppercase tracking-[0.2em] text-sm shadow-xl hover:-translate-y-0.5 active:scale-95 transition-all disabled:opacity-40 disabled:hover:translate-y-0 flex items-center justify-center gap-2"
                        >
                            {submitting ? (
                                <>
                                    <div className="h-4 w-4 border-2 border-gv-gold/30 border-t-gv-gold animate-spin rounded-full" />
                                    {t.submitting}
                                </>
                            ) : (
                                <>
                                    <CheckCircle2 className="h-4 w-4" />
                                    {t.sign}
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </Dialog>
    );
}
