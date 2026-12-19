"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { api } from "@/lib/client";

type Order = { orderId: string; amountPaise: number; provider: "razorpay" | "mock"; keyId: string | null; reference: string };

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: (r: { error?: { description?: string } }) => void) => void };
  }
}

function loadRazorpay(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load the payment window"));
    document.body.appendChild(s);
  });
}

export function Checkout({ applicationId, mock }: { applicationId: string; mock: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);

  async function verify(o: Order, paymentId: string, signature: string) {
    await api("/api/payments/verify", { body: { orderId: o.orderId, paymentId, signature } });
    router.push(`/dashboard/applications/${applicationId}/submit?paid=1`);
    router.refresh();
  }

  async function start() {
    setBusy(true);
    setErr(null);
    try {
      const o = await api<Order>(`/api/applications/${applicationId}/checkout`, { body: {} });
      setOrder(o);
      if (o.provider === "razorpay") {
        await loadRazorpay();
        const rz = new window.Razorpay!({
          key: o.keyId,
          order_id: o.orderId,
          amount: o.amountPaise,
          currency: "INR",
          name: "OneStop",
          description: `Platform fee · ${o.reference}`,
          handler: (r: { razorpay_payment_id: string; razorpay_signature: string }) => verify(o, r.razorpay_payment_id, r.razorpay_signature).catch((e) => setErr(e.message)),
          modal: { ondismiss: () => setBusy(false) },
          theme: { color: "#0a1733" },
        });
        rz.on("payment.failed", (r) => {
          setErr(r.error?.description ?? "Payment failed. You have not been charged.");
          void api("/api/payments/failed", { body: { orderId: o.orderId, reason: r.error?.description ?? "failed" } });
          setBusy(false);
        });
        rz.open();
      } else setBusy(false);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {err && <Alert tone="red">{err}</Alert>}
      {!order || order.provider === "razorpay" ? (
        <Button variant="accent" className="w-full py-2.5" onClick={start} disabled={busy}>{busy ? "Opening secure checkout…" : "Pay ₹20 securely"}</Button>
      ) : (
        <div className="rounded-lg border border-violet-200 bg-violet-50 p-4">
          <p className="text-sm font-semibold text-violet-900">Test mode — simulated gateway</p>
          <p className="mt-1 text-xs text-violet-800">No real payment is made. Use this to try the flow locally.</p>
          <div className="mt-3 flex gap-2">
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api<{ paymentId: string; signature: string }>("/api/payments/mock-pay", { body: { orderId: order.orderId } });
                  await verify(order, r.paymentId, r.signature);
                } catch (e) {
                  setErr((e as Error).message);
                  setBusy(false);
                }
              }}
            >
              Simulate successful payment
            </Button>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                await api("/api/payments/failed", { body: { orderId: order.orderId, reason: "Simulated failure" } });
                setErr("Payment failed (simulated). You have not been charged. You can try again.");
                setOrder(null);
              }}
            >
              Simulate failure
            </Button>
          </div>
        </div>
      )}
      {mock && !order && <p className="text-center text-xs text-violet-700">Test mode is on: the next step shows a simulated gateway.</p>}
    </div>
  );
}
