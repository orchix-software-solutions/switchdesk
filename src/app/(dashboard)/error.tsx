"use client";

import { ErrorState } from "@/components/states";

export default function DashboardError({ retry }: { error: Error; retry: () => void }) {
  return <ErrorState onRetry={retry} />;
}
