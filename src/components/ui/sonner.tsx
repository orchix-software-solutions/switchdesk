"use client";

import { Toaster as Sonner, toast as sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      closeButton
      position="bottom-right"
      mobileOffset={{ bottom: 72 }}
      theme="system"
      style={
        {
          "--normal-bg": "var(--color-surface)",
          "--normal-text": "var(--color-ink)",
          "--normal-border": "var(--color-line)",
          "--border-radius": "var(--radius-panel)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          description: "!text-muted",
          closeButton: "after:absolute after:-inset-[13px] after:content-['']",
          actionButton: "relative max-md:!h-11",
        },
      }}
    />
  );
}

type Options = {
  action?: { label: string; onClick: () => void };
  duration?: number;
};

const logIn = () => {
  const url = new URL("/login", window.location.origin);
  url.searchParams.set("next", window.location.pathname + window.location.search);
  window.location.assign(url);
};

const show =
  (kind: "success" | "error" | "info") =>
  (title: string, description: string, options: Options = {}) =>
    sonner[kind](title, {
      description,
      closeButton: true,
      ...(kind === "error" && /^Your session /.test(description) && { action: { label: "Log in", onClick: logIn } }),
      ...options,
    });

export const toast = {
  success: show("success"),
  error: show("error"),
  info: show("info"),
};
