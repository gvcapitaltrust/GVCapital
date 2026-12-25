"use client";

import React, { useState, useEffect, Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";
import Navigation from "@/components/Navigation";
import { Briefcase, BarChart3, Globe, ShieldCheck, ChevronRight } from "lucide-react";

function ServicesClient() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const initialLang = searchParams?.get("lang") === "zh" ? "zh" : "en";
    const [lang, setLang] = useState<"en" | "zh">(initialLang);

    // Sync URL when lang changes
    useEffect(() => {
        const currentUrlLang = searchParams?.get("lang");
        if (currentUrlLang !== lang) {
            router.replace(`?lang=${lang}`, { scroll: false });
        }
    }, [lang, router, searchParams]);

    const content = {
        en: {
            hero: {
                title: "Our Services",
                subtitle: "What we do with your funds, and how you are paid."
            },
            services: [
                {
                    icon: <Briefcase className="h-8 w-8" />,
                    title: "Fund Management",
                    desc: "You give us authority to manage your funds under the client agreement. Our team decides where the funds are invested and records the results.",
                    features: ["Managed on your behalf", "Signed client agreement", "Fund results shown online"]
                },
                {
                    icon: <BarChart3 className="h-8 w-8" />,
                    title: "Monthly Dividends",
                    desc: "Dividends are credited to your account every month. The target rate is 3% to 6% a month, depending on your plan. Rates are targets and are not guaranteed.",
                    features: ["Rate depends on your plan", "Withdraw by bank transfer or USDT", "Monthly statements in PDF"]
                },
                {
                    icon: <Globe className="h-8 w-8" />,
                    title: "Foreign Exchange and Share Trading",
                    desc: "Funds are traded in foreign exchange, shares and derivatives. These markets are high risk. Prices can fall quickly and you may lose money.",
                    features: ["Foreign exchange", "Shares and derivatives", "Other investments"]
                },
                {
                    icon: <ShieldCheck className="h-8 w-8" />,
                    title: "Deposits and Withdrawals",
                    desc: "Your principal is locked in for 6 or 12 months, counted from your latest deposit. Withdrawing principal earlier costs a 40% penalty. Dividends can be withdrawn at any time.",
                    features: ["Identity verification", "6-digit PIN for withdrawals", "Each request checked by our staff"]
                }
            ],
            cta: {
                title: "Open an Account",
                desc: "You need a referral code from an existing client to register.",
                btn: "Register Now"
            }
        },
        zh: {
            hero: {
                title: "我们的服务",
                subtitle: "我们如何管理您的资金，以及如何派发股息。"
            },
            services: [
                {
                    icon: <Briefcase className="h-8 w-8" />,
                    title: "基金管理",
                    desc: "您根据客户协议授权我们管理资金。由我们的团队决定投资方向，并记录表现。",
                    features: ["代您管理", "签署客户协议", "可上网查看基金表现"]
                },
                {
                    icon: <BarChart3 className="h-8 w-8" />,
                    title: "每月股息",
                    desc: "股息每月存入您的户口。目标股息率为每月 3% 至 6%，依配套而定。股息率仅为目标，并非保证。",
                    features: ["股息率依配套而定", "可经银行转账或 USDT 提款", "每月 PDF 结单"]
                },
                {
                    icon: <Globe className="h-8 w-8" />,
                    title: "外汇与股票交易",
                    desc: "资金用于外汇、股票及衍生品交易。这些市场风险高，价格可能急跌，您可能蒙受亏损。",
                    features: ["外汇", "股票与衍生品", "其他投资"]
                },
                {
                    icon: <ShieldCheck className="h-8 w-8" />,
                    title: "存款与提款",
                    desc: "本金锁定期为 6 或 12 个月，由最近一次存款起计算。提前提取本金须付 40% 罚金。股息可随时提款。",
                    features: ["身份验证", "提款须输入 6 位数 PIN 码", "每项申请由职员审核"]
                }
            ],
            cta: {
                title: "开设户口",
                desc: "注册时需要现有客户的推荐码。",
                btn: "立即注册"
            }
        }
    };

    const t = content[lang];

    return (
        <div className="min-h-screen bg-[#FAFAF8] flex flex-col font-sans text-gray-900 selection:bg-gv-gold selection:text-white overflow-x-hidden">
            <Navigation lang={lang} setLang={setLang} />

            <main className="flex-1 w-full pt-32 pb-20">
                {/* Hero */}
                <div className="max-w-4xl mx-auto px-6 sm:px-12 text-center mb-24 relative z-10">
                    <div className="mx-auto inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-gray-200 mb-8 backdrop-blur-md shadow-sm">
                        <span className="h-2 w-2 rounded-full bg-gv-gold animate-pulse"></span>
                        <h2 className="text-xs font-extrabold uppercase tracking-[0.3em] text-gray-700">GV CAPITAL TRUST</h2>
                    </div>
                    <h1 className="text-sm font-extrabold uppercase tracking-tighter text-gray-900 mb-6">{t.hero.title}</h1>
                    <p className="text-sm text-gray-600 font-medium leading-relaxed max-w-3xl mx-auto">{t.hero.subtitle}</p>
                </div>

                {/* Services Grid */}
                <div className="max-w-7xl mx-auto px-6 lg:px-12 grid md:grid-cols-2 gap-8 mb-32 relative z-10">
                    {/* Decor Blur */}
                    <div className="absolute top-1/2 left-1/2 -z-10 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gv-gold/5 blur-[120px]"></div>

                    {t.services.map((svc, idx) => (
                        <div key={idx} className="bg-white border border-gray-100 p-6 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.03)] hover:shadow-[0_20px_80px_rgba(127,100,10,0.1)] transition-all duration-500 group flex flex-col h-full">
                            <div className="h-16 w-16 bg-gray-50 rounded-2xl flex items-center justify-center text-gv-gold mb-8 group-hover:scale-110 group-hover:bg-gv-gold/10 transition-all">
                                {svc.icon}
                            </div>
                            <h3 className="text-sm font-extrabold uppercase tracking-tight text-gray-900 mb-4">{svc.title}</h3>
                            <p className="text-gray-600 leading-relaxed font-medium mb-8 flex-grow">{svc.desc}</p>
                            <ul className="space-y-3 pt-6 border-t border-gray-100">
                                {svc.features.map((feat, fIdx) => (
                                    <li key={fIdx} className="flex items-center gap-3 text-xs font-semibold text-gray-900">
                                        <div className="h-4 w-4 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-700">
                                            <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                                        </div>
                                        {feat}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>

                {/* Bottom CTA */}
                <div className="max-w-4xl mx-auto px-6 text-center">
                    <h2 className="text-sm font-extrabold mb-4 uppercase tracking-tight">{t.cta.title}</h2>
                    <p className="text-gray-600 mb-8 max-w-xl mx-auto">{t.cta.desc}</p>
                    <Link
                        href={`/register?lang=${lang}`}
                        className="inline-flex items-center justify-center rounded-full bg-gv-gold px-10 py-4 text-sm font-extrabold uppercase tracking-widest text-white transition-all hover:scale-105 active:scale-95 shadow-[0_0_30px_rgba(127,100,10,0.4)]"
                    >
                        {t.cta.btn} <ChevronRight className="ml-2 h-4 w-4" />
                    </Link>
                </div>
            </main>

            <GlobalFooter />
        </div>
    );
}

export default function ServicesPage() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <ServicesClient />
        </Suspense>
    );
}
