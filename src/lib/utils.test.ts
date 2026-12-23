import { describe, expect, test } from "bun:test";
import { cn, safeNext } from "./utils";

describe("safeNext", () => {
  test("keeps same-site paths with query and hash", () => {
    expect(safeNext("/projects/abc?tab=connect#x")).toBe("/projects/abc?tab=connect#x");
    expect(safeNext("/inbox?status=open&q=a%20b")).toBe("/inbox?status=open&q=a%20b");
  });

  test("falls back for anything that could leave the site", () => {
    for (const bad of [
      null,
      undefined,
      ["/a", "/b"],
      "",
      "inbox",
      "//evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "/\nx",
      "/.//evil.com",
      "/..//evil.com",
      "/%2e//evil.com",
      "/a/..//evil.com",
    ]) {
      expect(safeNext(bad)).toBe("/inbox");
    }
  });

  test("uses a custom fallback", () => {
    expect(safeNext("//x", "/projects")).toBe("/projects");
  });
});

describe("cn", () => {
  test("keeps a type size next to a text colour and lets later tokens win", () => {
    expect(cn("text-label", "text-on-accent")).toBe("text-label text-on-accent");
    expect(cn("text-label text-ink", "text-section")).toBe("text-ink text-section");
    expect(cn("rounded-control", "rounded-panel")).toBe("rounded-panel");
  });
});
