/** Every upload stays under 1 MB. */
export const MAX_UPLOAD_BYTES = 1_000_000;
/** Larger than any phone photo or bank document; opening more could freeze a phone. */
const MAX_CHOSEN_BYTES = 30_000_000;
const MAX_PDF_PAGES = 20;

export class ShrinkError extends Error { }

const newCanvas = (width: number, height: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ShrinkError();
    ctx.fillStyle = "#fff"; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return { canvas, ctx };
};

/** A JPEG below `limit` bytes. Lowers the quality first, then the size. */
async function jpegUnder(source: CanvasImageSource, width: number, height: number, limit: number): Promise<{ blob: Blob; width: number; height: number }> {
    for (let scale = Math.min(1, 2400 / Math.max(width, height)); Math.max(width, height) * scale > 300; scale *= 0.8) {
        const { canvas, ctx } = newCanvas(width * scale, height * scale);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.85, 0.7, 0.55]) {
            const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
            if (blob && blob.size < limit) return { blob, width: canvas.width, height: canvas.height };
        }
    }
    throw new ShrinkError();
}

/** Turns each page into a picture and puts them in a new PDF. */
async function shrinkPdf(file: File): Promise<Blob> {
    const [pdfjs, { jsPDF }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("jspdf")]);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
    const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
    try {
        const pdf = await task.promise;
        if (pdf.numPages > MAX_PDF_PAGES) throw new ShrinkError();
        const limit = (MAX_UPLOAD_BYTES * 0.95) / pdf.numPages;
        let out: InstanceType<typeof jsPDF> | undefined;
        for (let n = 1; n <= pdf.numPages; n++) {
            const page = await pdf.getPage(n);
            const size = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({ scale: 1800 / Math.max(size.width, size.height) });
            const { canvas } = newCanvas(viewport.width, viewport.height);
            // "print" keeps going when the client switches to another app or tab.
            await page.render({ canvas, viewport, intent: "print" }).promise;
            const { blob } = await jpegUnder(canvas, canvas.width, canvas.height, limit);
            const format = [size.width, size.height];
            const turned = size.width > size.height ? "landscape" : "portrait";
            if (out) out.addPage(format, turned);
            else out = new jsPDF({ unit: "pt", format, orientation: turned });
            out.addImage(new Uint8Array(await blob.arrayBuffer()), "JPEG", 0, 0, size.width, size.height);
        }
        return out!.output("blob");
    } finally {
        await task.destroy();
    }
}

/** The same picture or PDF, below 1 MB. A file already below it is left as it is. */
export async function shrinkFile(file: File): Promise<File> {
    if (file.size < MAX_UPLOAD_BYTES) return file;
    if (file.size > MAX_CHOSEN_BYTES) throw new ShrinkError();
    const isPdf = file.type === "application/pdf";
    let blob: Blob;
    if (isPdf) blob = await shrinkPdf(file);
    else {
        const image = await createImageBitmap(file);
        blob = (await jpegUnder(image, image.width, image.height, MAX_UPLOAD_BYTES)).blob;
        image.close();
    }
    if (blob.size >= MAX_UPLOAD_BYTES) throw new ShrinkError();
    return new File([blob], file.name.replace(/\.[^.]*$/, "") + (isPdf ? ".pdf" : ".jpg"), { type: isPdf ? "application/pdf" : "image/jpeg" });
}

/** For the notice when shrinkFile fails: too large, damaged, or a PDF with a password. */
export const shrinkFailed = (zh: boolean) => zh
    ? "无法把此文件压缩至 1 MB 以下。请上传清晰的照片或截图。"
    : "This file could not be made smaller than 1 MB. Please upload a clear photo or screenshot instead.";
