"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import { Field } from "@/components/field";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import {
  changePassword,
  forgotPassword,
  logIn,
  resendConfirmation,
  resetPassword,
  signUp,
} from "@/app/(auth)/actions";

const linkClass = "inline-flex min-h-11 items-center text-label text-accent underline underline-offset-4 hover:no-underline md:min-h-9";

function Sent({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="status" className="grid gap-2">
      <h1 className="text-section text-ink">{title}</h1>
      <p className="text-body text-muted">{children}</p>
      <Link href="/login" className={linkClass}>
        Back to log in
      </Link>
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(logIn, {});
  return (
    <form action={action} className="grid gap-4">
      <h1 className="text-section text-ink">Log in</h1>
      <input type="hidden" name="next" value={next} />
      {state.error && (
        <div className="grid gap-1">
          <FieldError>{state.error}</FieldError>
          <Link href="/auth/link-expired" className={linkClass}>
            Send a new confirmation link
          </Link>
        </div>
      )}
      <Field name="email" label="Email" type="email" autoComplete="username" required defaultValue={state.values?.email} error={state.fields?.email} />
      <Field name="password" label="Password" type="password" autoComplete="current-password" required error={state.fields?.password} />
      <Button type="submit" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </Button>
      <div className="flex flex-wrap justify-between gap-x-4">
        <Link href="/forgot-password" className={linkClass}>
          Forgot password?
        </Link>
        <Link href="/signup" className={linkClass}>
          Create an account
        </Link>
      </div>
    </form>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, {});
  if (state.done)
    return (
      <Sent title="Check your email">
        We sent a confirmation link to {state.values?.email}. Open it to finish signing up. If you already have an account, log in instead. If nothing arrives, wait a minute and try again.
      </Sent>
    );
  return (
    <form action={action} className="grid gap-4">
      <h1 className="text-section text-ink">Create your account</h1>
      {state.error && <FieldError>{state.error}</FieldError>}
      <Field name="email" label="Email" type="email" autoComplete="username" required defaultValue={state.values?.email} error={state.fields?.email} />
      <Field name="password" label="Password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters." error={state.fields?.password} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Sign up"}
      </Button>
      <Link href="/login" className={linkClass}>
        Already have an account? Log in
      </Link>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPassword, {});
  if (state.done)
    return (
      <Sent title="Check your email">
        If {state.values?.email} can be used to log in, we sent a link to set a new password. It expires after an hour. If nothing arrives, wait a minute and try again.
      </Sent>
    );
  return (
    <form action={action} className="grid gap-4">
      <h1 className="text-section text-ink">Reset your password</h1>
      <p className="text-support text-muted">Enter your email and we will send you a link to set a new password.</p>
      {state.error && <FieldError>{state.error}</FieldError>}
      <Field name="email" label="Email" type="email" autoComplete="username" required defaultValue={state.values?.email} error={state.fields?.email} />
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <Link href="/login" className={linkClass}>
        Back to log in
      </Link>
    </form>
  );
}

export function ResendForm() {
  const [state, action, pending] = useActionState(resendConfirmation, {});
  if (state.done)
    return (
      <Sent title="Check your email">
        If {state.values?.email} is waiting for confirmation, we sent a new link. If nothing arrives, wait a minute and try again.
      </Sent>
    );
  return (
    <form action={action} className="grid gap-4">
      {state.error && <FieldError>{state.error}</FieldError>}
      <Field name="email" label="Email" type="email" autoComplete="username" required defaultValue={state.values?.email} error={state.fields?.email} />
      <Button type="submit" disabled={pending}>
        {pending ? "Sending…" : "Send a new link"}
      </Button>
    </form>
  );
}

export function ResetForm() {
  const [state, action, pending] = useActionState(resetPassword, {});
  return (
    <form action={action} className="grid gap-4">
      <h1 className="text-section text-ink">Set a new password</h1>
      {state.error && (
        <div className="grid gap-1">
          <FieldError>{state.error}</FieldError>
          <Link href="/forgot-password" className={linkClass}>
            Request a new link
          </Link>
        </div>
      )}
      <Field name="password" label="New password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters." error={state.fields?.password} />
      <Field name="confirm" label="Confirm new password" type="password" autoComplete="new-password" required error={state.fields?.confirm} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </Button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePassword, {});
  useEffect(() => {
    if (state.done) toast.success("Password changed", "Use your new password the next time you log in.");
  }, [state]);
  return (
    <form action={action} className="grid max-w-sm gap-4">
      {state.error && <FieldError>{state.error}</FieldError>}
      <Field name="current" label="Current password" type="password" autoComplete="current-password" required error={state.fields?.current} />
      <Field name="password" label="New password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters." error={state.fields?.password} />
      <Field name="confirm" label="Confirm new password" type="password" autoComplete="new-password" required error={state.fields?.confirm} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}
