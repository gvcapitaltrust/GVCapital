import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Coins } from "lucide-react";

/** Icon and colours for a journal entry type. */
export const entryIcon = (type: string) => {
    if (type.startsWith("Deposit")) return [ArrowDownLeft, "bg-emerald-50 text-emerald-800"] as const;
    if (type.startsWith("Withdrawal")) return [ArrowUpRight, "bg-red-50 text-red-700"] as const;
    if (type === "Dividend" || type === "Bonus") return [Coins, "bg-indigo-50 text-indigo-700"] as const;
    return [ArrowLeftRight, "bg-slate-100 text-slate-700"] as const;
};
