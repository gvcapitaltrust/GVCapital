const usd = (n: number) => `$ ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const PRINCIPAL = "bg-gv-gold";
export const DIVIDENDS = "bg-emerald-600";
export { usd };

/** Principal and dividends as one split bar. The amounts are always written beside it. */
export default function BalanceBar({ principal, dividends, className = "h-2" }: { principal: number; dividends: number; className?: string }) {
    return (
        <span aria-hidden className={`flex gap-0.5 overflow-hidden rounded bg-gray-100 ${className}`}>
            {principal > 0 && <span className={`min-w-1 ${PRINCIPAL}`} style={{ flex: `${principal} 1 0` }} />}
            {dividends > 0 && <span className={`min-w-1 ${DIVIDENDS}`} style={{ flex: `${dividends} 1 0` }} />}
        </span>
    );
}
