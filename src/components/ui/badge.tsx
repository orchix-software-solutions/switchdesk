import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-control border px-2 py-0.5 text-support font-medium",
  {
    variants: {
      variant: {
        neutral: "border-control text-muted",
        accent: "border-accent text-accent",
        warning: "border-warning text-warning",
        danger: "border-danger text-danger",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
