import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DBOrTx = DB | Tx;

const globalForDb = globalThis as unknown as { __onestopPool?: pg.Pool; __onestopDb?: DB };

function create(): DB {
  const pool =
    globalForDb.__onestopPool ??
    new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DB_POOL_MAX ?? 10),
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    });
  globalForDb.__onestopPool = pool;
  return drizzle(pool, { schema });
}

export const db: DB = globalForDb.__onestopDb ?? (globalForDb.__onestopDb = create());
export { schema };

export async function closeDb() {
  await globalForDb.__onestopPool?.end();
  globalForDb.__onestopPool = undefined;
  globalForDb.__onestopDb = undefined;
}
