"use client";

import React, { useCallback, useState, Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { useSearchParams } from "next/navigation";
import { UserProvider } from "@/providers/UserProvider";
import AuthGuard from "@/components/AuthGuard";
import DashboardSidebar from "@/components/DashboardSidebar";
import DashboardNavbar from "@/components/DashboardNavbar";
import GlobalFooter from "@/components/GlobalFooter";

// ─── Inner component that safely uses useSearchParams ────────────────────────
function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
    const searchParams = useSearchParams();
    const lang = searchParams.get("lang") === "zh" ? "zh" : "en";
    
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const closeMenu = useCallback(() => setIsMobileMenuOpen(false), []);

    return (
        <AuthGuard>
            <UserProvider>
                <div className="min-h-screen bg-[#FAFAF8] text-gray-900 font-body selection:bg-gv-gold selection:text-white">
                    <DashboardSidebar
                        lang={lang}
                        collapsed={isSidebarCollapsed}
                        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                        menuOpen={isMobileMenuOpen}
                        onOpenMenu={() => setIsMobileMenuOpen(true)}
                        onCloseMenu={closeMenu}
                    />

                    <main className={`flex-1 min-h-screen transition-[margin] duration-200 ease-out ${isSidebarCollapsed ? "lg:ml-16" : "lg:ml-52"}`}>
                        <div className="max-w-[1600px] mx-auto p-3 sm:p-4 space-y-3">
                            <DashboardNavbar lang={lang} />

                            <Suspense fallback={<PageSkeleton />}>
                                {children}
                            </Suspense>
                        </div>
                        <GlobalFooter />
                    </main>
                </div>
            </UserProvider>
        </AuthGuard>
    );
}

// ─── Default export wraps inner in Suspense ──────────────────────────────────
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={
            <PageSkeleton />
        }>
            <DashboardLayoutInner>{children}</DashboardLayoutInner>
        </Suspense>
    );
}
