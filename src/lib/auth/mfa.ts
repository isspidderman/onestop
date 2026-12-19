import "server-only";
import { authenticator } from "otplib";
import QRCode from "qrcode";

authenticator.options = { window: 1, step: 30, digits: 6 };

export function newTotpSecret() {
  return authenticator.generateSecret(20);
}

export async function totpQr(email: string, secret: string) {
  const uri = authenticator.keyuri(email, "OneStop Admin", secret);
  return { uri, dataUrl: await QRCode.toDataURL(uri) };
}

/** Returns the matched time-step, or null. Callers must reject steps already used. */
export function verifyTotp(secret: string, code: string): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const delta = authenticator.checkDelta(code, secret);
  if (delta === null) return null;
  return Math.floor(Date.now() / 1000 / 30) + delta;
}
