"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Camera, CircleCheck, FileText, LoaderCircle } from "lucide-react";
import { notify } from "@/components/Feedback";
import { KYC_FILE_TYPES } from "@/lib/kycForm";
import { shrinkFailed, shrinkFile } from "@/lib/shrinkFile";

/** "id/front_1766649600000_ic.jpg" was uploaded as "ic.jpg". */
const nameOf = (path: string) => path.split("/").pop()!.replace(/^[a-z]+_\d+_/, "");

/** Choose one document. `file` is what was just chosen, or the storage path of one sent before. */
export default function FileBox({ id, label, file, picture, error, lang, onChoose, onShrinking }: {
    id: string; label: string; file: File | string | null; picture: "front" | "back" | "paper"; error: string; lang: "en" | "zh"; onChoose: (file: File) => void;
    /** +1 when a file starts being made smaller, -1 when it is done. */
    onShrinking: (change: 1 | -1) => void;
}) {
    const zh = lang === "zh";
    const preview = useMemo(() => file instanceof File && file.type.startsWith("image/") ? URL.createObjectURL(file) : null, [file]);

    const [shrinking, setShrinking] = useState(false);
    // Another document may be chosen while this one is made smaller, so call the newest onChoose.
    const latest = useRef(onChoose);
    useEffect(() => { latest.current = onChoose; });

    const choose = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const chosen = e.target.files?.[0];
        e.target.value = "";
        if (!chosen) return;
        if (!KYC_FILE_TYPES.includes(chosen.type)) return notify(zh ? "请选择 JPG、PNG、WebP 或 PDF 文件。" : "Choose a JPG, PNG, WebP or PDF file.");
        setShrinking(true);
        onShrinking(1);
        try {
            const small = await shrinkFile(chosen);
            latest.current(small);
        } catch (error) {
            console.error("[verify] shrink:", error);
            notify(shrinkFailed(zh));
        } finally {
            setShrinking(false);
            onShrinking(-1);
        }
    };

    return (
        <div className="min-w-0">
            <div className={`relative flex min-h-36 flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-gv-gold ${file ? "border-emerald-300 bg-emerald-50 text-emerald-900" : error ? "border-dashed border-red-400 bg-red-50 text-red-800" : "border-dashed border-gv-gold/60 bg-[#faf6e8] text-gv-gold"}`}>
                {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview} alt="" className="max-h-24 max-w-full rounded object-contain" />
                ) : picture === "paper" || (file instanceof File) ? (
                    <FileText aria-hidden className="h-8 w-8" strokeWidth={1.25} />
                ) : (
                    <svg aria-hidden viewBox="0 0 78 48" className="h-12" fill="none" stroke="currentColor">
                        <rect x="1" y="1" width="76" height="46" rx="5" fill="#fff" />
                        {picture === "front" ? <><circle cx="18" cy="19" r="6" /><path d="M8 36c1-7 19-7 20 0M38 15h30M38 23h24M38 31h28" /></> : <path d="M1 10h76M1 18h76M10 28h36M10 36h24" />}
                    </svg>
                )}
                <label htmlFor={id} className="flex items-center justify-center gap-1 font-semibold">{file ? <CircleCheck aria-hidden className="h-4 w-4 shrink-0" /> : <Camera aria-hidden className="h-4 w-4 shrink-0" />}{label}</label>
                {shrinking ? <p role="status" className="flex items-center gap-1.5"><LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />{zh ? "正在压缩文件…" : "Making the file smaller…"}</p> : file
                    ? <p className="max-w-full wrap-anywhere">{typeof file === "string" ? nameOf(file) : file.name}<span className="block">{zh ? "点击可更换" : "Select to change"}</span></p>
                    : <p>{zh ? "上传照片或 PDF" : "Upload a photo or PDF"}</p>}
                <input id={id} type="file" accept={KYC_FILE_TYPES.join(",")} disabled={shrinking} aria-invalid={!!error} aria-describedby={`${id}-error`} onChange={choose} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
            </div>
            <p id={`${id}-error`} aria-live="polite" className="mt-1 text-red-700 empty:hidden">{error}</p>
        </div>
    );
}
