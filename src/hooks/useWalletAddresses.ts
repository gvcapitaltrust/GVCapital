"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import {
    WALLET_NETWORKS,
    walletQrUrl,
    type WalletAddressMap,
    type WalletAddressRow,
    type WalletNetwork,
} from "@/lib/walletAddresses";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";

interface State {
    map: WalletAddressMap;
    loading: boolean;
    error: string | null;
}

/** Pass a new `version` to read the addresses again without waiting for the live update. */
export function useWalletAddresses(version = 0): State {
    const [state, setState] = useState<State>({ map: {}, loading: true, error: null });

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            try {
                const { data, error } = await supabase
                    .from("wallet_addresses")
                    .select("*")
                    .eq("is_active", true);

                if (cancelled) return;
                if (error) {
                    setState({ map: {}, loading: false, error: error.message });
                    return;
                }

                const map: WalletAddressMap = {};
                (data as WalletAddressRow[] | null)?.forEach((row) => {
                    if (WALLET_NETWORKS.includes(row.network)) {
                        map[row.network] = row;
                    }
                });
                setState({ map, loading: false, error: null });
            } catch (err) {
                if (cancelled) return;
                setState({ map: {}, loading: false, error: err instanceof Error ? err.message : "Failed to load wallets." });
            }
        };

        load();

        const channel = supabase
            .channel("wallet-addresses-sync")
            .on(
                "postgres_changes",
                { event: "*", schema: "public", table: "wallet_addresses" },
                () => load()
            )
            .subscribe();

        return () => {
            cancelled = true;
            supabase.removeChannel(channel);
        };
    }, [version]);

    return state;
}

/**
 * Resolve the address + QR for a given network. Convenience for the deposit
 * pages, which only care about one network at a time.
 */
export function useWalletForNetwork(network: WalletNetwork) {
    const { map, loading, error } = useWalletAddresses();
    return useMemo(
        () => ({
            row: map[network],
            address: map[network]?.address ?? "",
            qrUrl: walletQrUrl(map[network], network, SUPABASE_URL),
            loading,
            error,
        }),
        [map, network, loading, error]
    );
}
