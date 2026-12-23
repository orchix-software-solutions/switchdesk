import { expect, test } from "bun:test";
import { aiInstructions } from "./ai-instructions";

test("instructions use the live URL, hold no credential and fit in a link", () => {
  const text = aiInstructions("Sherly Jewels", "https://desk.example");
  expect(text).toContain('"Sherly Jewels"');
  expect(text).toContain("https://desk.example/api/v1/tickets");
  expect(text).toContain("https://desk.example/api/v1/features");
  expect(text).not.toMatch(/sd_(key|secret)_/);
  expect(encodeURIComponent(text).length).toBeLessThan(6000);
});
