import "dotenv/config";

import { db, pool } from "./index";
import { jobs, projects, partners, services, insights } from "./schema";
import { servicesFallback, insightsArticles } from "../lib/site";

async function seed() {
  if (!pool) {
    console.error("ERROR: DATABASE_URL is not configured.");
    process.exit(1);
  }

  console.log("Seeding WIZZO Solutions content tables...");

  const existingServices = await db.select({ id: services.id }).from(services).limit(1);
  if (existingServices.length === 0) {
    await db.insert(services).values(
      servicesFallback.map((s, i) => ({
        title: s.title,
        description: s.description,
        details: s.details,
        icon: s.icon,
        order: i,
        active: true,
      }))
    );
    console.log("  Seeded services.");
  }

  const existingJobs = await db.select({ id: jobs.id }).from(jobs).limit(1);
  if (existingJobs.length === 0) {
    const deadline = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    await db.insert(jobs).values([
      {
        title: "Web Development Intern",
        type: "INTERNSHIP",
        category: "Engineering",
        location: "Dhaka, Bangladesh (Hybrid)",
        description:
          "Join our engineering team as a Web Development Intern. You will work on real client projects using React, Next.js and modern tooling while being mentored by senior engineers.",
        requirements:
          "• Currently enrolled in CSE/CS/EEE or a related department\n• Solid knowledge of HTML, CSS, JavaScript\n• Familiarity with React is a plus\n• Strong willingness to learn and collaborate",
        deadline,
      },
      {
        title: "UI/UX Design Intern",
        type: "INTERNSHIP",
        category: "Design",
        location: "Dhaka, Bangladesh (Hybrid)",
        description:
          "Work with our design team to craft beautiful, human-centered interfaces for web and mobile products. Learn design systems, prototyping and user research.",
        requirements:
          "• Portfolio demonstrating design fundamentals\n• Familiarity with Figma\n• Understanding of layout, typography and color\n• Currently enrolled in a relevant program",
        deadline,
      },
      {
        title: "Digital Marketing Intern",
        type: "INTERNSHIP",
        category: "Marketing",
        location: "Remote",
        description:
          "Support our marketing team on SEO, content and campaign execution for international clients.",
        requirements:
          "• Strong written English\n• Interest in SEO and analytics\n• Familiarity with social platforms\n• Currently enrolled in any discipline",
        deadline,
      },
      {
        title: "Software Engineer (Full-Time)",
        type: "FULL_TIME",
        category: "Engineering",
        location: "Dhaka, Bangladesh",
        description:
          "We are looking for a Software Engineer to design, build and scale web platforms for our international client base.",
        requirements:
          "• 2+ years of professional experience\n• Strong TypeScript, React/Next.js\n• Experience with PostgreSQL and REST APIs\n• Good communication skills",
        deadline,
      },
    ]);
    console.log("  Seeded jobs.");
  }

  const existingProjects = await db.select({ id: projects.id }).from(projects).limit(1);
  if (existingProjects.length === 0) {
    await db.insert(projects).values([
      {
        title: "Study Reddit",
        category: "Academic Community Platform",
        description:
          "A Reddit-inspired academic community platform for university students and faculty. It brings course-based communities, academic resources, and interactive discussions into one centralized environment.",
        techStack: "ASP.NET Core 10 MVC, C#, Entity Framework Core, SQLite, JavaScript",
        liveUrl: "#",
        gradient: "from-[#0755F5] to-[#102542]",
        order: 1,
      },
      {
        title: "Cash'N Style",
        category: "Fashion E-commerce",
        description:
          "A fashion-focused e-commerce platform built to deliver a modern online shopping experience through a responsive storefront, backend API services, and database integration.",
        techStack: "React, Vite, Tailwind CSS, Node.js, Express.js, MongoDB, TypeScript",
        liveUrl: "#",
        gradient: "from-[#00B8D9] to-[#0755F5]",
        order: 2,
      },
      {
        title: "Uttara Mobile Management System",
        category: "Retail & Service Management",
        description:
          "A business management application for mobile retail and servicing operations. It centralizes inventory, sales, customer records, billing, and repair-service workflows.",
        techStack: "PHP, MySQL/MariaDB, Bootstrap 5, JavaScript, CSS3",
        liveUrl: "#",
        gradient: "from-[#102542] to-[#3d78ff]",
        order: 3,
      },
      {
        title: "Parents Medicine Reminder",
        category: "Healthcare & Medication Management",
        description:
          "A healthcare-focused application intended to help families organize medication schedules and keep track of medicine routines for their parents through an accessible digital experience.",
        techStack: "Next.js, React, TypeScript, Tailwind CSS, MongoDB, IndexedDB",
        liveUrl: "#",
        gradient: "from-[#7A5CFF] to-[#0755F5]",
        order: 4,
      },
    ]);
    console.log("  Seeded projects.");
  }

  const existingPartners = await db.select({ id: partners.id }).from(partners).limit(1);
  if (existingPartners.length === 0) {
    await db.insert(partners).values(
      [
        { name: "Tasnim Builders", glyph: "TB" },
        { name: "4P Digital Solutions", glyph: "4P" },
        { name: "Hexa", glyph: "HX" },
        { name: "K.H Construction & Engineering", glyph: "KH" },
        { name: "Kooza", glyph: "KZ" },
        { name: "Nakama", glyph: "NK" },
        { name: "Re-tired", glyph: "RT" },
      ].map((p, i) => ({ ...p, order: i, active: true }))
    );
    console.log("  Seeded partners.");
  }

  const existingInsights = await db.select({ id: insights.id }).from(insights).limit(1);
  if (existingInsights.length === 0) {
    await db.insert(insights).values(
      insightsArticles.map((a, i) => ({
        title: a.title,
        category: a.category,
        readTime: a.readTime,
        publishedDate: a.publishedDate,
        excerpt: a.excerpt,
        content: "",
        author: a.author,
        order: i,
        active: true,
      }))
    );
    console.log("  Seeded insights.");
  }

  console.log("Seed complete. Run `npm run db:setup-admin` to initialize an admin account.");
  await pool.end();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
