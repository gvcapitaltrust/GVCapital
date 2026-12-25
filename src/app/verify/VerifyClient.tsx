"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BriefcaseBusiness, Check, CircleCheck, IdCard, Landmark, LoaderCircle, MapPin, TriangleAlert, UserRound } from "lucide-react";
import { sendKYCSubmissionEmailAction } from "@/app/actions/email";
import AuthPage, { authButton } from "@/components/AuthPage";
import Dialog from "@/components/Dialog";
import { notify } from "@/components/Feedback";
import PageSkeleton from "@/components/PageSkeleton";
import { BANKS, bankChoice, OTHER_BANK } from "@/lib/banks";
import { EMPTY_KYC, kycNeeded, NO_BACK, type KycDocument, type KycField, type KycForm } from "@/lib/kycForm";
import { bankAccountNumber } from "@/lib/payoutMethods";
import { isAdult } from "@/lib/registration";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/providers/AuthProvider";
import FileBox from "./FileBox";
import { AMOUNTS, countries, EMPLOYMENTS, GENDERS, ID_TYPES, INDUSTRIES, PURPOSES, SOURCES } from "./options";

type Files = Record<KycDocument, File | string | null>;
const LAST = 4;
const outlined = "nav-press min-h-11 rounded-lg border border-gray-300 px-4 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 lg:min-h-10";

export default function VerifyPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { refresh } = useAuth();
    const zh = searchParams?.get("lang") === "zh";
    const lang = zh ? "zh" : "en";
    const [userId, setUserId] = useState<string | null>(null);
    const [rejected, setRejected] = useState<{ reason: string } | null>(null);
    const [form, setForm] = useState(EMPTY_KYC);
    const [otherBank, setOtherBank] = useState(false);
    const [files, setFiles] = useState<Files>({ front: null, back: null, statement: null });
    // The ID type the front and back belong to.
    const [filesFor, setFilesFor] = useState("");
    const [step, setStep] = useState(0);
    const [tried, setTried] = useState(false);
    const [busy, setBusy] = useState<"next" | "close" | null>(null);
    const [shrinking, setShrinking] = useState(0); // files still being made smaller; saving now would leave them out
    const [submitted, setSubmitted] = useState(false);
    const heading = useRef<HTMLHeadingElement>(null);

    const sameId = filesFor === form.id_type;
    const docs: Files = {
        front: sameId ? files.front : null,
        back: sameId && form.id_type !== NO_BACK ? files.back : null,
        statement: files.statement,
    };
    const hasOf = (d: Files) => ({ front: !!d.front, back: !!d.back, statement: !!d.statement });
    const needed = kycNeeded(form, hasOf(docs));
    const firstOpen = needed.findIndex((fields) => fields.length > 0);
    const countryList = useMemo(() => countries(lang, form.country), [lang, form.country]);

    useEffect(() => {
        if (userId) return; // changing the language keeps what was typed
        let current = true;
        (async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!current) return;
            if (!session) return router.replace(`/login?lang=${lang}`);
            const { data: profile, error } = await supabase.from("profiles").select("*").eq("id", session.user.id).single();
            if (!current) return;
            if (error) {
                console.error("[verify] load:", error);
                return notify(zh ? "无法载入您的资料，请刷新页面。" : "Your details could not be loaded. Please refresh the page.");
            }
            // Submitted or approved: editing would pull the application out of the review queue.
            if (profile.kyc_status === "Pending" || profile.kyc_status === "Verified") return router.replace(`/dashboard?lang=${lang}`);

            const saved = profile.kyc_data ?? {};
            const loaded = Object.fromEntries(Object.entries(EMPTY_KYC).map(([key, empty]) => {
                if (Array.isArray(empty)) return [key, Array.isArray(saved[key]) ? saved[key] : empty];
                const value = saved[key] === false ? false : saved[key] || profile[key] || empty; // "No" is an answer
                return [key, typeof empty === "string" ? String(value) : value];
            })) as KycForm;
            const { bank, typed } = bankChoice(loaded.bank_name);
            loaded.bank_name = bank === OTHER_BANK ? typed : bank;
            const sent: Files = { front: profile.kyc_id_front, back: profile.kyc_id_back, statement: profile.bank_statement_url };
            setOtherBank(bank === OTHER_BANK);
            setForm(loaded);
            setFiles(sent);
            setFilesFor(loaded.id_type);
            // Go on where the client stopped.
            setStep(Math.max(0, kycNeeded(loaded, hasOf(sent)).findIndex((fields) => fields.length > 0)));
            if (profile.kyc_status === "Rejected") setRejected({ reason: profile.rejection_reason || "" });
            setUserId(session.user.id);
        })();
        return () => { current = false; };
    }, [userId, router, lang, zh]);

    if (!userId) return <PageSkeleton />;

    const set = (changes: Partial<KycForm>) => setForm({ ...form, ...changes });
    const goTo = (next: number) => {
        setStep(next);
        setTried(false);
        window.scrollTo({ top: 0 });
        requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    };
    const chooseFile = (side: KycDocument) => (file: File) => {
        if (side === "statement" || sameId) return setFiles({ ...files, [side]: file });
        setFiles({ ...files, front: null, back: null, [side]: file });
        setFilesFor(form.id_type);
    };

    const save = async (submit: boolean) => {
        const paths = { ...docs } as Record<KycDocument, string | null>;
        for (const side of ["front", "back", "statement"] as const) {
            const file = docs[side];
            if (!(file instanceof File)) continue;
            const { data, error } = await supabase.storage.from("agreements")
                .upload(`${userId}/${side}_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`, file);
            if (error) throw error;
            paths[side] = data.path;
        }
        const name = form.full_name.trim();
        const answers = { ...form, account_number: bankAccountNumber(form.account_number) ?? form.account_number };
        const { error } = await supabase.from("profiles").update({
            ...answers,
            full_name: name || undefined, // an unfinished form must not clear the name
            dob: form.dob || null,
            kyc_id_front: paths.front,
            kyc_id_back: paths.back,
            bank_statement_url: paths.statement,
            kyc_data: { ...answers, full_name: name },
            kyc_step: submit ? 3 : Math.min(step, 2),
            kyc_completed: submit,
            // A rejected client keeps seeing the reason until they submit again.
            ...(submit ? { kyc_status: "Pending" } : !rejected && { kyc_status: "Draft" }),
        }).eq("id", userId);
        if (error) throw error;
        if (sameId) setFiles(paths);
    };

    const run = async (kind: "next" | "close", action: () => Promise<void>) => {
        setBusy(kind);
        try {
            await action();
        } catch (error) {
            console.error("[verify] save:", error);
            notify(zh ? "未能保存，请重试。" : "Could not save. Please try again.");
        } finally {
            setBusy(null);
        }
    };

    const next = (e: React.FormEvent) => {
        e.preventDefault();
        if (busy) return;
        setTried(true);
        if (needed[step].length > 0) return document.getElementById(needed[step][0])?.focus();
        if (step < LAST) return run("next", async () => { await save(false); goTo(step + 1); });
        if (firstOpen >= 0) return goTo(firstOpen);
        return run("next", async () => {
            await save(true);
            sendKYCSubmissionEmailAction().catch((err) => console.error("Email Error:", err));
            setSubmitted(true);
            refresh();
        });
    };
    const home = () => router.push(`/dashboard?lang=${lang}`);

    const steps = [
        { icon: UserRound, title: zh ? "个人资料" : "Personal details", note: zh ? "请依照身份证或护照填写。" : "Enter your details as shown on your MyKad or passport." },
        { icon: MapPin, title: zh ? "地址与电话" : "Address and phone" },
        { icon: BriefcaseBusiness, title: zh ? "职业与收入" : "Work and income", note: zh ? "此资料用于符合反洗钱 (AML) 要求。" : "We ask this to meet anti-money laundering (AML) requirements." },
        { icon: IdCard, title: zh ? "身份证件" : "ID document" },
        { icon: Landmark, title: zh ? "银行户口" : "Bank account", note: zh ? "审核通过后，您可提款至此户口。" : "You can withdraw to this account once we approve it." },
    ];

    const required = zh ? "此项必填。" : "This is required.";
    const choose = zh ? "请选择一项。" : "Choose one.";
    const messages: Partial<Record<KycField, string>> = {
        dob: form.dob ? (zh ? "您必须年满 18 岁。" : "You must be 18 or above.") : required,
        phone: zh ? "请输入正确的电话号码。" : "Enter a valid phone number.",
        source_of_wealth: zh ? "请至少选择一项。" : "Choose at least one.",
        front: zh ? "请上传证件正面。" : "Upload the front of your ID.",
        back: zh ? "请上传证件背面。" : "Upload the back of your ID.",
        account_number: zh ? "请输入 7 至 20 位数字的户口号码。" : "Enter an account number of 7 to 20 digits.",
        statement: zh ? "请上传银行结单。" : "Upload your bank statement.",
    };
    const errorOf = (field: KycField, fallback = required) =>
        needed[step].includes(field) && (tried || (field === "dob" && form.dob > "1900" && !isAdult(form.dob))) ? messages[field] ?? fallback : "";
    const errorLine = (field: KycField, fallback?: string) => <p id={`${field}-error`} aria-live="polite" className="mt-1 text-red-700 empty:hidden">{errorOf(field, fallback)}</p>;
    const about = (field: KycField) => ({ id: field, "aria-invalid": !!errorOf(field), "aria-describedby": `${field}-error` });

    type TextField = { [K in keyof KycForm]: KycForm[K] extends string ? K : never }[keyof KycForm];
    const text = (field: TextField, label: string, input: React.ComponentProps<"input"> = {}) => (
        <div>
            <label htmlFor={field}>{label}</label>
            <input type="text" {...input} {...about(field)} value={form[field]} onChange={(e) => set({ [field]: e.target.value })} className="mt-1 w-full" />
            {errorLine(field)}
        </div>
    );
    const select = (field: TextField, label: string, options: [string, string, string?][]) => (
        <div>
            <label htmlFor={field}>{label}</label>
            <select {...about(field)} value={form[field]} onChange={(e) => set({ [field]: e.target.value })} className="mt-1 w-full">
                <option value="">{zh ? "请选择" : "Select"}</option>
                {options.map(([value, en, chinese]) => <option key={value} value={value}>{zh && chinese ? chinese : en}</option>)}
            </select>
            {errorLine(field, choose)}
        </div>
    );
    /** One answer, or several when `many`. */
    const pick = (field: KycField, label: string, options: [string, string, string][], isOn: (value: string) => boolean, onPick: (value: string) => void, many = false, columns = "grid-cols-2") => (
        <fieldset aria-describedby={`${field}-error`}>
            <legend>{label}</legend>
            <div className={`mt-1 grid gap-2 ${columns}`}>
                {options.map(([value, en, chinese], i) => (
                    <label key={value} className={`relative flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1 text-center has-focus-visible:ring-2 has-focus-visible:ring-gv-gold lg:min-h-9 ${isOn(value) ? "border-gv-gold bg-gv-gold/10 font-semibold text-gv-gold" : "border-gray-300 hover:bg-gray-50"}`}>
                        <input id={i === 0 ? field : undefined} type={many ? "checkbox" : "radio"} name={field} checked={isOn(value)} onChange={() => onPick(value)} className="sr-only" />
                        {many && isOn(value) && <Check aria-hidden className="h-3.5 w-3.5 shrink-0" />}{zh ? chinese : en}
                    </label>
                ))}
            </div>
            {errorLine(field, choose)}
        </fieldset>
    );
    const agree = (field: "accuracy_confirmed" | "risk_acknowledged" | "is_not_pep", label: string) => (
        <div>
            <label className="flex cursor-pointer items-start gap-2 leading-5"><input type="checkbox" {...about(field)} checked={form[field]} onChange={(e) => set({ [field]: e.target.checked })} className="h-5 w-5 shrink-0 accent-gv-gold" />{label}</label>
            {errorLine(field, zh ? "提交前须勾选。如无法确认，请联系我们。" : "Tick this before you submit. If you cannot confirm it, please contact us.")}
        </div>
    );
    const document_ = (side: KycDocument, label: string) => (
        <FileBox id={side} label={label} file={docs[side]} picture={side === "statement" ? "paper" : side} error={errorOf(side)} lang={lang} onChoose={chooseFile(side)} onShrinking={(change) => setShrinking((n) => n + change)} />
    );
    const money = AMOUNTS as [string, string, string][];
    const pair = "grid gap-3 sm:grid-cols-2";

    return (
        <AuthPage lang={lang} title={zh ? "身份验证" : "Verify your identity"} below={<>
            <button type="button" disabled={!!busy || shrinking > 0} onClick={() => run("close", async () => { await save(false); home(); })} className="inline-flex min-h-11 items-center gap-2 px-3 font-semibold text-gv-gold hover:underline disabled:opacity-40 lg:min-h-8">
                {busy === "close" && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}{zh ? "保存并关闭" : "Save and close"}
            </button>
            <p className="leading-relaxed">{zh ? "提交身份证件，即表示您允许 GV 资本信托核实您的身份并进行反洗钱 (AML) 审查。" : "By submitting your ID document, you allow GV Capital Trust to verify your identity and carry out anti-money laundering (AML) checks."}</p>
        </>}>
            {rejected && (
                <div className="flex items-start gap-2 rounded-xl bg-red-50 p-3 text-red-900">
                    <TriangleAlert aria-hidden className="h-4 w-4 shrink-0" />
                    <p className="min-w-0 wrap-anywhere">{zh ? "我们无法核实您的文件。原因：" : "We could not verify your documents. Reason: "}<strong className="font-semibold">{rejected.reason || (zh ? "未提供原因" : "No reason provided")}</strong><span className="block">{zh ? "请更正后重新提交。" : "Please correct this and submit again."}</span></p>
                </div>
            )}

            <ol className="relative flex justify-between">
                <span aria-hidden className="absolute inset-x-5 top-1/2 h-0.5 -translate-y-1/2 bg-gray-200"><span className="block h-full bg-emerald-700 transition-[width]" style={{ width: `${(step / LAST) * 100}%` }} /></span>
                {steps.map(({ icon: Icon, title }, i) => {
                    const done = needed[i].length === 0;
                    return (
                        <li key={title} className="relative">
                            <button type="button" aria-label={`${i + 1}. ${title}${done ? (zh ? "，已完成" : ", complete") : ""}`} title={title} aria-current={i === step ? "step" : undefined}
                                disabled={!!busy || shrinking > 0 || (firstOpen >= 0 && i > firstOpen && i > step)} onClick={() => goTo(i)}
                                className={`nav-press flex h-11 w-11 items-center justify-center rounded-full border-4 border-white ${i === step ? "bg-gv-gold text-white" : done ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>
                                {done && i !== step ? <Check aria-hidden className="h-4 w-4" /> : <Icon aria-hidden className="h-4 w-4" strokeWidth={1.75} />}
                            </button>
                        </li>
                    );
                })}
            </ol>

            <form onSubmit={next} noValidate className="space-y-3">
                <div>
                    <h2 ref={heading} tabIndex={-1} className="flex items-baseline justify-between gap-3 text-sm font-semibold text-gray-900 outline-none">{steps[step].title}<span className="shrink-0 text-xs font-normal text-gray-600">{zh ? `第 ${step + 1} 步，共 5 步` : `Step ${step + 1} of 5`}</span></h2>
                    {steps[step].note && <p>{steps[step].note}</p>}
                </div>

                {step === 0 && <>
                    {text("full_name", zh ? "姓名" : "Full name", { autoComplete: "name" })}
                    {text("dob", zh ? "出生日期" : "Date of birth", { type: "date", autoComplete: "bday" })}
                    {pick("gender", zh ? "性别" : "Gender", GENDERS, (v) => form.gender === v, (gender) => set({ gender }), false, "grid-cols-3")}
                    {text("tax_id", zh ? "税务识别号码 (TIN)，选填" : "Tax Identification Number (TIN), optional", { autoComplete: "off" })}
                </>}

                {step === 1 && <>
                    {text("address", zh ? "居住地址" : "Residential address", { autoComplete: "street-address", placeholder: zh ? "门牌、街道、建筑物" : "Street name, building, unit number" })}
                    <div className={pair}>
                        {text("city", zh ? "城市" : "City", { autoComplete: "address-level2" })}
                        {select("country", zh ? "居住国家" : "Country of residence", countryList)}
                    </div>
                    {text("phone", zh ? "电话号码" : "Phone number", { type: "tel", autoComplete: "tel", placeholder: "012-345 6789" })}
                    {pick("nationality_match", zh ? "您的出生地和国籍是否与居住国家相同？" : "Are your place of birth and nationality the same as your country of residence?", [["yes", "Yes", "是"], ["no", "No", "否"]],
                        (v) => form.nationality_match === (v === "yes"), (v) => set({ nationality_match: v === "yes" }))}
                </>}

                {step === 2 && <>
                    <div className={pair}>
                        {select("employment_status", zh ? "就业状况" : "Employment status", EMPLOYMENTS)}
                        {select("industry", zh ? "行业" : "Industry", INDUSTRIES)}
                    </div>
                    {select("account_purpose", zh ? "开户目的" : "Purpose of account", PURPOSES)}
                    {pick("source_of_wealth", zh ? "资金来源（可多选）" : "Source of funds (select all that apply)", SOURCES, (v) => form.source_of_wealth.includes(v),
                        (v) => set({ source_of_wealth: form.source_of_wealth.includes(v) ? form.source_of_wealth.filter((s) => s !== v) : [...form.source_of_wealth, v] }), true)}
                    {select("annual_income", zh ? "年收入 (USD)" : "Annual income (USD)", money)}
                    {select("total_wealth", zh ? "资产净值 (USD)" : "Net worth (USD)", money)}
                    {select("yearly_deposit", zh ? "预计全年存款 (USD)" : "Expected yearly deposit (USD)", money)}
                </>}

                {step === 3 && <>
                    {pick("id_type", zh ? "证件类型" : "Type of ID", ID_TYPES, (v) => form.id_type === v, (id_type) => set({ id_type }))}
                    {form.id_type && <>
                        <div className={form.id_type === NO_BACK ? "" : "grid grid-cols-2 gap-2"}>
                            {document_("front", form.id_type === NO_BACK ? (zh ? "护照资料页" : "Passport photo page") : (zh ? "正面" : "Front"))}
                            {form.id_type !== NO_BACK && document_("back", zh ? "背面" : "Back")}
                        </div>
                        <ul className="space-y-1">
                            {(zh ? ["四个角都清楚可见", "没有反光或模糊", "大文件会自动压缩"] : ["All 4 corners are shown", "No glare or blur", "Large files are made smaller for you"]).map((tip) => <li key={tip} className="flex items-center gap-1.5"><Check aria-hidden className="h-3.5 w-3.5 text-emerald-700" />{tip}</li>)}
                        </ul>
                    </>}
                </>}

                {step === LAST && <>
                    <div>
                        <label htmlFor={otherBank ? "bank" : "bank_name"}>{zh ? "银行" : "Bank"}</label>
                        <select {...about("bank_name")} id={otherBank ? "bank" : "bank_name"} value={otherBank ? OTHER_BANK : form.bank_name} className="mt-1 w-full"
                            onChange={(e) => { const other = e.target.value === OTHER_BANK; setOtherBank(other); set({ bank_name: other ? "" : e.target.value }); }}>
                            <option value="">{zh ? "选择银行" : "Select a bank"}</option>
                            {BANKS.map(([name, chinese]) => <option key={name} value={name}>{zh && chinese ? `${name} (${chinese})` : name}</option>)}
                            <option value={OTHER_BANK}>{zh ? "其他" : "Other"}</option>
                        </select>
                        {!otherBank && errorLine("bank_name", choose)}
                    </div>
                    {otherBank && text("bank_name", zh ? "银行名称" : "Name of the bank")}
                    {text("account_number", zh ? "户口号码" : "Account number", { inputMode: "numeric", autoComplete: "off" })}
                    {text("bank_account_holder", zh ? "户口持有人姓名（须与银行记录相同）" : "Account holder name (same as your bank records)")}
                    {document_("statement", zh ? "银行结单" : "Bank statement")}
                    <div className="space-y-2 rounded-xl border border-gray-200 p-3">
                        {agree("accuracy_confirmed", zh ? "我确认以上所有资料真实无误。" : "I confirm that all the information I have given is true and correct.")}
                        {agree("risk_acknowledged", zh ? "我了解高收益投资的风险，包括可能损失本金。" : "I understand the risks of high-yield investments, including the risk of losing my capital.")}
                        {agree("is_not_pep", zh ? "我确认我不是政治公众人物 (PEP) 或其关系密切者。" : "I confirm that I am not a politically exposed person (PEP) or a close associate of one.")}
                    </div>
                </>}

                <div className="flex gap-2 pt-1">
                    {step > 0 && <button type="button" disabled={!!busy || shrinking > 0} onClick={() => goTo(step - 1)} className={outlined}>{zh ? "返回" : "Back"}</button>}
                    <button type="submit" disabled={!!busy || shrinking > 0} className={`${authButton} flex-1`}>
                        {busy === "next" && <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />}{busy === "next" ? (zh ? "保存中…" : "Saving…") : step === LAST ? (zh ? "提交" : "Submit") : (zh ? "下一步" : "Next")}
                    </button>
                </div>
            </form>

            {submitted && (
                <Dialog label={zh ? "文件已提交" : "Documents submitted"} onClose={home}>
                    <div className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-4 text-center text-xs text-gray-600">
                        <CircleCheck aria-hidden className="mx-auto h-10 w-10 text-emerald-700" strokeWidth={1.5} />
                        <h2 className="text-sm font-semibold text-gray-900">{zh ? "文件已提交" : "Documents submitted"}</h2>
                        <p>{zh ? "我们会在 1 至 2 天内审核文件，并以电邮通知您结果。" : "We will check your documents within 1 to 2 days and email you the result."}</p>
                        <button type="button" onClick={home} className={authButton}>{zh ? "返回主页" : "Back to Home"}</button>
                    </div>
                </Dialog>
            )}
        </AuthPage>
    );
}
