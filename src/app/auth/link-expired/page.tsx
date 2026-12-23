import Link from "next/link";
import { ResendForm } from "@/components/auth/forms";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Link expired" };

export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const recovery = (await searchParams).type === "recovery";
  return (
    <div className="grid gap-4">
      <h1 className="text-section text-ink">{recovery ? "This reset link did not work" : "Send a new confirmation link"}</h1>
      <p className="text-body text-muted">
        {recovery
          ? "Reset links work once, expire after an hour and must be opened in the browser you requested them from. Request a new one to continue."
          : "Confirmation links work once and expire after an hour. If you already confirmed, log in. Otherwise, enter your email for a new link."}
      </p>
      {recovery ? (
        <Link href="/forgot-password" className={buttonVariants()}>
          Request a new link
        </Link>
      ) : (
        <>
          <ResendForm />
          <Link href="/login" className="inline-flex min-h-11 items-center text-label text-accent underline underline-offset-4 md:min-h-0">
            Back to log in
          </Link>
        </>
      )}
    </div>
  );
}
