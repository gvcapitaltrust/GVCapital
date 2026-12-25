import type { Metadata } from 'next';
import PageSkeleton from "@/components/PageSkeleton";
import VerifyClient from './VerifyClient';
import { Suspense } from 'react';

export const metadata: Metadata = {
    title: 'Identity Verification',
};

export default function Page() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <VerifyClient />
        </Suspense>
    );
}
