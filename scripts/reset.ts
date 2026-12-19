// Drops and recreates the local database schema, then migrates and seeds.
// Refuses to run in production or against a non-local database.
import "./load-env";
import { execFileSync } from "node:child_process";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const host = new URL(url).hostname;
if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "::1", "db", "postgres"].includes(host)) {
  console.error(`Refusing to reset database on host "${host}" (NODE_ENV=${process.env.NODE_ENV ?? ""}).`);
  process.exit(1);
}

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query("drop schema if exists drizzle cascade; drop schema public cascade; create schema public;");
await client.end();
console.log("Schema dropped");

const run = (script: string) => execFileSync("npx", ["tsx", "--conditions=react-server", script], { stdio: "inherit" });
run("scripts/migrate.ts");
run("scripts/seed.ts");
