import type { ReactNode } from "react";

const LENGTH = 2 * Math.PI * 15.5;

/** Shares of a whole as a ring, each [0 to 1, stroke class]. The amounts are always written as text too. */
export default function Ring({ parts, className, width = 5, children }: { parts: [share: number, stroke: string][]; className: string; width?: number; children?: ReactNode }) {
    const shown = parts.filter(([share]) => share > 0);
    const gap = shown.length > 1 ? 0.8 : 0;
    return (
        <span className={`relative flex shrink-0 items-center justify-center ${className}`}>
            <svg aria-hidden viewBox="0 0 38 38" className="absolute inset-0 h-full w-full -rotate-90" fill="none" strokeWidth={width}>
                <circle cx="19" cy="19" r="15.5" className="stroke-gray-200" />
                {shown.map(([share, stroke], i) => {
                    const before = shown.slice(0, i).reduce((sum, [s]) => sum + s, 0);
                    return <circle key={stroke} cx="19" cy="19" r="15.5" className={stroke} strokeDasharray={`${Math.max(share * LENGTH - gap, 0.8)} ${LENGTH}`} strokeDashoffset={-before * LENGTH} />;
                })}
            </svg>
            {children}
        </span>
    );
}

/** How much of the lock-in period has passed. */
export function LockRing({ from, until, now, className, children }: { from?: Date | string | null; until: Date; now: number; className: string; children?: ReactNode }) {
    const start = from ? new Date(from).getTime() : now;
    const share = Math.min(1, Math.max(0.03, (now - start) / (until.getTime() - start)));
    return <Ring parts={[[share, "stroke-gv-gold"]]} className={className} width={children ? 3.5 : 5}>{children}</Ring>;
}
