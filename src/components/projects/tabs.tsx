"use client";

import { useSearchParams } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = [
  ["tickets", "Tickets"],
  ["connect", "Connect"],
  ["settings", "Settings"],
] as const;

export function ProjectTabs({ children }: { children: React.ReactNode }) {
  const tab = useSearchParams().get("tab");
  const value = TABS.some(([key]) => key === tab) ? tab! : "tickets";
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        const url = new URL(window.location.href);
        url.searchParams.set("tab", next);
        window.history.replaceState(null, "", url);
      }}
    >
      <TabsList>
        {TABS.map(([key, label]) => (
          <TabsTrigger key={key} value={key}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  );
}
