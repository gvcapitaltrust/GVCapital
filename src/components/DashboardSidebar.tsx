"use client";

import { ArrowDownToLine, ArrowUpFromLine, ChartColumn, House, MessageCircle, ReceiptText, TrendingUp, UsersRound } from "lucide-react";
import AppNav, { type NavGroup } from "@/components/AppNav";
import { useAuth } from "@/providers/AuthProvider";

interface DashboardSidebarProps {
    lang: "en" | "zh";
    collapsed: boolean;
    onToggleCollapse: () => void;
    menuOpen: boolean;
    onOpenMenu: () => void;
    onCloseMenu: () => void;
}

export default function DashboardSidebar({ lang, ...nav }: DashboardSidebarProps) {
    const { isVerified } = useAuth();
    const zh = lang === "zh";
    const locked = !isVerified;

    const groups: NavGroup[] = [
        { items: [{ id: "overview", path: "/dashboard", label: zh ? "主页" : "Home", icon: House }] },
        {
            label: zh ? "交易" : "Transactions",
            items: [
                { id: "deposit", path: "/dashboard/deposit", label: zh ? "存款" : "Deposit", icon: ArrowDownToLine, locked },
                { id: "withdraw", path: "/dashboard/withdraw", label: zh ? "提款" : "Withdrawal", short: zh ? "提款" : "Withdraw", icon: ArrowUpFromLine, locked },
                { id: "transactions", path: "/dashboard/transactions", label: zh ? "交易记录与结单" : "History & Statements", short: zh ? "记录" : "History", icon: ReceiptText, locked },
            ],
        },
        {
            label: zh ? "投资" : "Investment",
            items: [
                { id: "products", path: "/dashboard/products", label: zh ? "投资配套" : "Investment Plans", icon: TrendingUp, locked },
                { id: "fund-accounts", path: "/dashboard/fund-accounts", label: zh ? "基金表现" : "Fund Performance", icon: ChartColumn, locked },
            ],
        },
        {
            label: zh ? "帮助" : "Help",
            items: [
                { id: "referrals", path: "/dashboard/referrals", label: zh ? "推荐朋友" : "Referrals", icon: UsersRound, locked },
                { id: "contact", path: "/contact", label: zh ? "联系我们" : "Contact Us", icon: MessageCircle },
            ],
        },
    ];

    return (
        <AppNav
            {...nav}
            lang={lang}
            groups={groups}
            barIds={["overview", "deposit", "withdraw", "transactions"]}
            lockedHint={zh ? "请先完成身份验证" : "Please complete your identity verification first"}
            brand={(compact) => <img src={compact ? "/logo.png" : "/logo2.png"} alt="GV Capital" className="h-7 w-auto object-contain" />}
        />
    );
}
