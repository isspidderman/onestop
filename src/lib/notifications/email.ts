import "server-only";
import nodemailer from "nodemailer";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Console driver in development; SMTP (e.g. SES, Postmark, Resend SMTP) in production. */
export async function sendEmail(msg: EmailMessage): Promise<void> {
  const driver = process.env.EMAIL_DRIVER ?? "console";
  if (driver === "smtp") {
    if (!process.env.SMTP_URL) throw new Error("SMTP_URL not configured");
    const t = nodemailer.createTransport(process.env.SMTP_URL);
    await t.sendMail({ from: process.env.EMAIL_FROM, to: msg.to, subject: msg.subject, text: msg.text });
    return;
  }
  if (process.env.NODE_ENV === "production") throw new Error("EMAIL_DRIVER=console is not allowed in production");
  console.info(`\n[email] to=${msg.to}\nsubject: ${msg.subject}\n${msg.text}\n`);
  devOutbox.push({ ...msg, at: new Date().toISOString() });
  if (devOutbox.length > 50) devOutbox.shift();
}

/** Development-only outbox (used by automated tests to read verification links). */
export const devOutbox: (EmailMessage & { at: string })[] = ((globalThis as Record<string, unknown>).__onestopOutbox ??= []) as never;
