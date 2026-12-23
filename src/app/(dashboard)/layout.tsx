import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/app-nav";
import { ProfileMenu } from "@/components/profile-menu";
import { ProjectSidebar } from "@/components/project-sidebar";
import { pickCurrent, SIDEBAR_COOKIE } from "@/lib/current-project";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  // A failed load shows an empty sidebar; each page reports its own load errors.
  const { data: projects } = await supabase.from("projects").select("id, name, logo_path").order("name").order("id");
  const current = await pickCurrent(projects ?? []);
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "1";

  const email = data.claims.email ?? "Signed in";

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-control focus:bg-surface focus:px-3 focus:py-2 focus:text-label"
      >
        Skip to content
      </a>
      {/* Phones only: the sidebar holds these on larger screens. */}
      <header className="z-30 flex items-center gap-4 border-b border-line bg-surface px-4 py-2 md:hidden">
        <Link href="/inbox" className="text-section text-ink">
          Switchdesk
        </Link>
        <AppNav />
        <div className="ml-auto">
          <ProfileMenu email={email} />
        </div>
      </header>
      <ProjectSidebar projects={projects ?? []} currentId={current?.id ?? null} defaultCollapsed={collapsed} email={email} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <main id="main" className="mx-auto w-full max-w-7xl p-4 pb-24 md:p-6 md:pb-6">
          {children}
        </main>
      </div>
    </div>
  );
}
