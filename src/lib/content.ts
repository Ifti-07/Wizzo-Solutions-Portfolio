import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { services, projects, partners, insights } from "@/db/schema";
import {
  coreServices,
  featuredProjects,
  verifiedPartners,
  insightsArticles,
  type ServiceItem,
  type ProjectItem,
  type InsightArticle,
} from "@/lib/site";

export type PartnerDisplayItem = {
  name: string;
  logo?: string;
  glyph?: string;
  websiteUrl?: string | null;
};

export type PublicCmsContent = {
  services: ServiceItem[];
  projects: ProjectItem[];
  partners: PartnerDisplayItem[];
  insights: InsightArticle[];
};

/**
 * Loads public CMS content from PostgreSQL, falling back to static defaults
 * in `site.ts` when tables are empty or the database is not configured.
 */
export const getPublicCmsContent = cache(async (): Promise<PublicCmsContent> => {
  const fallback: PublicCmsContent = {
    services: coreServices,
    projects: featuredProjects,
    partners: verifiedPartners,
    insights: insightsArticles,
  };

  if (!pool) return fallback;

  try {
    const [dbServices, dbProjects, dbPartners, dbInsights] = await Promise.all([
      db.select().from(services).where(eq(services.active, true)).orderBy(services.order),
      db.select().from(projects).orderBy(projects.order),
      db.select().from(partners).where(eq(partners.active, true)).orderBy(partners.order),
      db.select().from(insights).where(eq(insights.active, true)).orderBy(insights.order),
    ]);

    const mappedServices: ServiceItem[] =
      dbServices.length > 0
        ? dbServices.map((s) => {
            const match = coreServices.find(
              (cs) => cs.title.toLowerCase() === s.title.toLowerCase()
            );
            return {
              id: String(s.id),
              title: s.title,
              shortDescription: s.description,
              fullDescription: s.details || s.description,
              iconName: s.icon || match?.iconName || "Code2",
              businessValue:
                match?.businessValue ||
                "Engineered for measurable operational efficiency and long-term maintainability.",
              deliverables: match?.deliverables || ["Custom Architecture", "Production Delivery"],
            };
          })
        : coreServices;

    const mappedProjects: ProjectItem[] =
      dbProjects.length > 0
        ? dbProjects.map((p) => {
            const match = featuredProjects.find(
              (fp) => fp.title.toLowerCase() === p.title.toLowerCase()
            );
            return {
              id: String(p.id),
              title: p.title,
              category: p.category,
              type: match?.type || "Full-stack application",
              overview: p.description,
              capabilities: match?.capabilities || [],
              techStack: p.techStack
                ? p.techStack.split(",").map((t) => t.trim()).filter(Boolean)
                : match?.techStack || [],
              image: match?.image || "/project/StudyHub.jpeg",
            };
          })
        : featuredProjects;

    const mappedPartners: PartnerDisplayItem[] =
      dbPartners.length > 0
        ? dbPartners.map((p) => {
            const match = verifiedPartners.find(
              (vp) => vp.name.toLowerCase() === p.name.toLowerCase()
            );
            return {
              name: p.name,
              logo: match?.logo,
              glyph: p.glyph,
              websiteUrl: p.websiteUrl,
            };
          })
        : verifiedPartners;

    const mappedInsights: InsightArticle[] =
      dbInsights.length > 0
        ? dbInsights.map((i) => ({
            id: String(i.id),
            title: i.title,
            category: i.category,
            readTime: i.readTime,
            publishedDate: i.publishedDate,
            excerpt: i.excerpt,
            author: i.author,
          }))
        : insightsArticles;

    return {
      services: mappedServices,
      projects: mappedProjects,
      partners: mappedPartners,
      insights: mappedInsights,
    };
  } catch (err) {
    console.warn("getPublicCmsContent fallback notice:", err);
    return fallback;
  }
});
