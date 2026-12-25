"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** A password box with a button that shows what was typed. */
export default function PasswordInput({ label, lang, className = "", ...input }: { label: string; lang: "en" | "zh" } & Omit<React.ComponentProps<"input">, "type">) {
    const [shown, setShown] = useState(false);
    return (
        <div>
            <label htmlFor={input.id}>{label}</label>
            <div className="relative mt-1">
                <input {...input} type={shown ? "text" : "password"} className={`w-full pr-12 ${className}`} />
                <button type="button" aria-pressed={shown} aria-label={lang === "zh" ? `显示${label}` : `Show ${label.toLowerCase()}`} onClick={() => setShown(!shown)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-gray-600 hover:text-gv-gold">
                    {shown ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
                </button>
            </div>
        </div>
    );
}
