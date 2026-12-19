import "server-only";
import { hash, verify } from "@node-rs/argon2";

// Argon2id, OWASP-recommended parameters (19 MiB, 2 iterations, 1 lane).
const OPTS = { algorithm: 2 /* Argon2id */, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (pw: string) => hash(pw, OPTS);

export async function verifyPassword(hashStr: string | null, pw: string): Promise<boolean> {
  if (!hashStr) {
    // Burn comparable time so missing accounts are not distinguishable by timing.
    await hash(pw, OPTS);
    return false;
  }
  try {
    return await verify(hashStr, pw);
  } catch {
    return false;
  }
}

const COMMON = new Set(["password", "password123", "12345678", "123456789", "qwerty123", "iloveyou", "onestop123", "admin123", "11111111", "abcd1234"]);

export function passwordProblems(pw: string, email?: string): string | null {
  if (pw.length < 10) return "Use at least 10 characters";
  if (pw.length > 128) return "Use at most 128 characters";
  if (COMMON.has(pw.toLowerCase())) return "This password is too common";
  if (email && pw.toLowerCase().includes(email.split("@")[0].toLowerCase()) && email.split("@")[0].length >= 4) {
    return "Password must not contain your email name";
  }
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Use letters and at least one number";
  return null;
}
