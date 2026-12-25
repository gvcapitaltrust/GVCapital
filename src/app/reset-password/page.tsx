import type { Metadata } from "next";
import ResetPasswordClient from "./ResetPasswordClient";

export const metadata: Metadata = { title: "Reset Password" };

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    return <ResetPasswordClient lang={(await searchParams).lang === "zh" ? "zh" : "en"} />;
}
