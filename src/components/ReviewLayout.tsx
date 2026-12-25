"use client";

import React, { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Inbox, Search, X } from "lucide-react";
import Dialog from "@/components/Dialog";
import InfoTip from "@/components/InfoTip";
import { usePaged } from "@/components/Pager";

const WIDE = "(min-width: 64rem)";
const watchWidth = (onChange: () => void) => {
    const query = window.matchMedia(WIDE);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
};
/** True when details fit beside the list; below that they open in a dialog. */
export const useIsWide = () => useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches, () => false);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Item = any;

/** Staff review page: a searchable list with the open item beside it, or in a dialog on phone and tablet. */
export default function ReviewLayout({ lang, title, tip, none, detailsLabel, items, client, needsAction, top, above, beside, row, children }: {
    lang: "en" | "zh"; title: string; tip: string; none: string; detailsLabel: string;
    items: Item[];
    /** The client's profile, for the search by name or email. */
    client: (item: Item) => { full_name?: string | null; email?: string | null } | null | undefined;
    needsAction: (item: Item) => boolean;
    /** A summary across the page, over the list and details. */
    top?: React.ReactNode;
    /** Filters above or beside the search box. */
    above?: React.ReactNode; beside?: React.ReactNode;
    row: (item: Item) => React.ReactNode;
    children: (item: Item, close: () => void, closeButton?: React.ReactNode) => React.ReactNode;
}) {
    const router = useRouter();
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [isOpen, setIsOpen] = useState(false); // phone and tablet only
    const isWide = useIsWide();

    const searchLabel = lang === "zh" ? "按姓名或电邮搜索" : "Search by name or email";

    const query = searchQuery.toLowerCase();
    const filtered = items.filter((item) =>
        [client(item)?.full_name, client(item)?.email].some((text) => (text || "").toLowerCase().includes(query)));
    const { pageRows, pager } = usePaged(filtered, lang);

    // The side panel always shows an item that is in the list beside it, first one that needs action.
    const selected = isWide
        ? pageRows.find((item) => item.id === selectedId) ?? pageRows.find(needsAction) ?? pageRows[0]
        : items.find((item) => item.id === selectedId);
    // Keep the open item in place when a new one arrives above it.
    if (isWide && selected && selected.id !== selectedId) setSelectedId(selected.id);
    const details = (closeButton?: React.ReactNode) => selected &&
        <React.Fragment key={selected.id}>{children(selected, () => setIsOpen(false), closeButton)}</React.Fragment>;

    return (
        <div className="space-y-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
                <button
                    type="button"
                    aria-label="Back / 返回"
                    onClick={() => router.push(`/admin?lang=${lang}`)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-gray-200 bg-white text-gray-600 hover:text-gv-gold lg:h-9 lg:w-9"
                >
                    <ArrowLeft aria-hidden className="h-4 w-4" />
                </button>
                <h1 className="text-sm font-semibold text-gray-900">{title}</h1>
                <InfoTip text={tip} />
            </div>

            {top}

            <div className="grid items-start gap-3 lg:grid-cols-[2fr_3fr]">
                <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
                    {above}
                    <div className="mb-3 flex gap-2">
                        <div className="relative min-w-0 flex-1">
                            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600" />
                            <input type="search" aria-label={searchLabel} placeholder={searchLabel} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="w-full pl-9" />
                        </div>
                        {beside}
                    </div>

                    <ul className="space-y-1">
                        {pageRows.map((item) => {
                            const active = isWide && item.id === selected?.id;
                            return (
                                <li key={item.id}>
                                    <button
                                        type="button"
                                        aria-current={active || undefined}
                                        onClick={() => { setSelectedId(item.id); setIsOpen(true); }}
                                        className={`flex w-full items-center gap-3 rounded-lg p-2 text-left text-xs ${active ? "bg-gv-gold/10" : "hover:bg-gray-50"}`}
                                    >
                                        {row(item)}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    {filtered.length === 0 && (
                        <div className="flex flex-col items-center gap-3 py-8 text-xs text-gray-600">
                            <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-100"><Inbox className="h-6 w-6" strokeWidth={1.5} /></span>
                            {none}
                        </div>
                    )}
                    {pager}
                </section>

                {isWide && selected && (
                    <section aria-label={detailsLabel} className="sticky top-4 min-w-0 rounded-2xl border border-gray-200 bg-white p-4">
                        {details()}
                    </section>
                )}
            </div>

            {!isWide && isOpen && selected && (
                <Dialog label={detailsLabel} onClose={() => setIsOpen(false)} className="p-0! sm:p-4!">
                    <div className="h-full w-full overflow-y-auto bg-white p-4 sm:h-auto sm:max-h-full sm:max-w-2xl sm:rounded-2xl">
                        {details(
                            <button type="button" aria-label="Close / 关闭" onClick={() => setIsOpen(false)} className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100">
                                <X aria-hidden className="h-5 w-5" />
                            </button>
                        )}
                    </div>
                </Dialog>
            )}
        </div>
    );
}
