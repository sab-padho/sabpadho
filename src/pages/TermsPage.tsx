import { Link } from 'react-router-dom'
import { FileCheck2 } from 'lucide-react'
import { Badge, SectionLabel } from '../components/ui'
import { useSeo } from '../lib/seo'
import { useLang } from '../lib/lang'

const EFFECTIVE_DATE = 'November 29, 2026'

export function TermsPage() {
  const { lang } = useLang()

  useSeo({
    title: 'Terms of Service',
    description:
      'SabPadho Terms of Service: rules and conditions governing your use of the SabPadho exam preparation website, Progressive Web App, practice sprints, and mock tests.',
    canonicalPath: '/terms',
    ogType: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Terms of Service · SabPadho',
      description: 'Terms of Service for using SabPadho exam preparation tools and content.',
      dateModified: '2026-11-29',
    },
  })

  return (
    <div className="container-page py-10 md:py-16">
      <article className="mx-auto max-w-3xl">
        <header className="border-b border-line pb-7">
          <div className="flex flex-wrap items-center gap-2">
            <SectionLabel>{lang === 'hi' ? 'कानूनी शर्तें' : 'Legal Agreement'}</SectionLabel>
            <Badge tone="brand">
              <FileCheck2 size={11} /> {lang === 'hi' ? 'प्रभावी तिथि:' : 'Effective:'} {EFFECTIVE_DATE}
            </Badge>
          </div>
          <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[40px]">
            {lang === 'hi' ? 'सेवा की शर्तें (Terms of Service)' : 'Terms of Service'}
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-muted">
            Welcome to SabPadho. By accessing our website, installing our web application, or
            creating an account, you agree to be bound by these Terms of Service (“Terms”).
          </p>
        </header>

        <div className="mt-8 space-y-8 text-[14px] leading-relaxed text-ink-soft">
          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">
              1. Service Overview &amp; Independent Platform Disclaimer
            </h2>
            <p>
              SabPadho provides bilingual educational content, chapter primers, topic practice
              sprints, timed mock tests, and spaced-revision tools for competitive examinations in
              India, including SSC CGL, SSC CHSL, SSC GD, Railways, and Banking exams.
            </p>
            <p>
              <strong className="text-ink">Non-Affiliation:</strong> SabPadho is an independent
              study platform and is not affiliated with, endorsed by, or connected to the Staff
              Selection Commission (SSC), Railway Recruitment Boards (RRB), Institute of Banking
              Personnel Selection (IBPS), or any government authority.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">
              2. Account Registration &amp; Access
            </h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                Accounts are created using valid Google authentication. You are responsible for
                maintaining the confidentiality of your login credentials and for all activities
                conducted under your account.
              </li>
              <li>
                Each account is intended solely for individual, non-commercial use by a single
                learner. Sharing credentials across multiple users or concurrent devices is not
                permitted.
              </li>
              <li>
                You agree to provide accurate account information and notify us promptly at{' '}
                <a href="mailto:hello@sabpadho.in" className="link-underline text-ink">
                  hello@sabpadho.in
                </a>{' '}
                if you suspect unauthorized use of your account.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">3. Acceptable Use</h2>
            <p>When using SabPadho, you agree not to:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                Copy, scrape, crawl, bulk-download, redistribute, or commercially republish
                SabPadho’s question bank, worked explanations, chapter primers, or mock papers;
              </li>
              <li>
                Attempt to bypass authentication, session controls, rate limits, or security
                mechanisms of the platform;
              </li>
              <li>
                Interfere with or disrupt the availability, integrity, or performance of SabPadho’s
                servers or APIs; or
              </li>
              <li>Use the platform for any unlawful or fraudulent purpose.</li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">4. Intellectual Property</h2>
            <p>
              All software, interface designs, brand marks, compiled chapter notes, worked
              bilingual explanations, and curated mock test sets on SabPadho are owned by SabPadho
              or its licensors and are protected by applicable copyright and intellectual property
              laws. We grant you a personal, revocable, non-exclusive, non-transferable license to
              access and use the platform for your personal exam preparation.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">5. Plans &amp; Features</h2>
            <p>
              SabPadho may offer both free study features and optional paid plans. Any applicable
              pricing, billing cycle, and included features will be clearly displayed prior to
              purchase. Features and syllabus coverage may evolve as we add or update study
              material.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">
              6. Educational Disclaimer &amp; Limitation of Liability
            </h2>
            <p>
              SabPadho is provided on an “as is” and “as available” basis to assist with exam
              preparation. While we review questions, marking schemes, and explanations carefully,
              we do not guarantee specific exam scores, rankings, selection outcomes, or
              error-free operation. To the fullest extent permitted by law, SabPadho shall not be
              liable for any indirect, incidental, or consequential damages arising from your use of
              the service.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">
              7. Account Suspension &amp; Termination
            </h2>
            <p>
              You may stop using SabPadho at any time and may request permanent deletion of your
              account by contacting us. We reserve the right to suspend or terminate accounts that
              violate these Terms, abuse platform resources, or compromise platform security.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-line pt-6">
            <h2 className="text-[18px] font-semibold text-ink">8. Governing Law &amp; Contact</h2>
            <p>
              These Terms are governed by the laws of India, with exclusive jurisdiction in the
              courts of Maharashtra, India. For questions regarding these Terms, write to us at{' '}
              <a href="mailto:hello@sabpadho.in" className="link-underline font-medium text-ink">
                hello@sabpadho.in
              </a>
              .
            </p>
            <p className="text-[12.5px] text-muted">
              Please also review our{' '}
              <Link to="/privacy" className="link-underline font-medium text-ink-soft">
                Privacy Policy
              </Link>
              .
            </p>
          </section>
        </div>
      </article>
    </div>
  )
}
