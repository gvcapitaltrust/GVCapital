"use client";

import React, { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";

function PrivacyClient() {
    const searchParams = useSearchParams();
    const lang = searchParams?.get("lang") === "zh" ? "zh" : "en";

    const content = {
        en: {
            title: "Privacy Policy",
            subtitle: "How we collect, use and keep your personal data",
            lastUpdated: "Last Updated: 24 December 2026",
            sections: [
                {
                    title: "1. What We Collect",
                    body: "We collect only the information we need to run your account: your identity verification (KYC) details, your transaction records and your login records. We use these to meet anti-money laundering (AML) and counter financing of terrorism (CFT) requirements."
                },
                {
                    title: "2. Personal Data Protection Act 2010 (PDPA)",
                    body: "We handle your personal data in line with the PDPA. We do not sell your data or share it with third-party marketing agencies. We use it only to manage your investment, meet reporting requirements and keep your account secure."
                },
                {
                    title: "3. How We Store Your Data",
                    body: "Your personal and financial data is encrypted when it is stored and when it is sent. Only authorised staff can view it."
                },
                {
                    title: "4. Your Rights and How Long We Keep Data",
                    body: "You may ask to see or delete your personal data, subject to the period we must keep records by law. Data of inactive or closed accounts is kept for 5 years and then permanently deleted."
                }
            ],
            back: "Back to Home"
        },
        zh: {
            title: "隐私政策",
            subtitle: "我们如何收集、使用与保存您的个人资料",
            lastUpdated: "最后更新：2026 年 12 月 24 日",
            sections: [
                {
                    title: "1. 我们收集的资料",
                    body: "我们只收集管理户口所需的资料：身份验证 (KYC) 资料、交易记录与登入记录，以符合反洗钱 (AML) 与反恐融资 (CFT) 的要求。"
                },
                {
                    title: "2.《2010 年个人资料保护法令》(PDPA)",
                    body: "我们依据 PDPA 处理您的个人资料。我们不会出售您的资料，也不会提供给第三方营销公司。资料只用于管理您的投资、履行申报要求及保障户口安全。"
                },
                {
                    title: "3. 资料的保存方式",
                    body: "您的个人与财务资料在储存和传输时均已加密，只有授权职员可以查看。"
                },
                {
                    title: "4. 您的权利与资料保存期限",
                    body: "您可要求查阅或删除您的个人资料，但须遵守法律规定的保存期限。不活跃或已关闭户口的资料会保存 5 年，之后永久删除。"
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

export default function PrivacyPage() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <PrivacyClient />
        </Suspense>
    );
}
