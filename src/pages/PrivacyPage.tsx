import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { Badge, SectionLabel } from '../components/ui'
import { useSeo } from '../lib/seo'
import { useLang } from '../lib/lang'

const EFFECTIVE_DATE = 'November 29, 2026'

export function PrivacyPage() {
  const { lang } = useLang()

  useSeo({
    title: 'Privacy Policy',
    description:
      'SabPadho Privacy Policy: learn what data we collect via Google Sign-In, how we protect your study progress, and how we comply with the Google API Services User Data Policy.',
    canonicalPath: '/privacy',
    ogType: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Privacy Policy · SabPadho',
      description:
        'Privacy Policy and Google API Services User Data Policy disclosure for SabPadho.',
      dateModified: '2026-11-29',
    },
  })

  return (
    <div className="container-page py-10 md:py-16">
      <article className="mx-auto max-w-3xl">
        <header className="border-b border-line pb-7">
          <div className="flex flex-wrap items-center gap-2">
            <SectionLabel>{lang === 'hi' ? 'कानूनी और गोपनीयता' : 'Legal & Privacy'}</SectionLabel>
            <Badge tone="brand">
              <ShieldCheck size={11} /> {lang === 'hi' ? 'प्रभावी तिथि:' : 'Effective:'} {EFFECTIVE_DATE}
            </Badge>
          </div>
          <h1 className="mt-3 text-[32px] font-semibold leading-tight tracking-[-0.025em] text-ink sm:text-[40px]">
            {lang === 'hi' ? 'गोपनीयता नीति (Privacy Policy)' : 'Privacy Policy'}
          </h1>
          <p className="mt-3 text-[14.5px] leading-relaxed text-muted">
            This Privacy Policy explains how SabPadho (“SabPadho”, “we”, “our”, or “us”) collects,
            uses, stores, and protects information when you visit our website, install our
            Progressive Web App (PWA), or sign in using Google OAuth.
          </p>
        </header>

        <div className="mt-8 space-y-8 text-[14px] leading-relaxed text-ink-soft">
          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">1. Information We Collect</h2>
            <p>We collect only the minimum information required to operate your study workspace:</p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-ink">Google Account Information (Google Sign-In):</strong>{' '}
                When you sign up or sign in with Google, we request standard basic identity scopes (
                <code>openid</code>, <code>email</code>, and <code>profile</code>). From Google, we
                receive your email address, display name, and unique Google account identifier. We
                do not request access to your Gmail messages, Google Drive files, contacts, or
                calendar.
              </li>
              <li>
                <strong className="text-ink">Account Credentials &amp; Preferences:</strong> Your
                SabPadho username, your cryptographically hashed account password (if you set one),
                your preferred target exam (such as SSC CGL, SSC CHSL, SSC GD, Railways, or
                Banking), and interface settings (language and theme).
              </li>
              <li>
                <strong className="text-ink">Study Activity &amp; Progress Data:</strong> Topic
                sprint responses, mock test attempts and scores, bookmarked questions on your shelf,
                and spaced-revision schedules.
              </li>
              <li>
                <strong className="text-ink">Session &amp; Security Metadata:</strong> Basic browser
                and session identifiers required to keep your account signed in securely and prevent
                unauthorized concurrent access.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">2. How We Use Your Information</h2>
            <p>We use the information collected—including Google user data—solely to:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Authenticate your identity and create or access your SabPadho learner account;</li>
              <li>
                Save and synchronize your practice sprints, mock test results, bookmarks, and
                revision queue;
              </li>
              <li>Customize syllabus chapters and mock papers for your chosen target exam;</li>
              <li>Maintain platform security, integrity, and reliable service performance; and</li>
              <li>Respond to support or account deletion requests initiated by you.</li>
            </ul>
            <p>
              We <strong>never</strong> use Google user data to serve personalized advertisements,
              build advertising profiles, or train third-party artificial intelligence models.
            </p>
          </section>

          <section className="rounded-2xl border border-brand/25 bg-brand-soft/40 p-5 space-y-2">
            <h2 className="text-[17px] font-semibold text-ink">
              3. Google API Services User Data Policy (Limited Use Disclosure)
            </h2>
            <p className="text-[13.5px] text-ink-soft">
              SabPadho’s use and transfer to any other app of information received from Google APIs
              will adhere to the{' '}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="link-underline font-medium text-brand-ink"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">4. Data Sharing &amp; Third Parties</h2>
            <p>
              SabPadho does <strong>not</strong> sell, rent, trade, or disclose your personal
              information or Google user data to advertisers, data brokers, or unrelated third
              parties. Information is processed only by essential infrastructure providers (such as
              cloud database and authentication hosting) strictly to operate SabPadho on our behalf
              under confidentiality and security obligations, or when required by applicable law.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">
              5. Data Storage, Security &amp; Local Persistence
            </h2>
            <p>
              All network communication between your browser and SabPadho is encrypted via
              HTTPS/TLS. Account passwords are stored exclusively using strong one-way cryptographic
              hashing, and database access is protected with row-level security controls. Certain
              preferences (such as light/dark theme, language selection, and offline caching for the
              PWA) are stored locally in your browser storage so the application loads quickly.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">
              6. Data Retention, Access Revocation &amp; Account Deletion
            </h2>
            <p>
              We retain your account profile and study history for as long as your account remains
              active. You have full control over your data:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong className="text-ink">Revoke Google Access:</strong> You may revoke
                SabPadho’s access to your Google account at any time from your{' '}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link-underline text-ink"
                >
                  Google Account Permissions
                </a>{' '}
                page.
              </li>
              <li>
                <strong className="text-ink">Clear Local Study Data:</strong> You can clear local
                study progress anytime from <em>Preferences → Clear preview data</em> inside the app.
              </li>
              <li>
                <strong className="text-ink">Request Complete Account Deletion:</strong> Email us at{' '}
                <a href="mailto:hello@sabpadho.in" className="link-underline font-medium text-ink">
                  hello@sabpadho.in
                </a>{' '}
                from your registered email address to request permanent deletion or export of your
                account and associated study records. Deletion requests are completed within 7
                business days.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-[18px] font-semibold text-ink">7. Updates to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time to reflect product, security, or
              regulatory changes. When we make material updates, we will revise the effective date
              at the top of this page.
            </p>
          </section>

          <section className="space-y-2.5 border-t border-line pt-6">
            <h2 className="text-[18px] font-semibold text-ink">8. Contact Us</h2>
            <p>
              If you have any questions about this Privacy Policy, Google OAuth data handling, or
              your personal data rights, contact us at{' '}
              <a href="mailto:hello@sabpadho.in" className="link-underline font-medium text-ink">
                hello@sabpadho.in
              </a>
              .
            </p>
            <p className="text-[12.5px] text-muted">
              See also our{' '}
              <Link to="/terms" className="link-underline font-medium text-ink-soft">
                Terms of Service
              </Link>
              .
            </p>
          </section>
        </div>
      </article>
    </div>
  )
}
