"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ratePoints } from "@/lib/rateHistory";

export const RATE_LINES = [
    { key: "deposit", colour: "#047857", en: "Deposit rate", zh: "存款汇率" },
    { key: "rate", colour: "var(--color-gv-gold)", en: "Rate", zh: "汇率" },
    { key: "withdrawal", colour: "#B91C1C", en: "Withdrawal rate", zh: "提款汇率" },
] as const;

/** Rates over time. A rate stays the same until the next change, so the lines are steps. */
export default function RateChart({ points, lang }: { points: ReturnType<typeof ratePoints>; lang: "en" | "zh" }) {
    const day = (time: number, year = false) => new Date(time).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-GB", { day: "numeric", month: "short", ...(year && { year: "numeric" }) });
    return (
        <div className="h-56" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke="#E8E6E1" />
                    <XAxis dataKey="time" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(v: number) => day(v)} tickCount={4} minTickGap={32} tickLine={false} axisLine={{ stroke: "#E8E6E1" }} tick={{ fontSize: 12, fill: "#4B5563" }} />
                    <YAxis width={44} domain={["auto", "auto"]} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#4B5563" }} tickFormatter={(v: number) => v.toFixed(2)} />
                    <Tooltip
                        content={({ active, payload }) => active && payload?.[0] ? (
                            <div className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs text-gray-900">
                                <p className="text-gray-600">{day(payload[0].payload.time, true)}</p>
                                {RATE_LINES.map((l) => <p key={l.key} className="flex justify-between gap-4">{l[lang]}<span className="font-semibold tabular-nums">RM {payload[0].payload[l.key].toFixed(4)}</span></p>)}
                            </div>
                        ) : null}
                    />
                    {RATE_LINES.map((l) => <Line key={l.key} type="stepAfter" dataKey={l.key} stroke={l.colour} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />)}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}
