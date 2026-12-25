import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";

/** Icon-only button. The label shows on hover and is read by screen readers. */
export default function IconButton({ icon: Icon, label, iconClassName = "", ...rest }: {
    icon: LucideIcon; label: string; iconClassName?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            {...rest}
            className="nav-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-700 hover:border-gv-gold/50 hover:bg-gray-50 hover:text-gv-gold disabled:opacity-40 lg:h-8 lg:w-8"
        >
            <Icon aria-hidden className={`h-4 w-4 ${iconClassName}`} strokeWidth={1.75} />
        </button>
    );
}
