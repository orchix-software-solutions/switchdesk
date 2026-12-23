import Link from "next/link";
import { ResetForm } from "@/components/auth/forms";
import { buttonVariants } from "@/components/ui/button";
import { getOwnerId } from "@/lib/supabase/server";

export const metadata = { title: "Set a new password" };

export default async function Page() {
  if (await getOwnerId()) return <ResetForm />;
  return (
    <div className="grid gap-3">
      <h1 className="text-section text-ink">This link has expired</h1>
      <p className="text-body text-muted">Reset links work once and expire after an hour. Request a new one to continue.</p>
      <Link href="/forgot-password" className={buttonVariants()}>
        Request a new link
      </Link>
    </div>
  );
}
