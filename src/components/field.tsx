"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { FieldError, Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

export function Field({
  label,
  error,
  hint,
  ...props
}: React.ComponentProps<"input"> & { name: string; label: string; error?: string; hint?: string }) {
  const id = React.useId();
  const [visible, setVisible] = React.useState(false);
  const password = props.type === "password";
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...props}
          {...(password && { type: visible ? "text" : "password", className: "pr-11" })}
        />
        {password && (
          <button
            type="button"
            onClick={() => setVisible(!visible)}
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-control text-muted hover:text-ink"
          >
            {visible ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-support text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}
