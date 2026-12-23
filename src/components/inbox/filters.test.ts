import { describe, expect, test } from "bun:test";
import { filtersSchema, likePattern } from "./filters";

describe("filters", () => {
  test("defaults to open and drops invalid values", () => {
    expect(filtersSchema.parse({})).toMatchObject({ status: "open" });
    const f = filtersSchema.parse({ project: "x", status: "bogus", priority: "nope", q: "  " } as never);
    expect(f).toEqual({ status: "open", project: undefined, priority: undefined, q: undefined });
  });
  test("escapes search for PostgREST and LIKE", () => {
    expect(likePattern('a,b)"c%_\\')).toBe('"*a,b)\\"c\\\\%\\\\_\\\\\\\\*"');
  });
});
