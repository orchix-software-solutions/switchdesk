import { createClient } from "@supabase/supabase-js";
import { generateApiKey, generateApiSecret } from "../src/lib/credentials";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
const base = process.env.API_BASE_URL ?? "http://localhost:3100";
if (!url || !secretKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY, and start the app (API_BASE_URL, default http://localhost:3100).");
  process.exit(2);
}

const admin = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
const run = crypto.randomUUID().slice(0, 8);
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(detail)}`}`);
};

const api = (path: string, token: string | null, init: RequestInit = {}) =>
  fetch(`${base}/api/v1${path}`, {
    ...init,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(init.headers as Record<string, string>) },
  });

const ticket = (token: string, key?: string, body: object = {}) =>
  api("/tickets", token, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { "idempotency-key": key } : {}) },
    body: JSON.stringify({ subject: "Integration ticket", message: "Hello", requester: { email: "t@example.com" }, ...body }),
  });

async function makeProject(label: string) {
  const user = await admin.auth.admin.createUser({
    email: `api-it-${run}-${label}@example.test`,
    password: crypto.randomUUID(),
    email_confirm: true,
  });
  if (user.error) throw user.error;
  const owner = user.data.user.id;
  const key = generateApiKey();
  const secret = generateApiSecret();
  const project = await admin.rpc("create_project", {
    p_owner_id: owner,
    p_name: `IT ${label} ${run}`,
    p_description: null,
    p_api_key: key,
    p_secret_hash: secret.hash,
    p_last_four: secret.lastFour,
  });
  if (project.error) throw project.error;
  return { owner, id: project.data.id, key, secret: secret.secret };
}

async function addFeature(p: { owner: string; id: string }, name: string, enabled: boolean, browser_visible: boolean) {
  const feature = await admin.from("features").insert({ owner_id: p.owner, key: name, name, browser_visible }).select("id").single();
  if (feature.error) throw feature.error;
  const link = await admin.from("project_features").insert({ project_id: p.id, feature_id: feature.data.id, owner_id: p.owner, enabled });
  if (link.error) throw link.error;
}

const owners: string[] = [];
try {
  const A = await makeProject("a");
  const B = await makeProject("b");
  owners.push(A.owner, B.owner);

  await addFeature(A, "a_private", true, false);
  await addFeature(A, "a_public", false, true);
  await addFeature(B, "b_only", true, true);

  check("no credential is 401", (await api("/features", null)).status === 401);
  check("key cannot create tickets", (await ticket(A.key)).status === 403);
  check("secret from another project is not accepted for this one", (await api("/features", B.secret).then((r) => r.json())).features.a_private === undefined);

  const featuresA = await api("/features", A.secret);
  check("secret reads all own features", JSON.stringify((await featuresA.json()).features) === JSON.stringify({ a_private: true, a_public: false }));
  check("key reads browser-visible only", JSON.stringify((await (await api("/features", A.key)).json()).features) === JSON.stringify({ a_public: false }));
  check("project B sees only its own features", JSON.stringify((await (await api("/features", B.key)).json()).features) === JSON.stringify({ b_only: true }));
  const etag = featuresA.headers.get("etag")!;
  check("unchanged list is 304", (await api("/features", A.secret, { headers: { "if-none-match": etag } })).status === 304);

  const first = await ticket(A.secret);
  const firstBody = await first.json();
  const otherProject = await ticket(B.secret);
  check("first ticket is 201 number 1", first.status === 201 && firstBody.number === 1, firstBody);
  check("numbers are per project", (await otherProject.json()).number === 1);

  const burst = await Promise.all(Array.from({ length: 50 }, () => ticket(A.secret)));
  const numbers = new Set((await Promise.all(burst.map((r) => r.json()))).map((t) => t.number));
  check("50 concurrent tickets get 50 unique numbers", burst.every((r) => r.status === 201) && numbers.size === 50, [...burst.map((r) => r.status)]);

  const same = await Promise.all(Array.from({ length: 10 }, () => ticket(A.secret, `idem-${run}`)));
  const ids = new Set((await Promise.all(same.map((r) => r.json()))).map((t) => t.id));
  const statuses = same.map((r) => r.status).sort();
  check("10 concurrent requests with one Idempotency-Key make one ticket", ids.size === 1 && statuses.filter((s) => s === 201).length === 1 && statuses.filter((s) => s === 200).length === 9, statuses);

  const sameOther = await ticket(B.secret, `idem-${run}`);
  check("the same key in another project makes its own ticket", sameOther.status === 201);

  const stored = await admin.from("tickets").select("project_id", { count: "exact", head: true }).eq("project_id", A.id);
  check("project A holds 52 tickets", stored.count === 52, stored.count);
  const leaked = await admin.from("tickets").select("id", { count: "exact", head: true }).eq("project_id", B.id);
  check("project B holds 2 tickets", leaked.count === 2, leaked.count);

  const bad = await ticket(A.secret, undefined, { requester: { email: "nope" } });
  check("invalid email is 422 naming requester.email", bad.status === 422 && "requester.email" in (await bad.json()).error.fields);
  const big = await api("/tickets", A.secret, { method: "POST", body: JSON.stringify({ message: "x".repeat(70000) }) });
  check("oversized body is 413", big.status === 413);
  const nul = await ticket(A.secret, undefined, { subject: "ab\u0000cd" });
  check("NUL in text is 422, not 500", nul.status === 422);

  const preflight = await api("/features", null, { method: "OPTIONS" });
  check("preflight allows cross-origin reads", preflight.status === 204 && preflight.headers.get("access-control-allow-origin") === "*");
  check("tickets have no CORS", (await ticket(A.secret)).headers.get("access-control-allow-origin") === null);

  for (let i = 0; i < 130; i++) await api("/features", B.key);
  const limited = await api("/features", B.key);
  check("over 120 requests per minute is 429 with Retry-After", limited.status === 429 && limited.headers.has("retry-after"), limited.status);
} finally {
  for (const id of owners) await admin.auth.admin.deleteUser(id);
}

console.log(failures ? `${failures} check(s) failed` : "All checks passed");
process.exit(failures ? 1 : 0);
