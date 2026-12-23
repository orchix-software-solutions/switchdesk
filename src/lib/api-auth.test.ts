import { describe, expect, test } from "bun:test";
import { z } from "zod";
import {
  apiError,
  authenticate,
  credentialKind,
  MAX_BODY_BYTES,
  parseBearer,
  readJson,
  zodFields,
} from "./api-auth";

describe("parseBearer", () => {
  test("extracts the token", () => {
    expect(parseBearer("Bearer sd_key_abc")).toBe("sd_key_abc");
    expect(parseBearer("bearer   sd_key_abc ")).toBe("sd_key_abc");
  });

  test("rejects anything else", () => {
    for (const bad of [null, "", "Bearer", "Bearer ", "Basic abc", "sd_key_abc", "Bearer a b", "Token abc"]) {
      expect(parseBearer(bad)).toBeNull();
    }
  });
});

describe("credentialKind", () => {
  test("tells keys from secrets and rejects the rest", () => {
    expect(credentialKind("sd_key_" + "a".repeat(64))).toBe("key");
    expect(credentialKind("sd_secret_" + "a".repeat(64))).toBe("secret");
    expect(credentialKind("sd_key_abc")).toBeNull();
    expect(credentialKind("sd_key_" + "a".repeat(9000))).toBeNull();
    expect(credentialKind("abc")).toBeNull();
    expect(credentialKind("sd_keys_abc")).toBeNull();
  });
});

describe("authenticate", () => {
  test("returns 401 without touching the database when the credential is unusable", async () => {
    for (const header of [undefined, "Bearer nope", "Basic abc", "Bearer"]) {
      const headers = header ? { authorization: header } : undefined;
      const res = await authenticate(new Request("http://x.test/api/v1/features", { headers }));
      expect(res).toBeInstanceOf(Response);
      expect((res as Response).status).toBe(401);
      expect((res as Response).headers.get("www-authenticate")).toContain("Bearer");
      expect(await (res as Response).json()).toEqual({
        error: { code: "unauthorized", message: expect.any(String) },
      });
    }
  });
});

describe("apiError", () => {
  test("maps every code to its status", async () => {
    const expected = {
      invalid_json: 400,
      unauthorized: 401,
      secret_required: 403,
      not_found: 404,
      too_large: 413,
      invalid_request: 422,
      rate_limited: 429,
      internal_error: 500,
    } as const;
    for (const [code, status] of Object.entries(expected)) {
      const res = apiError(code as keyof typeof expected);
      expect(res.status).toBe(status);
      expect((await res.json()).error.code).toBe(code);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  test("429 carries Retry-After and 422 carries fields", async () => {
    expect(apiError("rate_limited", { retryAfter: 17 }).headers.get("retry-after")).toBe("17");
    expect(apiError("rate_limited").headers.get("retry-after")).toBe("60");
    const res = apiError("invalid_request", { fields: { "requester.email": "Enter a valid email address." } });
    expect(await res.json()).toEqual({
      error: {
        code: "invalid_request",
        message: "Check the highlighted fields.",
        fields: { "requester.email": "Enter a valid email address." },
      },
    });
  });
});

describe("zodFields", () => {
  test("names each incorrect field with a dotted path", () => {
    const schema = z.object({ subject: z.string().min(3), requester: z.object({ email: z.email() }) });
    const result = schema.safeParse({ subject: "a", requester: { email: "x" } });
    expect(result.success).toBe(false);
    if (!result.success) expect(Object.keys(zodFields(result.error)).sort()).toEqual(["requester.email", "subject"]);
  });
});

describe("readJson", () => {
  const post = (body: string, headers?: Record<string, string>) =>
    new Request("http://x.test", { method: "POST", body, headers });

  test("parses valid JSON", async () => {
    expect(await readJson(post('{"a":1}'))).toEqual({ data: { a: 1 } });
  });

  test("400 for invalid JSON", async () => {
    const res = (await readJson(post("{nope"))) as Response;
    expect(res.status).toBe(400);
  });

  test("413 for bodies over 64 KB", async () => {
    const res = (await readJson(post(JSON.stringify({ a: "x".repeat(MAX_BODY_BYTES) })))) as Response;
    expect(res.status).toBe(413);
    const declared = (await readJson(post("{}", { "content-length": String(MAX_BODY_BYTES + 1) }))) as Response;
    expect(declared.status).toBe(413);
  });
});
