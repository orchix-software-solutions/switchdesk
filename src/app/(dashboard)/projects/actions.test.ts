import { expect, test } from "bun:test";
import { checkConnection, createProject, deleteProject, replaceSecret, updateProject } from "./actions";

const form = (values: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};

test("project names are counted in characters and bounded", async () => {
  expect((await createProject({}, form({ name: "a", description: "" }))).fields?.name).toBe("Use 2 to 60 characters.");
  expect((await createProject({}, form({ name: "😀", description: "" }))).fields?.name).toBeDefined();
  expect((await createProject({}, form({ name: "x".repeat(61), description: "" }))).fields?.name).toBeDefined();
  expect((await createProject({}, form({ name: "ok", description: "d".repeat(501) }))).fields?.description).toBe(
    "Use at most 500 characters.",
  );
  expect((await createProject({}, form({ name: "a\u0000b", description: "" }))).fields?.name).toBe("Remove invalid characters.");
});

test("invalid ids never reach the database", async () => {
  expect((await updateProject({}, form({ id: "x", name: "ok", description: "" }))).error).toBeDefined();
  expect((await deleteProject({ projectId: "x", confirm: "" })).error).toBeDefined();
  expect("error" in (await replaceSecret({ projectId: "x", expireNow: true }))).toBe(true);
  expect("error" in (await checkConnection("x"))).toBe(true);
});
