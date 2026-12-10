import { pool } from "@/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbStatus = "unconfigured";
  if (pool) {
    try {
      await pool.query("SELECT 1");
      dbStatus = "connected";
    } catch {
      dbStatus = "error";
    }
  }

  return Response.json(
    {
      ok: dbStatus === "connected",
      status: dbStatus === "connected" ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      database: dbStatus,
      env: process.env.NODE_ENV,
    },
    { status: dbStatus === "connected" ? 200 : 503 }
  );
}
