import type { Metadata } from 'next';
import PageSkeleton from "@/components/PageSkeleton";
import RegisterClient from './RegisterClient';
import { Suspense } from 'react';

export const metadata: Metadata = {
    title: 'Register',
};

export default function Page() {
    return (
        <Suspense fallback={<PageSkeleton />}>
            <RegisterClient />
        </Suspense>
    );
}
