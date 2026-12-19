import "server-only";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}`);
  return v;
}

export const env = {
  get appUrl() {
    return process.env.APP_URL ?? "http://localhost:3000";
  },
  get isProd() {
    return process.env.NODE_ENV === "production";
  },
  get appSecret() {
    const s = required("APP_SECRET");
    if (s.length < 32) throw new Error("APP_SECRET must be at least 32 characters");
    return s;
  },
  get encryptionKey() {
    const k = Buffer.from(required("ENCRYPTION_KEY"), "base64");
    if (k.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes, base64-encoded");
    return k;
  },
  get paymentsProvider(): "razorpay" | "mock" {
    const p = process.env.PAYMENTS_PROVIDER ?? "mock";
    if (p === "mock" && process.env.NODE_ENV === "production") {
      throw new Error("PAYMENTS_PROVIDER=mock is not allowed in production");
    }
    return p === "razorpay" ? "razorpay" : "mock";
  },
  get googleEnabled() {
    return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  },
};
