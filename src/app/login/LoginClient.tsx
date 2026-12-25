"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import AuthPage, { authButton } from "@/components/AuthPage";
import PasswordInput from "@/components/PasswordInput";
import { supabase } from "@/lib/supabaseClient";
import { useSettings } from "@/providers/SettingsProvider";
import { generateUUID, safeStorage, setAuthCookie } from "@/lib/authUtils";

const MESSAGES = {
    multiple_devices: ["You were logged out because your account is in use on more than 5 devices. Log in again to use this device.", "您的户口已在超过 5 台设备登入，因此此设备已登出。如要使用此设备，请重新登入。"],
    account_deleted: ["This account no longer exists. Please contact us if you think this is a mistake.", "此户口已不存在。如有疑问，请联系我们。"],
    unconfirmed: ["Please confirm your email address first. Check your inbox for our email.", "请先确认您的电子邮件地址，并查看我们发送的电邮。"],
    suspended: ["Your account is suspended. Please contact us.", "您的户口已被暂停。请联系我们。"],
    incorrect: ["Incorrect email or password.", "电邮或密码不正确。"],
    failed: ["Could not log in. Please check your connection and try again.", "未能登入。请检查网络连接后重试。"],
};
type Message = keyof typeof MESSAGES;

const messageFor = (error: unknown): Message => {
    const text = error instanceof Error ? error.message : "";
    return /email not confirmed/i.test(text) ? "unconfirmed" : /banned/i.test(text) ? "suspended" : /invalid login credentials/i.test(text) ? "incorrect" : "failed";
};

export default function LoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const lang = searchParams?.get("lang") === "zh" ? "zh" : "en";
    const zh = lang === "zh";
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    // Why the client was sent here, until they try to log in.
    const [message, setMessage] = useState(searchParams?.get("error") as Message | null);
    const { maintenanceMode } = useSettings();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoggingIn(true);
        setMessage(null);

        // Check Maintenance Mode (Standardized from useSettings)
        if (maintenanceMode && email.toLowerCase() !== "thenja96@gmail.com") {
            setIsLoggingIn(false);
            router.push('/maintenance');
            return;
        }

        let redirecting = false;
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (error) throw error;

            if (data.session) {
                // Device ID Management for multi-session enforcement (limit 5)
                let deviceId = safeStorage.getItem("gv_device_session_id");
                if (!deviceId) {
                    deviceId = generateUUID();
                    safeStorage.setItem("gv_device_session_id", deviceId);
                }

                // Fetch current active sessions to update the list
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('active_sessions, role')
                    .eq('id', data.session.user.id)
                    .single();

                const activeSessions: string[] = Array.isArray(profile?.active_sessions) ? profile.active_sessions : [];
                
                // Add current device if not present, and enforce limit of 5
                if (!activeSessions.includes(deviceId)) {
                    activeSessions.push(deviceId);
                    while (activeSessions.length > 5) {
                        activeSessions.shift(); // Remove oldest sessions until only 5 remain
                    }
                    await supabase
                        .from('profiles')
                        .update({ active_sessions: activeSessions })
                        .eq('id', data.session.user.id);
                }

                setAuthCookie(data.session.access_token);
                const isAdmin = profile?.role?.toLowerCase() === "admin" || data.session.user.email === "thenja96@gmail.com";
                redirecting = true; // Mark as redirecting — keep spinner alive through navigation
                window.location.href = isAdmin ? "/admin" : `/dashboard?lang=${lang}`;
            }
        } catch (error) {
            console.error("Log in:", error);
            setMessage(messageFor(error));
        } finally {
            // Only reset spinner if we are NOT navigating away (e.g. on error)
            if (!redirecting) {
                setIsLoggingIn(false);
            }
        }
    };

    const text = message && MESSAGES[message]?.[zh ? 1 : 0];

    return (
        <AuthPage lang={lang} title={zh ? "登入" : "Log in"} below={
            <p>{zh ? "还没有户口？" : "No account yet? "}<Link href={`/register?lang=${lang}`} className="inline-flex min-h-11 items-center font-semibold text-gv-gold hover:underline lg:min-h-8">{zh ? "注册" : "Register"}</Link></p>
        }>
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800 empty:hidden">{text}</p>
            <form onSubmit={handleLogin} className="space-y-3">
                <div>
                    <label htmlFor="login-email">{zh ? "电子邮件地址" : "Email address"}</label>
                    <input id="login-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className="mt-1 w-full" />
                </div>
                <PasswordInput id="login-password" lang={lang} label={zh ? "密码" : "Password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
                <div className="flex justify-end"><Link href={`/reset-password?lang=${lang}`} className="-my-2 flex min-h-11 items-center font-semibold text-gv-gold hover:underline lg:min-h-8">{zh ? "忘记密码？" : "Forgot password?"}</Link></div>
                <button type="submit" disabled={isLoggingIn} className={authButton}>
                    {isLoggingIn && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}{isLoggingIn ? (zh ? "登入中…" : "Logging in…") : (zh ? "登入" : "Log in")}
                </button>
            </form>
        </AuthPage>
    );
}
