"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { createProject, deleteProject, setNewTicketEmails, updateProject } from "@/app/(dashboard)/projects/actions";
import { Field } from "@/components/field";
import { SecretScreen } from "@/components/projects/connect";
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
import { Textarea } from "@/components/ui/input";
import { FieldError, Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { call } from "@/lib/call";

const UNKNOWN = "We could not confirm whether the project was deleted. Reload the page and check before trying again.";

function Description({ error, defaultValue }: { error?: string; defaultValue?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="description">Description (optional)</Label>
      <Textarea id="description" name="description" maxLength={500} defaultValue={defaultValue} aria-invalid={error ? true : undefined} aria-describedby={error ? "description-error" : undefined} />
      {error && <FieldError id="description-error">{error}</FieldError>}
    </div>
  );
}

export function NewProjectForm({ baseUrl }: { baseUrl: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(createProject, {});
  const connect = state.done && state.projectId && state.apiKey && state.secret;
  return (
    <>
      <Dialog open={!!connect}>
        <DialogContent
          hideClose
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>Connect your project</DialogTitle>
            <DialogDescription>Your project is created. Connect it with the secret below.</DialogDescription>
          </DialogHeader>
          {connect && (
            <SecretScreen
              projectId={state.projectId!}
              apiKey={state.apiKey!}
              baseUrl={baseUrl}
              secret={state.secret!}
              replaced={false}
              onDone={() => router.push(`/projects/${state.projectId}?tab=connect`)}
            />
          )}
        </DialogContent>
      </Dialog>
    <form action={action} className="grid max-w-lg gap-4">
      <h1 className="text-page-title">New project</h1>
      {state.error && <FieldError>{state.error}</FieldError>}
      <Field name="name" label="Name" required minLength={2} maxLength={60} defaultValue={state.values?.name} error={state.fields?.name} />
      <Description defaultValue={state.values?.description} error={state.fields?.description} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Creating…" : "Create project"}
      </Button>
    </form>
    </>
  );
}

export function EditProjectForm({ id, name, description }: { id: string; name: string; description: string }) {
  const [state, action, pending] = useActionState(updateProject, {});
  useEffect(() => {
    if (state.done) toast.success("Project saved", "Your changes are live.");
  }, [state]);
  return (
    <form action={action} className="grid max-w-lg gap-4">
      <input type="hidden" name="id" value={id} />
      {state.error && <FieldError>{state.error}</FieldError>}
      <Field name="name" label="Name" required minLength={2} maxLength={60} defaultValue={state.values?.name ?? name} error={state.fields?.name} />
      <Description defaultValue={state.values?.description ?? description} error={state.fields?.description} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}

export function DeleteProject({ id, name, ticketCount }: { id: string; name: string; ticketCount: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const tickets = `${ticketCount.toLocaleString("en-GB")} ${ticketCount === 1 ? "ticket" : "tickets"}`;

  return (
    <section className="grid max-w-lg gap-3 border-t border-line pt-6">
      <h2 className="text-section text-danger">Delete project</h2>
      <p className="text-support text-muted">
        Permanently deletes this project, its {tickets} and the requesters&apos; details. Its API key and secrets stop working immediately.
      </p>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          setTyped("");
          setError(undefined);
        }}
      >
        <DialogTrigger asChild>
          <Button variant="destructive" className="justify-self-start">
            Delete project
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {name}?</DialogTitle>
            <DialogDescription>
              This deletes {tickets} for good and stops API access now. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <Field name="confirm" label={`Type "${name}" to confirm`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" error={error} />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary" disabled={pending}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={pending || typed !== name}
              onClick={() =>
                start(async () => {
                  const result = await call(() => deleteProject({ projectId: id, confirm: typed }), UNKNOWN);
                  if (result.error) return setError(result.error);
                  toast.success("Project deleted", `${name} and its tickets were permanently deleted.`);
                  router.push("/projects");
                  router.refresh();
                })
              }
            >
              {pending ? "Deleting…" : "Delete forever"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function NewTicketEmails({ projectId, on }: { projectId: string; on: boolean }) {
  const [checked, setChecked] = useState(on);
  const [pending, start] = useTransition();
  return (
    <section className="flex max-w-lg items-start gap-3 border-t border-line pt-6">
      <Switch
        id="notify-new-tickets"
        checked={checked}
        aria-disabled={pending}
        className="mt-0.5"
        onCheckedChange={(next) => {
          if (pending) return;
          setChecked(next);
          start(async () => {
            const result = await call(() => setNewTicketEmails({ projectId, on: next }));
            if (result.error) {
              setChecked(!next);
              toast.error("Setting not saved", result.error);
            }
          });
        }}
      />
      <div className="grid gap-1">
        <Label htmlFor="notify-new-tickets">Email me about new tickets</Label>
        <p className="text-support text-muted">
          You get an email when this project receives a ticket. Requesters always get a confirmation and your replies.
        </p>
      </div>
    </section>
  );
}
