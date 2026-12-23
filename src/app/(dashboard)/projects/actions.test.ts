import { expect, test } from "bun:test";
import { checkConnection, createProject, deleteProject, replaceSecret, setProjectLogo, updateProject } from "./actions";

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

test("logos must be small images, judged by content and not by name", async () => {
  const upload = (bytes: Uint8Array<ArrayBuffer>) => {
    const fd = form({ id: "00000000-0000-4000-8000-000000000000" });
    fd.set("logo", new File([bytes], "logo.png", { type: "image/png" }));
    return setProjectLogo(fd);
  };
  const text = (s: string) => new TextEncoder().encode(s);
  expect((await upload(text("<svg onload=alert(1)>"))).error).toStartWith("Use a PNG");
  expect((await upload(text("%PDF-1.7"))).error).toStartWith("Use a PNG");
  expect((await upload(new Uint8Array(2 * 1024 * 1024 + 1))).error).toBe("Logos must be 2 MB or smaller.");
  expect((await setProjectLogo(form({ id: "x" }))).error).toBeDefined();
});

test("invalid ids never reach the database", async () => {
  expect((await updateProject({}, form({ id: "x", name: "ok", description: "" }))).error).toBeDefined();
  expect((await deleteProject({ projectId: "x", confirm: "" })).error).toBeDefined();
  expect("error" in (await replaceSecret({ projectId: "x", expireNow: true }))).toBe(true);
  expect("error" in (await checkConnection("x"))).toBe(true);
});
