"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";
import Navigation from "@/components/Navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/providers/AuthProvider";
import { ShieldCheck, TrendingUp, BarChart3, Lock, ArrowRight, Globe, Briefcase, Activity } from "lucide-react";

export default function HomeClient() {
    const { user, loading: authLoading } = useAuth();
    const router = useRouter();
    const searchParams = useSearchParams();
    const lang = searchParams?.get("lang") === "zh" ? "zh" : "en";
    const setLang = (next: "en" | "zh") => router.replace(`/?lang=${next}`, { scroll: false });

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

    const content = {
        en: {
            hero: {
                slogan: "Trust. Integrity. Service.",
                title: "GV Capital Trust",
                desc: "We manage investment funds for private clients and pay dividends monthly.",
                btnStart: "Open an Account",
                btnExplore: "Our Services",
            },
            about: {
                title: "About Us",
                subtitle: "Investment management for private clients",
                desc1: "You choose an investment plan. Our team manages the funds on your behalf.",
                desc2: "We invest in foreign exchange, shares and other markets. You can check your balance, dividends and statements online at any time. Dividend rates are targets and are not guaranteed.",
                stats: { clients: "Investment plans", volume: "Lock-in period", uptime: "Dividend payment" }
            },
            services: {
                title: "Our Services",
                items: [
                    { title: "Fund Management", desc: "Our team manages your funds according to the plan you choose." },
                    { title: "Monthly Dividends", desc: "Dividends are credited to your account every month." },
                    { title: "Fund Performance", desc: "See the daily and monthly results of the fund you are invested in." },
                    { title: "Account Security", desc: "Identity verification for every client, and a 6-digit PIN for every withdrawal." }
                ]
            },
            process: {
                title: "How It Works",
                steps: [
                    { title: "Register", desc: "Open an account and verify your identity with your MyKad or passport." },
                    { title: "Deposit", desc: "Transfer USDT, then upload your receipt." },
                    { title: "Choose a Plan", desc: "Your deposit amount decides your plan and dividend rate." },
                    { title: "Receive Dividends", desc: "Dividends are credited monthly. You can withdraw them at any time." }
                ]
            },
            cta: {
                join: "Open an Account",
                desc: "You need a referral code from an existing client to register.",
                btn: "Register Now"
            }
        },
        zh: {
            hero: {
                slogan: "信任 · 诚信 · 服务",
                title: "GV 资本信托",
                desc: "我们为私人客户管理投资资金，并每月派发股息。",
                btnStart: "开设户口",
                btnExplore: "我们的服务",
            },
            about: {
                title: "关于我们",
                subtitle: "为私人客户管理投资",
                desc1: "您选择投资配套，由我们的团队代您管理资金。",
                desc2: "我们投资于外汇、股票及其他市场。您可随时上网查看结余、股息与结单。股息率仅为目标，并非保证。",
                stats: { clients: "投资配套", volume: "锁定期", uptime: "股息派发" }
            },
            services: {
                title: "我们的服务",
                items: [
                    { title: "基金管理", desc: "我们的团队按照您选择的配套管理资金。" },
                    { title: "每月股息", desc: "股息每月存入您的户口。" },
                    { title: "基金表现", desc: "查看您所投资基金的每日与每月表现。" },
                    { title: "户口安全", desc: "每位客户须通过身份验证，每次提款须输入 6 位数 PIN 码。" }
                ]
            },
            process: {
                title: "运作流程",
                steps: [
                    { title: "注册", desc: "开设户口，并以身份证或护照完成身份验证。" },
                    { title: "存款", desc: "以 USDT 转账，然后上传收据。" },
                    { title: "选择配套", desc: "您的存款金额决定您的配套与股息率。" },
                    { title: "收取股息", desc: "股息每月入账，可随时提款。" }
                ]
            },
            cta: {
                join: "开设户口",
                desc: "注册时需要现有客户的推荐码。",
                btn: "立即注册"
            }
        }
    };

    const t = content[lang];
    const targetLink = user ? `/dashboard?lang=${lang}` : `/register?lang=${lang}`;

    return (
        <main className="min-h-screen bg-[#FAFAF8] text-gray-900 selection:bg-gv-gold selection:text-black flex flex-col overflow-x-hidden font-sans">
            <Navigation lang={lang} setLang={setLang} />

            {/* --- HERO SECTION --- */}
            <section className="relative flex flex-col items-center justify-center min-h-[90vh] pt-32 pb-20 px-6 text-center bg-[#FAFAF8]">
                {/* Background Decor */}
                <div className="absolute top-1/2 left-1/2 -z-10 h-[400px] w-[400px] sm:h-[600px] sm:w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gv-gold/10 blur-[100px] sm:blur-[150px]"></div>
                <div className="absolute top-1/4 right-1/4 -z-10 h-[300px] w-[300px] rounded-full bg-blue-500/5 blur-[100px]"></div>

                <div className="animate-in fade-in slide-in-from-bottom-8 duration-1000 max-w-5xl mx-auto z-10">
                    <div className="mx-auto inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-gray-200 mb-8 backdrop-blur-md">
                        <span className="h-2 w-2 rounded-full bg-gv-gold animate-pulse"></span>
                        <h2 className="text-xs font-extrabold uppercase tracking-[0.3em] text-gray-700">
                            {t.hero.slogan}
                        </h2>
                    </div>

                    <h1 className="mb-6 text-sm font-extrabold uppercase tracking-tighter leading-tight text-gray-900">
                        <span className="block text-gray-900 uppercase">{t.hero.title}</span>
                    </h1>
                    
                    <p className="mx-auto mb-10 max-w-2xl text-sm leading-relaxed text-gray-600 font-medium">
                        {t.hero.desc}
                    </p>

                    <div className="flex flex-col gap-4 sm:flex-row justify-center items-center px-4">
                        <Link
                            href={targetLink}
                            style={{ opacity: authLoading ? 0.5 : 1 }}
                            className="group w-full sm:w-auto relative inline-flex items-center justify-center overflow-hidden rounded-full bg-gv-gold px-10 py-4 text-sm font-extrabold text-white transition-all hover:pr-14 active:scale-95 shadow-[0_0_40px_rgba(127,100,10,0.3)] hover:shadow-[0_0_60px_rgba(127,100,10,0.5)]"
                        >
                            <span className="relative z-10 uppercase tracking-widest">{t.hero.btnStart}</span>
                            <ArrowRight className="absolute right-5 h-5 w-5 -translate-x-4 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
                        </Link>
                        
                        <a href="#about" className="w-full sm:w-auto rounded-full border border-gray-200 bg-white px-10 py-4 text-sm font-extrabold text-gray-900 hover:bg-gray-100 transition-all active:scale-95 uppercase tracking-widest group flex items-center justify-center gap-2">
                            {t.hero.btnExplore}
                        </a>
                    </div>
                </div>
            </section>

            {/* --- ABOUT / WHAT WE DO --- */}
            <section id="about" className="py-24 relative z-10 bg-white border-y border-gray-200">
                <div className="max-w-7xl mx-auto px-6 lg:px-12 grid lg:grid-cols-2 gap-16 items-center">
                    <div>
                        <h3 className="text-gv-gold text-xs font-extrabold uppercase tracking-[0.2em] mb-3">{t.about.title}</h3>
                        <h2 className="text-sm font-extrabold mb-4 leading-tight">{t.about.subtitle}</h2>
                        <p className="text-gray-600 text-sm mb-6 leading-relaxed">
                            {t.about.desc1}
                        </p>
                        <p className="text-gray-600 text-sm leading-relaxed mb-10">
                            {t.about.desc2}
                        </p>
                        
                        {/* Stats mini-grid */}
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-8 border-t border-gray-200">
                            <div>
                                <div className="text-sm font-semibold text-gray-900 mb-0.5">4</div>
                                <div className="text-xs text-gray-600 font-bold">{t.about.stats.clients}</div>
                            </div>
                            <div>
                                <div className="text-sm font-semibold text-gray-900 mb-0.5">{lang === "zh" ? "6 至 12 个月" : "6 to 12 months"}</div>
                                <div className="text-xs text-gray-600 font-bold">{t.about.stats.volume}</div>
                            </div>
                            <div className="hidden sm:block">
                                <div className="text-sm font-semibold text-gray-900 mb-0.5">{lang === "zh" ? "每月" : "Monthly"}</div>
                                <div className="text-xs text-gray-600 font-bold">{t.about.stats.uptime}</div>
                            </div>
                        </div>
                    </div>
                    
                    <div className="relative">
                        <div className="aspect-square rounded-2xl bg-gray-50 border border-gray-200 p-2 relative overflow-hidden flex items-center justify-center shadow-xl">
                            {/* Decorative Central Element */}
                            <div className="relative h-64 w-64 rounded-full border border-gv-gold/30 flex items-center justify-center animate-[spin_60s_linear_infinite]">
                                <div className="absolute h-full w-full rounded-full border-t-2 border-gv-gold/80 animate-[spin_10s_linear_infinite]"></div>
                                <div className="h-48 w-48 rounded-full bg-gv-gold/5 border border-gv-gold/20 flex items-center justify-center backdrop-blur-md">
                                    <Globe className="h-24 w-24 text-gv-gold opacity-80" strokeWidth={1} />
                                </div>
                            </div>
                            
                            {/* Floating cards */}
                            <div className="absolute top-10 left-10 bg-white backdrop-blur-md border border-gray-200 p-4 rounded-2xl flex items-center gap-4 animate-[bounce_4s_infinite] shadow-lg">
                                <div className="bg-green-500/20 p-2 rounded-lg text-green-700"><TrendingUp size={24} /></div>
                                <div><div className="text-sm font-bold text-gray-900">{lang === "zh" ? "每月股息" : "Dividends"}</div><div className="text-xs text-gray-600">{lang === "zh" ? "存入户口" : "Paid monthly"}</div></div>
                            </div>
                            <div className="absolute bottom-10 right-10 bg-white backdrop-blur-md border border-gray-200 p-4 rounded-2xl flex items-center gap-4 animate-[bounce_5s_infinite_reverse] shadow-lg">
                                <div className="bg-gv-gold/20 p-2 rounded-lg text-gv-gold"><ShieldCheck size={24} /></div>
                                <div><div className="text-sm font-bold text-gray-900">{lang === "zh" ? "PIN 码" : "6-digit PIN"}</div><div className="text-xs text-gray-600">{lang === "zh" ? "每次提款" : "For withdrawals"}</div></div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* --- CORE OFFERINGS --- */}
            <section className="py-24 relative z-10 bg-[#FAFAF8]">
                <div className="max-w-7xl mx-auto px-6 lg:px-12 text-center">
                    <h2 className="text-sm font-extrabold mb-12">{t.services.title}</h2>
                    
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {t.services.items.map((item, idx) => {
                            const icons = [<Briefcase key={0} />, <BarChart3 key={1} />, <Activity key={2} />, <Lock key={3} />];
                            return (
                                <div key={idx} className="group rounded-2xl border border-gray-200 bg-white p-6 text-left transition-all hover:bg-gray-50 hover:border-gv-gold/30 hover:-translate-y-2 duration-500">
                                    <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-gv-gold group-hover:bg-gv-gold/20 group-hover:scale-110 transition-all">
                                        {icons[idx]}
                                    </div>
                                    <h3 className="mb-3 text-sm font-bold text-gray-900">{item.title}</h3>
                                    <p className="text-gray-600 text-sm leading-relaxed">
                                        {item.desc}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* --- HOW IT WORKS (Process Timeline) --- */}
            <section className="py-24 relative z-10 bg-white border-y border-gray-200">
                <div className="max-w-7xl mx-auto px-6 lg:px-12">
                    <div className="text-center max-w-2xl mx-auto mb-12">
                        <h2 className="text-sm font-extrabold mb-4">{t.process.title}</h2>
                    </div>
                    
                    <div className="grid md:grid-cols-4 gap-8 relative">
                        {/* Connecting Line (Desktop) */}
                        <div className="hidden md:block absolute top-[28px] left-[10%] right-[10%] h-[2px] bg-gradient-to-r from-gv-gold/0 via-gv-gold/30 to-gv-gold/0 z-0"></div>

                        {t.process.steps.map((step, idx) => (
                            <div key={idx} className="relative z-10 flex flex-col items-center text-center">
                                <div className="h-14 w-14 rounded-full bg-gray-50 border-2 border-gv-gold/50 flex items-center justify-center text-sm font-semibold text-gv-gold mb-6 shadow-[0_0_20px_rgba(127,100,10,0.2)]">
                                    {idx + 1}
                                </div>
                                <h3 className="text-sm font-bold text-gray-900 mb-2">{step.title}</h3>
                                <p className="text-gray-600 text-sm leading-relaxed px-4">{step.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </section>


            {/* --- CTA BOTTOM --- */}
            <section className="py-32 relative z-10 border-t border-gray-200 overflow-hidden">
                <div className="absolute inset-0 bg-gv-gold/5"></div>
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-full max-w-5xl h-64 bg-gv-gold/10 blur-[100px] rounded-full"></div>
                
                <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
                    <h2 className="text-sm font-extrabold mb-4 uppercase tracking-tight">{t.cta.join}</h2>
                    <p className="text-sm text-gray-600 mb-8">{t.cta.desc}</p>
                    <Link
                        href={targetLink}
                        style={{ opacity: authLoading ? 0.5 : 1 }}
                        className="inline-flex items-center justify-center rounded-full bg-gv-gold px-12 py-3.5 text-sm font-extrabold uppercase tracking-widest text-white transition-all hover:scale-105 active:scale-95 shadow-[0_0_30px_rgba(127,100,10,0.4)]"
                    >
                        {t.cta.btn}
                    </Link>
                </div>
            </section>

            <GlobalFooter />
        </main>
    );
}

