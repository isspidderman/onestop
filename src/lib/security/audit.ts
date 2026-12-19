import "server-only";
import { db, type DBOrTx } from "../db";
import { auditLogs } from "../db/schema";

export async function audit(
  entry: { actorUserId?: string | null; action: string; entityType?: string; entityId?: string; ip?: string | null; metadata?: Record<string, unknown> },
  tx: DBOrTx = db,
) {
  await tx.insert(auditLogs).values({
    actorUserId: entry.actorUserId ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    ip: entry.ip ?? null,
    metadata: entry.metadata ?? {},
  });
}
