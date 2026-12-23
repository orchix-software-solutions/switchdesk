"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 px-4 py-12 text-center", className)}>
      {icon && <div className="text-muted [&_svg]:size-8">{icon}</div>}
      <h2 className="text-section text-ink">{title}</h2>
      <p className="max-w-md text-support text-muted">{description}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description = "We could not load this. Check your connection and try again.",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const router = useRouter();
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 px-4 py-12 text-center", className)}>
      <AlertTriangle className="size-8 text-danger" aria-hidden />
      <h2 className="text-section text-ink">{title}</h2>
      <p className="max-w-md text-support text-muted">{description}</p>
      <Button variant="secondary" onClick={onRetry ?? (() => router.refresh())}>
        Try again
      </Button>
    </div>
  );
}

export function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div aria-hidden className={cn("skeleton h-4 w-full", className)} {...props} />;
}

export function Loading({ label = "Loading", children }: { label?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
