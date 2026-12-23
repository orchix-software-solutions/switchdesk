"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Copy } from "lucide-react";
import { checkConnection, replaceSecret } from "@/app/(dashboard)/projects/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { call } from "@/lib/call";

const UNKNOWN = "We could not confirm whether the secret was replaced. Reload this page and check before trying again.";

const curlFor = (baseUrl: string, secret: string) =>
  `curl ${baseUrl}/api/v1/tickets \\
  -H "Authorization: Bearer ${secret}" \\
  -H "Content-Type: application/json" \\
  -d '{"subject":"My first ticket","message":"Sent from curl","requester":{"email":"test@example.com"}}'`;

function CopyButton({ value, what }: { value: string; what: string }) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success("Copied", `The ${what} is on your clipboard.`);
        } catch {
          toast.error("Could not copy", `Select the ${what} and copy it yourself.`);
        }
      }}
    >
      <Copy aria-hidden />
      Copy<span className="sr-only"> {what}</span>
    </Button>
  );
}

function Block({ label, value, what, pre }: { label: string; value: string; what: string; pre?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-label text-ink">{label}</span>
        <CopyButton value={value} what={what} />
      </div>
      {pre ? (
        <pre tabIndex={0} aria-label={label} className="whitespace-pre-wrap break-all rounded-control border border-line bg-ground p-3 font-mono text-support text-ink">
          {value}
        </pre>
      ) : (
        <code className="select-all break-all rounded-control border border-line bg-ground p-3 font-mono text-support text-ink">{value}</code>
      )}
    </div>
  );
}

function Waiting({ projectId, linkReady, replaced }: { projectId: string; linkReady: boolean; replaced: boolean }) {
  const [found, setFound] = useState<{ lastUsedAt: string | null; ticketId: string | null }>({ lastUsedAt: null, ticketId: null });
  const [failed, setFailed] = useState(false);
  const connected = found.lastUsedAt !== null;

  useEffect(() => {
    if (connected) return;
    let live = true;
    const timer = setInterval(async () => {
      const result = await call(() => checkConnection(projectId));
      if (!live) return;
      setFailed("error" in result);
      if (!("error" in result)) setFound(result);
    }, 3000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [projectId, connected]);

  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-control border border-line p-3">
      {connected ? (
        <>
          <Badge variant="accent">Connected</Badge>
          <span className="text-support text-muted">Your project sent a request.</span>
          {found.ticketId && linkReady && (
            <Link href={`/inbox?project=${projectId}&ticket=${found.ticketId}`} className="inline-flex min-h-11 items-center text-label text-accent underline underline-offset-4 md:min-h-0">
              View the new ticket
            </Link>
          )}
        </>
      ) : (
        <>
          <Badge variant="neutral">Waiting</Badge>
          <span className="text-label text-ink">{replaced ? "Waiting for a request with the new secret" : "Waiting for your first request"}</span>
          <span className="text-support text-muted">
            {failed ? "Could not check just now. Trying again." : "Checking every 3 seconds."}
          </span>
        </>
      )}
    </div>
  );
}

export function SecretScreen({
  projectId,
  apiKey,
  baseUrl,
  secret,
  replaced,
  onDone,
}: {
  projectId: string;
  apiKey: string;
  baseUrl: string;
  secret: string;
  replaced: boolean;
  onDone: () => void;
}) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (saved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);
  return (
    <div className="grid gap-4">
      <div role="alert" className="rounded-control border border-warning p-3 text-support text-warning">
        Copy your API secret now. It will not be shown again. If you lose it, replace it with a new one.
      </div>
      <Block label="API secret (server only)" value={secret} what="secret" />
      <Block label="API key (safe in browser code)" value={apiKey} what="key" />
      <Block label="Try it" value={curlFor(baseUrl, secret)} what="command" pre />
      <Waiting projectId={projectId} linkReady={saved} replaced={replaced} />
      <label className="flex min-h-11 items-center gap-3 text-label text-ink">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="size-5 accent-accent" />
        I have saved my API secret
      </label>
      <Button type="button" disabled={!saved} onClick={onDone} className="justify-self-start">
        Done
      </Button>
    </div>
  );
}

export function ConnectPanel({
  projectId,
  apiKey,
  baseUrl,
  lastFour,
  lastUsedAt,
  lastUsedLabel,
  expiringNote,
}: {
  projectId: string;
  apiKey: string;
  baseUrl: string;
  lastFour: string | null;
  lastUsedAt: string | null;
  lastUsedLabel: string | null;
  expiringNote: string | null;
}) {
  return (
    <div className="grid max-w-2xl gap-5">
      <p className="text-support text-muted">
        New to the API? Read the{" "}
        <Link href="/docs" className="text-accent underline underline-offset-4">
          documentation
        </Link>{" "}
        for endpoints, errors and code you can copy.
      </p>
      <Block label="API key (safe in browser code)" value={apiKey} what="key" />
      <div className="grid gap-1">
        <span className="text-label text-ink">API secret (server only)</span>
        <code className="font-mono text-body text-ink">{lastFour ? `sd_secret_…${lastFour}` : "No active secret"}</code>
        <p className="text-support text-muted">
          {lastUsedLabel ? `Last used ${lastUsedLabel}, accurate to 5 minutes.` : "Not used yet."}
          {expiringNote && ` ${expiringNote}`}
        </p>
      </div>
      <Block label="Try it (replace $SWITCHDESK_SECRET with your secret)" value={curlFor(baseUrl, "$SWITCHDESK_SECRET")} what="command" pre />
      {!lastUsedAt && <Waiting projectId={projectId} linkReady replaced={false} />}
      <ReplaceSecret projectId={projectId} apiKey={apiKey} baseUrl={baseUrl} />
    </div>
  );
}

function ReplaceSecret({ projectId, apiKey, baseUrl }: { projectId: string; apiKey: string; baseUrl: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [expireNow, setExpireNow] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  const close = () => {
    setOpen(false);
    setSecret(null);
    setError(undefined);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : secret || pending ? undefined : close())}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="justify-self-start">
          Replace secret
        </Button>
      </DialogTrigger>
      <DialogContent
        hideClose={!!secret}
        onInteractOutside={(e) => secret && e.preventDefault()}
        onEscapeKeyDown={(e) => secret && e.preventDefault()}
      >
        {secret ? (
          <>
            <DialogHeader>
              <DialogTitle>Your new API secret</DialogTitle>
              <DialogDescription>Put it in your project before you close this.</DialogDescription>
            </DialogHeader>
            <SecretScreen projectId={projectId} apiKey={apiKey} baseUrl={baseUrl} secret={secret} replaced onDone={close} />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Replace the API secret</DialogTitle>
              <DialogDescription>You will get a new secret. When should the current one stop working?</DialogDescription>
            </DialogHeader>
            <fieldset className="grid gap-1">
              <legend className="sr-only">When the current secret stops working</legend>
              {[
                [false, "In 24 hours", "Time to update your project. Both secrets work until then."],
                [true, "Right now", "Use this if the secret leaked. Requests with it fail at once."],
              ].map(([value, title, hint]) => (
                <label key={title as string} className="flex min-h-11 items-start gap-3 py-2">
                  <input
                    type="radio"
                    name="expire"
                    checked={expireNow === value}
                    onChange={() => setExpireNow(value as boolean)}
                    className="mt-1 size-5 accent-accent"
                  />
                  <span className="grid">
                    <span className="text-label text-ink">{title as string}</span>
                    <span className="text-support text-muted">{hint as string}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {error && <FieldError>{error}</FieldError>}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary" disabled={pending}>
                  Cancel
                </Button>
              </DialogClose>
              <Button
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const result = await call(() => replaceSecret({ projectId, expireNow }), UNKNOWN);
                    if ("secret" in result) setSecret(result.secret);
                    else setError(result.error);
                  })
                }
              >
                {pending ? "Replacing…" : "Replace secret"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
