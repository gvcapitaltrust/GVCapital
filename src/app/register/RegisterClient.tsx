"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleCheck, Eye, EyeOff, LoaderCircle, Lock, Mail, UserRound, type LucideIcon } from "lucide-react";
import Ring from "@/app/admin/users/Ring";
import { sendRegistrationEmailsAction } from "@/app/actions/email";
import AuthPage, { authButton } from "@/components/AuthPage";
import Dialog from "@/components/Dialog";
import PasswordInput from "@/components/PasswordInput";
import { generateUUID, safeStorage } from "@/lib/authUtils";
import { isAdult, stillNeeded, type RegistrationField } from "@/lib/registration";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/providers/AuthProvider";
import { AGREEMENT } from "./agreement";

const EMPTY = { fullName: "", gender: "", dob: "", email: "", password: "", confirm: "", pin: "" };
type Referral = { status: "empty" | "checking" | "missing" | "failed" } | { status: "found"; id: string; username: string };

const lookUp = async (username: string): Promise<{ found: boolean; id: string; username: string }> => {
    const res = await fetch(`/api/auth/lookup-user?username=${encodeURIComponent(username)}`);
    if (!res.ok) throw new Error("User lookup failed");
    return res.json();
};

export default function RegisterPage() {
    const router = useRouter();
    const { refresh } = useAuth();
    const searchParams = useSearchParams();
    const zh = searchParams?.get("lang") === "zh";
    const lang = zh ? "zh" : "en";
    const linkCode = searchParams?.get("ref") ?? "";
    const [values, setValues] = useState(EMPTY);
    const [code, setCode] = useState(linkCode);
    const [referral, setReferral] = useState<Referral>({ status: linkCode ? "checking" : "empty" });
    const [checks, setChecks] = useState(0);
    const [agreed, setAgreed] = useState(false);
    const [reading, setReading] = useState(false);
    const [pinShown, setPinShown] = useState(false);
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState<"taken" | "failed" | null>(null);
    // Sign-up done but the profile not saved: the next try goes on from here.
    const signedUp = useRef<{ id: string; email: string } | null>(null);

    useEffect(() => {
        const username = code.trim().toLowerCase();
        if (!username) return;
        let current = true;
        const timer = setTimeout(async () => {
            try {
                const data = await lookUp(username);
                if (current) setReferral(data.found ? { status: "found", id: data.id, username: data.username } : { status: "missing" });
            } catch {
                if (current) setReferral({ status: "failed" });
            }
        }, 500);
        return () => { current = false; clearTimeout(timer); };
    }, [code, checks]);

    const set = (name: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [name]: e.target.value });

    const needed = stillNeeded({ ...values, referralFound: referral.status === "found", agreed });
    const done = needed.filter((part) => part.length === 0).length;
    const names: Record<RegistrationField, string> = zh
        ? { fullName: "姓名", gender: "性别", dob: "出生日期", referral: "推荐码", email: "电子邮件地址", password: "密码", confirm: "确认密码", pin: "6 位数安全密码 (PIN)", agreement: "协议" }
        : { fullName: "full name", gender: "gender", dob: "date of birth", referral: "referral code", email: "email address", password: "password", confirm: "confirm password", pin: "6-digit PIN", agreement: "agreement" };

    // Shown after the first try to register, or as soon as what was typed is certainly wrong.
    const errors: Partial<Record<RegistrationField, string | false>> = {
        fullName: tried && (zh ? "请输入姓名。" : "Enter your full name."),
        gender: tried && (zh ? "请选择性别。" : "Select your gender."),
        dob: values.dob > "1900" && !isAdult(values.dob) ? (zh ? "您必须年满 18 岁才能注册。" : "You must be 18 or above to register.") : tried && (zh ? "请输入出生日期。" : "Enter your date of birth."),
        referral: referral.status === "missing" ? (zh ? "找不到此推荐码，请检查后再试。" : "Referral code not found. Please check and try again.")
            : referral.status === "failed" ? (zh ? "未能检查推荐码，请按“注册”重试。" : "Could not check the code. Select Register to try again.")
            : tried && referral.status === "empty" && (zh ? "请输入推荐码。" : "Enter a referral code."),
        email: tried && (zh ? "请输入正确的电子邮件地址。" : "Enter a valid email address."),
        password: tried && (zh ? "密码至少需要 8 个字符。" : "The password must have at least 8 characters."),
        confirm: (tried || values.confirm.length >= Math.max(values.password.length, 1)) && (zh ? "两次输入的密码不一致。" : "The passwords do not match."),
        pin: tried && (zh ? "安全密码 (PIN) 必须是 6 位数字。" : "The PIN must be 6 digits."),
        agreement: tried && (zh ? "请阅读并同意协议。" : "Read and agree to the agreement."),
    };
    const errorOf = (field: RegistrationField) => needed.flat().includes(field) && errors[field] || "";
    const errorLine = (field: RegistrationField) => <p id={`${field}-error`} aria-live="polite" className="mt-1 text-red-700 empty:hidden">{errorOf(field)}</p>;
    const about = (field: RegistrationField) => ({ "aria-invalid": !!errorOf(field), "aria-describedby": `${field}-error` });

    const register = async (inviter: { id: string; username: string }) => {
        // System username: first word + initials of the others + last 2 digits of the birth year
        const parts = values.fullName.trim().split(/\s+/);
        const base = parts[0].toLowerCase() + parts.slice(1).map((p) => p.charAt(0).toLowerCase()).join("") + values.dob.slice(2, 4);
        let username = base;
        let owner = await lookUp(username);
        // Our own name means the last try did save the profile.
        const saved = () => owner.found && owner.id === signedUp.current?.id;
        for (let n = 2; owner.found && !saved(); n++) owner = await lookUp(username = `${base}${n}`);

        const email = values.email.trim().toLowerCase(); // as Supabase stores it
        if (signedUp.current?.email !== email) {
            const { data: { user }, error } = await supabase.auth.signUp({
                email,
                password: values.password,
                options: { data: { full_name: values.fullName, username, kyc_completed: false, role: "User" } },
            });
            if (error) throw error;
            if (!user) throw new Error("Sign-up returned no user");
            signedUp.current = { id: user.id, email };
        }

        let deviceId = safeStorage.getItem("gv_device_session_id");
        if (!deviceId) {
            deviceId = generateUUID();
            safeStorage.setItem("gv_device_session_id", deviceId);
        }

        const { error } = saved() ? { error: null } : await supabase.from("profiles").upsert([{
            id: signedUp.current.id,
            email,
            full_name: values.fullName,
            username,
            balance: 0,
            profit: 0,
            kyc_completed: false,
            referred_by: inviter.id,
            referred_by_username: inviter.username,
            security_pin: values.pin,
            gender: values.gender,
            dob: values.dob,
            active_sessions: [deviceId],
        }], { onConflict: "id" });
        if (error) throw error;

        sendRegistrationEmailsAction().catch((err) => console.error("Email Error:", err));
        await refresh(); // the profile did not exist yet when sign-up opened the session
        router.push(`/dashboard?lang=${lang}`);
    };

    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setTried(true);
        setProblem(null);
        if (referral.status === "failed") {
            setReferral({ status: "checking" });
            setChecks(checks + 1);
        }
        const first = needed.flat()[0];
        if (first || referral.status !== "found") return document.getElementById(first ?? "referral")?.focus();
        setBusy(true);
        try {
            await register(referral);
        } catch (error) {
            console.error("REGISTRATION ERROR:", error);
            setProblem(/already (been )?registered/i.test((error as Error)?.message ?? "") ? "taken" : "failed");
        } finally {
            setBusy(false);
        }
    };

    const section = (part: number, Icon: LucideIcon, title: string, fields: React.ReactNode) => (
        <section className="space-y-3 border-t border-gray-100 pt-3">
            <h2 className="flex items-center gap-2 font-semibold text-gray-900">
                <Icon aria-hidden className="h-4 w-4 text-gv-gold" strokeWidth={1.75} />{title}
                {needed[part].length === 0 && <><CircleCheck aria-hidden className="ml-auto h-4 w-4 text-emerald-700" /><span className="sr-only">{zh ? "：已完成" : ": complete"}</span></>}
            </h2>
            {fields}
        </section>
    );

    const agreementName = zh ? "私人投资协议" : "Private Investment Agreement";

    return (
        <AuthPage lang={lang} title={zh ? "开设户口" : "Open an account"} below={<>
            <p>{zh ? "已有户口？" : "Already have an account? "}<Link href={`/login?lang=${lang}`} className="inline-flex min-h-11 items-center font-semibold text-gv-gold hover:underline lg:min-h-8">{zh ? "登入" : "Log in"}</Link></p>
            <p className="leading-relaxed">{zh ? "注册即表示您同意 GV 资本信托依据《2010 年个人资料保护法令》(PDPA) 使用您的个人资料，以核实身份及管理投资。" : "By registering, you agree that GV Capital Trust may use your personal data to verify your identity and manage your investment, as allowed under the Personal Data Protection Act 2010 (PDPA)."}</p>
        </>}>
            <div className="sticky top-2 z-10 flex items-center gap-3 rounded-xl border border-gv-gold/20 bg-[#faf6e8] p-2">
                <Ring parts={[[done / 3, "stroke-gv-gold"]]} className="h-11 w-11"><span aria-hidden className="font-semibold text-gray-900">{done}/3</span></Ring>
                <p className="min-w-0">
                    <span className="block font-semibold text-gray-900">{done === 3 ? (zh ? "可以注册了" : "Ready to register") : zh ? `已完成 ${done} / 3 部分` : `${done} of 3 parts complete`}</span>
                    {done < 3 && <span className="block">{zh ? "还需要：" : "Still needed: "}{needed.find((part) => part.length > 0)!.map((field) => names[field]).join(zh ? "、" : ", ")}</span>}
                </p>
            </div>

            <form onSubmit={submit} noValidate className="space-y-4 [&_input]:scroll-mt-28">
                {section(0, UserRound, zh ? "您的资料" : "Your details", <>
                    <div>
                        <label htmlFor="fullName">{zh ? "姓名" : "Full name"}</label>
                        <input id="fullName" type="text" autoComplete="name" value={values.fullName} onChange={set("fullName")} {...about("fullName")} placeholder={zh ? "依身份证或护照姓名" : "Name as per MyKad or passport"} className="mt-1 w-full" />
                        {errorLine("fullName")}
                    </div>
                    <fieldset aria-describedby="gender-error">
                        <legend>{zh ? "性别" : "Gender"}</legend>
                        <div className="mt-1 grid grid-cols-2 gap-2">
                            {[["Male", "男"], ["Female", "女"]].map(([value, chinese], i) => (
                                <label key={value} className={`relative flex min-h-11 cursor-pointer items-center justify-center rounded-lg border has-focus-visible:ring-2 has-focus-visible:ring-gv-gold lg:min-h-9 ${values.gender === value ? "border-gv-gold bg-gv-gold/10 font-semibold text-gv-gold" : "border-gray-300 hover:bg-gray-50"}`}>
                                    <input id={i === 0 ? "gender" : undefined} type="radio" name="gender" value={value} checked={values.gender === value} onChange={set("gender")} className="sr-only" />
                                    {zh ? chinese : value}
                                </label>
                            ))}
                        </div>
                        {errorLine("gender")}
                    </fieldset>
                    <div>
                        <label htmlFor="dob">{zh ? "出生日期" : "Date of birth"}</label>
                        <input id="dob" type="date" autoComplete="bday" value={values.dob} onChange={set("dob")} {...about("dob")} className="mt-1 w-full" />
                        {errorLine("dob")}
                    </div>
                    <div>
                        <label htmlFor="referral">{zh ? "推荐码" : "Referral code"}</label>
                        <input id="referral" type="text" autoComplete="off" autoCapitalize="none" value={code} readOnly={!!linkCode && code === linkCode && (referral.status === "found" || referral.status === "checking")}
                            onChange={(e) => { setCode(e.target.value); setReferral({ status: e.target.value.trim() ? "checking" : "empty" }); }} {...about("referral")} className="mt-1 w-full read-only:bg-gray-100" />
                        {errorLine("referral")}
                        {!errorOf("referral") && (
                            <p aria-live="polite" className={`mt-1 flex items-center gap-1 wrap-anywhere ${referral.status === "found" ? "text-emerald-800" : ""}`}>
                                {referral.status === "found" ? <><CircleCheck aria-hidden className="h-4 w-4 shrink-0" />{zh ? `推荐人：${referral.username}` : `Referred by ${referral.username}`}</>
                                    : referral.status === "checking" ? (zh ? "检查中…" : "Checking…")
                                    : zh ? "您需要现有客户的推荐码。" : "You need a referral code from an existing client."}
                            </p>
                        )}
                    </div>
                </>)}

                {section(1, Mail, zh ? "登入资料" : "Login details", <>
                    <div>
                        <label htmlFor="email">{zh ? "电子邮件地址" : "Email address"}</label>
                        <input id="email" type="email" autoComplete="username" value={values.email} onChange={set("email")} {...about("email")} placeholder="name@example.com" className="mt-1 w-full" />
                        {errorLine("email")}
                    </div>
                    <div>
                        <PasswordInput id="password" lang={lang} label={zh ? "密码" : "Password"} autoComplete="new-password" value={values.password} onChange={set("password")} {...about("password")} placeholder={zh ? "至少 8 个字符" : "At least 8 characters"} />
                        {errorLine("password")}
                    </div>
                    <div>
                        <PasswordInput id="confirm" lang={lang} label={zh ? "确认密码" : "Confirm password"} autoComplete="new-password" value={values.confirm} onChange={set("confirm")} {...about("confirm")} />
                        {errorLine("confirm")}
                    </div>
                </>)}

                {section(2, Lock, zh ? "安全与协议" : "Security and agreement", <>
                    <div>
                        <label htmlFor="pin">{zh ? "6 位数安全密码 (PIN)，每次提款均须输入" : "6-digit PIN, needed for every withdrawal"}</label>
                        <div className="mt-1 flex items-center gap-1">
                            <div className="relative grid flex-1 grid-cols-6 gap-1.5 rounded-lg has-focus-visible:ring-2 has-focus-visible:ring-gv-gold has-focus-visible:ring-offset-2">
                                {Array.from({ length: 6 }, (_, i) => (
                                    <span key={i} aria-hidden className={`flex h-11 items-center justify-center rounded-lg border text-sm font-semibold text-gray-900 lg:h-9 ${i === values.pin.length ? "border-gv-gold" : "border-gray-300"}`}>{values.pin[i] && (pinShown ? values.pin[i] : "•")}</span>
                                ))}
                                {/* One real box over the six drawn ones. */}
                                <input id="pin" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={values.pin} onChange={(e) => setValues({ ...values, pin: e.target.value.replace(/\D/g, "") })} {...about("pin")} className="absolute inset-0 h-full! w-full cursor-text opacity-0" />
                            </div>
                            <button type="button" aria-pressed={pinShown} aria-label={zh ? "显示安全密码" : "Show PIN"} onClick={() => setPinShown(!pinShown)} className="flex h-11 w-11 shrink-0 items-center justify-center hover:text-gv-gold lg:h-9">
                                {pinShown ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
                            </button>
                        </div>
                        {errorLine("pin")}
                    </div>
                    <div>
                        <div className="flex items-start gap-2">
                            <input id="agreement" type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} {...about("agreement")} className="mt-0.5 h-5 w-5 shrink-0 accent-gv-gold" />
                            <p className="leading-6"><label htmlFor="agreement" className="cursor-pointer">{zh ? "我同意" : "I agree to the "}</label><button type="button" onClick={() => setReading(true)} className="text-left font-semibold text-gv-gold underline">{agreementName}</button></p>
                        </div>
                        {errorLine("agreement")}
                    </div>
                </>)}

                <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800 empty:hidden">
                    {problem === "taken" ? (zh ? "此电子邮件地址已有户口，请登入。" : "This email address already has an account. Please log in.")
                        : problem && (zh ? "注册未完成，请重试。" : "Registration was not completed. Please try again.")}
                </p>
                <button type="submit" disabled={busy} className={authButton}>
                    {busy && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}{busy ? (zh ? "注册中…" : "Registering…") : (zh ? "注册" : "Register")}
                </button>
            </form>

            {reading && (
                <Dialog label={agreementName} onClose={() => setReading(false)}>
                    <div className="flex max-h-full w-full max-w-2xl flex-col gap-3 rounded-2xl bg-white p-4 text-xs text-gray-600">
                        <h2 className="text-sm font-semibold text-gray-900">{agreementName}</h2>
                        <div tabIndex={0} className="min-h-0 overflow-y-auto whitespace-pre-line leading-relaxed">{AGREEMENT[lang]}</div>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => { setAgreed(false); setReading(false); }} className="nav-press min-h-11 flex-1 rounded-lg border border-gray-300 font-semibold text-gray-700 hover:bg-gray-50 lg:min-h-9">{zh ? "我不同意" : "I do not agree"}</button>
                            <button type="button" onClick={() => { setAgreed(true); setReading(false); }} className="nav-press min-h-11 flex-1 rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90 lg:min-h-9">{zh ? "我同意" : "I agree"}</button>
                        </div>
                    </div>
                </Dialog>
            )}
        </AuthPage>
    );
}
