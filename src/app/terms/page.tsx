"use client";

import React, { Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";

function TermsClient() {
    const searchParams = useSearchParams();
    const lang = searchParams?.get("lang") === "zh" ? "zh" : "en";

    const content = {
        en: {
            title: "Terms of Service",
            subtitle: "Terms for using your GV Capital account",
            lastUpdated: "Last Updated: 24 December 2026",
            sections: [
                {
                    title: "1. Acceptance of Terms",
                    body: "By opening an account with GV Capital Trust, you agree to these Terms of Service. Accounts are open only to people referred by an existing client."
                },
                {
                    title: "2. Using Your Account",
                    body: "Your account is for you only and cannot be transferred. We will suspend your account immediately and permanently if you try to avoid our anti-money laundering (AML) checks, misuse the referral programme or access the website with unauthorised software."
                },
                {
                    title: "3. Service Availability",
                    body: "We try to keep the website available at all times. We may limit or stop access during sharp market movements, maintenance or security incidents, and we are not liable for this."
                },
                {
                    title: "4. Deposits and Withdrawals",
                    body: "Deposits are subject to normal bank or blockchain network clearing time. Under your client agreement, a 40% penalty applies if you withdraw principal before the 6-month or 12-month lock-in period ends."
                }
            ],
            back: "Back to Home"
        },
        zh: {
            title: "服务条款",
            subtitle: "使用 GV Capital 户口的条款",
            lastUpdated: "最后更新：2026 年 12 月 24 日",
            sections: [
                {
                    title: "1. 接受条款",
                    body: "在 GV 资本信托开设户口，即表示您同意本服务条款。户口只开放给由现有客户推荐的人士。"
                },
                {
                    title: "2. 户口的使用",
                    body: "户口只供您本人使用，不得转让。如您试图规避反洗钱 (AML) 审查、滥用推荐计划或以未经授权的软件进入网站，我们会立即永久暂停您的户口。"
                },
                {
                    title: "3. 服务供应",
                    body: "我们尽力让网站随时可用。在市场剧烈波动、系统维护或发生安全事故期间，我们可限制或暂停使用，且无须承担责任。"
                },
                {
                    title: "4. 存款与提款",
                    body: "存款须经一般银行或区块链网络的清算时间。根据您的客户协议，在 6 个月或 12 个月锁定期结束前提取本金，须付 40% 罚金。"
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

export default function TermsPage() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <TermsClient />
        </Suspense>
    );
}
