"use server";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { z } from "zod";
import { zodFields } from "@/lib/api-auth";
import type { FormState } from "@/lib/form";
import { createClient, getOwnerId } from "@/lib/supabase/server";
import { safeNext } from "@/lib/utils";

const email = z.string().trim().pipe(z.email("Enter a valid email address."));
const newPassword = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(72, "Use at most 72 characters.");

const NETWORK = "We could not reach the server. Check your connection and try again.";
const RATE = "Too many attempts. Wait a few minutes and try again.";

const str = (fd: FormData, key: string) => {
  const value = fd.get(key);
  return typeof value === "string" ? value : "";
};

const SENT_AGAIN = "over_email_send_rate_limit";

function limited(error: { code?: string; status?: number }) {
  return error.status === 429 || error.code === "over_request_rate_limit";
}

function down(error: unknown) {
  return isAuthRetryableFetchError(error);
}

export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = z.object({ email, password: newPassword }).safeParse({ ...values, password: str(fd, "password") });
  if (!parsed.success) return { fields: zodFields(parsed.error), values };
  try {
    const { error } = await (await createClient()).auth.signUp(parsed.data);
    if (error && error.code !== SENT_AGAIN) {
      if (down(error)) return { error: NETWORK, values };
      if (error.code === "over_request_rate_limit") return { error: RATE, values };
      if (error.code === "weak_password") return { fields: { password: "Choose a stronger password." }, values };
      return { error: "We could not create the account. Try again.", values };
    }
  } catch {
    return { error: NETWORK, values };
  }
  return { done: true, values };
}

export async function logIn(_: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password.") })
    .safeParse({ ...values, password: str(fd, "password") });
  if (!parsed.success) return { fields: zodFields(parsed.error), values };
  try {
    const { error } = await (await createClient()).auth.signInWithPassword(parsed.data);
    if (error) {
      if (down(error)) return { error: NETWORK, values };
      if (limited(error)) return { error: RATE, values };
      return {
        error: "Email or password is incorrect, or the email is not confirmed yet.",
        values,
      };
    }
  } catch {
    return { error: NETWORK, values };
  }
  redirect(safeNext(str(fd, "next")));
}

export async function forgotPassword(_: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = z.object({ email }).safeParse(values);
  if (!parsed.success) return { fields: zodFields(parsed.error), values };
  try {
    const { error } = await (await createClient()).auth.resetPasswordForEmail(parsed.data.email);
    if (error && error.code !== SENT_AGAIN) {
      if (down(error)) return { error: NETWORK, values };
      if (error.code === "over_request_rate_limit") return { error: RATE, values };
    }
  } catch {
    return { error: NETWORK, values };
  }
  return { done: true, values };
}

export async function resendConfirmation(_: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email") };
  const parsed = z.object({ email }).safeParse(values);
  if (!parsed.success) return { fields: zodFields(parsed.error), values };
  try {
    const { error } = await (await createClient()).auth.resend({ type: "signup", email: parsed.data.email });
    if (error && error.code !== SENT_AGAIN) {
      if (down(error)) return { error: NETWORK, values };
      if (error.code === "over_request_rate_limit") return { error: RATE, values };
    }
  } catch {
    return { error: NETWORK, values };
  }
  return { done: true, values };
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({ password: newPassword, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords do not match." })
    .safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { fields: zodFields(parsed.error) };
  if (!(await getOwnerId())) return { error: "This reset link has expired. Request a new one." };
  try {
    const { error } = await (await createClient()).auth.updateUser({ password: parsed.data.password });
    if (error) {
      if (down(error)) return { error: NETWORK };
      if (limited(error)) return { error: RATE };
      if (error.code === "same_password") return { fields: { password: "Choose a password you have not used before." } };
      if (error.code === "weak_password") return { fields: { password: "Choose a stronger password." } };
      return { error: "We could not change the password. Try again." };
    }
  } catch {
    return { error: NETWORK };
  }
  redirect("/inbox");
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({ current: z.string().min(1, "Enter your current password."), password: newPassword, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The passwords do not match." })
    .safeParse({ current: str(fd, "current"), password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { fields: zodFields(parsed.error) };
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const claimEmail = data?.claims.email;
    if (!claimEmail) return { error: "Your session has expired. Log in again." };
    const check = await supabase.auth.signInWithPassword({ email: claimEmail, password: parsed.data.current });
    if (check.error) {
      if (down(check.error)) return { error: NETWORK };
      if (limited(check.error)) return { error: RATE };
      return { fields: { current: "Current password is incorrect." } };
    }
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      if (down(error)) return { error: NETWORK };
      if (limited(error)) return { error: RATE };
      if (error.code === "same_password") return { fields: { password: "Choose a password you have not used before." } };
      if (error.code === "weak_password") return { fields: { password: "Choose a stronger password." } };
      return { error: "We could not change the password. Try again." };
    }
  } catch {
    return { error: NETWORK };
  }
  return { done: true };
}
