"use server";

import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  createSession,
  destroySession,
  verifyPassword,
  hashPassword,
  getSession,
  getCurrentUser,
  logAudit,
} from "@/lib/auth";

export type AuthResult = { ok: boolean; error?: string; redirectTo?: string };

export async function login(
  _prev: AuthResult | null,
  formData: FormData
): Promise<AuthResult> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");

  if (!email || !password) {
    return { ok: false, error: "Email and password are required." };
  }

  try {
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return { ok: false, error: "Invalid email or password." };
    }
    if (user.status !== "ACTIVE") {
      return { ok: false, error: "This account has been deactivated. Contact your administrator." };
    }
    if (user.role !== "ADMIN") {
      return { ok: false, error: "This portal is restricted to administrators." };
    }

    await createSession({ uid: user.id, role: "ADMIN", name: user.name, email: user.email });
    await logAudit(user.id, "LOGIN", `${user.email} signed in`);

    return {
      ok: true,
      redirectTo: "/admin/messages",
    };
  } catch (err) {
    console.error("Login error:", err);
    return { ok: false, error: "Authentication service unavailable. Please try again." };
  }
}

export async function logout() {
  const session = await getSession();
  if (session) await logAudit(session.uid, "LOGOUT", `${session.email} signed out`);
  await destroySession();
}

export async function changePassword(
  _prev: AuthResult | null,
  formData: FormData
): Promise<AuthResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: "Not authenticated." };

  const current = String(formData.get("current") || "");
  const next = String(formData.get("next") || "");
  if (next.length < 8) return { ok: false, error: "New password must be at least 8 characters." };

  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Account not found." };
  if (!(await verifyPassword(current, user.passwordHash))) {
    return { ok: false, error: "Current password is incorrect." };
  }

  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, user.id));
  await logAudit(user.id, "PASSWORD_CHANGE", "Password updated");
  return { ok: true };
}
