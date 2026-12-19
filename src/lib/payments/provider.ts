import "server-only";
import { createHmac } from "node:crypto";
import { env } from "../env";
import { randomToken, safeEqual } from "../security/crypto";

export interface CreatedOrder {
  orderId: string;
  amountPaise: number;
  currency: "INR";
}

export interface ProviderPayment {
  id: string;
  orderId: string;
  amountPaise: number;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
}

export interface PaymentProvider {
  name: "razorpay" | "mock";
  publicKey: string | null;
  createOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<CreatedOrder>;
  verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean;
  fetchPayment(paymentId: string): Promise<ProviderPayment>;
  refund(paymentId: string, amountPaise: number, notes: Record<string, string>): Promise<{ refundId: string; status: "processed" | "pending" }>;
  verifyWebhook(rawBody: string, signature: string | null): boolean;
}

class Razorpay implements PaymentProvider {
  name = "razorpay" as const;
  private keyId = process.env.RAZORPAY_KEY_ID ?? "";
  private secret = process.env.RAZORPAY_KEY_SECRET ?? "";
  private webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET ?? "";
  publicKey = this.keyId;

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.keyId || !this.secret) throw new Error("Razorpay keys are not configured");
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method,
      headers: {
        Authorization: "Basic " + Buffer.from(`${this.keyId}:${this.secret}`).toString("base64"),
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const json = (await res.json()) as T & { error?: { description?: string } };
    if (!res.ok) throw new Error(`Razorpay ${res.status}: ${json.error?.description ?? "request failed"}`);
    return json;
  }

  async createOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
    const o = await this.call<{ id: string; amount: number }>("POST", "/orders", { amount: amountPaise, currency: "INR", receipt, notes, payment_capture: 1 });
    return { orderId: o.id, amountPaise: o.amount, currency: "INR" as const };
  }

  verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
    const expected = createHmac("sha256", this.secret).update(`${orderId}|${paymentId}`).digest("hex");
    return safeEqual(expected, signature);
  }

  async fetchPayment(paymentId: string) {
    const p = await this.call<{ id: string; order_id: string; amount: number; status: ProviderPayment["status"] }>("GET", `/payments/${encodeURIComponent(paymentId)}`);
    return { id: p.id, orderId: p.order_id, amountPaise: p.amount, status: p.status };
  }

  async refund(paymentId: string, amountPaise: number, notes: Record<string, string>) {
    const r = await this.call<{ id: string; status: string }>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, notes, speed: "normal" });
    return { refundId: r.id, status: r.status === "processed" ? ("processed" as const) : ("pending" as const) };
  }

  verifyWebhook(rawBody: string, signature: string | null) {
    if (!signature || !this.webhookSecret) return false;
    const expected = createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex");
    return safeEqual(expected, signature);
  }
}

/**
 * Development/test gateway. Clearly labelled as simulated in the UI and refused
 * in production (see env.paymentsProvider). It follows the same signature
 * protocol as Razorpay so the verification path is exercised.
 */
const MOCK_SECRET = "mock_gateway_secret_for_local_testing_only";
const mockState: Map<string, ProviderPayment> = ((globalThis as Record<string, unknown>).__onestopMockPayments ??= new Map()) as never;

class MockGateway implements PaymentProvider {
  name = "mock" as const;
  publicKey = null;
  async createOrder(amountPaise: number) {
    return { orderId: `order_mock_${randomToken(9)}`, amountPaise, currency: "INR" as const };
  }
  /** Simulates the customer paying in the gateway's popup. */
  simulatePay(orderId: string, amountPaise: number) {
    const id = `pay_mock_${randomToken(9)}`;
    mockState.set(id, { id, orderId, amountPaise, status: "captured" });
    const signature = createHmac("sha256", MOCK_SECRET).update(`${orderId}|${id}`).digest("hex");
    return { paymentId: id, signature };
  }
  verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
    return safeEqual(createHmac("sha256", MOCK_SECRET).update(`${orderId}|${paymentId}`).digest("hex"), signature);
  }
  async fetchPayment(paymentId: string) {
    const p = mockState.get(paymentId);
    if (!p) throw new Error("Unknown mock payment");
    return p;
  }
  async refund(paymentId: string) {
    const p = mockState.get(paymentId);
    if (p) p.status = "refunded";
    return { refundId: `rfnd_mock_${randomToken(9)}`, status: "processed" as const };
  }
  verifyWebhook(rawBody: string, signature: string | null) {
    return !!signature && safeEqual(createHmac("sha256", MOCK_SECRET).update(rawBody).digest("hex"), signature);
  }
  signWebhook(rawBody: string) {
    return createHmac("sha256", MOCK_SECRET).update(rawBody).digest("hex");
  }
}

let provider: PaymentProvider | undefined;
export function paymentProvider(): PaymentProvider {
  if (!provider) provider = env.paymentsProvider === "razorpay" ? new Razorpay() : new MockGateway();
  return provider;
}
export function mockGateway(): MockGateway | null {
  const p = paymentProvider();
  return p instanceof MockGateway ? p : null;
}
