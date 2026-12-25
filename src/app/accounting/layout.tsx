"use client";

import React, { useCallback, useState, Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import AuthGuard from "@/components/AuthGuard";
import { AccountingProvider } from "@/providers/AccountingProvider";
import AccountingSidebar from "@/components/AccountingSidebar";
import AccountMenu from "@/components/AccountMenu";

function AccountingLayoutInner({ children }: { children: React.ReactNode }) {
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const closeMenu = useCallback(() => setIsMobileMenuOpen(false), []);

    return (
        <AuthGuard requireAdmin={true}>
            <AccountingProvider>
                <div className="min-h-screen bg-slate-100 text-slate-900 flex font-sans overflow-hidden">
                    <AccountingSidebar
                        collapsed={isSidebarCollapsed}
                        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                        menuOpen={isMobileMenuOpen}
                        onOpenMenu={() => setIsMobileMenuOpen(true)}
                        onCloseMenu={closeMenu}
                    />

                    <main className={`flex h-dvh min-w-0 flex-1 flex-col overflow-hidden transition-[margin] duration-200 ease-out ${isSidebarCollapsed ? "lg:ml-16" : "lg:ml-52"}`}>
                        <header className="relative z-40 flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-4">
                            <img src="/logo2.png" alt="GV Capital" className="h-6 w-auto object-contain lg:hidden" />
                            <span className="text-sm font-semibold text-indigo-700 lg:hidden">Accounting</span>
                            <div className="ml-auto"><AccountMenu lang="en" subtitle="Administrator" securityPath="/admin/security" /></div>
                        </header>

                        <div className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent bg-slate-100 pb-6 lg:pb-0">
                            <div className="p-3 sm:p-4 max-w-[1600px] mx-auto min-h-full">
                                {children}
                            </div>
                        </div>
                    </main>
                </div>
            </AccountingProvider>
        </AuthGuard>
    );
}

export default function AccountingLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={
            <PageSkeleton />
        }>
            <AccountingLayoutInner>{children}</AccountingLayoutInner>
        </Suspense>
    );
}
