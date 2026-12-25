"use client";

import React, { useEffect, useRef } from "react";

interface DialogProps {
    label: string;
    onClose: () => void;
    className?: string;
    children: React.ReactNode;
}

/** Full-screen overlay. The native modal <dialog> traps focus, closes on Escape and returns focus. */
export default function Dialog({ label, onClose, className = "", children }: DialogProps) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    return (
        <dialog
            ref={ref}
            aria-label={label}
            // React also passes these events up from a dialog opened inside this one.
            onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }}
            // Browsers close it without a cancel event on a second Escape.
            onClose={(e) => { if (e.target === e.currentTarget && !ref.current?.open) onClose(); }}
            onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
            className={`fixed inset-0 m-0 h-full w-full max-h-none max-w-none flex items-center justify-center bg-black/60 p-4 text-gray-900 ${className}`}
        >
            {children}
        </dialog>
    );
}
