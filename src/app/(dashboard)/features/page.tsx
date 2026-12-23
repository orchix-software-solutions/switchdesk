import { ErrorState } from "@/components/states";
import { FeaturesGrid } from "@/components/features/features-grid";
import { pickCurrent } from "@/lib/current-project";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Features" };

const PAGE = 1000;

async function loadLinks(supabase: Awaited<ReturnType<typeof createClient>>) {
  const links = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("project_features")
      .select("project_id, feature_id, enabled")
      .order("project_id")
      .order("feature_id")
      .range(from, from + PAGE - 1);
    if (error || !data) return null;
    links.push(...data);
    if (data.length < PAGE) return links;
  }
}

export default async function Page() {
  const supabase = await createClient();
  const [projects, features, links] = await Promise.all([
    supabase.from("projects").select("id, name").order("name").order("id"),
    supabase.from("features").select("*").order("name").order("id"),
    loadLinks(supabase),
  ]);

  if (projects.error || features.error || !links || !projects.data || !features.data) {
    return (
      <ErrorState
        title="Could not load features"
        description="Your switches are unchanged. Check your connection and try again."
      />
    );
  }

  const current = await pickCurrent(projects.data);
  return <FeaturesGrid project={current} projects={projects.data} features={features.data} links={links} />;
}
