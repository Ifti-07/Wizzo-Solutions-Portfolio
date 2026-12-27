"use server";

import { revalidatePath } from "next/cache";
import { db, pool } from "@/db";
import {
  users,
  jobs,
  applications,
  projects,
  partners,
  services,
  insights,
  contacts,
  settings,
  auditLogs,
} from "@/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { requireRole, logAudit } from "@/lib/auth";
import { getCvStorage } from "@/lib/storage/cv";

type Ok = { ok: boolean; error?: string };

async function requireAdmin() {
  const session = await requireRole("ADMIN");
  if (!session) throw new Error("Unauthorized");
  return session;
}

function assertDb() {
  if (!pool) throw new Error("DATABASE_URL is not configured.");
}

/* ------------------------------- READS ------------------------------- */

export async function getAdminOverview() {
  await requireAdmin();
  assertDb();
  const [userCount] = await db.select({ c: sql<number>`count(*)` }).from(users);
  const [appCount] = await db.select({ c: sql<number>`count(*)` }).from(applications);
  const [pendingCount] = await db
    .select({ c: sql<number>`count(*)` })
    .from(applications)
    .where(eq(applications.status, "PENDING"));
  const [msgCount] = await db.select({ c: sql<number>`count(*)` }).from(contacts);
  const recentApps = await db.select().from(applications).orderBy(desc(applications.createdAt)).limit(5);
  const recentAudit = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(8);
  const jobCount = await db.select({ c: sql<number>`count(*)` }).from(jobs);

  return {
    users: Number(userCount?.c || 0),
    applications: Number(appCount?.c || 0),
    pending: Number(pendingCount?.c || 0),
    messages: Number(msgCount?.c || 0),
    jobs: Number(jobCount[0]?.c || 0),
    recentApps: recentApps.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
    recentAudit: recentAudit.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
  };
}

/* ----------------------------- APPLICATIONS ----------------------------- */

export async function getApplications(status?: string) {
  await requireAdmin();
  if (!pool) return [];
  const rows = await db.select().from(applications).orderBy(desc(applications.createdAt));
  const mapped = rows.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }));
  return status && status !== "ALL" ? mapped.filter((a) => a.status === status) : mapped;
}

export async function adminSetApplicationStatus(
  id: number,
  status: "PENDING" | "REVIEWED" | "SHORTLISTED" | "APPROVED" | "REJECTED"
): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  await db.update(applications).set({ status }).where(eq(applications.id, id));
  await logAudit(admin.uid, "APPLICATION_STATUS", `Application #${id} → ${status}`);
  return { ok: true };
}

export async function adminDeleteApplication(id: number): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  const [existing] = await db
    .select({ cvPath: applications.cvPath })
    .from(applications)
    .where(eq(applications.id, id))
    .limit(1);
  if (existing?.cvPath) {
    await getCvStorage().deleteCv(existing.cvPath);
  }
  await db.delete(applications).where(eq(applications.id, id));
  await logAudit(admin.uid, "APPLICATION_DELETE", `Deleted application #${id}`);
  return { ok: true };
}

/* --------------------------------- JOBS --------------------------------- */

export async function adminGetJobs() {
  await requireAdmin();
  if (!pool) return [];
  const rows = await db.select().from(jobs).orderBy(desc(jobs.createdAt));
  return rows.map((j) => ({
    ...j,
    deadline: j.deadline ? j.deadline.toISOString() : null,
    createdAt: j.createdAt.toISOString(),
  }));
}

export async function adminSaveJob(data: {
  id?: number;
  title: string;
  type: "INTERNSHIP" | "FULL_TIME";
  category: string;
  location: string;
  description: string;
  requirements: string;
  deadline?: string;
  open: boolean;
}): Promise<Ok> {
  try {
    const admin = await requireAdmin();
    assertDb();
    if (!data.title?.trim() || !data.description?.trim()) {
      return { ok: false, error: "Title and description are required." };
    }
    const payload = {
      title: data.title.trim(),
      type: data.type || "INTERNSHIP",
      category: data.category?.trim() || "Engineering",
      location: data.location?.trim() || "Dhaka, Bangladesh",
      description: data.description.trim(),
      requirements: data.requirements?.trim() || "",
      deadline: data.deadline ? new Date(data.deadline) : null,
      open: data.open,
    };

    if (data.id) {
      await db.update(jobs).set(payload).where(eq(jobs.id, data.id));
      await logAudit(admin.uid, "JOB_UPDATE", `Updated job #${data.id}`);
    } else {
      await db.insert(jobs).values(payload);
      await logAudit(admin.uid, "JOB_CREATE", `Created job ${data.title}`);
    }

    revalidatePath("/careers");
    revalidatePath("/sitemap.xml");
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save opening." };
  }
}

export async function adminToggleJob(id: number, open: boolean): Promise<Ok> {
  try {
    const admin = await requireAdmin();
    assertDb();
    await db.update(jobs).set({ open }).where(eq(jobs.id, id));
    await logAudit(admin.uid, "JOB_TOGGLE", `Job #${id} → ${open ? "open" : "closed"}`);
    revalidatePath("/careers");
    revalidatePath("/sitemap.xml");
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to toggle status." };
  }
}

export async function adminDeleteJob(id: number): Promise<Ok> {
  try {
    const admin = await requireAdmin();
    assertDb();
    await db.delete(jobs).where(eq(jobs.id, id));
    await logAudit(admin.uid, "JOB_DELETE", `Deleted job #${id}`);
    revalidatePath("/careers");
    revalidatePath("/sitemap.xml");
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to delete opening." };
  }
}

/* -------------------------------- CONTENT -------------------------------- */

export async function getContent() {
  await requireAdmin();
  if (!pool) {
    return { services: [], projects: [], partners: [], insights: [] };
  }
  const [svc, prj, ptr, ins] = await Promise.all([
    db.select().from(services).orderBy(services.order),
    db.select().from(projects).orderBy(projects.order),
    db.select().from(partners).orderBy(partners.order),
    db.select().from(insights).orderBy(insights.order),
  ]);
  return {
    services: svc,
    projects: prj.map((p) => ({ ...p, createdAt: p.createdAt.toISOString() })),
    partners: ptr,
    insights: ins.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() })),
  };
}

export async function adminSaveService(data: {
  id?: number;
  title: string;
  description: string;
  details?: string;
  icon?: string;
  order?: number;
  active?: boolean;
}): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  if (!data.title || !data.description) return { ok: false, error: "Title and description are required." };
  const payload = {
    title: data.title,
    description: data.description,
    details: data.details ?? "",
    icon: data.icon || "Code2",
    order: data.order ?? 0,
    active: data.active ?? true,
  };
  if (data.id) await db.update(services).set(payload).where(eq(services.id, data.id));
  else await db.insert(services).values(payload);
  await logAudit(admin.uid, "SERVICE_SAVE", data.title);
  revalidatePath("/");
  return { ok: true };
}

export async function adminDeleteService(id: number): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  await db.delete(services).where(eq(services.id, id));
  await logAudit(admin.uid, "SERVICE_DELETE", `Service #${id}`);
  revalidatePath("/");
  return { ok: true };
}

const gradients = [
  "from-[#0755F5] to-[#102542]",
  "from-[#00B8D9] to-[#0755F5]",
  "from-[#102542] to-[#3d78ff]",
  "from-[#7A5CFF] to-[#0755F5]",
  "from-[#0755F5] to-[#00E0A4]",
  "from-[#FF7A59] to-[#0755F5]",
];

export async function adminSaveProject(data: {
  id?: number;
  title: string;
  category: string;
  description: string;
  techStack: string;
  liveUrl?: string;
  order?: number;
}): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  if (!data.title || !data.description) return { ok: false, error: "Title and description are required." };
  const payload = {
    title: data.title,
    category: data.category || "Web",
    description: data.description,
    techStack: data.techStack || "",
    liveUrl: data.liveUrl || null,
    gradient: gradients[(data.order ?? 0) % gradients.length],
    order: data.order ?? 0,
  };
  if (data.id) await db.update(projects).set(payload).where(eq(projects.id, data.id));
  else await db.insert(projects).values(payload);
  await logAudit(admin.uid, "PROJECT_SAVE", data.title);
  revalidatePath("/");
  return { ok: true };
}

export async function adminDeleteProject(id: number): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  await db.delete(projects).where(eq(projects.id, id));
  await logAudit(admin.uid, "PROJECT_DELETE", `Project #${id}`);
  revalidatePath("/");
  return { ok: true };
}

export async function adminSavePartner(data: {
  id?: number;
  name: string;
  glyph?: string;
  websiteUrl?: string;
  order?: number;
  active?: boolean;
}): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  if (!data.name) return { ok: false, error: "Partner name is required." };
  const payload = {
    name: data.name,
    glyph: data.glyph || data.name.charAt(0).toUpperCase(),
    websiteUrl: data.websiteUrl || null,
    order: data.order ?? 0,
    active: data.active ?? true,
  };
  if (data.id) await db.update(partners).set(payload).where(eq(partners.id, data.id));
  else await db.insert(partners).values(payload);
  await logAudit(admin.uid, "PARTNER_SAVE", data.name);
  revalidatePath("/");
  return { ok: true };
}

export async function adminDeletePartner(id: number): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  await db.delete(partners).where(eq(partners.id, id));
  await logAudit(admin.uid, "PARTNER_DELETE", `Partner #${id}`);
  revalidatePath("/");
  return { ok: true };
}

export async function adminSaveInsight(data: {
  id?: number;
  title: string;
  category: string;
  readTime: string;
  publishedDate: string;
  excerpt: string;
  content?: string;
  author: string;
  order?: number;
  active?: boolean;
}): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  if (!data.title?.trim() || !data.excerpt?.trim()) {
    return { ok: false, error: "Title and excerpt are required." };
  }
  const payload = {
    title: data.title.trim(),
    category: data.category?.trim() || "Software Engineering",
    readTime: data.readTime?.trim() || "5 min read",
    publishedDate: data.publishedDate?.trim() || "November 2026",
    excerpt: data.excerpt.trim(),
    content: data.content?.trim() || "",
    author: data.author?.trim() || "WIZZO Solutions Team",
    order: data.order ?? 0,
    active: data.active ?? true,
  };
  if (data.id) await db.update(insights).set(payload).where(eq(insights.id, data.id));
  else await db.insert(insights).values(payload);
  await logAudit(admin.uid, "INSIGHT_SAVE", data.title);
  revalidatePath("/");
  return { ok: true };
}

export async function adminDeleteInsight(id: number): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  await db.delete(insights).where(eq(insights.id, id));
  await logAudit(admin.uid, "INSIGHT_DELETE", `Insight #${id}`);
  revalidatePath("/");
  return { ok: true };
}

/* ------------------------------- MESSAGES & INQUIRIES ------------------------------- */

export async function getContacts() {
  await requireAdmin();
  if (!pool) return [];
  const rows = await db.select().from(contacts).orderBy(desc(contacts.createdAt));
  return rows.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() }));
}

export async function adminMarkContact(id: number, read: boolean): Promise<Ok> {
  await requireAdmin();
  assertDb();
  await db.update(contacts).set({ read }).where(eq(contacts.id, id));
  return { ok: true };
}

export async function adminDeleteContact(id: number): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  await db.delete(contacts).where(eq(contacts.id, id));
  await logAudit(admin.uid, "CONTACT_DELETE", `Message #${id}`);
  return { ok: true };
}

/* ------------------------------- SETTINGS ------------------------------- */

export async function getSettings() {
  await requireAdmin();
  if (!pool) return {};
  const rows = await db.select().from(settings);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function adminSaveSettings(pairs: Record<string, string>): Promise<Ok> {
  const admin = await requireAdmin();
  assertDb();
  for (const [key, value] of Object.entries(pairs)) {
    await db
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  await logAudit(admin.uid, "SETTINGS_SAVE", Object.keys(pairs).join(", "));
  revalidatePath("/");
  revalidatePath("/privacy");
  revalidatePath("/terms");
  return { ok: true };
}
