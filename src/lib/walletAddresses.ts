/**
 * Wallet address helpers — defines the supported networks and a typed shape
 * for the wallet_addresses Supabase rows. Used by the deposit pages, the
 * admin UI, and the API routes.
 */

export const WALLET_NETWORKS = ["tron", "sol", "bep20", "erc20"] as const;
export type WalletNetwork = (typeof WALLET_NETWORKS)[number];

export interface WalletAddressRow {
    id: string;
    network: WalletNetwork;
    address: string;
    qr_path: string | null;
    label: string | null;
    is_active: boolean;
    updated_at: string;
    updated_by: string | null;
    updated_by_email: string | null;
}

export type WalletAddressMap = Partial<Record<WalletNetwork, WalletAddressRow>>;

export const NETWORK_LABELS: Record<WalletNetwork, { en: string; zh: string }> = {
    tron: { en: "TRON (TRC20)", zh: "波场 (TRC20)" },
    sol: { en: "Solana", zh: "Solana" },
    bep20: { en: "BSC (BEP20)", zh: "币安智能链 (BEP20)" },
    erc20: { en: "Ethereum (ERC20)", zh: "以太坊 (ERC20)" },
};

export function isWalletNetwork(s: unknown): s is WalletNetwork {
    return typeof s === "string" && (WALLET_NETWORKS as readonly string[]).includes(s);
}

const BASE58 = "[1-9A-HJ-NP-Za-km-z]";
const ADDRESS_FORMAT: Record<WalletNetwork, RegExp> = {
    tron: new RegExp(`^T${BASE58}{33}$`),
    sol: new RegExp(`^${BASE58}{32,44}$`),
    bep20: /^0x[0-9a-fA-F]{40}$/,
    erc20: /^0x[0-9a-fA-F]{40}$/,
};

/** Catches an address from another network or with missing characters. It cannot tell whose wallet it is. */
export const isAddressFor = (network: WalletNetwork, address: string) => ADDRESS_FORMAT[network].test(address);

/** The QR images in /public, and the only address each one may be shown for. */
const BUNDLED_QR: Record<WalletNetwork, { address: string; url: string }> = {
    tron: { address: "TQonQePMsP5yWAdDKJKFpt7NciiSAN8Bc2", url: "/usdt-qr.png" },
    sol: { address: "BkR8i2ckroRMejUbA5B6zctAn5ZKTDotE9zgAoJdGVX2", url: "/usdt-sol-qr.png" },
    bep20: { address: "0x2d323ec311d87283e23e919cd3288e013e84ebbb", url: "/usdt-bep20-qr.png" },
    erc20: { address: "0x2d323ec311d87283e23e919cd3288e013e84ebbb", url: "/usdt-erc20-qr.png" },
};

/** The QR image for an address, or null: no QR code is safer than one for another wallet. */
export function walletQrUrl(row: Pick<WalletAddressRow, "address" | "qr_path"> | undefined, network: WalletNetwork, storageUrl: string): string | null {
    if (!row) return null;
    if (row.qr_path) return `${storageUrl}/storage/v1/object/public/wallet-qr/${row.qr_path}`;
    return row.address === BUNDLED_QR[network].address ? BUNDLED_QR[network].url : null;
}

/** True for a key made by buildQrStoragePath for this network. */
export const isQrPathFor = (network: WalletNetwork, path: string) => new RegExp(`^${network}/\\d+\\.png$`).test(path);

/**
 * Build a deterministic storage key for a wallet QR upload. Each upload is
 * timestamped so old QRs are preserved in the bucket for audit/recovery.
 */
export function buildQrStoragePath(network: WalletNetwork, ts = Date.now()): string {
    return `${network}/${ts}.png`;
}
