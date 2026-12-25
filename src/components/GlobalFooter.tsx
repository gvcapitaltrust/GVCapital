"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Mail } from "lucide-react";

export default function GlobalFooter() {
    const zh = useSearchParams()?.get("lang") === "zh";
    const lang = zh ? "zh" : "en";
    // The client area has a button bar at the bottom on phones; stay clear of it.
    const aboveBar = usePathname()?.startsWith("/dashboard");
    const links = [
        ["/privacy", zh ? "隐私政策" : "Privacy Policy"],
        ["/terms", zh ? "服务条款" : "Terms of Service"],
        ["/risk", zh ? "风险披露" : "Risk Disclosure"],
    ];

    return (
        <footer className={`mt-auto w-full border-t border-gray-200 bg-[#FAFAF8] px-4 pt-3 text-xs text-gray-600 sm:px-6 lg:pb-6 ${aboveBar ? "pb-28" : "pb-5"}`}>
            {/* Room on the right for the email button. */}
            <div className="mx-auto max-w-7xl lg:pr-16">
                <div className="flex flex-col justify-between gap-x-6 md:flex-row md:items-center">
                    <p className="flex items-center gap-2 font-semibold text-gray-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/logo2.png" alt="" className="h-6 w-auto object-contain" />
                        © {new Date().getFullYear()} GV Capital Trust
                    </p>
                    <nav aria-label={zh ? "法律文件" : "Legal"} className="flex flex-wrap gap-x-5">
                        {links.map(([href, label]) => (
                            <Link key={href} href={`${href}?lang=${lang}`} className="inline-flex min-h-11 items-center hover:text-gv-gold hover:underline lg:min-h-8">{label}</Link>
                        ))}
                    </nav>
                </div>
                <p className="pr-16 leading-relaxed lg:pr-0">
                    {zh
                        ? "GV 资本信托并非持牌银行，而是私人投资机构。投资涉及亏损风险。使用本网站即表示您同意我们依据《2010 年个人资料保护法令》(PDPA) 收集及使用您的个人资料。"
                        : "GV Capital Trust is not a licensed bank. We operate as a private investment vehicle. Investing involves risk of loss. By using this website, you agree to the collection and use of your personal data under the Personal Data Protection Act 2010 (PDPA)."}
                </p>
            </div>
            <a
                href="mailto:support@gvcapital.asia"
                aria-label={zh ? "发送电邮至 support@gvcapital.asia" : "Email us: support@gvcapital.asia"}
                className={`nav-press group fixed right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-gv-gold text-white shadow-lg hover:bg-gv-gold/90 lg:bottom-6 lg:right-6 ${aboveBar ? "bottom-28" : "bottom-4"}`}
            >
                <span aria-hidden className="pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 py-2 font-semibold text-gray-900 opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    {zh ? "发送电邮至 support@gvcapital.asia" : "Email us: support@gvcapital.asia"}
                </span>
                <Mail aria-hidden className="h-5 w-5" strokeWidth={1.75} />
            </a>
        </footer>
    );
}
