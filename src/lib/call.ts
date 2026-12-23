export const UNREACHABLE = "We could not reach the server. Check your connection and try again.";

export async function call<T>(fn: () => Promise<T>, error = UNREACHABLE) {
  try {
    return await fn();
  } catch {
    return { ok: false as const, missing: false as const, fields: undefined, error };
  }
}
