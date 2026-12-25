"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, percent } from "@/lib/fundCalendar";
import type { Period } from "@/lib/fundResults";

const axis = { tickLine: false, tick: { fontSize: 12, fill: "#4B5563" } } as const;
const short = (n: number) => (Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 })}K` : String(n));

/** The list below the chart gives the same figures as text. */
export default function FundChart({ periods, mode, currency, label }: { periods: Period[]; mode: "size" | "return"; currency: string; label: (key: string, short?: boolean) => string }) {
    const x = <XAxis dataKey="key" {...axis} axisLine={{ stroke: "#E8E6E1" }} tickFormatter={(key: string) => label(key, true)} minTickGap={16} />;
    const grid = <CartesianGrid vertical={false} stroke="#E8E6E1" />;
    const tip = (
        <Tooltip
            cursor={mode === "size" ? { stroke: "#7F640A", strokeDasharray: "4 4" } : { fill: "#F5F5F3" }}
            content={({ active, payload }) => {
                const p = active && (payload?.[0]?.payload as Period | undefined);
                return p ? (
                    <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900">
                        <p className="text-gray-600">{label(p.key)}</p>
                        <p className="font-semibold tabular-nums">{mode === "size" ? money(p.closing, currency) : percent(p.percent)}</p>
                    </div>
                ) : null;
            }}
        />
    );
    return (
        <div className="h-56" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
                {mode === "size" ? (
                    <AreaChart data={periods} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                        {grid}{x}
                        <YAxis width={52} {...axis} axisLine={false} domain={["auto", "auto"]} tickFormatter={short} />
                        {tip}
                        <Area type="linear" dataKey="closing" stroke="var(--color-gv-gold)" strokeWidth={2} fill="var(--color-gv-gold)" fillOpacity={0.08} dot={periods.length < 2 ? { r: 4 } : false} activeDot={{ r: 4 }} isAnimationActive={false} />
                    </AreaChart>
                ) : (
                    <BarChart data={periods} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                        {grid}{x}
                        <YAxis width={52} {...axis} axisLine={false} tickFormatter={(n: number) => `${n}%`} />
                        <ReferenceLine y={0} stroke="#9CA3AF" />
                        {tip}
                        <Bar dataKey="percent" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                            {periods.map((p) => <Cell key={p.key} fill={p.percent < 0 ? "#B91C1C" : "#047857"} />)}
                        </Bar>
                    </BarChart>
                )}
            </ResponsiveContainer>
        </div>
    );
}
