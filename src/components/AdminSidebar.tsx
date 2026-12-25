"use client";

import { ArrowDownToLine, ArrowUpFromLine, Calculator, ChartColumn, ChartPie, ClipboardList, Coins, Handshake, House, IdCard, RefreshCw, UsersRound, Wallet } from "lucide-react";
import AppNav, { type NavGroup } from "@/components/AppNav";
import { useAdmin } from "@/providers/AdminProvider";

interface AdminSidebarProps {
    lang: "en" | "zh";
    collapsed: boolean;
    onToggleCollapse: () => void;
    menuOpen: boolean;
    onOpenMenu: () => void;
    onCloseMenu: () => void;
}

export default function AdminSidebar({ lang, ...nav }: AdminSidebarProps) {
    const { kycQueue, deposits, withdrawals } = useAdmin();
    const zh = lang === "zh";

    const groups: NavGroup[] = [
        { items: [{ id: "dashboard", path: "/admin", label: zh ? "主页" : "Home", icon: House }] },
        {
            label: zh ? "交易" : "Transactions",
            items: [
                { id: "deposits", path: "/admin/deposits", label: zh ? "存款" : "Deposits", icon: ArrowDownToLine, count: deposits?.filter((d: any) => d.status === "Pending").length },
                { id: "withdrawals", path: "/admin/withdrawals", label: zh ? "提款" : "Withdrawals", short: zh ? "提款" : "Withdraw", icon: ArrowUpFromLine, count: withdrawals?.filter((w: any) => w.status === "Pending" || w.status === "Pending Release").length },
                { id: "dividends", path: "/admin/dividends", label: zh ? "每月股息" : "Monthly Dividends", icon: Coins },
            ],
        },
        {
            label: zh ? "客户" : "Clients",
            items: [
                { id: "users", path: "/admin/users", label: zh ? "客户户口" : "Client Accounts", icon: UsersRound },
                { id: "kyc", path: "/admin/kyc", label: zh ? "身份验证 (KYC)" : "KYC Verification", short: "KYC", icon: IdCard, count: kycQueue?.length },
                { id: "sales", path: "/admin/sales", label: zh ? "推荐人" : "Referrers", icon: Handshake },
            ],
        },
        {
            label: zh ? "投资" : "Investment",
            items: [
                { id: "portfolio", path: "/admin/portfolio", label: zh ? "资金分配" : "Fund Allocation", icon: ChartPie },
                { id: "fund-accounts", path: "/admin/fund-accounts", label: zh ? "基金户口" : "Fund Accounts", icon: ChartColumn },
            ],
        },
        {
            label: zh ? "设置" : "Settings",
            items: [
                { id: "forex", path: "/admin/forex", label: zh ? "汇率" : "Exchange Rate", icon: RefreshCw },
                { id: "wallet-addresses", path: "/admin/wallet-addresses", label: zh ? "USDT 收款地址" : "USDT Addresses", icon: Wallet },
                { id: "accounting", path: "/accounting", label: zh ? "会计" : "Accounting", icon: Calculator },
                { id: "audit", path: "/admin/audit", label: zh ? "操作记录" : "Audit Log", icon: ClipboardList },
            ],
        },
    ];

    return (
        <AppNav
            {...nav}
            lang={lang}
            groups={groups}
            barIds={["dashboard", "kyc", "deposits", "withdrawals"]}
            brand={(compact) => <img src={compact ? "/logo.png" : "/logo2.png"} alt="GV Capital" className="h-7 w-auto object-contain" />}
        />
    );
}
