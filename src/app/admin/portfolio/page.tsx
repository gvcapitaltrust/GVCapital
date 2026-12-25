import PortfolioClient from "./PortfolioClient";

interface PageProps {
    searchParams: Promise<{ lang?: "en" | "zh" }>;
}

export default async function PortfolioPage({ searchParams }: PageProps) {
    const lang = (await searchParams).lang === "zh" ? "zh" : "en";

    return <PortfolioClient lang={lang} />;
}
