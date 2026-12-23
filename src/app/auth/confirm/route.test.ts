import { beforeEach, expect, mock, test } from "bun:test";
import { NextRequest } from "next/server";

let calls: unknown[][] = [];
let error: unknown = null;
mock.module("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      exchangeCodeForSession: async (...args: unknown[]) => (calls.push(["code", ...args]), { error }),
      verifyOtp: async (...args: unknown[]) => (calls.push(["otp", ...args]), { error }),
    },
  }),
  getOwnerId: async () => null,
}));
const { GET } = await import("./route");
const go = async (query: string) => new URL((await GET(new NextRequest(`https://desk.example/auth/confirm?${query}`))).headers.get("location")!);

beforeEach(() => {
  calls = [];
  error = null;
});

test("a reset link from Supabase's default email opens the new-password page", async () => {
  expect((await go("type=recovery&code=abc")).pathname).toBe("/reset-password");
  expect(calls).toEqual([["code", "abc"]]);
});

test("a token_hash link from the custom templates still works", async () => {
  expect((await go("type=recovery&token_hash=h")).pathname).toBe("/reset-password");
  expect((await go("type=email&token_hash=h")).pathname).toBe("/projects");
  expect(calls.map((c) => c[0])).toEqual(["otp", "otp"]);
});

test("failed, empty and expired links offer a new reset link", async () => {
  expect((await go("type=recovery&error=access_denied&error_code=otp_expired")).href).toEndWith("/auth/link-expired?type=recovery");
  expect(calls).toEqual([]);
  error = { code: "bad_code_verifier" };
  expect((await go("type=recovery&code=abc")).href).toEndWith("/auth/link-expired?type=recovery");
});
