import { createHash, randomBytes } from "node:crypto";

export const KEY_PREFIX = "sd_key_";
export const SECRET_PREFIX = "sd_secret_";

const token = () => randomBytes(32).toString("hex");

export function generateApiKey() {
  return KEY_PREFIX + token();
}

export function hashSecret(secret: string) {
  return createHash("sha256").update(secret).digest("hex");
}

export function lastFour(secret: string) {
  return secret.slice(-4);
}

export function generateApiSecret() {
  const secret = SECRET_PREFIX + token();
  return { secret, hash: hashSecret(secret), lastFour: lastFour(secret) };
}
