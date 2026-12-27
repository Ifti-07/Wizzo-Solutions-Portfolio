import type { MetadataRoute } from "next";
import { db, pool } from "@/db";
import { jobs } from "@/db/schema";
import { eq } from "drizzle-orm";

const CANONICAL_URL = "https://www.wizzosolutions.com";

export const revalidate = 3600;

async function getOpenJobIds(): Promise<number[]> {
  if (!pool) return [];
  try {
    const rows = await db
      .select({ id: jobs.id })
      .from(jobs)
      .where(eq(jobs.open, true));
    return rows.map((r) => r.id);
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const jobIds = await getOpenJobIds();

  return [
    {
      url: CANONICAL_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${CANONICAL_URL}/careers`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${CANONICAL_URL}/privacy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: `${CANONICAL_URL}/terms`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    ...jobIds.map((id) => ({
      url: `${CANONICAL_URL}/careers/apply/${id}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
