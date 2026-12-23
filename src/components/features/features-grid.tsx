"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, History, Pencil, Plus, ToggleRight, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { FieldError, Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { call } from "@/lib/call";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/states";
import { deleteFeature, saveFeature, setLink } from "./actions";
import type { Feature } from "./actions";
import { FEATURE_ICON_NAMES } from "./icon-names";
import { FEATURE_ICONS, featureIcon } from "./icons";

type Project = { id: string; name: string };
type LinkRow = { project_id: string; feature_id: string; enabled: boolean };
type Op = { op: "add" | "set" | "remove"; enabled: boolean };

const cellKey = (projectId: string, featureId: string) => `${projectId}:${featureId}`;

function toMap(links: LinkRow[]) {
  return Object.fromEntries(links.map((l) => [cellKey(l.project_id, l.feature_id), l.enabled]));
}

export function FeaturesGrid({
  project: selected,
  projects,
  features,
  links,
}: {
  project: Project | null;
  projects: Project[];
  features: Feature[];
  links: LinkRow[];
}) {
  const router = useRouter();
  const [, startRefresh] = React.useTransition();
  const [state, setState] = React.useState<Record<string, boolean>>(() => toMap(links));
  const [seen, setSeen] = React.useState(links);
  const [pending, setPending] = React.useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = React.useState<Feature | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<Feature | null>(null);

  if (seen !== links) {
    setSeen(links);
    setState((current) => {
      const next = toMap(links);
      for (const key of pending) {
        if (key in current) next[key] = current[key];
        else delete next[key];
      }
      return next;
    });
  }

  const refocus = React.useRef<string | null>(null);
  React.useEffect(() => {
    const target = refocus.current;
    if (!target) return;
    const el = [...document.querySelectorAll<HTMLElement>(`[data-cell="${target}"]`)].find((e) => e.offsetParent !== null);
    if (!el) return;
    el.focus();
    refocus.current = null;
  }, [state]);

  const refresh = React.useEffectEvent(() => startRefresh(() => router.refresh()));

  React.useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  function setCell(key: string, value: boolean | undefined) {
    setState((current) => {
      const next = { ...current };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
  }

  async function mutate(project: Project, feature: Feature, change: Op, offerUndo = false, restoring = false) {
    const key = cellKey(project.id, feature.id);
    const before = restoring ? undefined : state[key];
    const focusFor = (value: boolean | undefined) => (refocus.current = `${key}:${value === undefined ? "add" : "switch"}`);
    setPending((current) => new Set(current).add(key));
    const after = change.op === "remove" ? undefined : change.enabled;
    setCell(key, after);
    focusFor(after);
    const res = await call(() => setLink({ projectId: project.id, featureId: feature.id, ...change }));
    setPending((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    if (!res.ok) {
      setCell(key, before);
      focusFor(before);
      toast.error(
        "Change not saved",
        `${feature.name} in ${project.name} is back to ${before === undefined ? "not added" : before ? "on" : "off"}. ${res.error}`,
      );
      refresh();
      return;
    }
    setCell(key, after);
    if (offerUndo && before !== undefined) {
      toast.info("Removed from project", `${feature.name} is no longer added to ${project.name}.`, {
        action: { label: "Undo", onClick: () => void mutate(project, feature, { op: "add", enabled: before }, false, true) },
        duration: 8000,
      });
    }
  }

  const usedBy = deleting ? projects.filter((p) => state[cellKey(p.id, deleting.id)] !== undefined) : [];

  const card = (project: Project, feature: Feature) => {
    const key = cellKey(project.id, feature.id);
    const value = state[key];
    const added = value !== undefined;
    const busy = pending.has(key);
    const Icon = featureIcon(feature.icon);
    return (
      <li
        key={feature.id}
        className="flex aspect-square flex-col gap-2 rounded-panel border border-line bg-surface p-3 transition-colors hover:border-control"
      >
        <div className="flex items-start justify-between gap-2">
          <span
            aria-hidden
            className={cn(
              "grid size-10 place-items-center rounded-control transition-colors [&_svg]:size-5",
              value ? "bg-accent text-on-accent" : "bg-line/60 text-muted",
            )}
          >
            <Icon />
          </span>
          <div className="-mr-1.5 -mt-1.5 flex">
            <Button size="icon" variant="ghost" className="md:size-8" aria-label={`Edit ${feature.name}`} title="Edit" onClick={() => setEditing(feature)}>
              <Pencil aria-hidden />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="text-muted hover:text-danger md:size-8"
              aria-label={`Delete ${feature.name}`}
              title="Delete"
              onClick={() => setDeleting(feature)}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        </div>

        <div className="grid min-w-0 gap-0.5">
          <span className="flex min-w-0 items-center gap-1.5 text-label">
            <span className="truncate" title={feature.name}>
              {feature.name}
            </span>
            {feature.browser_visible && (
              <Eye className="size-3.5 shrink-0 text-warning" role="img" aria-label="Browser-visible" />
            )}
          </span>
          <code className="truncate font-mono text-support text-muted" title={feature.key}>
            {feature.key}
          </code>
          {feature.description && (
            <span className="line-clamp-2 break-words text-support text-muted" title={feature.description}>
              {feature.description}
            </span>
          )}
        </div>

        <div className="mt-auto">
          {added ? (
            <div className="flex items-center gap-2">
              <Switch
                checked={value}
                aria-disabled={busy}
                data-cell={`${key}:switch`}
                aria-label={`${feature.name} in ${project.name}`}
                onCheckedChange={(enabled) => !busy && void mutate(project, feature, { op: "set", enabled })}
              />
              <span className={cn("text-label", value ? "text-accent" : "text-muted")}>{value ? "On" : "Off"}</span>
              <Button
                size="icon"
                variant="ghost"
                className="ml-auto -mr-1.5 text-muted md:size-8"
                aria-disabled={busy}
                aria-label={`Remove ${feature.name} from ${project.name}`}
                title={`Remove from ${project.name}`}
                onClick={() => !busy && void mutate(project, feature, { op: "remove", enabled: value }, true)}
              >
                <X aria-hidden />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              aria-disabled={busy}
              data-cell={`${key}:add`}
              aria-label={`Add ${feature.name} to ${project.name}`}
              onClick={() => !busy && void mutate(project, feature, { op: "add", enabled: false })}
            >
              <Plus aria-hidden /> Add
            </Button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-0.5">
          <h1 className="text-page-title">Features</h1>
          {selected && <p className="text-support text-muted">For {selected.name}. Pick another project in the sidebar.</p>}
        </div>
        {selected && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link href="/features/history">
                <History aria-hidden /> History
              </Link>
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus aria-hidden /> Add feature
            </Button>
          </div>
        )}
      </div>

      {!selected ? (
        <EmptyState
          icon={<ToggleRight />}
          title="Create a project first"
          description="Features are switched on or off for each project, so you need at least one project."
          action={
            <Button asChild>
              <Link href="/projects/new">Create your first project</Link>
            </Button>
          }
        />
      ) : features.length === 0 ? (
        <EmptyState
          icon={<ToggleRight />}
          title="No features yet"
          description="A feature is something you can turn on or off for each project without deploying, such as invoice_export. Add one, then choose which projects get it."
          action={<Button onClick={() => setEditing("new")}>Add your first feature</Button>}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
          {features.map((f) => card(selected, f))}
        </ul>
      )}

      {editing && (
        <FeatureDialog
          key={editing === "new" ? "new" : editing.id}
          feature={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={refresh}
        />
      )}

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          {deleting && (
            <DeleteBody
              feature={deleting}
              usedBy={usedBy.map((p) => ({ ...p, enabled: state[cellKey(p.id, deleting.id)] }))}
              onDone={() => {
                setDeleting(null);
                refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DeleteBody({
  feature,
  usedBy,
  onDone,
}: {
  feature: Feature;
  usedBy: { id: string; name: string; enabled: boolean }[];
  onDone: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const res = await call(() => deleteFeature(feature.id));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast.success("Feature deleted", `${feature.name} was removed from every project.`);
    onDone();
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Delete {feature.name}?</DialogTitle>
        <DialogDescription>
          This permanently deletes the feature. Projects that still read{" "}
          <code className="font-mono">{feature.key}</code> will treat it as off.
        </DialogDescription>
      </DialogHeader>
      {usedBy.length > 0 ? (
        <div className="grid gap-1">
          <p className="text-label">Still used by {usedBy.length === 1 ? "1 project" : `${usedBy.length} projects`}</p>
          <ul className="grid gap-1 text-support">
            {usedBy.map((p) => (
              <li key={p.id} className="flex justify-between gap-2">
                <span className="break-words">{p.name}</span>
                <span className="text-muted">{p.enabled ? "On" : "Off"}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-support text-muted">No project uses this feature.</p>
      )}
      {error && <FieldError>{error}</FieldError>}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="secondary" disabled={busy}>
            Cancel
          </Button>
        </DialogClose>
        <Button variant="destructive" onClick={() => void confirm()} disabled={busy}>
          {busy ? "Deleting" : "Delete feature"}
        </Button>
      </DialogFooter>
    </>
  );
}

function FeatureDialog({
  feature,
  onClose,
  onSaved,
}: {
  feature: Feature | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fields, setFields] = React.useState<Record<string, string>>({});
  const [visible, setVisible] = React.useState(feature?.browser_visible ?? false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setFormError(null);
    setFields({});
    const res = await call(() =>
      saveFeature({
        id: feature?.id,
        key: feature?.key ?? String(form.get("key") ?? ""),
        name: String(form.get("name") ?? ""),
        description: String(form.get("description") ?? ""),
        browser_visible: visible,
        icon: String(form.get("icon") ?? "toggle"),
      }),
    );
    setBusy(false);
    if (!res.ok) {
      setFields(res.fields ?? {});
      setFormError(res.fields ? null : res.error);
      return;
    }
    toast.success(feature ? "Feature saved" : "Feature added", feature ? `Your changes to ${res.feature.name} are live.` : `${res.feature.name} is ready. Add it to a project to use it.`);
    onSaved();
    onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{feature ? `Edit ${feature.name}` : "Add feature"}</DialogTitle>
          <DialogDescription>
            A feature can be switched on or off for each project without deploying.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid gap-1">
            <Label htmlFor="feature-name">Name</Label>
            <Input
              id="feature-name"
              name="name"
              required
              maxLength={80}
              defaultValue={feature?.name}
              aria-invalid={fields.name ? true : undefined}
              aria-describedby={fields.name ? "feature-name-error" : undefined}
            />
            {fields.name && <FieldError id="feature-name-error">{fields.name}</FieldError>}
          </div>
          <div className="grid gap-1">
            <Label htmlFor="feature-key">Key</Label>
            <Input
              id="feature-key"
              name="key"
              required
              readOnly={feature !== null}
              maxLength={64}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="invoice_export"
              defaultValue={feature?.key}
              className="font-mono read-only:bg-ground"
              aria-invalid={fields.key ? true : undefined}
              aria-describedby={fields.key ? "feature-key-error" : "feature-key-hint"}
            />
            {fields.key ? (
              <FieldError id="feature-key-error">{fields.key}</FieldError>
            ) : (
              <p id="feature-key-hint" className="text-support text-muted">
                {feature
                  ? "The key is permanent and cannot be changed."
                  : "Your code reads this key. It is permanent once saved. Lowercase letters, numbers and underscores."}
              </p>
            )}
          </div>
          <div className="grid gap-1">
            <Label htmlFor="feature-description">Description (optional)</Label>
            <Textarea
              id="feature-description"
              name="description"
              maxLength={500}
              defaultValue={feature?.description ?? ""}
              aria-invalid={fields.description ? true : undefined}
              aria-describedby={fields.description ? "feature-description-error" : undefined}
            />
            {fields.description && <FieldError id="feature-description-error">{fields.description}</FieldError>}
          </div>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-label">Icon</legend>
            <div className="grid grid-cols-8 gap-1.5">
              {FEATURE_ICON_NAMES.map((name) => {
                const Icon = FEATURE_ICONS[name];
                return (
                  <label
                    key={name}
                    title={name}
                    className="grid h-9 cursor-pointer place-items-center rounded-control border border-line text-muted transition-colors hover:bg-ground hover:text-ink has-[:checked]:border-accent has-[:checked]:bg-accent/10 has-[:checked]:text-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
                  >
                    <input type="radio" name="icon" value={name} defaultChecked={name === (feature?.icon ?? "toggle")} className="sr-only" aria-label={name} />
                    <Icon className="size-4" aria-hidden />
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div className="flex items-start gap-3">
            <Switch id="feature-visible" checked={visible} onCheckedChange={setVisible} className="mt-0.5" />
            <div className="grid gap-1">
              <Label htmlFor="feature-visible">Browser-visible</Label>
              <p className="text-support text-muted">
                Anyone with the project&apos;s API key can read this feature, including from browser code. Leave off for anything private.
              </p>
            </div>
          </div>
          {formError && <FieldError>{formError}</FieldError>}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving" : feature ? "Save changes" : "Add feature"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
