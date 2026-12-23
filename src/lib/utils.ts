import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["page-title", "section", "body", "label", "support"],
      radius: ["control", "panel"],
      shadow: ["overlay"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const ORIGIN = "http://same-site.invalid";

export function safeNext(value: unknown, fallback = "/inbox") {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\") || /[\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, ORIGIN);
    if (url.origin !== ORIGIN) return fallback;
    if (url.pathname.startsWith("//")) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

const formatter = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export const formatUtc = (iso: string) => `${formatter.format(new Date(iso))} UTC`;

// Vercel rejects requests over about 4.5 MB, so this covers all files in one request together.
export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const LOGO_TOO_LARGE = "Logos must be 2 MB or smaller.";
export const logoUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/logos/${path}`;

// "Sherly Jewels" -> "SJ", "Acme" -> "AC".
export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const chars = words.length > 1 ? [[...words[0]][0], [...words[1]][0]] : [...words[0]].slice(0, 2);
  return chars.join("").toUpperCase();
}
