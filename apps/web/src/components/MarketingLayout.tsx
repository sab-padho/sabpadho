import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { ArrowRight, Download, Menu, X } from 'lucide-react'
import { Logo, LangToggle, ThemeToggle } from './brand'
import { PageLoadingScreen, TopProgressBar } from './PageLoadingBar'
import { useCopy } from '../lib/ui-copy'
import { useAuth } from '../lib/auth'
import { useCatalog } from '../lib/catalog'
import { useLang } from '../lib/lang'
import { usePwaInstall } from '../lib/pwa'
import { ButtonLink } from './ui'
import { cn } from '../lib/utils'

export function MarketingLayout() {
  const copy = useCopy()
  const { email, preferredExam } = useAuth()
  const { loading: catalogLoading } = useCatalog()
  const { lang } = useLang()
  const navLinks = [
    { to: '/subjects', label: copy.marketing.subjects },
    { to: '/mocks', label: copy.marketing.mocks },
    { to: '/how-it-works', label: copy.marketing.how },
  ]
  const [open, setOpen] = useState(false)
  const { pathname, hash } = useLocation()

  useEffect(() => {
    setOpen(false)
  }, [pathname, hash])

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <TopProgressBar active={catalogLoading} routeKey={pathname} />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <Logo withTagline to={email ? '/app' : '/'} />

          <nav className="hidden items-center gap-0.5 md:flex" aria-label={copy.a11y.mainNav}>
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-lg px-3 py-3 text-[15px] font-medium transition',
                    isActive ? 'text-ink' : 'text-muted hover:text-ink',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <LangToggle className="hidden sm:inline-flex" />
            <ThemeToggle />
            {email ? (
              <ButtonLink to="/app" size="sm" className="hidden sm:inline-flex">
                {preferredExam} · {copy.marketing.openDesk}
                <ArrowRight size={15} />
              </ButtonLink>
            ) : (
              <>
                <Link
                  to="/signin"
                  className="hidden rounded-lg px-3 py-2 text-[15px] font-medium text-ink-soft transition hover:text-ink sm:inline-flex"
                >
                  {copy.marketing.signIn}
                </Link>
                <ButtonLink to="/signup" size="sm" className="hidden sm:inline-flex">
                  {lang === 'hi' ? 'साइन अप' : 'Sign up'}
                  <ArrowRight size={15} />
                </ButtonLink>
              </>
            )}
            <button
              type="button"
              className="grid h-9 w-9 place-items-center rounded-[10px] border border-line bg-surface text-ink md:hidden"
              onClick={() => setOpen((value) => !value)}
              aria-expanded={open}
              aria-controls="mobile-nav"
              aria-label={open ? copy.shell.closeMenu : copy.shell.openMenu}
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {open ? (
          <div id="mobile-nav" className="animate-fade border-t border-line bg-surface md:hidden">
            <nav className="container-page flex flex-col py-3" aria-label={copy.a11y.mobileNav}>
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-3 text-[16.5px] font-medium',
                      isActive ? 'bg-surface-2 text-ink' : 'text-ink-soft',
                    )
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <div className="mt-3 flex flex-col gap-2 border-t border-line pt-4">
                {email ? (
                  <ButtonLink to="/app" size="lg" className="w-full">
                    {preferredExam} · {copy.marketing.openDesk}
                    <ArrowRight size={16} />
                  </ButtonLink>
                ) : (
                  <>
                    <ButtonLink to="/signup" size="lg" className="w-full">
                      {lang === 'hi' ? 'साइन अप' : 'Sign up'}
                      <ArrowRight size={16} />
                    </ButtonLink>
                    <ButtonLink to="/signin" variant="secondary" size="lg" className="w-full">
                      {copy.marketing.signIn}
                    </ButtonLink>
                  </>
                )}
                <div className="mt-1 flex items-center justify-between px-1">
                  <span className="text-xs text-muted">{copy.marketing.questionLanguage}</span>
                  <LangToggle />
                </div>
              </div>
            </nav>
          </div>
        ) : null}
      </header>

      <main id="main-content" className="min-w-0 flex-1 overflow-x-clip">
        {catalogLoading ? (
          <PageLoadingScreen />
        ) : (
          <div key={pathname} className="animate-page-enter min-w-0">
            <Outlet />
          </div>
        )}
      </main>

      <Footer />
    </div>
  )
}

function FooterLink({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="text-[14.5px] text-muted transition hover:text-ink">
      {children}
    </Link>
  )
}

export function Footer() {
  const copy = useCopy()
  const { lang } = useLang()
  const { canInstall, promptInstall } = usePwaInstall()

  return (
    <footer className="mt-20 border-t border-line bg-surface/60">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-[14.5px] leading-relaxed text-muted">
            {copy.footer.tagline}
          </p>
          {canInstall ? (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[13.5px] font-medium text-ink-soft transition hover:border-brand/40 hover:text-brand-ink"
            >
              <Download size={13} />
              {lang === 'hi' ? 'ऐप इंस्टॉल करें' : 'Install app'}
            </button>
          ) : null}
        </div>

        <div className="flex flex-col gap-2.5">
          <p className="label mb-1">{copy.footer.learn}</p>
          <FooterLink to="/subjects">{copy.footer.primers}</FooterLink>
          <FooterLink to="/app/practice">{copy.footer.sprints}</FooterLink>
          <FooterLink to="/mocks">{copy.footer.mocks}</FooterLink>
          <FooterLink to="/app/revision">{copy.footer.queue}</FooterLink>
        </div>

        <div className="flex flex-col gap-2.5">
          <p className="label mb-1">{copy.footer.exam}</p>
          <FooterLink to="/how-it-works">{copy.footer.pattern}</FooterLink>
          <FooterLink to="/how-it-works#marking">{copy.footer.marking}</FooterLink>
          <FooterLink to="/how-it-works#bilingual">{copy.footer.bilingual}</FooterLink>
          <FooterLink to="/how-it-works#faq">{copy.footer.common}</FooterLink>
        </div>

        <div className="flex flex-col gap-2.5">
          <p className="label mb-1">{copy.footer.brand}</p>
          <FooterLink to="/how-it-works">{copy.footer.how}</FooterLink>
          <FooterLink to="/privacy">
            {lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}
          </FooterLink>
          <FooterLink to="/terms">
            {lang === 'hi' ? 'सेवा की शर्तें' : 'Terms of Service'}
          </FooterLink>
          <a href="mailto:hello@sabpadho.in" className="text-[14.5px] text-muted transition hover:text-ink">
            hello@sabpadho.in
          </a>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-5 text-[13px] leading-relaxed text-muted sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p>{copy.footer.copyright}</p>
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
          </div>
          <p>{copy.footer.independent}</p>
        </div>
      </div>
    </footer>
  )
}
