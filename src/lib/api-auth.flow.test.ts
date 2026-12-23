import { beforeEach, describe, expect, mock, test } from "bun:test";
import { hashSecret } from "./credentials";

type Row = Record<string, unknown>;
const state = {
  projects: [] as Row[],
  secrets: [] as Row[],
  allowed: true,
  retryAfter: 9,
  touched: [] as string[],
};

const fake = {
  from(table: "projects" | "api_secrets") {
    let column = "";
    let value: unknown;
    const rows = () => (table === "projects" ? state.projects : state.secrets);
    const chain = {
      select: () => chain,
      eq(c: string, v: unknown) {
        column = c;
        value = v;
        return chain;
      },
      maybeSingle: async () => ({ data: rows().find((r) => r[column] === value) ?? null, error: null }),
      update: () => ({
        eq: async (_c: string, id: string) => {
          state.touched.push(id);
          return { error: null };
        },
      }),
    };
    return chain;
  },
  rpc: async () => ({ data: [{ allowed: state.allowed, retry_after: state.retryAfter }], error: null }),
};

mock.module("@/lib/supabase/admin", () => ({ createAdminClient: () => fake }));

const { authenticate } = await import("./api-auth");

const KEY = "sd_key_" + "a".repeat(64);
const SECRET = "sd_secret_" + "b".repeat(64);
const call = (token: string, secretOnly = false) =>
  authenticate(new Request("http://x.test", { headers: { authorization: `Bearer ${token}` } }), { secretOnly });

beforeEach(() => {
  state.projects = [{ id: "p1", api_key: KEY }];
  state.secrets = [{ id: "s1", project_id: "p1", secret_hash: hashSecret(SECRET), expires_at: null, last_used_at: null }];
  state.allowed = true;
  state.touched = [];
});

describe("authenticate with a database", () => {
  test("accepts a key and a secret and derives the project from the credential", async () => {
    expect(await call(KEY)).toEqual({ projectId: "p1", kind: "key" });
    expect(await call(SECRET)).toEqual({ projectId: "p1", kind: "secret" });
  });

  test("unknown credentials are 401", async () => {
    expect(((await call("sd_key_" + "0".repeat(64))) as Response).status).toBe(401);
    expect(((await call("sd_secret_" + "0".repeat(64))) as Response).status).toBe(401);
  });

  test("expired secret is 401, secret still in its grace window is accepted", async () => {
    state.secrets[0].expires_at = new Date(Date.now() - 1000).toISOString();
    expect(((await call(SECRET)) as Response).status).toBe(401);
    state.secrets[0].expires_at = new Date(Date.now() + 3600_000).toISOString();
    expect(await call(SECRET)).toEqual({ projectId: "p1", kind: "secret" });
  });

  test("key on a secret-only action is 403", async () => {
    const res = (await call(KEY, true)) as Response;
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("secret_required");
    expect(await call(SECRET, true)).toEqual({ projectId: "p1", kind: "secret" });
  });

  test("over the limit is 429 with Retry-After", async () => {
    state.allowed = false;
    const res = (await call(SECRET)) as Response;
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("9");
  });

  test("last_used_at is written when never used or stale, not when fresh", async () => {
    await call(SECRET);
    expect(state.touched).toEqual(["s1"]);
    state.touched = [];
    state.secrets[0].last_used_at = new Date(Date.now() - 60_000).toISOString();
    await call(SECRET);
    expect(state.touched).toEqual([]);
    state.secrets[0].last_used_at = new Date(Date.now() - 6 * 60_000).toISOString();
    await call(SECRET);
    expect(state.touched).toEqual(["s1"]);
  });
});
