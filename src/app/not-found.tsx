import Link from "next/link";
import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center">
      <EmptyState
        title="We could not find that page"
        description="It may have been deleted, or the link may be wrong."
        action={
          <Button asChild>
            <Link href="/inbox">Go to inbox</Link>
          </Button>
        }
      />
    </main>
  );
}
