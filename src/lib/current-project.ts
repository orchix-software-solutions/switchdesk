import "server-only";
import { cookies } from "next/headers";

export const PROJECT_COOKIE = "sd_project";
export const SIDEBAR_COOKIE = "sd_sidebar";

export async function setCurrentProject(id: string) {
  (await cookies()).set(PROJECT_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
}

// The picked project, or the first one if nothing is picked or the picked one was deleted.
export async function pickCurrent<T extends { id: string }>(projects: T[]): Promise<T | null> {
  const id = (await cookies()).get(PROJECT_COOKIE)?.value;
  return projects.find((p) => p.id === id) ?? projects[0] ?? null;
}
