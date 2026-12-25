"use client";

import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";
import { generateUUID, safeStorage, setAuthCookie } from "@/lib/authUtils";
import { inLang } from "@/components/Feedback";
import { computeLedger } from "@/lib/ledger";

interface AuthContextType {
    user: any;
    role: string;
    isVerified: boolean;
    kycStep: number;
    balance: number;
    balanceUSD: number;
    totalEquity: number;
    totalAssets: number;
    totalAssetsUSD: number;
    loading: boolean;
    refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<any>(null);
    const [role, setRole] = useState("User");
    const [isVerified, setIsVerified] = useState(false);
    const [kycStep, setKycStep] = useState(0);
    const [balance, setBalance] = useState(0);
    const [balanceUSD, setBalanceUSD] = useState(0);
    const [totalEquity, setTotalEquity] = useState(0);
    const [totalAssets, setTotalAssets] = useState(0);
    const [totalAssetsUSD, setTotalAssetsUSD] = useState(0);
    const [loading, setLoading] = useState(true);
    
    const [session, setSession] = useState<any>(null);
    const [lastLoginTime, setLastLoginTime] = useState<number | null>(null);
    const [deviceId, setDeviceId] = useState<string | null>(null);
    const router = useRouter();
    
    // Singleton Guards
    const isFetching = useRef(false);
    const currentUserId = useRef<string | null>(null);

    // 0. Device ID Management
    useEffect(() => {
        if (typeof window !== "undefined") {
            let id = safeStorage.getItem("gv_device_session_id");
            if (!id) {
                id = generateUUID();
                safeStorage.setItem("gv_device_session_id", id);
            }
            setDeviceId(id);
        }
    }, []);

    // 1. Stable Identity Listener
    useEffect(() => {
        const initSession = async () => {
            const { data: { session: s } } = await supabase.auth.getSession();
            if (s) {
                setAuthCookie(s.access_token);
                
                setLastLoginTime(Date.now()); // Set initial login time to enable the grace period after redirect
                currentUserId.current = s.user.id;
                setSession(s);
            } else {
                setLoading(false);
            }
        };
        initSession();

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
            if (event === 'SIGNED_OUT') {
                setAuthCookie(null);
                setUser(null);
                setRole("User");
                setIsVerified(false);
                setKycStep(0);
                setBalance(0);
                setBalanceUSD(0);
                setTotalEquity(0);
                setTotalAssets(0);
                setTotalAssetsUSD(0);
                currentUserId.current = null;
                setSession(null);
                setLoading(false);
                if (window.location.pathname.startsWith('/dashboard') || window.location.pathname.startsWith('/admin')) {
                    router.push(`/login?lang=${inLang("en", "zh")}`);
                }
                return;
            }

            if (s) setAuthCookie(s.access_token); // also on hourly refresh, or the cookie goes stale

            // Stable Identity Check: Only trigger if the user ID changed or explicitly signed in
            if (s && (s.user.id !== currentUserId.current || event === 'SIGNED_IN')) {
                if (event === 'SIGNED_IN') {
                    setLastLoginTime(Date.now());
                }
                currentUserId.current = s.user.id;
                setSession(s);
            }
        });

        return () => subscription.unsubscribe();
    }, [router]);

    // 2. Atomic Profile Fetcher
    const fetchProfile = async () => {
        if (!session?.user || !deviceId) return;
        if (isFetching.current) return;
        
        isFetching.current = true;
        const uid = session.user.id;

        try {
            const { data: profile } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', uid)
                .maybeSingle();

            if (profile) {
                // MULTIPLE DEVICE CHECK (Limit 5)
                const activeSessions: string[] = Array.isArray(profile.active_sessions) ? profile.active_sessions : [];
                
                // CRITICAL: Only enforce the logout loop if we are reasonably sure the storage is persistent.
                // If storage is disabled (e.g. Private Mode), every reload generates a new UUID. 
                // We shouldn't lock users out just because their browser blocks storage.
                const isPersistent = safeStorage.isPersistent();
                
                // On mobile devices, the 'handshake' between the reload and the storage check can take several seconds.
                // We provide a 60-second grace period to allow the session to stabilize before enforcing limits.
                const isWithinGracePeriod = lastLoginTime && (Date.now() - lastLoginTime < 60000); 

                if (isPersistent && deviceId && activeSessions.length > 0 && !activeSessions.includes(deviceId) && !isWithinGracePeriod) {
                    console.warn("[AUTH] Device mismatch detected for persistent storage user. Signing out...", {
                        currentDeviceId: deviceId,
                        activeSessionsFromDB: activeSessions,
                        isWithinGracePeriod
                    });
                    setAuthCookie(null);
                    await supabase.auth.signOut();
                    window.location.href = `/login?error=multiple_devices&lang=${inLang("en", "zh")}`;
                    return;
                }

                setRole(profile.role || "User");
                setIsVerified(profile.is_verified === true || profile.is_verified === "Approved");
                setKycStep(profile.kyc_step || 0);
                setBalance(profile.balance || 0);
                
                // Fetch forex rate for conversion
                const { data: settings } = await supabase.from('platform_settings').select('value').eq('key', 'usd_to_myr_rate').single();
                const rawRate = Number(settings?.value || 4.4);
                const rate = rawRate > 0 ? rawRate : 4.4;
                
                // Fetch transactions for stable USD profit calculation
                const { data: txs } = await supabase
                    .from('transactions')
                    .select('type, amount, status, metadata, original_currency_amount, created_at, transfer_date')
                    .eq('user_id', uid);

                const currentBalanceUSD = profile.balance_usd ?? (Number(profile.balance || 0) / rate);
                setBalanceUSD(currentBalanceUSD);
                const totalProfitUSD = computeLedger(txs || [], currentBalanceUSD, rate).profitUSD;
                
                const assetsRM = Number(profile.balance || 0) + Number(profile.profit || 0);
                
                setTotalEquity(assetsRM);
                setTotalAssets(assetsRM);
                setTotalAssetsUSD(currentBalanceUSD + totalProfitUSD);
                setUser({ ...session.user, ...profile, profit_usd: totalProfitUSD });
            }
        } catch (err) {
            console.error("[AUTH] Fetch failed:", err);
        } finally {
            setLoading(false);
            isFetching.current = false;
        }
    };

    useEffect(() => {
        if (session?.user && deviceId) {
            fetchProfile();
        }
    }, [session, deviceId]);

    // 3. Real-time Profile Sync
    useEffect(() => {
        if (!session?.user?.id) return;

        const uid = session.user.id;
        const channel = supabase
            .channel(`profile-updates-${uid}`)
            .on('postgres_changes', { 
                event: 'UPDATE', 
                schema: 'public', 
                table: 'profiles', 
                filter: `id=eq.${uid}` 
            }, (payload) => {
                // Optimized check: If the update was specifically for 'active_sessions' and it's not us, logout immediately
                const activeSessions = payload.new?.active_sessions;
                if (Array.isArray(activeSessions) && deviceId && !activeSessions.includes(deviceId)) {
                    console.warn("[AUTH] Session mismatch detected via REALTIME. Signing out...");
                    supabase.auth.signOut().then(() => {
                        window.location.href = `/login?error=multiple_devices&lang=${inLang("en", "zh")}`;
                    });
                    return;
                }
                
                fetchProfile();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [session?.user?.id, deviceId]);

    const refreshProfile = async () => {
        setLoading(true);
        isFetching.current = false; // Force unlock
        const { data: { session: s } } = await supabase.auth.refreshSession();
        if (s) setSession(s);
        else setLoading(false);
    };

    return (
        <AuthContext.Provider value={{ user, role, isVerified, kycStep, balance, balanceUSD, totalEquity, totalAssets, totalAssetsUSD, loading, refresh: refreshProfile }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error("useAuth must be used within an AuthProvider");
    }
    return context;
}
