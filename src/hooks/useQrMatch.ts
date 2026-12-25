"use client";

import { useEffect, useState } from "react";

export type QrMatch = "checking" | "match" | "different" | "unreadable";

async function readQr(url: string) {
    const [{ default: jsQR }, res] = await Promise.all([import("jsqr"), fetch(url)]);
    if (!res.ok) throw new Error(`QR image answered ${res.status}`);
    const image = await createImageBitmap(await res.blob());
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return jsQR(data, width, height)?.data.trim();
}

/** Reads the QR image and compares it with the address shown beside it. */
export function useQrMatch(url: string | null, address: string): QrMatch {
    const [read, setRead] = useState<{ url: string; text?: string } | null>(null);
    useEffect(() => {
        if (!url) return;
        let current = true;
        readQr(url).catch(() => undefined).then((text) => { if (current) setRead({ url, text }); });
        return () => { current = false; };
    }, [url]);

    if (read?.url !== url || !read) return "checking";
    return !read.text ? "unreadable" : read.text === address ? "match" : "different";
}
