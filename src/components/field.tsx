import * as React from "react";
import { FieldError, Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export function Field({
  label,
  error,
  hint,
  ...props
}: React.ComponentProps<"input"> & { name: string; label: string; error?: string; hint?: string }) {
  const id = React.useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...props} />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-support text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
