import { expect, test } from "bun:test";
import { describe } from "./history";

test("history lines say what changed and where", () => {
  expect(describe({ action: "switched", enabled: true }, "Shop")).toBe("was switched on in Shop");
  expect(describe({ action: "switched", enabled: false }, "Shop")).toBe("was switched off in Shop");
  expect(describe({ action: "added", enabled: false }, "Shop")).toBe("was added to Shop, switched off");
  expect(describe({ action: "visibility", enabled: false }, null)).toBe("is no longer browser-visible");
  expect(describe({ action: "deleted", enabled: null }, null)).toBe("was deleted");
});
