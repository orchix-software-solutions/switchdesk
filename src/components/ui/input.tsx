import * as React from "react";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-control border border-control bg-surface px-3 text-body text-ink placeholder:text-muted disabled:opacity-50 aria-invalid:border-danger";

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(field, "min-h-11 md:min-h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(field, "min-h-24 py-2", className)} {...props} />;
}
