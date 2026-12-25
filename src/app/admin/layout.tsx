"use client";

import React, { useCallback, useState, useEffect, Suspense } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import { useSearchParams } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import { AdminProvider } from "@/providers/AdminProvider";
import AdminSidebar from "@/components/AdminSidebar";
import AccountMenu from "@/components/AccountMenu";
import { confirmAction, notify } from "@/components/Feedback";
import { supabase } from "@/lib/supabaseClient";

// ─── Inner component that safely uses useSearchParams ────────────────────────
function AdminLayoutInner({ children }: { children: React.ReactNode }) {
    const searchParams = useSearchParams();
    const lang = searchParams.get("lang") === "zh" ? "zh" : "en";
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const closeMenu = useCallback(() => setIsMobileMenuOpen(false), []);
    const [maintenanceMode, setMaintenanceMode] = useState(false);

    useEffect(() => {
        const checkMaintenance = async () => {
            const { data } = await supabase.from('platform_settings').select('value').eq('key', 'maintenance_mode').single();
            if (data) setMaintenanceMode(data.value === 'true');
        };
        checkMaintenance();

        const channel = supabase
            .channel('admin-layout-sync')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings' }, () => checkMaintenance())
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    const toggleMaintenance = async () => {
        const newVal = !maintenanceMode;
        const zh = lang === "zh";
        const ok = await confirmAction(newVal
            ? { title: zh ? "开启维护模式？" : "Turn on maintenance mode?", body: zh ? "开启后，只有主管理员可以登录，首页会显示维护通知。已登录的用户不会被登出。" : "Only the main administrator can log in, and the home page will show the maintenance notice. Users who are already logged in stay logged in.", confirmLabel: zh ? "开启" : "Turn On", danger: true }
            : { title: zh ? "关闭维护模式？" : "Turn off maintenance mode?", body: zh ? "关闭后，所有用户可以重新登录。" : "Everyone will be able to log in again.", confirmLabel: zh ? "关闭" : "Turn Off" });
        if (!ok) return;
        setMaintenanceMode(newVal);
        const { error } = await supabase.from('platform_settings').upsert({ key: 'maintenance_mode', value: String(newVal) }, { onConflict: 'key' });
        if (error) {
            setMaintenanceMode(!newVal);
            notify(error.message);
        }
    };

    return (
        <AuthGuard requireAdmin={true}>
            <AdminProvider>
                <div className="min-h-screen bg-[#FAFAF8] text-gray-900 flex font-sans overflow-hidden">
                    <AdminSidebar
                        lang={lang}
                        collapsed={isSidebarCollapsed}
                        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                        menuOpen={isMobileMenuOpen}
                        onOpenMenu={() => setIsMobileMenuOpen(true)}
                        onCloseMenu={closeMenu}
                    />

                    <main className={`flex h-dvh min-w-0 flex-1 flex-col overflow-hidden transition-[margin] duration-200 ease-out ${isSidebarCollapsed ? "lg:ml-16" : "lg:ml-52"}`}>
                        <header className="relative z-40 flex h-14 shrink-0 items-center border-b border-gray-200 bg-white px-4">
                            <img src="/logo2.png" alt="GV Capital" className="h-6 w-auto object-contain lg:hidden" />
                            <div className="ml-auto">
                                <AccountMenu lang={lang} subtitle={lang === "zh" ? "管理员" : "Administrator"} securityPath="/admin/security" maintenance={{ on: maintenanceMode, onToggle: toggleMaintenance }} />
                            </div>
                        </header>

                        <div className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-gray-300 scrollbar-track-transparent bg-gray-50/50 pb-6 lg:pb-0">
                            <div className="p-3 sm:p-4 max-w-[1600px] mx-auto min-h-full">
                                {children}
                            </div>
                        </div>
                    </main>
                </div>
            </AdminProvider>
        </AuthGuard>
    );
}

// ─── Default export wraps inner in Suspense ──────────────────────────────────
export default function AdminLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={
            <PageSkeleton />
        }>
            <AdminLayoutInner>{children}</AdminLayoutInner>
        </Suspense>
    );
}

