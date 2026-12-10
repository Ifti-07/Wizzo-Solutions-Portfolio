import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { users, auditLogs, type User } from "@/db/schema";
import { eq } from "drizzle-orm";

const COOKIE_NAME = "wizzo_session";
const DEV_FALLBACK_SECRET = "wizzo-local-dev-only-secret-do-not-use-in-production-0123456789";

function getSessionSecret(): Uint8Array {
  const raw = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    if (!raw || raw.length < 32) {
      throw new Error(
        "SESSION_SECRET environment variable must be set and at least 32 characters long in production."
      );
    }
    return new TextEncoder().encode(raw);
  }
  return new TextEncoder().encode(raw || DEV_FALLBACK_SECRET);
}

export type SessionPayload = {
  uid: number;
  role: "ADMIN";
  name: string;
  email: string;
};

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSessionSecret());
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (payload.role !== "ADMIN" || typeof payload.uid !== "number") {
      return null;
    }
    return {
      uid: payload.uid,
      role: "ADMIN",
      name: String(payload.name || ""),
      email: String(payload.email || ""),
    };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session) return null;
  try {
    const [user] = await db.select().from(users).where(eq(users.id, session.uid)).limit(1);
    if (!user || user.status !== "ACTIVE" || user.role !== "ADMIN") return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireRole(...roles: SessionPayload["role"][]) {
  const session = await getSession();
  if (!session || !roles.includes(session.role)) return null;
  return session;
}

export async function logAudit(userId: number | null, action: string, details = "") {
  try {
    await db.insert(auditLogs).values({ userId, action, details });
  } catch {
    // audit failures should never break the request
  }
}
