import type { Metadata } from "next";
import PageSkeleton from "@/components/PageSkeleton";
import LoginClient from "./LoginClient";
import { Suspense } from "react";

export const metadata: Metadata = {
    title: "Log In",
};

export default function Page() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <LoginClient />
        </Suspense>
    );
}
