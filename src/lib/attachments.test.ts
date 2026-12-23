import { expect, test } from "bun:test";
import { cleanName, sniffType } from "./attachments";

const bytes = (...b: number[]) => new Uint8Array([...b, ...Array(16).fill(0)]);

test("sniffType trusts file contents only", () => {
  expect(sniffType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
  expect(sniffType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
  expect(sniffType(bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61))).toBe("image/gif");
  expect(sniffType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))).toBe("image/webp");
  expect(sniffType(bytes(0x25, 0x50, 0x44, 0x46, 0x2d))).toBe("application/pdf");
  expect(sniffType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  expect(sniffType(new TextEncoder().encode("<!doctype html>"))).toBeNull();
});

test("cleanName strips paths and unsafe characters", () => {
  expect(cleanName("../../etc/passwd")).toBe("passwd");
  expect(cleanName("C:\\Users\\a\\shot.png")).toBe("shot.png");
  expect(cleanName('a"<b>\n.pdf')).toBe("ab.pdf");
  expect(cleanName("   ")).toBe("file");
});
