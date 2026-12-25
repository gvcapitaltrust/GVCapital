"use client";

import { Check, Copy, Link2, Share2, Users } from "lucide-react";
import { inLang, notify } from "@/components/Feedback";
import IconButton from "@/components/IconButton";
import InfoTip from "@/components/InfoTip";
import PageSkeleton from "@/components/PageSkeleton";
import { usePaged } from "@/components/Pager";
import { formatDate } from "@/lib/dateUtils";
import { getTierByAmount } from "@/lib/tierUtils";
import { useSettings } from "@/providers/SettingsProvider";
import { useUser } from "@/providers/UserProvider";
import { usd } from "../usd";

interface Friend {
    id: string;
    full_name: string | null;
    username: string | null;
    balance: number | string | null;
    balance_usd: number | string | null;
    is_verified: boolean | null;
    created_at: string;
}

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join("");

const card = "min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4";

const copy = (text: string, done: string) => navigator.clipboard.writeText(text).then(
    () => notify(done, "success"),
    () => notify(inLang("Could not copy. Please select your referral code and copy it.", "无法复制，请手动选择您的推荐码复制。")));

export default function ReferralsClient({ lang }: { lang: "en" | "zh" }) {
    const zh = lang === "zh";
    const { userProfile, referredUsers, referredTotalCapital, loading } = useUser();
    const { forexRate } = useSettings();
    const friends = (referredUsers as Friend[])
        .map((f) => ({ ...f, usd: Number(f.balance_usd) || Number(f.balance || 0) / forexRate }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    const { pageRows, pager } = usePaged(friends, lang);

    if (loading) return <PageSkeleton />;

    const code = userProfile?.username || "";
    const link = () => `${window.location.origin}/register?ref=${encodeURIComponent(code)}&lang=${lang}`;
    const share = () => {
        const text = zh ? `使用我的链接注册 GV Capital Trust：${link()}` : `Join GV Capital Trust using my link: ${link()}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    };

    const steps = [
        { name: zh ? "已注册" : "Joined", done: () => true },
        { name: zh ? "已验证" : "Verified", done: (f: (typeof friends)[number]) => f.is_verified === true },
        { name: zh ? "已投资" : "Invested", done: (f: (typeof friends)[number]) => f.usd > 0 },
    ];

    return (
        <div className="mx-auto max-w-5xl space-y-3 text-xs text-gray-600 animate-in fade-in duration-300">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <h1 className="text-sm font-semibold text-gray-900">{zh ? "推荐朋友" : "Referrals"}</h1>
                    <InfoTip text={zh ? "您的朋友需要您的推荐码才能注册。" : "Your friend needs your referral code to register."} />
                </div>
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <p className="min-w-0 flex-1 break-words sm:flex-none">{zh ? "您的推荐码：" : "Your referral code: "}<span className="select-all text-sm font-semibold text-gv-gold">{code || "-"}</span></p>
                    <IconButton icon={Copy} label={zh ? "复制推荐码" : "Copy code"} disabled={!code} onClick={() => copy(code, zh ? "推荐码已复制" : "Code copied")} />
                    <IconButton icon={Link2} label={zh ? "复制链接" : "Copy link"} disabled={!code} onClick={() => copy(link(), zh ? "链接已复制" : "Link copied")} />
                    <button type="button" disabled={!code} onClick={share} className="nav-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-gv-gold px-3 text-xs font-semibold text-white hover:bg-gv-gold/90 disabled:opacity-40 sm:w-auto lg:min-h-8">
                        <Share2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />{zh ? "分享到 WhatsApp" : "Share on WhatsApp"}
                    </button>
                </div>
            </div>

            <section className={card}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h2 className="text-sm font-semibold text-gray-900">{zh ? `已推荐 ${friends.length} 位朋友` : `${friends.length} ${friends.length === 1 ? "friend" : "friends"} referred`}</h2>
                    <p>{zh ? "朋友总结余 " : "Friends' total balance "}<span className="text-sm font-semibold tabular-nums text-gray-900">{usd(referredTotalCapital)}</span></p>
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-3">
                    {steps.map(({ name, done }) => {
                        const count = friends.filter(done).length;
                        return (
                            <div key={name} className="min-w-0">
                                <dt>{name}</dt>
                                <dd className="text-sm font-semibold tabular-nums text-gray-900">{count}
                                    <span aria-hidden className="mt-1 block h-2 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full bg-gv-gold" style={{ width: `${friends.length ? (count / friends.length) * 100 : 0}%` }} /></span>
                                </dd>
                            </div>
                        );
                    })}
                </dl>
            </section>

            <section className={card}>
                <h2 className="text-sm font-semibold text-gray-900">{zh ? "我的推荐" : "My referrals"}</h2>
                {friends.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 py-8 text-center">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><Users aria-hidden className="h-6 w-6" strokeWidth={1.75} /></span>
                        <p className="text-sm font-semibold text-gray-900">{zh ? "暂无推荐记录" : "No referrals yet"}</p>
                        <p>{zh ? "分享您的链接，朋友注册后会显示在这里。" : "Share your link. Friends appear here after they register."}</p>
                    </div>
                ) : (
                    <ul className="mt-1 divide-y divide-gray-100">
                        {pageRows.map((f) => { const plan = getTierByAmount(f.usd); return (
                            <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                                <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto sm:flex-1">
                                    <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gv-gold/10 font-semibold uppercase text-gv-gold">{initials(f.full_name || f.username || "?")}</span>
                                    <div className="min-w-0">
                                        <p className="break-words text-sm font-semibold text-gray-900">{f.full_name || (zh ? "未提供姓名" : "Name not given")}</p>
                                        <p className="break-words">@{f.username}{zh ? "，注册日期：" : ", joined "}{formatDate(f.created_at)}</p>
                                    </div>
                                </div>
                                <ol className="flex items-start">
                                    {steps.map(({ name, done }, i) => {
                                        const ok = done(f);
                                        return (
                                            <li key={name} className={`relative w-14 text-center ${ok ? "text-gray-900" : ""}`}>
                                                {i > 0 && <span aria-hidden className={`absolute right-1/2 top-2 h-0.5 w-full ${ok ? "bg-emerald-700" : "bg-gray-200"}`} />}
                                                <span aria-hidden className={`relative z-10 mx-auto flex h-4 w-4 items-center justify-center rounded-full ${ok ? "bg-emerald-700 text-white" : "border border-gray-400 bg-white"}`}>{ok && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                                                {name}{!ok && <span className="sr-only">{zh ? "：未完成" : ": not yet"}</span>}
                                            </li>
                                        );
                                    })}
                                </ol>
                                <p className="ml-auto text-right text-sm font-semibold tabular-nums text-gray-900 sm:w-32"><span className="sr-only">{zh ? "结余 " : "Balance "}</span>{usd(f.usd)}{plan.id !== "none" && <span className="block text-xs font-normal text-gray-600">{zh ? `${plan.name} 配套` : `${plan.name} plan`}</span>}</p>
                            </li>
                        ); })}
                    </ul>
                )}
                {pager}
            </section>
        </div>
    );
}
