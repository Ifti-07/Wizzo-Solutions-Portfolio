import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { getSiteRuntime } from "@/lib/settings";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: `Terms of Service for ${site.name} corporate website, consultation inquiries, and career portal.`,
  alternates: {
    canonical: "/terms",
  },
  openGraph: {
    title: `Terms of Service | ${site.name}`,
    description: `Terms governing use of the ${site.name} website and inquiry services.`,
    url: `${site.url}/terms`,
    type: "website",
    siteName: site.name,
  },
};

export const revalidate = 3600;

export default async function TermsOfServicePage() {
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
              Legal &amp; Usage Terms
            </span>
            <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Terms of Service
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-ink-3">
              {site.legalName} &bull; Effective Date: December 2026
            </p>
          </header>

          <div className="mt-8 space-y-8 text-sm leading-relaxed text-ink-2">
            <section>
              <h2 className="font-display text-lg font-bold text-ink">1. Acceptance of Terms</h2>
              <p className="mt-2">
                By accessing or using the {site.name} website ({site.url}), you agree to these Terms of Service. If you
                do not agree with these terms, please discontinue use of this site.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">2. Scope of Website &amp; Consultations</h2>
              <p className="mt-2">
                Content on this website is provided for general informational purposes regarding our software
                engineering, web development, automation, and consulting services. Submitting a project inquiry or
                scheduling an initial consultation does not create a binding client contract; formal engagements are
                governed by separate written Statements of Work or Master Service Agreements.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">3. Acceptable Use</h2>
              <p className="mt-2">
                You agree not to misuse our forms, attempt unauthorized access to administrative routes or APIs, upload
                malicious files, or interfere with the normal operation of the website. Automated scraping or abusive
                form submissions may be blocked via rate limiting.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">4. Intellectual Property</h2>
              <p className="mt-2">
                All trademarks, brand marks, copy, custom graphics, and software architecture showcased on this site
                belong to {site.legalName} or their respective owners and partners. You may not reproduce or redistribute
                site assets for commercial purposes without prior written consent.
              </p>
            </section>

            <section>
              <h2 className="font-display text-lg font-bold text-ink">5. Limitation of Liability &amp; Contact</h2>
              <p className="mt-2">
                This website is provided on an &ldquo;as-is&rdquo; basis without warranties of uninterrupted
                availability. To the extent permitted by law, {site.legalName} is not liable for indirect or
                consequential damages arising from site usage. For questions regarding these terms, contact{" "}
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
