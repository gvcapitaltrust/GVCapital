"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Circle, CircleCheck, LoaderCircle, ShieldCheck } from "lucide-react";
import { notify } from "@/components/Feedback";
import PasswordInput from "@/components/PasswordInput";
import { changePassword } from "@/lib/supabaseClient";
import { useAuth } from "@/providers/AuthProvider";

const EMPTY = { current: "", next: "", confirm: "" };
type Field = keyof typeof EMPTY;

export default function SecurityClient({ lang, staff = false }: { lang: "en" | "zh"; staff?: boolean }) {
    const zh = lang === "zh";
    const { user } = useAuth();
    const [values, setValues] = useState(EMPTY);
    const [wrong, setWrong] = useState(false);
    const [busy, setBusy] = useState(false);

    const { current, next, confirm } = values;
    const rules: [text: string, ok: boolean][] = [
        [zh ? "至少 8 个字符" : "At least 8 characters", next.length >= 8],
        [zh ? "与当前密码不同" : "Different from the current one", !!current && !!next && next !== current],
        [zh ? "两次输入的新密码一致" : "Both new passwords match", !!next && next === confirm],
    ];
    const ready = !!user?.email && !!current && rules.every(([, ok]) => ok);

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!ready || busy) return;
        setBusy(true);
        const error = await changePassword(user.email, current, next);
        setBusy(false);
        if (error?.code === "invalid_credentials") return setWrong(true);
        if (error) {
            console.error("[security] change password:", error);
            return notify(zh ? "密码未能更改，请重试。" : error.message);
        }
        setValues(EMPTY);
        notify(zh ? "密码已更改。" : "Your password has been changed.", "success");
    };

    const field = (name: Field, label: string) => {
        const error = name === "current" && wrong;
        return (
            <div>
                <PasswordInput
                    id={`password-${name}`}
                    lang={lang}
                    label={label}
                    autoComplete={name === "current" ? "current-password" : "new-password"}
                    required
                    aria-invalid={error}
                    aria-describedby={name === "current" ? "password-error" : "password-rules"}
                    value={values[name]}
                    onChange={(e) => { setValues({ ...values, [name]: e.target.value }); if (name === "current") setWrong(false); }}
                />
                {name === "current" && <p id="password-error" role="alert" className="mt-1 font-semibold text-red-700 empty:hidden">{error && (zh ? "当前密码不正确。" : "The current password is incorrect.")}</p>}
            </div>
        );
    };

    return (
        <div className="mx-auto max-w-4xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <h1 className="text-sm font-semibold text-gray-900">{zh ? "更改密码" : "Change password"}</h1>
            <div className="grid items-start gap-3 md:grid-cols-5">
                <form onSubmit={submit} className="min-w-0 space-y-3 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4 md:col-span-3">
                    <input type="email" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
                    {field("current", zh ? "当前密码" : "Current password")}
                    {field("next", zh ? "新密码" : "New password")}
                    {field("confirm", zh ? "确认新密码" : "Confirm new password")}
                    <button type="submit" disabled={!ready || busy} className="nav-press flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-gv-gold px-4 font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">
                        {busy && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}{busy ? (zh ? "更改中…" : "Changing…") : (zh ? "更改密码" : "Change password")}
                    </button>
                    <Link href={`/reset-password?lang=${lang}`} className="flex min-h-11 items-center justify-center font-semibold text-gv-gold hover:underline lg:min-h-8">{zh ? "忘记当前密码？" : "Forgot your current password?"}</Link>
                </form>
                <section className="min-w-0 rounded-2xl bg-slate-900 p-4 text-gray-300 md:col-span-2">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><ShieldCheck aria-hidden className="h-5 w-5" strokeWidth={1.75} />{zh ? "您的新密码" : "Your new password"}</h2>
                    <ul id="password-rules" className="mt-3 space-y-2">
                        {rules.map(([text, ok]) => (
                            <li key={text} className={`flex items-center gap-2 ${ok ? "text-white" : ""}`}>
                                {ok ? <CircleCheck aria-hidden className="h-4 w-4 shrink-0 text-emerald-300" /> : <Circle aria-hidden className="h-4 w-4 shrink-0" />}
                                {text}<span className="sr-only">{ok ? (zh ? "：已符合" : ": done") : (zh ? "：未符合" : ": not yet")}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="mt-3 space-y-2 border-t border-slate-700 pt-3">
                        <p>{zh ? "请勿与其他户口使用相同密码。" : "Do not use the same password as your other accounts."}</p>
                        <p>{staff
                            ? (zh ? "请勿将密码告诉任何人，包括其他职员。" : "Do not share your password with anyone, including other staff.")
                            : (zh ? "我们的职员绝不会索取您的密码或安全密码 (PIN)。" : "Our staff will never ask for your password or PIN.")}</p>
                    </div>
                </section>
            </div>
        </div>
    );
}
