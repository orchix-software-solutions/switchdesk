"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { selectProject } from "@/app/(dashboard)/actions";
import { NAV_ITEMS } from "@/components/app-nav";
import { ProjectIcon } from "@/components/project-icon";
import { ProfileMenu } from "@/components/profile-menu";
import { Button, buttonVariants } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

type Project = { id: string; name: string; logo_path: string | null };

export function ProjectSidebar({
  projects,
  currentId,
  defaultCollapsed,
  email,
}: {
  projects: Project[];
  currentId: string | null;
  defaultCollapsed: boolean;
  email: string;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(defaultCollapsed);
  const [pending, start] = React.useTransition();
  const pick = (id: string) => id !== currentId && start(() => selectProject(id));

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `sd_sidebar=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }

  return (
    <>
      {/* Phones: a picker row above the page. */}
      <div className="flex items-center gap-2 border-b border-line bg-surface px-4 py-2 md:hidden">
        {projects.length > 0 && (
          <Select value={currentId ?? undefined} onValueChange={pick} disabled={pending}>
            <SelectTrigger aria-label="Project" className="min-w-0 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Link href="/projects/new" className={buttonVariants({ variant: "secondary", size: projects.length ? "icon" : "default" })} aria-label="New project">
          <Plus aria-hidden />
          {projects.length === 0 && "New project"}
        </Link>
      </div>

      {/* Larger screens: full-height collapsible sidebar. Only the width animates;
          icons keep a fixed left offset (centred in the 48px collapsed rail) and labels fade. */}
      <aside
        aria-label="Sidebar"
        className={cn(
          "hidden h-dvh shrink-0 flex-col gap-4 overflow-hidden border-r border-line bg-surface p-2 transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex",
          collapsed ? "w-16" : "w-64",
        )}
      >
        <div className="flex min-h-11 items-center gap-2 pl-1.5">
          <Button
            size="icon"
            variant="ghost"
            onClick={toggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="md:size-9"
          >
            {collapsed ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
          </Button>
          <Link href="/inbox" tabIndex={collapsed ? -1 : undefined} aria-hidden={collapsed || undefined} className={cn("whitespace-nowrap text-section text-ink", fade(collapsed))}>
            Switchdesk
          </Link>
        </div>

        <nav aria-label="Main" className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                title={collapsed ? label : undefined}
                className={cn(
                  "flex min-h-9 items-center gap-3 overflow-hidden rounded-control px-4 text-label",
                  active ? "bg-accent/10 text-accent" : "text-muted hover:bg-ground hover:text-ink",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className={cn("whitespace-nowrap", fade(collapsed))}>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex min-h-0 flex-1 flex-col gap-1 border-t border-line pt-3">
          <span aria-hidden={collapsed || undefined} className={cn("whitespace-nowrap px-2.5 text-support font-medium text-muted", fade(collapsed))}>
            Projects
          </span>
          <ul className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-0.5 overflow-y-auto overflow-x-hidden" aria-busy={pending}>
            {projects.map((p) => {
              const active = p.id === currentId;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => pick(p.id)}
                    aria-current={active ? "true" : undefined}
                    title={collapsed ? p.name : undefined}
                    className={cn(
                      "group flex min-h-10 w-full items-center gap-3 rounded-control px-2.5 text-left text-label transition-colors",
                      // Collapsed, the solid badge alone marks the picked project.
                      active ? (collapsed ? "text-accent" : "bg-accent/10 text-accent") : collapsed ? "text-ink" : "text-ink hover:bg-ground",
                    )}
                  >
                    <ProjectIcon
                      name={p.name}
                      logoPath={p.logo_path}
                      className={cn(
                        "size-7 text-[11px] transition-colors",
                        !active && "bg-line/60 text-muted group-hover:bg-line group-hover:text-ink",
                        // A logo has no solid colour to mark the picked project when collapsed.
                        active && collapsed && p.logo_path && "outline-2 outline-accent",
                      )}
                    />
                    <span className={cn("min-w-0 flex-1 truncate", fade(collapsed))}>{p.name}</span>
                    {active && <Check className={cn("size-4 shrink-0", fade(collapsed))} aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>

          <Link
            href="/projects/new"
            title={collapsed ? "New project" : undefined}
            className={cn(buttonVariants({ variant: "secondary" }), "w-full justify-start gap-3 overflow-hidden px-[15px]")}
          >
            <Plus aria-hidden />
            <span className={cn("whitespace-nowrap", fade(collapsed))}>New project</span>
          </Link>
        </div>

        <div className="flex items-center gap-2 border-t border-line pl-1.5 pt-2">
          <ProfileMenu email={email} />
          <span aria-hidden={collapsed || undefined} className={cn("min-w-0 flex-1 truncate text-support text-muted", fade(collapsed))}>
            {email}
          </span>
        </div>
      </aside>
    </>
  );
}

// Labels stay in the DOM (they name their links) and fade with the width animation.
const fade = (collapsed: boolean) =>
  cn("transition-opacity duration-150 motion-reduce:transition-none", collapsed && "pointer-events-none opacity-0");
