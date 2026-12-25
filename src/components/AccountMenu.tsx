"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LockKeyhole, LogOut, UserRound, Wrench } from "lucide-react";
import { notify } from "@/components/Feedback";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/providers/AuthProvider";

const ROW = "flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs font-medium hover:bg-gray-100 lg:min-h-[34px]";

/** Top-right account list: profile, password, maintenance mode and log out. */
export default function AccountMenu({ lang, subtitle, securityPath, profile, maintenance }: {
    lang: "en" | "zh";
    subtitle: string;
    securityPath: string;
    /** Client area only. Locked until the identity check is done. */
    profile?: { path: string; locked: boolean };
    /** Admin area only. */
    maintenance?: { on: boolean; onToggle: () => void };
}) {
    const router = useRouter();
    const { user } = useAuth();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const zh = lang === "zh";
    const name = user?.full_name || user?.fullName || user?.email?.split("@")[0] || "";

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const close = () => setOpen(false);
    const logOut = async () => {
        await supabase.auth.signOut();
        router.push(`/login?lang=${lang}`);
    };
    const profileBody = <><UserRound aria-hidden className="h-4 w-4" strokeWidth={1.75} />{zh ? "个人资料" : "Profile"}</>;

    return (
        <div ref={box} className="relative">
            <button
                ref={trigger}
                type="button"
                aria-label={zh ? "我的户口" : "My account"}
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className="nav-press flex h-11 items-center gap-2 rounded-full border border-gray-300 bg-white pl-1.5 pr-2.5 text-xs font-medium text-gray-900 hover:bg-gray-50 lg:h-9 lg:pl-1"
            >
                <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-gv-gold/10 text-gv-gold"><UserRound className="h-4 w-4" /></span>
                <span className="hidden max-w-40 truncate sm:block">{name}</span>
                <ChevronDown aria-hidden className={`h-4 w-4 text-gray-600 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
            </button>

            {open && (
                <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-gray-300 bg-white p-1.5 text-gray-900 shadow-lg animate-in fade-in slide-in-from-top-2">
                    <div className="mb-1 border-b border-gray-200 px-2.5 pb-2 pt-1">
                        <p className="truncate text-xs font-semibold">{name}</p>
                        <p className="text-xs text-gray-600">{subtitle}</p>
                    </div>
                    {profile && (profile.locked ? (
                        <button type="button" aria-disabled onClick={() => notify(zh ? "请先完成身份验证" : "Please complete your identity verification first")} className={`${ROW} text-gray-500`}>{profileBody}</button>
                    ) : (
                        <Link href={`${profile.path}?lang=${lang}`} onClick={close} className={ROW}>{profileBody}</Link>
                    ))}
                    <Link href={`${securityPath}?lang=${lang}`} onClick={close} className={ROW}>
                        <LockKeyhole aria-hidden className="h-4 w-4" strokeWidth={1.75} />{zh ? "更改密码" : "Change Password"}
                    </Link>
                    {maintenance && (
                        <button type="button" role="switch" aria-checked={maintenance.on} onClick={() => { close(); maintenance.onToggle(); }} className={ROW}>
                            <Wrench aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                            <span className="flex-1">{zh ? "维护模式" : "Maintenance mode"}</span>
                            <span aria-hidden className={`relative h-4 w-8 rounded-full transition-colors ${maintenance.on ? "bg-red-600" : "bg-gray-300"}`}>
                                <span className={`absolute left-0.5 top-0.5 h-3 w-3 rounded-full bg-white transition-transform duration-200 ${maintenance.on ? "translate-x-4" : ""}`} />
                            </span>
                        </button>
                    )}
                    <div className="mt-1 border-t border-gray-200 pt-1">
                        <button type="button" onClick={logOut} className={`${ROW} text-red-700 hover:bg-red-50`}>
                            <LogOut aria-hidden className="h-4 w-4" strokeWidth={1.75} />{zh ? "登出" : "Log out"}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
