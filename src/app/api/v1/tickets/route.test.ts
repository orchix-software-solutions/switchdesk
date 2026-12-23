import { beforeEach, describe, expect, mock, test } from "bun:test";
import { db, fake, KEY_A, reset, SECRET_A, SECRET_B } from "@/test-fake-db";

mock.module("@/lib/supabase/admin", () => ({ createAdminClient: () => fake }));
const { POST } = await import("./route");

const valid = { subject: "Invoice will not download", message: "Nothing happens.", requester: { email: "asha@example.com" } };

const send = (body: unknown, headers: Record<string, string> = {}, token: string | null = SECRET_A) =>
  POST(
    new Request("http://x.test/api/v1/tickets", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    }),
  );

const fieldsOf = async (res: Response) => (await res.json()).error.fields as Record<string, string>;

beforeEach(reset);

describe("POST /tickets authorization", () => {
  test("401 without a credential, 403 with a key, 429 over the limit", async () => {
    expect((await send(valid, {}, null)).status).toBe(401);
    const forbidden = await send(valid, {}, KEY_A);
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe("secret_required");
    db.allowed = false;
    const limited = await send(valid);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("7");
    expect(db.tickets).toHaveLength(0);
  });

  test("project comes from the credential, never from the body", async () => {
    await send({ ...valid, project_id: "pb" });
    expect(db.tickets[0].project_id).toBe("pa");
    await send(valid, {}, SECRET_B);
    expect(db.tickets[1].project_id).toBe("pb");
    expect(db.tickets[1].number).toBe(1);
  });

  test("no CORS headers", async () => {
    expect((await send(valid)).headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("POST /tickets creation", () => {
  test("201 with the ticket summary and numbers that count up", async () => {
    const res = await send({ ...valid, priority: "high", metadata: { page: "/x" } });
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      id: "t1",
      number: 1,
      status: "open",
      priority: "high",
      subject: valid.subject,
      created_at: "2026-12-15T09:30:00.123Z",
    });
    expect((await (await send(valid)).json()).number).toBe(2);
    expect(db.tickets[1].priority).toBe("normal");
    expect(db.tickets[1].metadata).toEqual({});
  });

  test("same Idempotency-Key returns the original ticket with 200", async () => {
    const first = await send(valid, { "idempotency-key": "k1" });
    const second = await send({ ...valid, subject: "Different" }, { "idempotency-key": "k1" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect((await second.json()).id).toBe((await first.json()).id);
    expect(db.tickets).toHaveLength(1);
  });

  test("idempotency keys are scoped to the project", async () => {
    await send(valid, { "idempotency-key": "k1" });
    expect((await send(valid, { "idempotency-key": "k1" }, SECRET_B)).status).toBe(201);
  });

  test("two simultaneous requests with the same key create one ticket", async () => {
    const [a, b] = await Promise.all([send(valid, { "idempotency-key": "k" }), send(valid, { "idempotency-key": "k" })]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(db.tickets).toHaveLength(1);
  });

  test("50 simultaneous requests get unique numbers", async () => {
    const all = await Promise.all(Array.from({ length: 50 }, () => send(valid)));
    expect(all.every((r) => r.status === 201)).toBe(true);
    expect(new Set(db.tickets.map((t) => t.number)).size).toBe(50);
  });

  test("optional requester fields are stored", async () => {
    await send({ ...valid, requester: { id: "u1", name: "Asha", email: "asha@example.com" } });
    expect(db.tickets[0]).toMatchObject({ requester_id: "u1", requester_name: "Asha", requester_email: "asha@example.com" });
  });
});

describe("POST /tickets validation", () => {
  test("400 invalid JSON, 413 over 64 KB", async () => {
    expect((await send("{nope")).status).toBe(400);
    expect((await send("")).status).toBe(400);
    expect((await send(JSON.stringify({ ...valid, message: "x".repeat(70000) }))).status).toBe(413);
  });

  test("413 is enforced on bytes actually read, not on a lying Content-Length", async () => {
    const res = await send(JSON.stringify({ ...valid, message: "é".repeat(40000) }), { "content-length": "10" });
    expect(res.status).toBe(413);
  });

  test("names every wrong field", async () => {
    const res = await send({ subject: "ab", message: "", priority: "huge", requester: { email: "nope", name: "x".repeat(201) }, metadata: [] });
    expect(res.status).toBe(422);
    expect(Object.keys(await fieldsOf(res)).sort()).toEqual(
      ["message", "metadata", "priority", "requester.email", "requester.name", "subject"],
    );
  });

  test("missing requester names requester.email; non-object body names body", async () => {
    expect(Object.keys(await fieldsOf(await send({ subject: "abc", message: "m" })))).toEqual(["requester.email"]);
    expect(Object.keys(await fieldsOf(await send([])))).toEqual(["body"]);
    expect(Object.keys(await fieldsOf(await send({ ...valid, requester: "x" })))).toEqual(["requester"]);
  });

  test("subject and message length limits count characters, not UTF-16 units", async () => {
    expect((await send({ ...valid, subject: "😀a" })).status).toBe(422);
    expect((await send({ ...valid, subject: "😀".repeat(200) })).status).toBe(201);
    expect((await send({ ...valid, subject: "😀".repeat(201) })).status).toBe(422);
    expect((await send({ ...valid, message: "a".repeat(10000) })).status).toBe(201);
    expect((await send({ ...valid, message: "a".repeat(10001) })).status).toBe(422);
  });

  test("rejects NUL and lone surrogates everywhere", async () => {
    for (const bad of ["a\u0000bc", "abc\ud800"]) {
      expect(Object.keys(await fieldsOf(await send({ ...valid, subject: bad })))).toEqual(["subject"]);
      expect(Object.keys(await fieldsOf(await send({ ...valid, requester: { email: valid.requester.email, name: bad } })))).toEqual(["requester.name"]);
      expect(Object.keys(await fieldsOf(await send({ ...valid, metadata: { a: bad } })))).toEqual(["metadata"]);
      expect(Object.keys(await fieldsOf(await send({ ...valid, metadata: { [bad]: 1 } })))).toEqual(["metadata"]);
    }
    expect(db.tickets).toHaveLength(0);
  });

  test("metadata limit is 8192 bytes of compact JSON", async () => {
    const at = (n: number) => ({ a: "x".repeat(n - 8) });
    expect(JSON.stringify(at(8192)).length).toBe(8192);
    expect((await send({ ...valid, metadata: at(8192) })).status).toBe(201);
    expect((await send({ ...valid, metadata: at(8193) })).status).toBe(422);
    expect((await send({ ...valid, metadata: { a: "é".repeat(4100) } })).status).toBe(422);
    expect((await send({ ...valid, metadata: null })).status).toBe(201);
  });

  test("blank text and deeply nested metadata are 422 with the documented format", async () => {
    const blank = await send({ ...valid, subject: "   ", message: " " });
    expect(blank.status).toBe(422);
    expect(Object.keys(await fieldsOf(blank))).toEqual(["subject", "message"]);
    const nested = await send(`{"subject":"Deep","message":"x","requester":{"email":"a@b.co"},"metadata":{"a":${"[".repeat(10000)}${"]".repeat(10000)}}}`);
    expect(nested.status).toBe(422);
    expect(Object.keys(await fieldsOf(nested))).toEqual(["metadata"]);
  });

  test("Idempotency-Key is 1 to 255 characters", async () => {
    expect((await send(valid, { "idempotency-key": "k".repeat(255) })).status).toBe(201);
    const long = await send(valid, { "idempotency-key": "k".repeat(256) });
    expect(long.status).toBe(422);
    expect(Object.keys(await fieldsOf(long))).toEqual(["Idempotency-Key"]);
    expect((await send(valid, { "idempotency-key": "  " })).status).toBe(422);
  });
});

describe("POST /tickets database failures", () => {
  test("unstorable value errors are 422, others are 500 without leaking details", async () => {
    db.insertError = { code: "23514" };
    expect((await send(valid)).status).toBe(422);
    db.insertError = { code: "XX000" };
    const res = await send(valid);
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe("internal_error");
  });

  test("a unique violation without an Idempotency-Key is 500", async () => {
    db.insertError = { code: "23505" };
    expect((await send(valid)).status).toBe(500);
  });
});
