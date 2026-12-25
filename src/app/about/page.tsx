"use client";

import React, { useState, useEffect, Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";
import Navigation from "@/components/Navigation";
import { Shield, Target, Award, Users, ChevronRight } from "lucide-react";

function AboutClient() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const initialLang = searchParams?.get("lang") === "zh" ? "zh" : "en";
    const [lang, setLang] = useState<"en" | "zh">(initialLang);

    useEffect(() => {
        const currentUrlLang = searchParams?.get("lang");
        if (currentUrlLang !== lang) {
            router.replace(`?lang=${lang}`, { scroll: false });
        }
    }, [lang, router, searchParams]);

    const content = {
        en: {
            hero: {
                title: "About Us",
                subtitle: "We manage investment funds for private clients."
            },
            story: {
                title: "Who We Are",
                desc1: "GV Capital Trust is a private investment company. We manage funds on behalf of our clients under a signed client agreement.",
                desc2: "Funds are invested in foreign exchange, shares and other markets. Each client is placed under an investment plan based on the amount deposited.",
                desc3: "We are not a licensed bank, and deposits are not protected like a bank deposit. Investments carry risk and you may lose part or all of your principal."
            },
            values: [
                {
                    icon: <Shield className="h-6 w-6" />,
                    title: "Account Security",
                    desc: "We verify the identity of every client. Every withdrawal needs a 6-digit PIN and approval by our staff."
                },
                {
                    icon: <Target className="h-6 w-6" />,
                    title: "Fund Management",
                    desc: "Our team makes the investment decisions and records the results of each fund."
                },
                {
                    icon: <Award className="h-6 w-6" />,
                    title: "Investment Plans",
                    desc: "There are four plans: Silver, Gold, Platinum and VVIP. The dividend rate and lock-in period depend on the plan."
                },
                {
                    icon: <Users className="h-6 w-6" />,
                    title: "By Referral Only",
                    desc: "New clients need a referral code from an existing client to open an account."
                }
            ],
            cta: {
                title: "Open an Account",
                btn: "Register Now"
            }
        },
        zh: {
            hero: {
                title: "关于我们",
                subtitle: "我们为私人客户管理投资资金。"
            },
            story: {
                title: "公司简介",
                desc1: "GV 资本信托是一家私人投资公司。我们根据已签署的客户协议，代客户管理资金。",
                desc2: "资金投资于外汇、股票及其他市场。每位客户按存款金额归入相应的投资配套。",
                desc3: "我们并非持牌银行，存入的资金不享有银行存款的保障。投资涉及风险，您可能损失部分或全部本金。"
            },
            values: [
                {
                    icon: <Shield className="h-6 w-6" />,
                    title: "户口安全",
                    desc: "我们核实每位客户的身份。每次提款须输入 6 位数 PIN 码，并由职员批准。"
                },
                {
                    icon: <Target className="h-6 w-6" />,
                    title: "基金管理",
                    desc: "由我们的团队作出投资决定，并记录每个基金的表现。"
                },
                {
                    icon: <Award className="h-6 w-6" />,
                    title: "投资配套",
                    desc: "共有四种配套：Silver、Gold、Platinum 与 VVIP。股息率与锁定期依配套而定。"
                },
                {
                    icon: <Users className="h-6 w-6" />,
                    title: "仅限推荐",
                    desc: "新客户需要现有客户的推荐码才能开设户口。"
                }
            ],
            cta: {
                title: "开设户口",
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
                    <p className="text-sm text-gray-600 font-medium leading-relaxed max-w-2xl mx-auto">{t.hero.subtitle}</p>
                </div>

                {/* The Story & Values */}
                <div className="max-w-7xl mx-auto px-6 lg:px-12 grid lg:grid-cols-2 gap-16 mb-24 items-center">
                    {/* Story Text */}
                    <div className="space-y-6">
                        <h2 className="text-sm font-extrabold uppercase tracking-tight text-gray-900 mb-8">{t.story.title}</h2>
                        <p className="text-gray-600 leading-relaxed font-medium md:text-sm">{t.story.desc1}</p>
                        <p className="text-gray-600 leading-relaxed font-medium md:text-sm">{t.story.desc2}</p>
                        <div className="pl-6 border-l-4 border-gv-gold py-2 mt-4">
                            <p className="text-gray-900 font-bold leading-relaxed">{t.story.desc3}</p>
                        </div>
                    </div>

                    {/* Values Grid */}
                    <div className="grid sm:grid-cols-2 gap-6">
                        {t.values.map((val, idx) => (
                            <div key={idx} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-[0_20px_40px_rgba(0,0,0,0.02)] hover:border-gv-gold/30 hover:-translate-y-1 transition-all duration-300">
                                <div className="h-12 w-12 rounded-xl bg-gv-gold/10 text-gv-gold flex items-center justify-center mb-6">
                                    {val.icon}
                                </div>
                                <h3 className="text-sm font-extrabold uppercase tracking-widest text-gray-900 mb-3">{val.title}</h3>
                                <p className="text-sm text-gray-600 leading-relaxed font-medium">{val.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Call to action */}
                <div className="max-w-4xl mx-auto px-6 text-center mt-32 relative">
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-gv-gold/10 blur-[80px] -z-10 rounded-full"></div>
                    <h2 className="text-sm font-extrabold mb-8 uppercase tracking-tight">{t.cta.title}</h2>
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

export default function AboutPage() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <AboutClient />
        </Suspense>
    );
}
