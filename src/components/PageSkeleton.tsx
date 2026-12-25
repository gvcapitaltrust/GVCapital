/** Placeholder with the shape of a typical page: header, cards, list. */
export default function PageSkeleton() {
    return (
        <div role="status" className="w-full space-y-3 p-3 sm:p-4 motion-safe:animate-pulse">
            <span className="sr-only">Loading / 加载中</span>
            <div className="h-10 w-56 rounded-2xl bg-gray-200" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bg-gray-200" />)}
            </div>
            <div className="space-y-3">
                {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-12 rounded-2xl bg-gray-100" />)}
            </div>
        </div>
    );
}
