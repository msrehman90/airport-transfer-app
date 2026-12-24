import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

type SqlValue = string | number | null;
export type Row = Record<string, SqlValue>;

interface Statement {
  bind(...values: SqlValue[]): Statement;
  first(): Promise<Row | null>;
  all(): Promise<{ results: Row[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<{ results: Row[]; meta: { changes: number } }[]>;
}

/** The Cloudflare D1 database, or null when the app runs without one (local demo). */
export function getDb(): Database | null {
  try {
    const { env } = getCloudflareContext();
    return (env as unknown as { DB?: Database }).DB ?? null;
  } catch {
    return null;
  }
}

export function databaseReady(): boolean {
  return getDb() !== null;
}

export function requireDb(): Database {
  const db = getDb();
  if (!db) throw new Error("The database is not connected");
  return db;
}
