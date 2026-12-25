"use client";

import { useId, useRef, type PointerEvent } from "react";
import { Info } from "lucide-react";

/** Small "i" button with an explanation. Hover with a mouse, tap on a phone, or press Enter. */
export default function InfoTip({ text, className = "" }: { text: string; className?: string }) {
    const id = useId();
    const button = useRef<HTMLButtonElement>(null);
    const tip = useRef<HTMLSpanElement>(null);

    const show = () => {
        const b = button.current, t = tip.current;
        if (!b || !t) return;
        if (!t.matches(":popover-open")) t.showPopover();
        const at = b.getBoundingClientRect(), box = t.getBoundingClientRect(), gap = 8;
        t.style.left = `${Math.max(gap, Math.min(at.left + at.width / 2 - box.width / 2, window.innerWidth - box.width - gap))}px`;
        t.style.top = `${at.bottom + gap + box.height > window.innerHeight ? at.top - box.height - gap : at.bottom + gap}px`;
    };
    const mouse = (action: () => void) => (e: PointerEvent) => { if (e.pointerType === "mouse") action(); };

    return (
        <span className={`inline-flex align-middle ${className}`}>
            <button
                ref={button}
                type="button"
                aria-label="More information / 说明"
                aria-describedby={id}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); show(); }}
                onPointerEnter={mouse(show)}
                onPointerLeave={mouse(() => tip.current?.matches(":popover-open") && tip.current.hidePopover())}
                className="relative rounded-full text-gray-500 transition-colors before:absolute before:-inset-3 hover:text-gv-gold"
            >
                <Info aria-hidden className="h-4 w-4" strokeWidth={2} />
            </button>
            <span
                ref={tip}
                id={id}
                role="tooltip"
                popover="auto"
                className="fixed inset-auto m-0 w-max max-w-[min(18rem,calc(100vw-1rem))] rounded-xl bg-gray-900 px-3 py-2 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-white shadow-xl"
            >
                {text}
            </span>
        </span>
    );
}
