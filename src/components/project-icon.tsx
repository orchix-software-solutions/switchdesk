"use client";

import { useState } from "react";
import { cn, initials, logoUrl } from "@/lib/utils";

/** The project's logo, or its initials if there is no logo or it fails to load. Decorative: always show the name nearby. */
export function ProjectIcon({ name, logoPath, className }: { name: string; logoPath: string | null; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const showLogo = logoPath !== null && failed !== logoPath;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-control bg-accent text-label font-semibold text-on-accent",
        className,
        showLogo && "border border-line bg-white p-0.5",
      )}
    >
      {showLogo ? (
        // eslint-disable-next-line @next/next/no-img-element -- small, already cached by the storage CDN
        <img
          // An image that failed before hydration never fires onError, so check once on mount too.
          ref={(img) => {
            if (img?.complete && img.naturalWidth === 0) setFailed(logoPath);
          }}
          src={logoUrl(logoPath)}
          alt=""
          className="size-full object-contain"
          onError={() => setFailed(logoPath)}
        />
      ) : (
        initials(name)
      )}
    </span>
  );
}
