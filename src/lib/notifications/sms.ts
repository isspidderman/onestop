import "server-only";

/**
 * Transactional SMS for OTPs only. In India, promotional or transactional SMS
 * requires DLT registration of the sender and template; MSG91 is supported
 * through its OTP API. WhatsApp is not enabled: it needs an approved Business
 * API provider and opt-in consent (see consent_records).
 */
export async function sendOtpSms(phone: string, code: string): Promise<void> {
  const driver = process.env.SMS_DRIVER ?? "console";
  if (driver === "msg91") {
    const res = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json", authkey: process.env.MSG91_AUTH_KEY ?? "" },
      body: JSON.stringify({ template_id: process.env.MSG91_TEMPLATE_ID, mobile: `91${phone}`, otp: code }),
    });
    if (!res.ok) throw new Error(`SMS provider error ${res.status}`);
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("SMS_DRIVER=console is not allowed in production");
  console.info(`[sms] OTP for ${phone}: ${code}`);
  devSms.push({ phone, code, at: new Date().toISOString() });
}

export const devSms: { phone: string; code: string; at: string }[] = ((globalThis as Record<string, unknown>).__onestopSms ??= []) as never;
