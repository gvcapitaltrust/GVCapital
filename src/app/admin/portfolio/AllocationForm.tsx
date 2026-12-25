"use client";

import React, { useState } from "react";
import { CircleCheck, Clock, Eye, EyeOff } from "lucide-react";
import { usd } from "@/app/admin/users/BalanceBar";
import { notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import TierMedal from "@/components/TierMedal";
import { platformName, platformTotals } from "@/lib/platforms";
import { supabase } from "@/lib/supabaseClient";
import { getTierByAmount } from "@/lib/tierUtils";
import { useAdmin } from "@/providers/AdminProvider";

/** One client's trading platform account. Mount with key={user.id}: a live refresh must not erase what staff are typing, and another client must start empty. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function AllocationForm({ user, lang, closeButton, onSaved }: { user: any; lang: "en" | "zh"; closeButton?: React.ReactNode; onSaved: () => void }) {
    const zh = lang === "zh";
    const { users, handleUpdatePortfolio } = useAdmin();
    const [platform, setPlatform] = useState<string>(user.portfolio_platform_name || "");
    const [accountId, setAccountId] = useState<string>(user.portfolio_account_id || "");
    const [remarks, setRemarks] = useState<string>(user.internal_remarks || "");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [busy, setBusy] = useState(false);

    const saved: string = user.portfolio_platform_name || "";
    const known = platformTotals(users).map((p) => p.name).filter(Boolean);
    const next = platformName(platform, known);

    const save = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            if (await handleUpdatePortfolio(user.id, { platform: next, account_id: accountId.trim(), password, remarks })) {
                setPlatform(next);
                setPassword("");
                setShowPassword(false);
                onSaved();
            }
        } finally {
            setBusy(false);
        }
    };
    const togglePassword = async () => {
        if (!showPassword && !password) {
            setBusy(true);
            const { data, error } = await supabase.rpc("admin_get_portfolio_password", { p_user_id: user.id });
            setBusy(false);
            if (error) return notify(error.message);
            if (!data) return notify(zh ? "没有已存密码。" : "No password saved.");
            setPassword(data);
        }
        setShowPassword(!showPassword);
    };

    const Icon = saved ? CircleCheck : Clock;
    return (
        <form onSubmit={save} className="space-y-3 text-xs text-gray-600">
            <div className="flex items-start gap-3">
                <TierMedal tierId={getTierByAmount(user.balance_usd || 0).name} size="sm" />
                <div className="min-w-0 flex-1">
                    <h2 className="break-words text-sm font-semibold text-gray-900">{user.full_name || user.username}</h2>
                    <p className="break-all">{user.email}</p>
                    <p>{zh ? "本金" : "Principal"} <span className="font-semibold tabular-nums text-gray-900">{usd(user.balance_usd || 0)}</span></p>
                </div>
                <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 font-semibold ${saved ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
                    <Icon aria-hidden className="h-3.5 w-3.5" />{saved ? (zh ? "已分配" : "Allocated") : (zh ? "未分配" : "Not allocated")}
                </span>
                {closeButton}
            </div>

            <div>
                <div className="mb-1 flex items-center gap-1.5">
                    <label htmlFor="allocation-platform">{zh ? "交易平台" : "Trading platform"}</label>
                    <InfoTip text={zh ? "更改平台不会影响股息。客户的股息基金在 Accounting 的 Client Accounts 页面选择。" : "Changing the platform does not affect dividends. The client's dividend fund is chosen in Accounting, under Client Accounts."} />
                </div>
                <input id="allocation-platform" type="text" list="allocation-platforms" autoComplete="off" value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder={zh ? "选择或输入平台" : "Choose or type a platform"} className="w-full" />
                <datalist id="allocation-platforms">{known.map((name) => <option key={name} value={name} />)}</datalist>
            </div>
            <label className="block">
                {zh ? "登入 ID" : "Login ID"}
                <input type="text" autoComplete="off" value={accountId} onChange={(e) => setAccountId(e.target.value)} className="mt-1 w-full" />
            </label>
            <div>
                <div className="mb-1 flex items-center gap-1.5">
                    <label htmlFor="allocation-password">{zh ? "密码" : "Password"}</label>
                    <InfoTip text={zh ? "密码以加密方式储存。仅供职员使用，客户看不到这些资料。" : "The password is stored encrypted. For staff use only. The client cannot see these details."} />
                </div>
                <div className="flex items-center gap-2">
                    <input id="allocation-password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder={zh ? "留空则保留已存密码" : "Leave blank to keep the saved password"} value={password} onChange={(e) => setPassword(e.target.value)} className="min-w-0 flex-1" />
                    <IconButton icon={showPassword ? EyeOff : Eye} label={showPassword ? (zh ? "隐藏密码" : "Hide password") : (zh ? "显示密码" : "Show password")} disabled={busy} onClick={togglePassword} />
                </div>
            </div>
            <label className="block">
                {zh ? "职员备注" : "Staff remarks"}
                <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="mt-1 w-full" />
            </label>
            <button type="submit" disabled={busy} className="nav-press min-h-11 w-full rounded-lg bg-gv-gold font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 lg:min-h-9">{zh ? "保存" : "Save"}</button>
        </form>
    );
}
