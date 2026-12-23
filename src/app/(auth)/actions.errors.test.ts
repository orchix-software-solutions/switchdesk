import { expect, mock, test } from "bun:test";
import { AuthRetryableFetchError } from "@supabase/supabase-js";

let failure: unknown;
mock.module("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: async () => ({ error: failure }),
      resetPasswordForEmail: async () => ({ error: failure }),
    },
  }),
  getOwnerId: async () => null,
}));
const { forgotPassword, logIn } = await import("./actions");

const form = (values: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};

test("an unreachable auth server is a network problem, not a wrong password or a sent email", async () => {
  failure = new AuthRetryableFetchError("down", 503);
  expect((await logIn({}, form({ email: "a@b.co", password: "x" }))).error).toStartWith("We could not reach");
  const reset = await forgotPassword({}, form({ email: "a@b.co" }));
  expect(reset.done).toBeUndefined();
  expect(reset.error).toStartWith("We could not reach");
});

test("a per-user email interval looks the same as success so registration is not revealed", async () => {
  failure = { code: "over_email_send_rate_limit", status: 429 };
  expect((await forgotPassword({}, form({ email: "a@b.co" }))).done).toBe(true);
  failure = { code: "over_request_rate_limit", status: 429 };
  expect((await forgotPassword({}, form({ email: "a@b.co" }))).error).toStartWith("Too many");
});
