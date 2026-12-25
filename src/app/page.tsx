export const dynamic = 'force-dynamic';
import HomeClient from "./HomeClient";
import PageSkeleton from "@/components/PageSkeleton";
import { Suspense } from "react";

export default function Home() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HomeClient />
    </Suspense>
  );
}
