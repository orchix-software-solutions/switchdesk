import { Loading, Skeleton } from "@/components/states";

export default function DashboardLoading() {
  return (
    <Loading>
      <Skeleton className="mb-6 h-8 w-48" />
      <div className="grid gap-3">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    </Loading>
  );
}
