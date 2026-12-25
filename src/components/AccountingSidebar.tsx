"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Briefcase, CalendarDays, Calculator, FileText, House, Library, TrendingUp, UsersRound } from "lucide-react";
import AppNav, { navFooterButton, type NavGroup } from "@/components/AppNav";

interface AccountingSidebarProps {
    collapsed: boolean;
    onToggleCollapse: () => void;
    menuOpen: boolean;
    onOpenMenu: () => void;
    onCloseMenu: () => void;
}

const GROUPS: NavGroup[] = [
    { items: [{ id: "dashboard", path: "/accounting", label: "Summary", icon: House }] },
    {
        label: "Books",
        items: [
            { id: "journal", path: "/accounting/journal", label: "General Journal", short: "Journal", icon: BookOpen },
            { id: "ledger", path: "/accounting/ledger", label: "General Ledger", short: "Ledger", icon: Library },
            { id: "statements", path: "/accounting/statements", label: "Financial Statements", short: "Reports", icon: FileText },
        ],
    },
    {
        label: "Records",
        items: [
            { id: "investments", path: "/accounting/investments", label: "Investments", icon: TrendingUp },
            { id: "users", path: "/accounting/users", label: "Client Accounts", icon: UsersRound },
            { id: "funds", path: "/accounting/funds", label: "Fund Accounts", icon: Briefcase },
            { id: "transactions", path: "/accounting/transactions", label: "Transaction Dates", icon: CalendarDays },
        ],
    },
];

export default function AccountingSidebar(nav: AccountingSidebarProps) {
    const router = useRouter();

    return (
        <AppNav
            {...nav}
            lang="en"
            accent="indigo"
            groups={GROUPS}
            barIds={["dashboard", "journal", "ledger", "statements"]}
            brand={(compact) => (
                <span className="flex items-center gap-2">
                    <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white"><Calculator className="h-4 w-4" /></span>
                    {!compact && (
                        <span className="leading-tight">
                            <span className="block text-sm font-semibold text-gray-900">GV Capital</span>
                            <span className="block text-xs font-medium text-indigo-700">Accounting</span>
                        </span>
                    )}
                </span>
            )}
            footer={(compact) => (
                <button type="button" onClick={() => router.push("/admin")} title={compact ? "Back to Admin" : undefined} className={`${navFooterButton(compact)} hover:bg-gray-100 hover:text-gray-900`}>
                    <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                    <span className={compact ? "sr-only" : ""}>Back to Admin</span>
                </button>
            )}
        />
    );
}
