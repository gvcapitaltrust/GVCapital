import UserPortfolioClient from "./UserPortfolioClient";

interface PageProps {
    searchParams: Promise<{ lang?: "en" | "zh" }>;
}

export default async function UserPortfolioPage({ searchParams }: PageProps) {
    const lang = (await searchParams).lang === "zh" ? "zh" : "en";

    return <UserPortfolioClient lang={lang} />;
}
