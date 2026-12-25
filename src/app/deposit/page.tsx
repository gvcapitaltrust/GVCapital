import { redirect } from "next/navigation";

// Old address. The dashboard screen checks the signed agreement and sends the emails.
export default async function DepositPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
    redirect(`/dashboard/deposit?lang=${(await searchParams).lang === "zh" ? "zh" : "en"}`);
}
