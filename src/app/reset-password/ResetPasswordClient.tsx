"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { openedFromRecoveryLink, recoveryLinkExpired, supabase } from "@/lib/supabaseClient";
import AuthPage, { authButton } from "@/components/AuthPage";
import { notify } from "@/components/Feedback";
import PasswordInput from "@/components/PasswordInput";
import { MIN_PASSWORD } from "@/lib/registration";

const copy = {
    en: {
        title: "Reset password",
        request: "Enter your email address and we will send you a reset link.",
        choose: "Choose a new password.",
        email: "Email address",
        password: "New password (at least 8 characters)",
        confirm: "Confirm new password",
        send: "Send reset link",
        save: "Save new password",
        sent: "If this address has an account, a reset link is on its way.",
        mismatch: "The passwords do not match.",
        saved: "Your password has been changed. Please log in.",
        back: "Back to log in",
        failed: "Could not complete this. Please try again.",
        expired: "This reset link has expired or was already used. Enter your email address to get a new one.",
    },
    zh: {
        title: "重置密码",
        request: "请输入您的电子邮件地址，我们将发送重置链接。",
        choose: "请设置新密码。",
        email: "电子邮件地址",
        password: "新密码（至少 8 个字符）",
        confirm: "确认新密码",
        send: "发送重置链接",
        save: "保存新密码",
        sent: "如果该地址已注册，重置链接将很快送达。",
        mismatch: "两次输入的密码不一致。",
        saved: "密码已更新，请登入。",
        back: "返回登入",
        failed: "未能完成，请重试。",
        expired: "此重置链接已过期或已使用。请输入您的电子邮件地址，以获取新的链接。",
    },
};

export default function ResetPasswordClient({ lang }: { lang: "en" | "zh" }) {
    const t = copy[lang];
    const router = useRouter();
    const [canChoose, setCanChoose] = useState(false);
    const [expired, setExpired] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!openedFromRecoveryLink && !recoveryLinkExpired) return;
        supabase.auth.getSession().then(({ data }) => {
            if (recoveryLinkExpired) setExpired(true);
            else setCanChoose(!!data.session);
        });
    }, []);

    const submit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (canChoose && form.get("password") !== form.get("confirm")) return notify(t.mismatch);

        setBusy(true);
        const { error } = canChoose
            ? await supabase.auth.updateUser({ password: String(form.get("password")) })
            : await supabase.auth.resetPasswordForEmail(String(form.get("email")), {
                redirectTo: `${window.location.origin}/reset-password?lang=${lang}`,
            });
        setBusy(false);
        if (error) {
            console.error("Reset password:", error);
            return notify(lang === "zh" ? t.failed : error.message);
        }

        notify(canChoose ? t.saved : t.sent, "success");
        if (canChoose) {
            await supabase.auth.signOut();
            router.push(`/login?lang=${lang}`);
        }
    };

    return (
        <AuthPage lang={lang} title={t.title} below={
            <Link href={`/login?lang=${lang}`} className="inline-flex min-h-11 items-center font-semibold text-gv-gold hover:underline lg:min-h-8">{t.back}</Link>
        }>
            <form key={String(canChoose)} onSubmit={submit} className="space-y-3">
                <p>{canChoose ? t.choose : expired ? t.expired : t.request}</p>
                {canChoose ? <>
                    <PasswordInput id="password" name="password" lang={lang} label={t.password} autoComplete="new-password" required minLength={MIN_PASSWORD} />
                    <PasswordInput id="confirm" name="confirm" lang={lang} label={t.confirm} autoComplete="new-password" required minLength={MIN_PASSWORD} />
                </> : (
                    <div>
                        <label htmlFor="email">{t.email}</label>
                        <input id="email" name="email" type="email" autoComplete="email" required placeholder="name@example.com" className="mt-1 w-full" />
                    </div>
                )}
                <button type="submit" disabled={busy} className={authButton}>{canChoose ? t.save : t.send}</button>
            </form>
        </AuthPage>
    );
}
