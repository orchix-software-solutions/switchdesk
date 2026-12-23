"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { setCurrentProject } from "@/lib/current-project";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function selectProject(id: string) {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return;
  await setCurrentProject(parsed.data);
}
