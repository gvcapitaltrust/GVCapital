"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, Lock, Menu, X, type LucideIcon } from "lucide-react";
import { notify } from "@/components/Feedback";

export interface NavItem {
    id: string;
    path: string;
    label: string;
    /** Shorter label for the phone bar. */
    short?: string;
    icon: LucideIcon;
    /** Items waiting for action. */
    count?: number;
    locked?: boolean;
}

export interface NavGroup {
    label?: string;
    items: NavItem[];
}

const ACCENT = {
    gold: { active: "border-gv-gold/25 bg-gv-gold/10 text-gv-gold", pill: "border-gv-gold/25 bg-gv-gold/10", text: "text-gv-gold" },
    indigo: { active: "border-indigo-500/25 bg-indigo-500/10 text-indigo-700", pill: "border-indigo-500/25 bg-indigo-500/10", text: "text-indigo-700" },
};
type Accent = keyof typeof ACCENT;

/** The menu entry for the open page: the longest matching path wins. */
function activeId(items: NavItem[], pathname: string) {
    return items
        // Section home pages ("/admin") match only themselves, so an unlisted page highlights nothing.
        .filter((i) => pathname === i.path || (i.path.lastIndexOf("/") > 0 && pathname.startsWith(`${i.path}/`)))
        .sort((a, b) => b.path.length - a.path.length)[0]?.id;
}

const Count = ({ n, className = "" }: { n?: number; className?: string }) =>
    n ? (
        <span className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-xs font-semibold leading-none text-white ${className}`}>
            {n > 99 ? "99+" : n}
        </span>
    ) : null;

/** Slide-in panel from the left. Closes on Escape, on the backdrop and on the close button. */
export function Drawer({ open, onClose, label, brand, children, footer }: {
    open: boolean; onClose: () => void; label: string; brand: ReactNode; children: ReactNode; footer?: ReactNode;
}) {
    useEffect(() => {
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = previous;
            window.removeEventListener("keydown", onKey);
        };
    }, [open, onClose]);

    return (
        <>
            <div
                aria-hidden
                onClick={onClose}
                className={`fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm transition-opacity duration-200 motion-reduce:transition-none lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
            />
            <aside
                aria-label={label}
                inert={!open}
                className={`fixed inset-y-0 left-0 z-[60] flex w-72 max-w-[85vw] flex-col bg-white shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none lg:hidden ${open ? "translate-x-0" : "-translate-x-full"}`}
            >
                <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-2">
                    {brand}
                    <button type="button" aria-label="Close / 关闭" onClick={onClose} className="nav-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900">
                        <X className="h-5 w-5" />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto p-2">{children}</div>
                {footer && <div className="border-t border-gray-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
            </aside>
        </>
    );
}

export function NavList({ groups, lang, accent = "gold", compact = false, lockedHint = "", onNavigate }: {
    groups: NavGroup[]; lang: string; accent?: Accent; compact?: boolean; lockedHint?: string; onNavigate?: () => void;
}) {
    const current = activeId(groups.flatMap((g) => g.items), usePathname());
    return (
        <nav className={"space-y-2"}>
            {groups.map((group, index) => (
                <div key={group.label || index}>
                    {group.label && !compact && <p className="mb-0.5 px-2.5 text-xs font-medium text-gray-600">{group.label}</p>}
                    {compact && index > 0 && <div className="mx-2 mb-2 border-t border-gray-200" />}
                    <ul className="space-y-0.5">
                        {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = item.id === current;
                            const className = `nav-press relative flex min-h-11 w-full items-center rounded-full border text-left text-xs transition-colors lg:min-h-[30px] ${compact ? "justify-center" : "gap-2 pl-5 pr-2.5"} ${
                                item.locked ? "border-transparent text-gray-500" : active ? `font-semibold ${ACCENT[accent].active}` : "border-transparent font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                            }`;
                            const body = (
                                <>
                                    <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                                    <span className={compact ? "sr-only" : "flex-1 truncate"}>{item.label}</span>
                                    {item.locked && !compact && <Lock aria-hidden className="-mr-1.5 h-3.5 w-3.5 shrink-0" />}
                                    <Count n={item.count} className={compact ? "absolute right-1 top-0" : ""} />
                                </>
                            );
                            return (
                                <li key={item.id}>
                                    {item.locked ? (
                                        <button type="button" aria-disabled title={lockedHint} onClick={() => notify(lockedHint)} className={className}>{body}</button>
                                    ) : (
                                        <Link href={`${item.path}?lang=${lang}`} aria-current={active ? "page" : undefined} title={compact ? item.label : undefined} onClick={onNavigate} className={className}>{body}</Link>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}
        </nav>
    );
}

/** Floating phone bar. The soft pill slides to the open page. */
function BottomBar({ items, current, lang, accent, lockedHint, menuOpen, onOpenMenu }: {
    items: NavItem[]; current?: string; lang: string; accent: Accent; lockedHint: string; menuOpen: boolean; onOpenMenu: () => void;
}) {
    const at = items.findIndex((i) => i.id === current);
    const position = menuOpen || (at < 0 && current) ? items.length : at;
    const cell = (active: boolean) =>
        `nav-press relative flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-full text-xs transition-colors duration-200 ${active ? `font-semibold ${ACCENT[accent].text}` : "font-medium text-gray-700"}`;

    return (
        <nav
            aria-label={lang === "zh" ? "主菜单" : "Main menu"}
            className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-full border border-gray-200 bg-white/95 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.12)] backdrop-blur-md lg:hidden"
        >
            <div className="relative grid" style={{ gridTemplateColumns: `repeat(${items.length + 1}, minmax(0, 1fr))` }}>
                <span
                    aria-hidden
                    className={`absolute inset-y-0 left-0 rounded-full border transition-transform duration-300 ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:transition-none ${ACCENT[accent].pill} ${position < 0 ? "invisible" : ""}`}
                    style={{ width: `${100 / (items.length + 1)}%`, transform: `translateX(${position * 100}%)` }}
                />
                {items.map((item, index) => {
                    const Icon = item.icon;
                    const body = (
                        <>
                            <span className="relative">
                                <Icon aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                                {item.locked && <Lock aria-hidden className="absolute -right-2 -top-1 h-3 w-3" />}
                                <Count n={item.count} className="absolute -right-3.5 -top-2" />
                            </span>
                            <span className="max-w-full truncate leading-none">{item.short || item.label}</span>
                        </>
                    );
                    return item.locked ? (
                        <button key={item.id} type="button" aria-disabled onClick={() => notify(lockedHint)} className={`${cell(false)} opacity-60`}>{body}</button>
                    ) : (
                        <Link key={item.id} href={`${item.path}?lang=${lang}`} aria-current={index === at ? "page" : undefined} className={cell(index === position)}>{body}</Link>
                    );
                })}
                <button type="button" aria-expanded={menuOpen} onClick={onOpenMenu} className={cell(position === items.length)}>
                    <Menu aria-hidden className="h-5 w-5" strokeWidth={1.75} />
                    <span className="leading-none">{lang === "zh" ? "菜单" : "Menu"}</span>
                </button>
            </div>
        </nav>
    );
}

/** Desktop sidebar, phone and tablet drawer, and floating bottom bar. */
export default function AppNav({ lang, groups, barIds, brand, footer, accent = "gold", lockedHint = "", collapsed, onToggleCollapse, menuOpen, onOpenMenu, onCloseMenu }: {
    lang: string;
    groups: NavGroup[];
    /** Menu entries shown in the phone bar, in order. */
    barIds: string[];
    brand: (compact: boolean) => ReactNode;
    footer?: (compact: boolean) => ReactNode;
    accent?: Accent;
    lockedHint?: string;
    collapsed: boolean;
    onToggleCollapse: () => void;
    menuOpen: boolean;
    onOpenMenu: () => void;
    onCloseMenu: () => void;
}) {
    const all = groups.flatMap((g) => g.items);
    const current = activeId(all, usePathname());
    const barItems = barIds.map((id) => all.find((i) => i.id === id)).filter((i): i is NavItem => !!i);
    const toggleLabel = collapsed ? (lang === "zh" ? "展开菜单" : "Expand menu") : (lang === "zh" ? "收起菜单" : "Collapse menu");
    const list = { groups, lang, accent, lockedHint };

    return (
        <>
            <aside className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-gray-200 bg-white transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex ${collapsed ? "w-16" : "w-52"}`}>
                <div className={`flex h-14 shrink-0 items-center border-b border-gray-200 ${collapsed ? "justify-center px-2" : "px-4"}`}>{brand(collapsed)}</div>
                <div className="flex-1 overflow-y-auto overflow-x-hidden p-2"><NavList {...list} compact={collapsed} /></div>
                <div className="border-t border-gray-200 p-2">
                    {footer?.(collapsed)}
                    <button
                        type="button"
                        aria-label={toggleLabel}
                        title={toggleLabel}
                        aria-expanded={!collapsed}
                        onClick={onToggleCollapse}
                        className={`nav-press flex min-h-[30px] w-full items-center rounded-full text-xs font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 ${collapsed ? "justify-center" : "gap-2 pl-5 pr-2.5"}`}
                    >
                        <ChevronsLeft aria-hidden className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${collapsed ? "rotate-180" : ""}`} strokeWidth={1.75} />
                        {!collapsed && toggleLabel}
                    </button>
                </div>
            </aside>

            <Drawer open={menuOpen} onClose={onCloseMenu} label={lang === "zh" ? "菜单" : "Menu"} brand={brand(false)} footer={footer?.(false)}>
                <NavList {...list} onNavigate={onCloseMenu} />
            </Drawer>

            <BottomBar items={barItems} current={current} lang={lang} accent={accent} lockedHint={lockedHint} menuOpen={menuOpen} onOpenMenu={onOpenMenu} />
        </>
    );
}

export const navFooterButton = (compact: boolean) =>
    `nav-press flex min-h-11 w-full items-center rounded-full text-xs font-medium text-gray-700 lg:min-h-[30px] ${compact ? "justify-center" : "gap-2 pl-5 pr-2.5"}`;
