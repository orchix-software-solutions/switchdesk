import { expect, test } from "bun:test";
import { initials } from "./utils";

test("initials are two characters", () => {
  expect(initials("Sherly Jewels")).toBe("SJ");
  expect(initials("acme")).toBe("AC");
  expect(initials("  big  red dog ")).toBe("BR");
  expect(initials("X")).toBe("X");
});
