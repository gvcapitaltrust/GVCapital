"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";
import Navigation from "@/components/Navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/providers/AuthProvider";
import { CalendarCheck, ChartLine, FileText, KeyRound, LockOpen, Ticket, Upload, UserCheck } from "lucide-react";

// Where each stage sits on the desktop path, in % of the drawing. The curve in PATH passes through these points.
const STAGES = [
    { icon: UserCheck, spot: "md:left-[10%] md:top-[66%]" },
    { icon: Upload, spot: "md:left-[36%] md:top-[30%]" },
    { icon: CalendarCheck, spot: "md:left-[63%] md:top-[54%]" },
    { icon: LockOpen, spot: "md:left-[90%] md:top-[16%]" },
];
const PATH = "M10 66 C23 66 23 30 36 30 S50 54 63 54 S77 16 90 16";
const POINT_ICONS = [ChartLine, KeyRound, FileText];

const content = {
    en: {
        title: "From your first deposit to your monthly dividend",
        desc: "We manage investment funds for private clients in foreign exchange, shares and other markets.",
        stages: [
            ["Register", "Verify your identity with your MyKad or passport"],
            ["Deposit", "Pay by DuitNow Transfer and upload your payment slip"],
            ["Monthly dividends", "Credited to your account. Withdraw them at any time"],
            ["Principal unlocked", "6 to 12 months after your latest deposit"],
        ],
        open: "Open an Account",
        account: "My Account",
        services: "Our Services",
        referral: "You need a referral code from an existing client.",
        points: ["See fund results daily and monthly", "6-digit PIN for every withdrawal", "Download your monthly statements"],
        risk: "Dividend rates are targets and are not guaranteed.",
    },
    zh: {
        title: "从首次存款到每月股息",
        desc: "我们为私人客户管理投资资金，投资于外汇、股票及其他市场。",
        stages: [
            ["注册", "以身份证或护照完成身份验证"],
            ["存款", "以 DuitNow 转账，并上传付款单据"],
            ["每月股息", "存入您的户口，可随时提款"],
            ["本金解锁", "最近一次存款后的 6 至 12 个月"],
        ],
        open: "开设户口",
        account: "我的户口",
        services: "我们的服务",
        referral: "注册时需要现有客户的推荐码。",
        points: ["查看基金每日与每月表现", "每次提款须输入 6 位数 PIN 码", "下载每月结单"],
        risk: "股息率仅为目标，并非保证。",
    },
};

export default function HomeClient() {
    const { user } = useAuth();
    const router = useRouter();
    const lang = useSearchParams()?.get("lang") === "zh" ? "zh" : "en";
    const setLang = (next: "en" | "zh") => router.replace(`/?lang=${next}`, { scroll: false });
    const t = content[lang];

    useEffect(() => {
        const checkMaintenance = async () => {
            try {
                const { data } = await supabase.from('platform_settings').select('value').eq('key', 'maintenance_mode').single();
                if (data?.value === 'true') {
                    router.push('/maintenance');
                }
            } catch (err) {
                console.error("Maintenance check failed", err);
            }
        };
        checkMaintenance();
    }, [router]);

    return (
        <div className="flex min-h-screen flex-col bg-[#FAFAF8] text-sm text-gray-600">
            <Navigation lang={lang} setLang={setLang} />

            <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 pb-10 pt-28 sm:pt-32">
                <div className="max-w-2xl">
                    <h1 className="font-semibold text-gray-900">{t.title}</h1>
                    <p className="mt-1 leading-relaxed">{t.desc}</p>
                </div>

                <div className="relative mt-8 md:mt-2 md:h-80">
                    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="home-path absolute inset-0 hidden h-full w-full md:block">
                        <path d={PATH} fill="none" vectorEffect="non-scaling-stroke" strokeWidth={5} strokeLinecap="round" className="stroke-gv-gold/35" />
                    </svg>
                    <ol>
                        {t.stages.map(([title, desc], i) => {
                            const { icon: Icon, spot } = STAGES[i];
                            const last = i === STAGES.length - 1;
                            return (
                                <li key={title} className={`relative flex gap-4 pb-8 last:pb-0 md:absolute md:w-48 md:-translate-x-1/2 md:-translate-y-6 md:flex-col md:items-center md:gap-2 md:pb-0 md:text-center ${spot}`}>
                                    {!last && <span aria-hidden className="absolute bottom-0 left-[22px] top-0 w-1 bg-gv-gold/35 md:hidden" />}
                                    <span
                                        style={{ animationDelay: `${i * 0.3}s`, animationFillMode: "backwards" }}
                                        className={`animate-in fade-in zoom-in-90 relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-gv-gold ${last ? "bg-gv-gold text-white" : "bg-white text-gv-gold"}`}
                                    >
                                        <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                                    </span>
                                    <div>
                                        <h2 className="font-semibold text-gray-900">{title}</h2>
                                        <p className="text-xs leading-relaxed">{desc}</p>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                </div>

                <div className="mt-10 flex flex-col gap-3 md:mt-6 md:flex-row md:items-center">
                    <p className="flex flex-1 items-center gap-2">
                        {!user && <><Ticket aria-hidden className="h-5 w-5 shrink-0 text-gv-gold" strokeWidth={1.75} />{t.referral}</>}
                    </p>
                    <Link href={`/services?lang=${lang}`} className="nav-press order-last flex min-h-11 items-center justify-center rounded-lg border border-gray-300 bg-white px-5 font-semibold text-gray-900 hover:bg-gray-50 md:order-none lg:min-h-10">{t.services}</Link>
                    <Link href={user ? `/dashboard?lang=${lang}` : `/register?lang=${lang}`} className="nav-press flex min-h-11 items-center justify-center rounded-lg bg-gv-gold px-5 font-semibold text-white hover:bg-gv-gold/90 lg:min-h-10">{user ? t.account : t.open}</Link>
                </div>

                <ul className="mt-6 grid gap-3 border-t border-gray-200 pt-6 md:grid-cols-3">
                    {t.points.map((point, i) => {
                        const Icon = POINT_ICONS[i];
                        return <li key={point} className="flex items-center gap-3 text-gray-900"><Icon aria-hidden className="h-5 w-5 shrink-0 text-gv-gold" strokeWidth={1.75} />{point}</li>;
                    })}
                </ul>
                <p className="mt-6 text-xs">{t.risk}</p>
            </main>

            <GlobalFooter />
        </div>
    );
}
