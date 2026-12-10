"use server";

import { db, pool } from "@/db";
import { contacts, applications } from "@/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCvStorage } from "@/lib/storage/cv";

export type ActionResult = { ok: boolean; error?: string };

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ALLOWED_CV_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const ALLOWED_CV_EXTS = new Set(["pdf", "doc", "docx"]);

export async function submitContact(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    // Honeypot check (bots often fill hidden fields)
    const honeypot = String(formData.get("website") || "").trim();
    if (honeypot.length > 0) {
      return { ok: true };
    }

    const rate = await checkRateLimit("contact", 5, 10 * 60 * 1000);
    if (!rate.allowed) {
      return {
        ok: false,
        error: `Too many requests. Please wait ${rate.retryAfterSec}s before trying again.`,
      };
    }

    const name = String(formData.get("name") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const company = String(formData.get("company") || "").trim();
    const service = String(formData.get("service") || "").trim();
    const message = String(formData.get("message") || "").trim();

    if (!name || !email || !message) {
      return { ok: false, error: "Please fill in your name, email and message." };
    }
    if (name.length > 120 || email.length > 160 || message.length > 5000) {
      return { ok: false, error: "One or more fields exceed the maximum allowed length." };
    }
    if (!emailRe.test(email)) {
      return { ok: false, error: "Please enter a valid email address." };
    }

    if (!pool) {
      return { ok: false, error: "Service temporarily unavailable. Please try again later." };
    }

    await db.insert(contacts).values({
      name,
      email,
      phone: phone || null,
      company: company || null,
      service: service || null,
      message,
    });
    return { ok: true };
  } catch (e) {
    console.error("contact submit failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function submitApplication(
  _prev: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  try {
    // Honeypot check
    const honeypot = String(formData.get("website") || "").trim();
    if (honeypot.length > 0) {
      return { ok: true };
    }

    const rate = await checkRateLimit("application", 5, 15 * 60 * 1000);
    if (!rate.allowed) {
      return {
        ok: false,
        error: `Too many applications submitted. Please wait ${rate.retryAfterSec}s before trying again.`,
      };
    }

    const fullName = String(formData.get("fullName") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const position = String(formData.get("position") || "").trim();
    const portfolioUrl = String(formData.get("portfolioUrl") || "").trim();

    if (!fullName || !email || !phone || !position) {
      return { ok: false, error: "Name, email, phone and position are required." };
    }
    if (fullName.length > 120 || email.length > 160 || phone.length > 40 || position.length > 160) {
      return { ok: false, error: "One or more fields exceed the maximum allowed length." };
    }
    if (!emailRe.test(email)) {
      return { ok: false, error: "Please enter a valid email address." };
    }
    if (portfolioUrl && !/^https?:\/\//i.test(portfolioUrl)) {
      return { ok: false, error: "Portfolio URL must start with http:// or https://." };
    }

    if (!pool) {
      return { ok: false, error: "Service temporarily unavailable. Please try again later." };
    }

    // Optional CV upload via storage abstraction
    let cvPath: string | null = null;
    const cv = formData.get("cv");
    if (cv instanceof File && cv.size > 0) {
      if (cv.size > 4 * 1024 * 1024) {
        return { ok: false, error: "CV must be smaller than 4MB." };
      }
      const ext = cv.name.split(".").pop()?.toLowerCase() ?? "";
      if (!ALLOWED_CV_EXTS.has(ext) || (cv.type && !ALLOWED_CV_MIME_TYPES.has(cv.type))) {
        return { ok: false, error: "CV must be a PDF, DOC or DOCX file." };
      }

      const stored = await getCvStorage().saveCv({
        fileName: cv.name,
        mimeType: cv.type || "application/octet-stream",
        buffer: Buffer.from(await cv.arrayBuffer()),
      });
      cvPath = stored.storageKey;
    }

    const jobIdRaw = String(formData.get("jobId") || "");
    const parsedJobId = jobIdRaw ? Number(jobIdRaw) : null;

    await db.insert(applications).values({
      jobId: parsedJobId && Number.isInteger(parsedJobId) ? parsedJobId : null,
      fullName,
      email,
      phone,
      university: String(formData.get("university") || "").trim() || null,
      department: String(formData.get("department") || "").trim() || null,
      educationLevel: String(formData.get("educationLevel") || "").trim() || null,
      position,
      skills: String(formData.get("skills") || "").trim() || null,
      portfolioUrl: portfolioUrl || null,
      cvPath,
      message: String(formData.get("message") || "").trim() || null,
    });
    return { ok: true };
  } catch (e) {
    console.error("application submit failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
