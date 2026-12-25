"use client";

import React, { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";

function RiskClient() {
    const searchParams = useSearchParams();
    const lang = searchParams?.get("lang") === "zh" ? "zh" : "en";

    const content = {
        en: {
            title: "Risk Disclosure",
            subtitle: "Please read this before you invest",
            lastUpdated: "Last Updated: 24 December 2026",
            sections: [
                {
                    title: "1. High-Risk Investments",
                    body: "We invest in foreign exchange, derivatives and private equity. Their prices can rise and fall sharply, and there is a significant risk that you will lose capital."
                },
                {
                    title: "2. No Guarantee of Returns",
                    body: "The dividend rates shown, such as 3% to 6% a month depending on your plan, are targets only. They are speculative, are based on past trading results and are not guaranteed. Past performance does not indicate future results."
                },
                {
                    title: "3. Market Risk and Lock-in Period",
                    body: "Economic events, sudden market falls, changes in regulation or political events can severely reduce the value of investments. Your principal is locked in for 6 to 12 months. If you withdraw it during that period, you pay a 40% penalty."
                },
                {
                    title: "4. Your Declaration",
                    body: "By investing with GV Capital Trust, you confirm that you are using money you can afford to lose, and that you have enough financial knowledge to understand and bear these risks."
                }
            ],
            back: "Back to Home"
        },
        zh: {
            title: "风险披露",
            subtitle: "投资前请先阅读",
            lastUpdated: "最后更新：2026 年 12 月 24 日",
            sections: [
                {
                    title: "1. 高风险投资",
                    body: "我们投资于外汇、衍生品与私募股权。这些投资的价格可能大起大落，您有很大风险损失本金。"
                },
                {
                    title: "2. 无收益保证",
                    body: "所示股息率（例如依配套每月 3% 至 6%）仅为目标。这些目标属投机性质，根据过往交易结果订立，并非保证。过往表现并不代表未来结果。"
                },
                {
                    title: "3. 市场风险与锁定期",
                    body: "经济事件、市场急跌、监管政策改变或政治局势，都可能使投资价值大幅下跌。您的本金锁定期为 6 至 12 个月，如在期内提取，须付 40% 罚金。"
                },
                {
                    title: "4. 您的声明",
                    body: "投资于 GV 资本信托，即表示您确认所用的是您能承受损失的资金，并具备足够的金融知识以了解及承担这些风险。"
                }
            ],
            back: "返回主页"
        }
    };

    const t = content[lang];

    return (
        <div className="min-h-screen bg-[#FAFAF8] flex flex-col font-sans text-gray-900 selection:bg-gv-gold selection:text-white">
            <header className="fixed top-0 left-0 right-0 h-20 bg-[#FAFAF8]/90 backdrop-blur-md border-b border-gray-200 z-50 flex items-center justify-between px-6 lg:px-12">
                <Link href={`/?lang=${lang}`} className="flex items-center gap-3 group">
                    <img src="/logo.png" alt="GV Capital" className="h-[40px] w-auto object-contain group-hover:opacity-80 transition-opacity" />
                </Link>
                <div className="flex gap-4">
                    <Link href={`?lang=en`} className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${lang === 'en' ? 'border-gv-gold text-gv-gold bg-gv-gold/5' : 'border-transparent text-gray-600 hover:text-gray-900'}`}>ENG</Link>
                    <Link href={`?lang=zh`} className={`text-xs font-semibold px-3 py-1.5 rounded-full border ${lang === 'zh' ? 'border-gv-gold text-gv-gold bg-gv-gold/5' : 'border-transparent text-gray-600 hover:text-gray-900'}`}>中文</Link>
                </div>
            </header>

            <main className="flex-1 w-full max-w-4xl mx-auto pt-32 pb-20 px-6 sm:px-12">
                <div className="mb-12">
                    <div className="w-12 h-1 bg-gv-gold mb-8"></div>
                    <h1 className="text-sm font-extrabold uppercase tracking-tighter text-gray-900 mb-4">{t.title}</h1>
                    <p className="text-sm text-gray-600 font-medium mb-2">{t.subtitle}</p>
                    <p className="text-xs font-bold text-gray-600">{t.lastUpdated}</p>
                </div>

                <div className="space-y-12 bg-white border border-gray-200 rounded-2xl p-6 shadow-[0_10px_40px_rgba(0,0,0,0.03)]">
                    {t.sections.map((sec, idx) => (
                        <div key={idx} className="space-y-4">
                            <h2 className="text-sm font-extrabold uppercase tracking-widest text-gray-900 flex items-center gap-3">
                                <span className="text-gv-gold">|</span> {sec.title}
                            </h2>
                            <p className="text-gray-600 leading-relaxed font-medium md:pl-4">{sec.body}</p>
                        </div>
                    ))}
                </div>

                <div className="mt-12 flex justify-center">
                    <Link href={`/?lang=${lang}`} className="inline-flex items-center gap-3 px-8 py-4 bg-gray-900 text-white rounded-2xl hover:bg-gv-gold hover:text-white hover:shadow-xl transition-all font-extrabold text-xs uppercase tracking-widest">
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" /></svg>
                        {t.back}
                    </Link>
                </div>
            </main>

            <GlobalFooter />
        </div>
    );
}

export default function RiskPage() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <RiskClient />
        </Suspense>
    );
}
