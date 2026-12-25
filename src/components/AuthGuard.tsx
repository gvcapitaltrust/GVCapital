"use client";

import { useEffect, useState } from "react";
import { inLang } from "@/components/Feedback";
import PageSkeleton from "@/components/PageSkeleton";
import { useRouter } from "next/navigation";
import { useAuth } from "@/providers/AuthProvider";
import { MASTER_ADMIN_EMAIL } from "@/lib/supabaseClient";

interface AuthGuardProps {
    children: React.ReactNode;
    requireAdmin?: boolean;
}

export default function AuthGuard({ children, requireAdmin = false }: AuthGuardProps) {
    const router = useRouter();
    const { user, role, loading } = useAuth();
    const [isClient, setIsClient] = useState(false);

    useEffect(() => {
        setIsClient(true);
    }, []);

    useEffect(() => {
        let timeoutId: NodeJS.Timeout;

        if (!loading && !user) {
            // On mobile devices, the auth state can briefly toggle to null during 
            // a session refresh or profile update. We provide a 500ms grace period 
            // before redirecting to login to prevent 'flicker' logouts.
            timeoutId = setTimeout(() => {
                if (!user) { // Re-check user state after delay
                    console.warn("[AUTH GUARD] Silent redirect to login (No active user session)");
                    router.push(`/login?lang=${inLang("en", "zh")}`);
                }
            }, 500);
        }

        return () => {
            if (timeoutId) clearTimeout(timeoutId);
        };
    }, [user, loading, router]);

    if (!isClient || loading) {
        return (
            <PageSkeleton />
        );
    }

    if (!user) return null;

    // Email bypass check for master admin
    const isMasterAdmin = user.email === MASTER_ADMIN_EMAIL;

    if (requireAdmin && !isMasterAdmin && role.toLowerCase() !== "admin") {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center p-6">
                <div className="max-w-md w-full text-center space-y-8 animate-in zoom-in duration-500">
                    <div className="relative inline-block">
                        <div className="absolute inset-0 bg-red-500/20 blur-3xl rounded-full"></div>
                        <div className="relative flex items-center justify-center">
                            <svg className="h-20 w-20 text-red-700 drop-shadow-[0_0_15px_rgba(239,68,68,0.5)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <h2 className="text-sm font-extrabold text-gray-900 tracking-tight uppercase">Staff Only</h2>
                        <p className="text-gray-600 font-medium leading-relaxed">
                            This page is for authorised staff. 此页面仅供授权职员使用。
                        </p>
                    </div>
                    <button
                        onClick={() => router.push("/")}
                        className="bg-gray-200 text-gray-900 font-bold px-10 py-4 rounded-2xl hover:bg-gray-300 transition-all active:scale-95 border border-gray-200"
                    >
                        Back to Home
                    </button>
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
