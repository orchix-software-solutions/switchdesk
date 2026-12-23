import { beforeEach, describe, expect, mock, test } from "bun:test";
import { db, fake, KEY_A, KEY_B, reset, SECRET_A } from "@/test-fake-db";

mock.module("@/lib/supabase/admin", () => ({ createAdminClient: () => fake }));
const { GET, OPTIONS } = await import("./route");

const get = (token: string | null = SECRET_A, headers: Record<string, string> = {}) =>
  GET(new Request("http://x.test/api/v1/features", { headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } }));

const link = (project_id: string, key: string, enabled: boolean, browser_visible: boolean) =>
  db.links.push({ project_id, enabled, features: { key, browser_visible } });

beforeEach(() => {
  reset();
  link("pa", "invoice_export", true, false);
  link("pa", "dark_mode", false, true);
  link("pa", "beta_search", true, true);
  link("pb", "other_project", true, true);
});

describe("GET /features", () => {
  test("secret sees all of this project's features as booleans", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ features: { beta_search: true, dark_mode: false, invoice_export: true } });
  });

  test("key sees only browser-visible features", async () => {
    expect(await (await get(KEY_A)).json()).toEqual({ features: { beta_search: true, dark_mode: false } });
  });

  test("another project's credential never returns this project's features", async () => {
    expect(await (await get(KEY_B)).json()).toEqual({ features: { other_project: true } });
  });

  test("a project with no features returns an empty object", async () => {
    db.links = [];
    expect(await (await get()).json()).toEqual({ features: {} });
  });

  test("cache headers and ETag", async () => {
    const res = await get();
    expect(res.headers.get("cache-control")).toBe("private, no-cache");
    expect(res.headers.get("vary")).toBe("Authorization");
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("etag")).toMatch(/^"[0-9a-f]{32}"$/);
  });

  test("matching If-None-Match is 304 with no body, a change is 200", async () => {
    const etag = (await get()).headers.get("etag")!;
    for (const header of [etag, `W/${etag}`, `"zzz", ${etag}`, "*"]) {
      const res = await get(SECRET_A, { "if-none-match": header });
      expect(res.status).toBe(304);
      expect(await res.text()).toBe("");
      expect(res.headers.get("etag")).toBe(etag);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
    }
    db.links[0].enabled = false;
    expect((await get(SECRET_A, { "if-none-match": etag })).status).toBe(200);
  });

  test("ETag does not depend on row order", async () => {
    const etag = (await get()).headers.get("etag");
    db.links.reverse();
    expect((await get()).headers.get("etag")).toBe(etag!);
  });

  test("reads every page", async () => {
    db.links = Array.from({ length: 2500 }, (_, i) => ({ project_id: "pa", enabled: true, features: { key: `f_${i}`, browser_visible: true } }));
    expect(Object.keys((await (await get()).json()).features)).toHaveLength(2500);
  });

  test("database failure is 500 with CORS", async () => {
    const original = fake.from;
    fake.from = ((table: string) => (table === "project_features" ? { select: () => ({ eq: () => ({ order: () => ({ range: async () => ({ data: null, error: { code: "XX000" } }) }) }) }) } : original(table))) as typeof fake.from;
    const res = await get();
    fake.from = original;
    expect(res.status).toBe(500);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });
});

describe("GET /features errors and CORS", () => {
  test("401, 429 carry CORS and exposed headers", async () => {
    const unauthorized = await get(null);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers.get("access-control-allow-origin")).toBe("*");
    db.allowed = false;
    const limited = await get();
    expect(limited.status).toBe(429);
    expect(limited.headers.get("access-control-allow-origin")).toBe("*");
    expect(limited.headers.get("access-control-expose-headers")).toContain("Retry-After");
  });

  test("preflight allows Authorization and If-None-Match", () => {
    const res = OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-allow-methods")).toBe("GET, OPTIONS");
    expect(res.headers.get("access-control-allow-headers")).toBe("Authorization, If-None-Match");
  });

  test("success carries CORS and exposes ETag", async () => {
    const res = await get(KEY_A);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("access-control-expose-headers")).toContain("ETag");
  });
});
