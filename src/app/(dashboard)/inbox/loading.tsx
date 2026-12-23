import { Loading, Skeleton } from "@/components/states";

export default function InboxLoading() {
  return (
    <Loading label="Loading inbox">
      <Skeleton className="mb-4 h-8 w-32" />
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_repeat(3,11rem)]">
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(20rem,26rem)_1fr]">
        <div className="grid gap-px">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="hidden h-64 md:block" />
      </div>
    </Loading>
  );
}
