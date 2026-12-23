import { ChangePasswordForm } from "@/components/auth/forms";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Account" };

export default async function Page() {
  const { data } = await (await createClient()).auth.getClaims();
  return (
    <div className="grid gap-6">
      <h1 className="text-page-title">Account</h1>
      <div className="grid gap-1">
        <span className="text-label text-ink">Email</span>
        <span className="break-all text-body text-muted">{data?.claims.email}</span>
      </div>
      <section className="grid gap-3">
        <h2 className="text-section">Change password</h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
