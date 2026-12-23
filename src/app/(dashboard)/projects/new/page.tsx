import { NewProjectForm } from "@/components/projects/forms";
import { siteUrl } from "../queries";

export const metadata = { title: "New project" };

export default function Page() {
  return <NewProjectForm baseUrl={siteUrl()} />;
}
