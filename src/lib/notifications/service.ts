import "server-only";
import { eq } from "drizzle-orm";
import { db, type DBOrTx } from "../db";
import { notifications, users } from "../db/schema";
import { env } from "../env";
import { sendEmail } from "./email";

export interface NotifyInput {
  userId: string;
  kind: string;
  title: string;
  body: string;
  link?: string;
  dedupeKey?: string;
  email?: boolean;
}

/** In-app notification, optionally mirrored by email. Dedupe keys make reminders idempotent. */
export async function notify(n: NotifyInput, tx: DBOrTx = db): Promise<boolean> {
  const inserted = await tx
    .insert(notifications)
    .values({ userId: n.userId, kind: n.kind, title: n.title, body: n.body, link: n.link, dedupeKey: n.dedupeKey })
    .onConflictDoNothing()
    .returning({ id: notifications.id });
  if (!inserted.length) return false;
  if (n.email) {
    const [u] = await tx.select({ email: users.email }).from(users).where(eq(users.id, n.userId));
    if (u) {
      try {
        await sendEmail({ to: u.email, subject: n.title, text: `${n.body}\n\n${n.link ? env.appUrl + n.link : ""}` });
        await tx.update(notifications).set({ emailedAt: new Date() }).where(eq(notifications.id, inserted[0].id));
      } catch (e) {
        console.error("[notify] email failed", e);
      }
    }
  }
  return true;
}
