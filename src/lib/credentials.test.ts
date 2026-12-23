import { describe, expect, test } from "bun:test";
import {
  generateApiKey,
  generateApiSecret,
  hashSecret,
  KEY_PREFIX,
  lastFour,
  SECRET_PREFIX,
} from "./credentials";

describe("credentials", () => {
  test("key has the sd_key_ prefix and 256 bits of hex", () => {
    const key = generateApiKey();
    expect(key.startsWith(KEY_PREFIX)).toBe(true);
    expect(key.slice(KEY_PREFIX.length)).toMatch(/^[0-9a-f]{64}$/);
  });

  test("secret has the sd_secret_ prefix, 256 bits, sha-256 hash and last four", () => {
    const { secret, hash, lastFour: four } = generateApiSecret();
    expect(secret.startsWith(SECRET_PREFIX)).toBe(true);
    expect(secret.slice(SECRET_PREFIX.length)).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashSecret(secret));
    expect(four).toBe(secret.slice(-4));
    expect(four).toHaveLength(4);
  });

  test("hash matches a known SHA-256 vector", () => {
    expect(hashSecret("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(lastFour("sd_secret_abcd1234")).toBe("1234");
  });

  test("generated values are unique", () => {
    const seen = new Set(Array.from({ length: 200 }, () => generateApiSecret().secret));
    expect(seen.size).toBe(200);
  });
});
