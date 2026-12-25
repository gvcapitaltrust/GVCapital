"use client";

import React, { useState, useEffect, Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { useSearchParams, useRouter } from "next/navigation";
import GlobalFooter from "@/components/GlobalFooter";
import Navigation from "@/components/Navigation";
import { Mail, Clock, ShieldCheck, HeadphonesIcon } from "lucide-react";

function ContactClient() {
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
                title: "Contact Us",
                subtitle: "Contact our customer service team by WhatsApp or email."
            },
            channels: [
                {
                    icon: <HeadphonesIcon className="h-6 w-6" />,
                    title: "WhatsApp",
                    desc: "For help with your account, deposits or withdrawals.",
                    action: "Chat on WhatsApp",
                    link: "https://wa.me/?text=Hi%20GV%20Capital,%20I%20need%20help%20with%20my%20account."
                },
                {
                    icon: <Mail className="h-6 w-6" />,
                    title: "Email",
                    desc: "For general enquiries and login problems.",
                    action: "Send an Email",
                    link: "mailto:support@gvcapital.asia"
                }
            ],
            info: {
                title: "Operating Hours",
                items: [
                    { label: "Trading", value: "24 hours, Monday to Friday" },
                    { label: "Customer service", value: "24 hours, every day" },
                    { label: "Identity verification (KYC)", value: "9:00 am to 6:00 pm, Malaysia time" }
                ]
            },
            securityNote: "Beware of scams. Our staff will never ask for your password, 6-digit PIN or crypto wallet recovery phrase. Do not share them with anyone."
        },
        zh: {
            hero: {
                title: "联系我们",
                subtitle: "请以 WhatsApp 或电邮联系客户服务团队。"
            },
            channels: [
                {
                    icon: <HeadphonesIcon className="h-6 w-6" />,
                    title: "WhatsApp",
                    desc: "有关户口、存款或提款的协助。",
                    action: "WhatsApp 联系",
                    link: "https://wa.me/?text=Hi%20GV%20Capital,%20I%20need%20help%20with%20my%20account."
                },
                {
                    icon: <Mail className="h-6 w-6" />,
                    title: "电邮",
                    desc: "一般查询与登入问题。",
                    action: "发送电邮",
                    link: "mailto:support@gvcapital.asia"
                }
            ],
            info: {
                title: "服务时间",
                items: [
                    { label: "交易", value: "星期一至五，24 小时" },
                    { label: "客户服务", value: "每日 24 小时" },
                    { label: "身份验证 (KYC)", value: "上午 9 时至傍晚 6 时（马来西亚时间）" }
                ]
            },
            securityNote: "慎防诈骗。我们的职员绝不会索取您的密码、6 位数 PIN 码或加密钱包助记词。请勿向任何人透露。"
        }
    };

    const t = content[lang];

    return (
        <div className="min-h-screen bg-[#FAFAF8] flex flex-col font-sans text-gray-900 selection:bg-gv-gold selection:text-white overflow-x-hidden">
            <Navigation lang={lang} setLang={setLang} />

            <main className="flex-1 w-full pt-32 pb-20">
                {/* Hero */}
                <div className="max-w-4xl mx-auto px-6 sm:px-12 text-center mb-20 relative z-10">
                    <div className="mx-auto inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-gray-200 mb-8 backdrop-blur-md shadow-sm">
                        <span className="h-2 w-2 rounded-full bg-gv-gold animate-pulse"></span>
                        <h2 className="text-xs font-extrabold uppercase tracking-[0.3em] text-gray-700">GV CAPITAL TRUST</h2>
                    </div>
                    <h1 className="text-sm font-extrabold uppercase tracking-tighter text-gray-900 mb-6">{t.hero.title}</h1>
                    <p className="text-sm text-gray-600 font-medium leading-relaxed max-w-2xl mx-auto">{t.hero.subtitle}</p>
                </div>

                <div className="max-w-6xl mx-auto px-6 lg:px-12 grid md:grid-cols-2 gap-8 mb-20 relative z-10">
                    {/* Decor Blur */}
                    <div className="absolute top-1/2 left-1/2 -z-10 h-[400px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gv-gold/10 blur-[100px]"></div>

                    {/* Contact Channels */}
                    {t.channels.map((ch, idx) => (
                        <div key={idx} className="bg-white border border-gray-100 p-6 rounded-2xl shadow-[0_20px_40px_rgba(0,0,0,0.02)] flex flex-col h-full hover:border-gv-gold/30 hover:shadow-[0_20px_60px_rgba(127,100,10,0.1)] transition-all duration-300">
                            <div className="h-14 w-14 bg-gray-50 rounded-2xl flex items-center justify-center text-gv-gold mb-6 border border-gray-100">
                                {ch.icon}
                            </div>
                            <h3 className="text-sm font-extrabold uppercase tracking-tight text-gray-900 mb-4">{ch.title}</h3>
                            <p className="text-gray-600 leading-relaxed font-medium mb-8 flex-grow">{ch.desc}</p>
                            <a 
                                href={ch.link} 
                                target="_blank" 
                                rel="noreferrer"
                                className="inline-flex w-full md:w-auto items-center justify-center bg-gray-900 text-white px-8 py-4 rounded-xl font-extrabold uppercase tracking-widest text-xs hover:bg-gv-gold hover:text-white transition-colors"
                            >
                                {ch.action}
                            </a>
                        </div>
                    ))}
                </div>

                {/* Logistics & Security */}
                <div className="max-w-4xl mx-auto px-6 lg:px-12 space-y-8">
                    <div className="bg-white border border-gray-100 p-6 rounded-2xl shadow-sm flex flex-col md:flex-row gap-12 justify-between items-center">
                        <div className="w-full md:w-1/2">
                            <div className="flex items-center gap-3 mb-6">
                                <Clock className="h-6 w-6 text-gv-gold" />
                                <h3 className="text-sm font-extrabold uppercase tracking-tight text-gray-900">{t.info.title}</h3>
                            </div>
                            <ul className="space-y-4">
                                {t.info.items.map((item, idx) => (
                                    <li key={idx} className="flex justify-between items-center border-b border-gray-50 pb-3 last:border-0 last:pb-0">
                                        <span className="text-sm font-bold text-gray-600">{item.label}</span>
                                        <span className="text-sm font-semibold text-gray-900 text-right">{item.value}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <div className="w-full md:w-1/2 bg-gray-50 p-6 rounded-2xl border border-red-500/10 relative overflow-hidden">
                            <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                                <ShieldCheck className="h-32 w-32 text-red-700" />
                            </div>
                            <div className="flex items-start gap-3 relative z-10">
                                <ShieldCheck className="h-6 w-6 text-red-700 shrink-0 mt-1" />
                                <p className="text-sm font-bold text-gray-600 leading-relaxed">
                                    {t.securityNote}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            <GlobalFooter />
        </div>
    );
}

export default function ContactPage() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <ContactClient />
        </Suspense>
    );
}
