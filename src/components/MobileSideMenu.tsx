"use client";

import Link from "next/link";
import { Briefcase, Building2, House, Mail } from "lucide-react";
import { Drawer, NavList } from "@/components/AppNav";
import { useAuth } from "@/providers/AuthProvider";

interface MobileSideMenuProps {
    lang: "en" | "zh";
    isOpen: boolean;
    onClose: () => void;
}

/** Phone menu of the public pages. */
export default function MobileSideMenu({ lang, isOpen, onClose }: MobileSideMenuProps) {
    const { user } = useAuth();
    const zh = lang === "zh";
    return (
        <Drawer
            open={isOpen}
            onClose={onClose}
            label={zh ? "菜单" : "Menu"}
            brand={<img src="/logo2.png" alt="GV Capital" className="h-9 w-auto object-contain" />}
            footer={
                <Link href={`${user ? "/dashboard" : "/login"}?lang=${lang}`} onClick={onClose} className="nav-press flex min-h-11 items-center justify-center rounded-full bg-gv-gold text-sm font-semibold text-white hover:bg-gv-gold/90">
                    {user ? (zh ? "我的户口" : "My Account") : (zh ? "登入" : "Log In")}
                </Link>
            }
        >
            <NavList
                lang={lang}
                onNavigate={onClose}
                groups={[{
                    items: [
                        { id: "home", path: "/", label: zh ? "主页" : "Home", icon: House },
                        { id: "services", path: "/services", label: zh ? "我们的服务" : "Our Services", icon: Briefcase },
                        { id: "about", path: "/about", label: zh ? "关于我们" : "About Us", icon: Building2 },
                        { id: "contact", path: "/contact", label: zh ? "联系我们" : "Contact Us", icon: Mail },
                    ],
                }]}
            />
        </Drawer>
    );
}
