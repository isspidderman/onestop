import "server-only";
import { hmac, safeEqual } from "@/lib/security/crypto";

const TTL_SECONDS = 5 * 60;

/** A 5-minute download link bound to one document and one owner. */
export function signDownload(documentId: string, userId: string): string {
  const exp = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const sig = hmac(`download:${documentId}:${userId}:${exp}`);
  return `/api/documents/${documentId}/file?exp=${exp}&sig=${sig}`;
}

export function verifyDownload(documentId: string, userId: string, exp: string | null, sig: string | null): boolean {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp) || !/^[0-9a-f]{64}$/.test(sig)) return false;
  const e = Number(exp);
  const now = Math.floor(Date.now() / 1000);
  if (e < now || e > now + TTL_SECONDS + 60) return false;
  return safeEqual(sig, hmac(`download:${documentId}:${userId}:${e}`));
}
