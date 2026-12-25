"use client";

import { useEffect, useState } from "react";
import type { DuitNowAccount } from "@/lib/duitnow";
import { supabase } from "@/lib/supabaseClient";

/** The account clients pay into; null when none is set. */
export function useDuitNowAccount() {
    const [state, setState] = useState<{ account: DuitNowAccount | null; loading: boolean; failed: boolean }>({ account: null, loading: true, failed: false });

    useEffect(() => {
        let current = true;
        const load = async () => {
            const { data, error } = await supabase
                .from("wallet_addresses")
                .select("*")
                .eq("network", "duitnow")
                .eq("is_active", true)
                .maybeSingle();
            if (error) console.error("[duitnow] account:", error);
            if (current) setState({ account: data, loading: false, failed: !!error });
        };
        load();
        const channel = supabase
            .channel("duitnow-account-sync")
            .on("postgres_changes", { event: "*", schema: "public", table: "wallet_addresses" }, load)
            .subscribe();
        return () => { current = false; supabase.removeChannel(channel); };
    }, []);

    return state;
}
