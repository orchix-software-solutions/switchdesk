"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Inbox, FolderKanban, ToggleRight } from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/features", label: "Features", icon: ToggleRight },
  { href: "/docs", label: "Docs", icon: BookOpen },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:pb-0"
    >
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-support font-medium md:min-h-9 md:flex-none md:flex-row md:gap-2 md:rounded-control md:px-3 md:text-label",
              active ? "text-accent md:bg-accent/10" : "text-muted hover:text-ink",
            )}
          >
            <Icon className="size-5 md:size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
