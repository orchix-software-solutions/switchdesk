import { ErrorState } from "@/components/states";
import { FeaturesGrid } from "@/components/features/features-grid";
import { pickCurrent } from "@/lib/current-project";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Features" };

const PAGE = 1000;

export default async function Page() {
  const supabase = await createClient();
  const [projects, features] = await Promise.all([
    supabase.from("projects").select("id, name").order("name").order("id"),
    supabase.from("features").select("*").order("name").order("id"),
  ]);

  const links = [];
  let failed = false;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("project_features")
      .select("project_id, feature_id, enabled")
      .order("project_id")
      .order("feature_id")
      .range(from, from + PAGE - 1);
    if (error || !data) {
      failed = true;
      break;
    }
    links.push(...data);
    if (data.length < PAGE) break;
  }

  if (projects.error || features.error || failed || !projects.data || !features.data) {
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
