import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

const globalForDb = globalThis as typeof globalThis & {
  __wizzoPostgresPool?: Pool;
};

const isPostgresUrl = Boolean(
  databaseUrl &&
    (databaseUrl.startsWith("postgres://") || databaseUrl.startsWith("postgresql://"))
);

const isLocalhost = Boolean(
  databaseUrl &&
    (databaseUrl.includes("localhost") ||
      databaseUrl.includes("127.0.0.1") ||
      databaseUrl.includes("sslmode=disable"))
);

const maxConnections = Math.max(
  1,
  Number(process.env.PG_POOL_MAX) || (process.env.NODE_ENV === "production" ? 1 : 10)
);

export const pool =
  isPostgresUrl && databaseUrl
    ? globalForDb.__wizzoPostgresPool ??
      new Pool({
        connectionString: databaseUrl,
        max: maxConnections,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 10_000,
        ssl: isLocalhost ? false : { rejectUnauthorized: false },
      })
    : null;

if (pool) {
  globalForDb.__wizzoPostgresPool = pool;
}

// Graceful Drizzle instance or proxy that won't throw on import if DATABASE_URL is not set
export const db = pool
  ? drizzle(pool)
  : (new Proxy(
      {},
      {
        get() {
          return () => {
            throw new Error("DATABASE_URL is not configured.");
          };
        },
      }
    ) as ReturnType<typeof drizzle>);
