import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/forms";
import { getOwnerId } from "@/lib/supabase/server";
import { safeNext } from "@/lib/utils";

export const metadata = { title: "Log in" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getOwnerId()) redirect(next);
  return <LoginForm next={next} />;
}
