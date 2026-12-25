"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

interface SettingsContextType {
    forexRate: number;
    forexSpread: number;
    depositRate: number;
    withdrawalRate: number;
    /** False while the rate shown is only a stand-in. Do not ask for money on it. */
    rateLoaded: boolean;
    maintenanceMode: boolean;
    loading: boolean;
    refresh: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
    const [forexRate, setForexRate] = useState(4.0); // Safe Default
    const [forexSpread, setForexSpread] = useState(0.20); // Default 0.20
    const [rateLoaded, setRateLoaded] = useState(false);
    const [maintenanceMode, setMaintenanceMode] = useState(false);
    const [loading, setLoading] = useState(true);

    const fetchSettings = async () => {
        try {
            const { data, error } = await supabase
                .from('platform_settings')
                .select('key, value')
                .in('key', ['usd_to_myr_rate', 'forex_spread_rm', 'maintenance_mode']);
            if (error) throw error;

            const values = Object.fromEntries((data ?? []).map((row) => [row.key, row.value]));
            const rate = parseFloat(values.usd_to_myr_rate);
            const spread = parseFloat(values.forex_spread_rm);
            if (rate > 0) setForexRate(rate);
            if (spread >= 0) setForexSpread(spread); // zero is a valid spread
            if (rate > 0) setRateLoaded(true);
            setMaintenanceMode(values.maintenance_mode === 'true');
        } catch (err) {
            console.error("[SETTINGS] Fetch failed:", err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSettings();

        // Robust Real-time subscription to platform_settings changes
        const channel = supabase
            .channel('platform_settings_changes')
            .on('postgres_changes', { 
                event: '*', // Listen to All events (UPDATE, INSERT, DELETE)
                schema: 'public', 
                table: 'platform_settings' 
            }, () => {
                // Always refresh to ensure state remains in sync with DB
                fetchSettings();
            })
            .subscribe((status) => {
                if (status === 'CHANNEL_ERROR') {
                    console.error("[SETTINGS] Realtime connection failed. Check if Realtime is enabled in Supabase.");
                }
            });

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    const depositRate = forexRate + forexSpread;
    const withdrawalRate = Math.max(0, forexRate - forexSpread);

    return (
        <SettingsContext.Provider value={{ forexRate, forexSpread, depositRate, withdrawalRate, rateLoaded, maintenanceMode, loading, refresh: fetchSettings }}>
            {children}
        </SettingsContext.Provider>
    );
}

export const useSettings = () => {
    const context = useContext(SettingsContext);
    if (context === undefined) {
        throw new Error("useSettings must be used within a SettingsProvider");
    }
    return context;
};
