"use client";

import { useAuth } from "@/providers/AuthProvider";
import NotificationBell from "./NotificationBell";
import AccountMenu from "./AccountMenu";
import { getTierByAmount } from "@/lib/tierUtils";

export default function DashboardNavbar({ lang }: { lang: "en" | "zh" }) {
    const { user, balanceUSD, loading, isVerified } = useAuth();
    const byAmount = getTierByAmount(Number(balanceUSD || 0));
    const ownTier = user?.tier && user.tier !== "Standard" ? user.tier : null;

    const actions = user && (
        <div className="flex shrink-0 items-center gap-2">
            <NotificationBell userId={user.id} lang={lang} />
            <AccountMenu lang={lang} subtitle={ownTier || (lang === "zh" && byAmount.id === "none" ? "暂无配套" : byAmount.name)} securityPath="/dashboard/security" profile={{ path: "/dashboard/profile", locked: !isVerified }} />
        </div>
    );

    return (
        <header className="relative z-40 space-y-3">
            <div className="-mx-3 -mt-3 flex items-center justify-between border-b border-gray-200 bg-white px-3 py-1.5 sm:-mx-4 sm:-mt-4 sm:px-4 lg:hidden">
                <img src="/logo2.png" alt="GV Capital" className="h-6 w-auto object-contain" />
                {actions}
            </div>
            <div className="flex items-center justify-between gap-4">
                <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-700">
                    <span>{lang === "zh" ? "欢迎，" : "Welcome,"}</span>
                    <span className="max-w-full truncate font-semibold text-gray-900">{user?.fullName || user?.full_name || (loading ? "…" : "")}</span>
                </p>
                <div className="hidden lg:block">{actions}</div>
            </div>
        </header>
    );
}
