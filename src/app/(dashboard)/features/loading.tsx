import { Loading, Skeleton } from "@/components/states";

export default function FeaturesLoading() {
  return (
    <Loading label="Loading features">
      <Skeleton className="mb-1 h-8 w-40" />
      <Skeleton className="mb-4 h-4 w-64" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-square rounded-panel" />
        ))}
      </div>
    </Loading>
  );
}
