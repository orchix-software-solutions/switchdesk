import { hashSecret } from "@/lib/credentials";

export const KEY_A = "sd_key_" + "a".repeat(64);
export const SECRET_A = "sd_secret_" + "b".repeat(64);
export const KEY_B = "sd_key_" + "c".repeat(64);
export const SECRET_B = "sd_secret_" + "d".repeat(64);

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

export const db = {
  projects: [] as Row[],
  secrets: [] as Row[],
  tickets: [] as Row[],
  links: [] as Row[],
  allowed: true,
  insertError: null as { code: string } | null,
};

export function reset() {
  db.projects = [
    { id: "pa", api_key: KEY_A },
    { id: "pb", api_key: KEY_B },
  ];
  db.secrets = [
    { id: "sa", project_id: "pa", secret_hash: hashSecret(SECRET_A), expires_at: null, last_used_at: new Date().toISOString() },
    { id: "sb", project_id: "pb", secret_hash: hashSecret(SECRET_B), expires_at: null, last_used_at: new Date().toISOString() },
  ];
  db.tickets = [];
  db.links = [];
  db.allowed = true;
  db.insertError = null;
}

function builder(table: string) {
  const filters: [string, unknown][] = [];
  let range: [number, number] | null = null;
  let insertRow: Row | null = null;
  const run = () => {
    if (table === "tickets" && insertRow) {
      if (db.insertError) return { data: null, error: db.insertError };
      const dup = insertRow.idempotency_key && db.tickets.some(
        (t) => t.project_id === insertRow!.project_id && t.idempotency_key === insertRow!.idempotency_key,
      );
      if (dup) return { data: null, error: { code: "23505" } };
      const number = db.tickets.filter((t) => t.project_id === insertRow!.project_id).length + 1;
      const row = { id: `t${db.tickets.length + 1}`, number, status: "open", created_at: "2026-12-15T09:30:00.123456+00:00", ...insertRow };
      db.tickets.push(row);
      return { data: row, error: null };
    }
    let rows: Row[] =
      table === "projects" ? db.projects : table === "api_secrets" ? db.secrets : table === "tickets" ? db.tickets : db.links;
    for (const [column, value] of filters) {
      rows = rows.filter((r) => (column === "features.browser_visible" ? r.features.browser_visible === value : r[column] === value));
    }
    if (range) rows = rows.slice(range[0], range[1] + 1);
    return { data: rows, error: null };
  };
  const chain: any = {
    select: () => chain,
    insert: (row: Row) => ((insertRow = row), chain),
    update: () => ({ eq: async () => ({ error: null }) }),
    eq: (c: string, v: unknown) => (filters.push([c, v]), chain),
    order: () => chain,
    range: (a: number, b: number) => ((range = [a, b]), chain),
    single: async () => run(),
    maybeSingle: async () => {
      const { data, error } = run();
      return { data: Array.isArray(data) ? (data[0] ?? null) : data, error };
    },
    then: (resolve: (v: unknown) => void) => resolve(run()),
  };
  return chain;
}

export const fake = {
  from: builder,
  rpc: async () => ({ data: [{ allowed: db.allowed, retry_after: 7 }], error: null }),
};
