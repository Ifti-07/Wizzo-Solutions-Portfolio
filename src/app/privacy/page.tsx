import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { getSiteRuntime } from "@/lib/settings";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `Privacy Policy for ${site.name} — how we collect, store, and protect project inquiries, career applications, and uploaded CVs.`,
  alternates: {
    canonical: "/privacy",
  },
  openGraph: {
    title: `Privacy Policy | ${site.name}`,
    description: `How ${site.name} handles contact inquiries, career applications, and CV documents.`,
    url: `${site.url}/privacy`,
    type: "website",
    siteName: site.name,
  },
};

export const revalidate = 3600;

export default async function PrivacyPolicyPage() {
  const config = await getSiteRuntime();
  const contactEmail = config.email || site.email;

  return (
    <>
      <Navbar />
      <main className="relative z-10 pt-28 pb-20 sm:pt-36 sm:pb-24">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 md:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-ink-2 transition-colors hover:text-electric"
          >
            <ArrowLeft size={15} />
            Back to Home
          </Link>

          <header className="mt-6 border-b border-line pb-6">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-electric">
              Legal &amp; Data Protection
            </span>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Privacy Policy
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-ink-3">
              {site.legalName} &bull; Effective Date: December 2026
            </p>
          </header>

          <div className="mt-8 space-y-8 text-sm leading-relaxed text-ink-2">
            <section>
              <h2 className="font-display text-lg font-bold text-ink">1. Who We Are</h2>
              <p className="mt-2">
                {site.legalName} (&ldquo;{site.name}&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;) operates this
                corporate website ({site.url}) from our operations hub in Dhaka, Bangladesh and our international
                office in Guangzhou, China. We respect your privacy and only collect the information necessary to
                respond to project inquiries and evaluate career or internship applications.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">2. Information We Collect</h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-ink">Project &amp; Consultation Inquiries:</strong> When you submit the
                  contact form, we collect your full name, work email address, optional phone/WhatsApp number,
                  optional company or organization name, selected project type, and project message.
                </li>
                <li>
                  <strong className="text-ink">Career &amp; Internship Applications:</strong> When you apply for an
                  open role or submit a general application, we collect your full name, email address, phone number,
                  optional university, department, education level, position applied for, skills, portfolio or LinkedIn
                  URL, optional cover message, and an optional CV/resume file (PDF, DOC, or DOCX, up to 4 MB).
                </li>
                <li>
                  <strong className="text-ink">Technical &amp; Security Data:</strong> We apply basic server-side rate
                  limiting to protect forms against automated abuse and spam. We do not use third-party advertising
                  trackers or sell visitor data.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">3. How We Store &amp; Protect Your Data</h2>
              <ul className="mt-2 list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-ink">Database Storage:</strong> Contact inquiries and career application
                  records are stored in a secured PostgreSQL database with restricted administrative access.
                </li>
                <li>
                  <strong className="text-ink">CV &amp; Resume Storage:</strong> Uploaded CV files are stored in a
                  private Google Drive folder configured for {site.name} in production (or restricted local server
                  storage in development environments). CV files are never publicly listed and can only be retrieved
                  through authenticated administrator sessions.
                </li>
                <li>
                  <strong className="text-ink">Cookies:</strong> Public visitors are not tracked with advertising
                  cookies. Theme preference may be stored locally in your browser. Strictly necessary HTTP-only session
                  cookies are used exclusively for authenticated administrative access.
                </li>
              </ul>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">4. How We Use Information</h2>
              <p className="mt-2">
                We use submitted information solely to evaluate project inquiries, schedule consultations, communicate
                with prospective clients, and review candidates for internships or employment. We do not sell, rent, or
                trade your personal information with third parties.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">5. Data Retention &amp; Your Rights</h2>
              <p className="mt-2">
                We retain inquiry and application records only as long as needed for client communication, recruitment
                evaluation, or legal compliance. You may request access to, correction of, or deletion of your personal
                data or uploaded CV at any time by contacting{" "}
                <a href={`mailto:${contactEmail}`} className="font-semibold text-electric hover:underline">
                  {contactEmail}
                </a>
                .
              </p>
            </section>
          </div>
        </div>
      </main>
      <Footer config={config} />
    </>
  );
}
