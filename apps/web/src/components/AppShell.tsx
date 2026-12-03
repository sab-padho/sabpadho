import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bookmark,
  BookOpenText,
  ChartNoAxesColumn,
  ChevronRight,
  ClipboardList,
  Globe,
  Home,
  KeyRound,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  RotateCcw,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react'
import { Logo, LogoMark, LangToggle, ThemeToggle } from './brand'
import { PageLoadingScreen, TopProgressBar } from './PageLoadingBar'
import { Avatar } from './ui'
import { cn } from '../lib/utils'
import { learner } from '../data/learner'
import { useLearnerActivity } from '../lib/attempt'
import { useCatalog } from '../lib/catalog'
import { useAuth } from '../lib/auth'
import { useLocalStorage } from '../lib/hooks'
import { useLang } from '../lib/lang'
import { usePrepSetupComplete } from '../lib/onboarding'
import { useExtraRevision, useRevisionDone, useShelf } from '../lib/shelf'
import { useToast } from '../lib/toast'
import { useCopy } from '../lib/ui-copy'

type NavKey =
  | 'desk'
  | 'practice'
  | 'mocks'
  | 'progress'
  | 'notes'
  | 'revision'
  | 'shelf'
  | 'settings'

type NavItem = {
  to: string
  label: NavKey
  icon: typeof Home
  end?: boolean
  badge?: number
}

const baseLearnNav: Omit<NavItem, 'badge'>[] = [
  { to: '/app', label: 'desk', icon: Home, end: true },
  { to: '/app/mocks', label: 'mocks', icon: ClipboardList },
  { to: '/app/practice', label: 'practice', icon: PenLine },
  { to: '/app/progress', label: 'progress', icon: ChartNoAxesColumn },
  { to: '/app/notes', label: 'notes', icon: BookOpenText },
  { to: '/app/revision', label: 'revision', icon: RotateCcw },
  { to: '/app/shelf', label: 'shelf', icon: Bookmark },
]

const spaceNav: NavItem[] = [{ to: '/app/settings', label: 'settings', icon: Settings }]

const pageKeys: Partial<Record<string, NavKey>> = {
  '/app': 'desk',
  '/app/practice': 'practice',
  '/app/mocks': 'mocks',
  '/app/revision': 'revision',
  '/app/shelf': 'shelf',
  '/app/progress': 'progress',
  '/app/settings': 'settings',
}

function navItemLabel(key: NavKey, copy: ReturnType<typeof useCopy>, lang: 'en' | 'hi'): string {
  if (key === 'notes') return lang === 'hi' ? 'नोट्स' : 'Notes'
  return copy.nav[key]
}

function pageTitle(pathname: string, copy: ReturnType<typeof useCopy>, lang: 'en' | 'hi') {
  if (pathname === '/app/profile') return lang === 'hi' ? 'प्रोफ़ाइल' : 'Profile'
  if (pathname === '/app/strengths')
    return lang === 'hi' ? 'मज़बूती और कमज़ोरी' : 'Strengths & weaknesses'
  if (pathname === '/app/notes') return lang === 'hi' ? 'नोट्स' : 'Notes'
  const key = pageKeys[pathname]
  if (key && key !== 'notes') return copy.nav[key]
  if (/^\/app\/practice\/.+/.test(pathname)) return copy.nav.practice
  if (/^\/app\/mocks\/.+\/instructions$/.test(pathname)) return copy.pages.instructions
  if (/^\/app\/mocks\/.+\/attempt$/.test(pathname)) return copy.pages.examHall
  if (/^\/app\/mocks\/.+\/result$/.test(pathname)) return copy.pages.result
  if (/^\/app\/mocks\/.+\/solutions$/.test(pathname))
    return lang === 'hi' ? 'समाधान' : 'Solutions'
  return copy.nav.desk
}

export function AppShell() {
  const { pathname } = useLocation()
  const copy = useCopy()
  const { lang } = useLang()
  const { isPlayableMock, loading: catalogLoading } = useCatalog()
  const { loading: activityLoading } = useLearnerActivity()
  const { user, username, preferredExam, openPasswordModal } = useAuth()
  const contentLoading = catalogLoading || activityLoading
  const setupDone = usePrepSetupComplete(username, user?.email, user?.onboardingCompleted)
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useLocalStorage(
    'sabpadho-sidebar-collapsed',
    false,
  )

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  const examHallMatch = pathname.match(/^\/app\/mocks\/(.+)\/attempt$/)
  const examHallMockId = examHallMatch
    ? (() => {
        try {
          return decodeURIComponent(examHallMatch[1])
        } catch {
          return examHallMatch[1]
        }
      })()
    : null
  const inExamHall = examHallMockId ? isPlayableMock(examHallMockId) : false
  const inSetupMode = !setupDone || pathname === '/app/onboarding'
  const showSidebar = !inExamHall && !inSetupMode
  const title = pageTitle(pathname, copy, lang)

  return (
    <div className="min-h-dvh bg-canvas">
      <TopProgressBar active={contentLoading} routeKey={pathname} />
      {contentLoading ? (
        <PageLoadingScreen fullScreen />
      ) : (
        <>
          {showSidebar ? (
            <DesktopSidebar
              collapsed={sidebarCollapsed}
              onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
            />
          ) : null}

      <div
        className={cn(
          'min-w-0 overflow-x-clip transition-[padding-left] duration-200 ease-out',
          showSidebar && (sidebarCollapsed ? 'lg:pl-[68px]' : 'lg:pl-[256px]'),
        )}
      >
        <div
          className={cn(
            'sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur-md',
            inExamHall && 'hidden',
          )}
        >
          <div className="flex h-14 items-center gap-2 px-4 lg:h-16 lg:gap-3 lg:px-6">
            {inSetupMode ? (
              <div className="flex min-w-0 items-center gap-2">
                <Logo size="sm" to="/app/onboarding" className="shrink-0" />
                {preferredExam ? (
                  <span className="shrink-0 rounded-full border border-brand/25 bg-brand-soft px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-[-0.01em] text-brand-ink">
                    {preferredExam}
                  </span>
                ) : null}
              </div>
            ) : (
              <>
                {showSidebar ? (
                  <button
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-line bg-surface text-ink-soft transition hover:border-line-strong hover:text-ink lg:hidden"
                    aria-label={copy.shell.openMenu}
                    aria-expanded={menuOpen}
                  >
                    <Menu size={18} />
                  </button>
                ) : null}

                <div className="flex min-w-0 items-center gap-2 lg:hidden">
                  <Logo size="sm" to="/app" className="shrink-0" />
                  {preferredExam ? (
                    <span className="max-w-[100px] truncate rounded-full border border-brand/25 bg-brand-soft px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-[-0.01em] text-brand-ink">
                      {preferredExam}
                    </span>
                  ) : null}
                </div>

                <div className="hidden items-center gap-2 text-[14px] lg:flex">
                  {sidebarCollapsed ? (
                    <button
                      type="button"
                      onClick={() => setSidebarCollapsed(false)}
                      className="mr-1 grid h-8 w-8 place-items-center rounded-lg border border-line bg-surface text-muted transition hover:border-line-strong hover:text-ink"
                      aria-label={lang === 'hi' ? 'साइडबार खोलें' : 'Expand sidebar'}
                      title={lang === 'hi' ? 'साइडबार खोलें' : 'Expand sidebar'}
                    >
                      <PanelLeftOpen size={15} />
                    </button>
                  ) : null}
                  <Link to="/app" className="text-muted transition hover:text-ink">
                    {copy.shell.breadcrumb}
                  </Link>
                  <ChevronRight size={13} className="text-line-strong" />
                  <span className="font-medium text-ink">{title}</span>
                </div>
              </>
            )}

            <div className="ml-auto flex items-center gap-1.5">
              {!inSetupMode ? <SearchBox /> : null}
              <LangToggle className="hidden sm:inline-flex" />
              <ThemeToggle />
              <HeaderProfileMenu />
            </div>
          </div>
        </div>

        <main
          className={cn(
            'mx-auto w-full min-w-0 max-w-[1180px] overflow-x-clip px-3.5 pt-4 sm:px-5 md:px-6 lg:pb-12 lg:pt-8',
            showSidebar ? 'pb-24' : 'pb-12',
          )}
        >
          {!inExamHall && !inSetupMode && user && !user.passwordSet ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand-soft/60 px-4 py-2.5 text-[14px]">
              <div className="flex min-w-0 items-center gap-2 text-ink">
                <KeyRound size={15} className="shrink-0 text-brand" />
                <span className="break-words">
                  {lang === 'hi'
                    ? `अपने यूज़रनेम "${user.username}" के लिए पासवर्ड सेट करें ताकि आप यूज़रनेम व पासवर्ड से भी लॉग इन कर सकें।`
                    : `Set your account password for username "${user.username}" so you can also sign in with username & password.`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => openPasswordModal('setup')}
                className="btn btn-primary btn-sm shrink-0"
              >
                {lang === 'hi' ? 'पासवर्ड सेट करें' : 'Set password'}
              </button>
            </div>
          ) : null}
          <div key={pathname} className="animate-page-enter min-w-0">
            <Outlet />
          </div>
        </main>
      </div>

      {showSidebar ? <MobileBottomNav /> : null}
      {showSidebar && menuOpen ? <MobileSidebar onClose={() => setMenuOpen(false)} /> : null}
        </>
      )}
    </div>
  )
}

function MobileBottomNav() {
  const { lang } = useLang()
  const items = [
    { to: '/app', label: lang === 'hi' ? 'होम' : 'Home', icon: Home, end: true },
    { to: '/app/mocks', label: lang === 'hi' ? 'मॉक' : 'Mocks', icon: ClipboardList },
    { to: '/app/practice', label: lang === 'hi' ? 'अभ्यास' : 'Practice', icon: PenLine },
    { to: '/app/progress', label: lang === 'hi' ? 'प्रगति' : 'Progress', icon: ChartNoAxesColumn },
    { to: '/app/notes', label: lang === 'hi' ? 'नोट्स' : 'Notes', icon: BookOpenText },
  ]

  return (
    <nav
      aria-label={lang === 'hi' ? 'मोबाइल नेविगेशन' : 'Mobile navigation'}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-1.5 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 gap-0.5">
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-all duration-150 active:scale-95',
                  isActive
                    ? 'bg-brand-soft/80 text-brand-ink'
                    : 'text-muted hover:text-ink',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon size={18} strokeWidth={isActive ? 2.2 : 1.8} />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function HeaderProfileMenu() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { lang } = useLang()
  const copy = useCopy()
  const { notify } = useToast()
  const { user, username, signOutWithAnimation } = useAuth()
  const setupDone = usePrepSetupComplete(username, user?.email, user?.onboardingCompleted)

  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const initials = user?.initials ?? learner.initials

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!open) return
    const onMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  function handleLogout() {
    setOpen(false)
    signOutWithAnimation(() => {
      notify(copy.auth.signedOut)
      navigate('/signin', { replace: true })
    })
  }

  return (
    <div className="relative ml-0.5" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={copy.shell.profile}
        className="flex items-center rounded-full ring-offset-2 ring-offset-canvas transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-brand"
      >
        <Avatar initials={initials} size={32} />
      </button>

      {open ? (
        <div
          role="menu"
          className="animate-pop absolute right-0 top-11 z-50 w-60 overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-pop)]"
        >
          {user ? (
            <div className="border-b border-line px-2.5 py-2">
              <p className="truncate text-[14.5px] font-semibold text-ink">{user.name}</p>
              <p className="truncate text-[13px] text-muted">
                {user.username ? `@${user.username}` : user.email}
              </p>
            </div>
          ) : null}

          <div className="py-1">
            {setupDone ? (
              <Link
                to="/app/profile"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14.5px] font-medium text-ink-soft transition hover:bg-surface-2 hover:text-ink"
              >
                <User size={15} className="text-muted" />
                <span>{lang === 'hi' ? 'प्रोफ़ाइल' : 'Profile'}</span>
              </Link>
            ) : null}
            <button
              type="button"
              role="menuitem"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[14.5px] font-medium text-negative transition hover:bg-negative-soft/60"
            >
              <LogOut size={15} />
              <span>{copy.settings.signOut}</span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function navLinkClass(active: boolean, collapsed: boolean) {
  return cn(
    'group relative flex items-center rounded-[9px] text-[15px] transition',
    collapsed ? 'justify-center px-0 py-2.5' : 'gap-2.5 px-2.5 py-2',
    active
      ? 'bg-rail-active font-medium text-rail-ink'
      : 'text-rail-muted hover:bg-white/5 hover:text-rail-ink',
  )
}

function SidebarBrandWithExam({ onNavigate }: { onNavigate?: () => void }) {
  const { preferredExam } = useAuth()
  return (
    <div className="flex min-w-0 items-center gap-2" onClick={onNavigate}>
      <Logo size="sm" tone="rail" to="/app" className="shrink-0" />
      {preferredExam ? (
        <span className="shrink-0 rounded-full border border-rail-line bg-white/8 px-2 py-0.5 text-[11px] font-semibold leading-4 tracking-[-0.01em] text-rail-ink">
          {preferredExam}
        </span>
      ) : null}
    </div>
  )
}

function SidebarNavContent({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const copy = useCopy()
  const { lang } = useLang()
  const shelf = useShelf()
  const extraRevision = useExtraRevision()
  const revisionDone = useRevisionDone()
  const dueCount = extraRevision.extraIds.filter((id) => !revisionDone.isDone(id)).length
  const savedCount = shelf.entries.length

  const learnNav: NavItem[] = baseLearnNav.map((item) => {
    if (item.label === 'revision') return { ...item, badge: dueCount || undefined }
    if (item.label === 'shelf') return { ...item, badge: savedCount || undefined }
    return item
  })

  return (
    <nav className="flex flex-1 flex-col overflow-y-auto px-2.5 py-4" aria-label={copy.a11y.portal}>
      <div>
        {!collapsed ? (
          <p className="px-2.5 pb-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-rail-muted/75">
            {copy.shell.learn}
          </p>
        ) : null}
        <ul className="space-y-0.5">
          {learnNav.map((item) => {
            const label = navItemLabel(item.label, copy, lang)
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  aria-label={collapsed ? label : undefined}
                  className={({ isActive }) => navLinkClass(isActive, collapsed)}
                >
                  {({ isActive }) => (
                    <>
                      <item.icon
                        size={16}
                        className={
                          isActive ? 'text-rail-ink' : 'text-rail-muted group-hover:text-rail-ink'
                        }
                        strokeWidth={1.9}
                      />
                      {!collapsed ? (
                        <>
                          <span className="flex-1 truncate">{label}</span>
                          {item.badge ? (
                            <span
                              className={cn(
                                'num rounded-md px-1.5 py-0.5 text-[12px] font-medium',
                                isActive ? 'bg-white/15 text-rail-ink' : 'bg-white/8 text-rail-muted',
                              )}
                            >
                              {item.badge}
                            </span>
                          ) : null}
                        </>
                      ) : item.badge ? (
                        <span className="absolute right-2.5 top-2 h-1.5 w-1.5 rounded-full bg-rail-ink/80" />
                      ) : null}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="mt-auto border-t border-rail-line/70 pt-3">
        {!collapsed ? (
          <p className="px-2.5 pb-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-rail-muted/75">
            {copy.shell.yourSpace}
          </p>
        ) : null}
        <ul className="space-y-0.5">
          {spaceNav.map((item) => {
            const label = navItemLabel(item.label, copy, lang)
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  title={collapsed ? label : undefined}
                  aria-label={collapsed ? label : undefined}
                  className={({ isActive }) => navLinkClass(isActive, collapsed)}
                >
                  {({ isActive }) => (
                    <>
                      <item.icon
                        size={16}
                        className={
                          isActive ? 'text-rail-ink' : 'text-rail-muted group-hover:text-rail-ink'
                        }
                        strokeWidth={1.9}
                      />
                      {!collapsed ? <span className="flex-1 truncate">{label}</span> : null}
                    </>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}

function DesktopSidebar({
  collapsed,
  onToggleCollapse,
}: {
  collapsed: boolean
  onToggleCollapse: () => void
}) {
  const copy = useCopy()
  const { lang } = useLang()

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-rail-line bg-rail transition-[width] duration-200 ease-out lg:flex',
        collapsed ? 'w-[68px]' : 'w-[256px]',
      )}
    >
      <div
        className={cn(
          'flex h-16 items-center border-b border-rail-line/70',
          collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-3.5',
        )}
      >
        {collapsed ? (
          <Link to="/app" aria-label={copy.a11y.home}>
            <LogoMark size={26} />
          </Link>
        ) : (
          <>
            <SidebarBrandWithExam />
            <button
              type="button"
              onClick={onToggleCollapse}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-rail-muted transition hover:bg-white/8 hover:text-rail-ink"
              aria-label={lang === 'hi' ? 'साइडबार छोटा करें' : 'Collapse sidebar'}
              title={lang === 'hi' ? 'साइडबार छोटा करें' : 'Collapse sidebar'}
            >
              <PanelLeftClose size={15} />
            </button>
          </>
        )}
      </div>

      <SidebarNavContent collapsed={collapsed} />

      {collapsed ? (
        <div className="border-t border-rail-line p-2.5">
          <button
            type="button"
            onClick={onToggleCollapse}
            className="grid h-9 w-full place-items-center rounded-lg text-rail-muted transition hover:bg-white/8 hover:text-rail-ink"
            aria-label={lang === 'hi' ? 'साइडबार खोलें' : 'Expand sidebar'}
            title={lang === 'hi' ? 'साइडबार खोलें' : 'Expand sidebar'}
          >
            <PanelLeftOpen size={16} />
          </button>
        </div>
      ) : null}
    </aside>
  )
}

function MobileSidebar({ onClose }: { onClose: () => void }) {
  const copy = useCopy()
  const { lang, setLang } = useLang()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={copy.a11y.portal}>
      <button
        type="button"
        className="animate-fade absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={onClose}
        aria-label={copy.shell.closeMenu}
      />

      <aside className="animate-slide-in-left relative flex h-full w-[272px] max-w-[84vw] flex-col border-r border-rail-line bg-rail shadow-[var(--shadow-pop)]">
        <div className="flex h-16 items-center justify-between gap-2 border-b border-rail-line/70 px-3.5">
          <SidebarBrandWithExam onNavigate={onClose} />
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-rail-muted transition hover:bg-white/8 hover:text-rail-ink"
            aria-label={copy.shell.closeMenu}
          >
            <X size={17} />
          </button>
        </div>

        <SidebarNavContent onNavigate={onClose} />

        <div className="border-t border-rail-line px-3.5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[13.5px] font-medium text-rail-muted">
              <Globe size={15} />
              {lang === 'hi' ? 'भाषा' : 'Language'}
            </span>
            <div
              role="group"
              aria-label={copy.marketing.questionLanguage}
              className="inline-flex items-center rounded-[9px] border border-rail-line bg-white/5 p-0.5"
            >
              {(['en', 'hi'] as const).map((code) => {
                const active = lang === code
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    aria-pressed={active}
                    className={cn(
                      'rounded-[7px] px-2.5 py-1 text-[13px] font-medium transition',
                      active
                        ? 'bg-rail-active text-rail-ink shadow-sm'
                        : 'text-rail-muted hover:text-rail-ink',
                    )}
                  >
                    {code === 'en' ? 'EN' : 'हिं'}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}

function SearchBox() {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const { lang } = useLang()
  const copy = useCopy()
  const { subjects, mockPapers } = useCatalog()
  const { preferredExam } = useAuth()

  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (term.length < 2) return []
    const chapterHits = subjects.flatMap((subject) =>
      subject.chapters
        .filter((chapter) =>
          `${chapter.title.en} ${chapter.title.hi} ${subject.name.en} ${subject.short}`
            .toLowerCase()
            .includes(term),
        )
        .map((chapter) => ({
          key: chapter.id,
          label: lang === 'hi' ? chapter.title.hi : chapter.title.en,
          meta: lang === 'hi' ? subject.name.hi : subject.name.en,
          to: `/subjects/${subject.slug}/${chapter.slug}`,
        })),
    )
    const mockHits = mockPapers
      .filter((paper) => `${paper.title} ${paper.exam}`.toLowerCase().includes(term))
      .sort((a, b) => Number(b.exam === preferredExam) - Number(a.exam === preferredExam))
      .map((paper) => ({
        key: paper.id,
        label: paper.title,
        meta: `${paper.exam} · ${copy.shell.mockResult}`,
        to: `/app/mocks/${paper.id}/instructions`,
      }))
    return [...chapterHits, ...mockHits].slice(0, 5)
  }, [query, lang, copy.shell.mockResult, subjects, mockPapers, preferredExam])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="relative hidden md:block">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (results[0]) {
            navigate(results[0].to)
            setQuery('')
            setOpen(false)
          }
        }}
      >
        <Search
          size={14}
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
        />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 140)}
          placeholder={copy.shell.search}
          aria-label={copy.shell.search}
          className="h-9 w-[200px] rounded-[10px] border border-line bg-surface pl-8 pr-11 text-[14px] text-ink placeholder:text-muted transition-[width,border-color,box-shadow] focus:w-[260px] focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
        />
        <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-surface-2 px-1 py-0.5 text-[11.5px] text-muted">
          ⌘K
        </kbd>
      </form>

      {open && query.trim().length >= 2 ? (
        <div className="animate-pop absolute right-0 top-11 w-[320px] overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-pop)]">
          {results.length ? (
            results.map((result) => (
              <button
                key={result.key}
                type="button"
                onMouseDown={() => {
                  navigate(result.to)
                  setQuery('')
                  setOpen(false)
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-ink">{result.label}</span>
                  <span className="block truncate text-[12.5px] text-muted">{result.meta}</span>
                </span>
                <ChevronRight size={13} className="text-muted" />
              </button>
            ))
          ) : (
            <p className="px-3 py-4 text-center text-[13.5px] text-muted">{copy.shell.noResults}</p>
          )}
        </div>
      ) : null}
    </div>
  )
}
