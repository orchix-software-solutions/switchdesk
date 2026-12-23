import { expect, test } from "bun:test";
import { changePassword, forgotPassword, logIn, resetPassword, signUp } from "./actions";

const form = (values: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};

test("sign up rejects short passwords and bad emails and keeps the email", async () => {
  const state = await signUp({}, form({ email: "not-an-email", password: "short" }));
  expect(state.fields?.email).toBeDefined();
  expect(state.fields?.password).toBe("Use at least 10 characters.");
  expect(state.values?.email).toBe("not-an-email");
  expect(state.done).toBeUndefined();
});

test("log in and forgot password validate before calling the server", async () => {
  expect((await logIn({}, form({ email: "a@b.co", password: "" }))).fields?.password).toBeDefined();
  expect((await forgotPassword({}, form({ email: "nope" }))).fields?.email).toBeDefined();
});

test("password change and reset require matching passwords", async () => {
  const pair = { password: "a-long-enough-pass", confirm: "a-different-one-1" };
  expect((await resetPassword({}, form(pair))).fields?.confirm).toBe("The passwords do not match.");
  expect((await changePassword({}, form({ current: "x", ...pair }))).fields?.confirm).toBe("The passwords do not match.");
});
