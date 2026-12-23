"use client";

import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";

/** `what` names the copied thing in messages and for screen readers. */
export function CopyButton({ value, what, label }: { value: string; what: string; label?: string }) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success("Copied", `The ${what} ${what.endsWith("s") ? "are" : "is"} on your clipboard.`);
        } catch {
          toast.error("Could not copy", `Select the ${what} and copy manually.`);
        }
      }}
    >
      <Copy aria-hidden />
      {label ?? (
        <>
          Copy<span className="sr-only"> {what}</span>
        </>
      )}
    </Button>
  );
}
