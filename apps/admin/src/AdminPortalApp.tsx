import { useEffect, useRef, useState, type ComponentType, type FormEvent } from 'react'
import {
  Activity as ActivityIcon,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileQuestion,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../../web/src/lib/supabase'
import {
  PAGE_REQUIRED_PERMISSION,
  ROLE_DEFINITIONS,
  hasAdminPermission,
  type AdminPage,
  type StaffAccount,
} from './rbac'
import { AdminProvider, useAdmin } from './store'
import { Badge, Modal, ToastProvider, relativeTime, useToast } from './ui'
import { DashboardPage } from './pages/DashboardPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { ExamsCurriculumPage } from './pages/ExamsCurriculumPage'
import { Questions } from './pages/Questions'
import { Mocks } from './pages/Mocks'
import { Learners } from './pages/Learners'
import { SubscriptionsRazorpayPage } from './pages/SubscriptionsRazorpayPage'
import { Announcements } from './pages/Announcements'
import { TeamRbacPage } from './pages/TeamRbacPage'
import { ActivityPage } from './pages/Activity'

const SESSION_STORAGE_KEY = 'sabpadho.admin.session.v2'
const THEME_STORAGE_KEY = 'sabpadho_theme'
const RAIL_COLLAPSED_KEY = 'sabpadho.admin.rail_collapsed'

type Theme = 'light' | 'dark'

type AdminSession = {
  token: string
  admin: StaffAccount
}

function canAccessPage(admin: StaffAccount, page: AdminPage): boolean {
  return hasAdminPermission(admin, PAGE_REQUIRED_PERMISSION[page])
}

type NavItem = {
  id: AdminPage
  label: string
  group: 'Workspace' | 'Content' | 'Commerce' | 'Governance'
  icon: ComponentType<{ size?: number; className?: string }>
  badgeKey?: 'exams' | 'questions' | 'mocks'
}

const NAV_ITEMS: NavItem[] = [
  { id: 'Dashboard', label: 'Dashboard', group: 'Workspace', icon: LayoutDashboard },
  { id: 'Analytics', label: 'Analytics', group: 'Workspace', icon: BarChart3 },
  {
    id: 'Exams & Curriculum',
    label: 'Exams & Curriculum',
    group: 'Content',
    icon: Layers,
    badgeKey: 'exams',
  },
  {
    id: 'Question Bank',
    label: 'Question Bank',
    group: 'Content',
    icon: FileQuestion,
    badgeKey: 'questions',
  },
  {
    id: 'Mock Tests',
    label: 'Mock Tests',
    group: 'Content',
    icon: GraduationCap,
    badgeKey: 'mocks',
  },
  { id: 'Learners', label: 'Learners', group: 'Commerce', icon: Users },
  {
    id: 'Subscriptions & Razorpay',
    label: 'Subscriptions & Razorpay',
    group: 'Commerce',
    icon: CreditCard,
  },
  {
    id: 'Announcements',
    label: 'Announcements',
    group: 'Commerce',
    icon: Megaphone,
  },
  { id: 'Team & RBAC', label: 'Team & RBAC', group: 'Governance', icon: ShieldCheck },
  { id: 'Audit Log', label: 'Audit Log', group: 'Governance', icon: ActivityIcon },
]

function AdminLogoMark({ size = 32 }: { size?: number }) {
  return (
    <span
      className="relative block shrink-0 overflow-hidden"
      style={{ width: size, height: size, borderRadius: Math.max(6, Math.round(size * 0.24)) }}
      aria-hidden="true"
    >
      <img
        src="/brand/logo-light.png"
        alt=""
        width={size}
        height={size}
        draggable={false}
        className="block h-full w-full dark:hidden"
      />
      <img
        src="/brand/logo-dark.png"
        alt=""
        width={size}
        height={size}
        draggable={false}
        className="hidden h-full w-full dark:block"
      />
    </span>
  )
}

function AdminBrandLockup({ emblemWidth = 88 }: { emblemWidth?: number }) {
  const emblemHeight = Math.round((emblemWidth * 255) / 339)
  const maskStyle = (url: string) => ({
    WebkitMaskImage: `url(${url})`,
    maskImage: `url(${url})`,
    WebkitMaskSize: 'contain',
    maskSize: 'contain',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  })

  return (
    <div className="flex select-none flex-col items-center text-center">
      <div
        className="relative"
        style={{ width: emblemWidth, height: emblemHeight }}
        aria-hidden="true"
      >
        <span
          className="absolute inset-0 bg-brand transition-colors"
          style={maskStyle('/brand/logo-mask-primary.png')}
        />
        <span
          className="absolute inset-0 bg-gold transition-colors"
          style={maskStyle('/brand/logo-mask-accent.png')}
        />
      </div>
      <span className="mt-2.5 font-display text-[22px] font-bold leading-none tracking-[-0.03em] text-ink">
        Sab<span className="text-brand">Padho</span>
      </span>
      <span className="mt-1.5 inline-flex items-center gap-2 text-[11px] font-medium tracking-[0.04em] uppercase text-muted">
        <span className="h-px w-4 bg-line-strong" aria-hidden="true" />
        Admin Console
        <span className="h-px w-4 bg-line-strong" aria-hidden="true" />
      </span>
    </div>
  )
}

function readStoredSession(): AdminSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AdminSession
    if (!parsed?.token || !parsed?.admin?.username) return null
    return parsed
  } catch {
    return null
  }
}

export function AdminPortalApp() {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window === 'undefined') return 'light'
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
  })
  const [session, setSession] = useState<AdminSession | null>(() => readStoredSession())
  const [verifying, setVerifying] = useState(() => Boolean(readStoredSession()))

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

  useEffect(() => {
    const current = readStoredSession()
    if (!current) {
      setVerifying(false)
      return
    }
    let cancelled = false
    fetch('/api/admin/auth/me', {
      headers: { Authorization: `Bearer ${current.token}` },
      cache: 'no-store',
    })
      .then(async (res) => {
        if (cancelled) return
        // Only a rejected token ends the session; a server hiccup must not sign
        // an administrator out in the middle of their work.
        if (res.status === 401) {
          window.localStorage.removeItem(SESSION_STORAGE_KEY)
          setSession(null)
          return
        }
        if (!res.ok) return
        const json = await res.json()
        if (json?.admin) {
          const updated: AdminSession = { token: current.token, admin: json.admin }
          window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated))
          setSession(updated)
        }
      })
      .catch(() => {
        // Keep cached session if offline
      })
      .finally(() => {
        if (!cancelled) setVerifying(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function handleSignedIn(next: AdminSession) {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next))
    setSession(next)
  }

  function handleAdminUpdated(updatedAdmin: StaffAccount) {
    setSession((prev) => {
      if (!prev) return null
      const next = { ...prev, admin: updatedAdmin }
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  async function handleSignOut() {
    if (session?.token) {
      await fetch('/api/admin/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
      }).catch(() => {})
    }
    window.localStorage.removeItem(SESSION_STORAGE_KEY)
    setSession(null)
  }

  if (verifying) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-ink">
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-3.5 shadow-sm">
          <RefreshCw size={17} className="animate-spin text-brand" />
          <span className="text-[14px] font-medium">Verifying administrator session…</span>
        </div>
      </div>
    )
  }

  return (
    <ToastProvider>
      {!session ? (
        <AdminSignIn
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onSignedIn={handleSignedIn}
        />
      ) : session.admin.mustChangePassword ? (
        <SetPermanentPasswordScreen
          session={session}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onCompleted={handleAdminUpdated}
          onSignOut={() => void handleSignOut()}
        />
      ) : (
        <AdminProvider token={session.token} admin={session.admin}>
          <AdminShell
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onAdminUpdated={handleAdminUpdated}
            onSignOut={() => void handleSignOut()}
          />
        </AdminProvider>
      )}
    </ToastProvider>
  )
}

function AdminSignIn({
  theme,
  onToggleTheme,
  onSignedIn,
}: {
  theme: Theme
  onToggleTheme: () => void
  onSignedIn: (session: AdminSession) => void
}) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      })
      const json = await res.json()
      if (!res.ok || !json?.token || !json?.admin) {
        setError(json?.error || 'Invalid administrator username or password.')
        return
      }
      onSignedIn({ token: json.token, admin: json.admin })
    } catch {
      setError('Could not reach authentication server. Ensure the server is running.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <header className="flex h-16 items-center justify-between border-b border-line px-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <AdminLogoMark size={30} />
          <span className="font-display text-[17.5px] font-bold tracking-[-0.02em]">
            Sab<span className="text-brand">Padho</span>
          </span>
          <Badge tone="brand">Admin</Badge>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="rounded-lg border border-line p-2 text-muted transition hover:bg-surface-2 hover:text-ink"
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 px-5 py-10 lg:grid-cols-[1fr_1.08fr]">
        {/* Left panel */}
        <section className="hidden flex-col items-center justify-center rounded-3xl border border-line bg-surface p-10 text-center lg:flex">
          <AdminBrandLockup emblemWidth={92} />
          <p className="mt-7 max-w-xs text-[14px] leading-relaxed text-muted">
            Restricted area for SabPadho staff. Access and every change made here are recorded
            in the audit log.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 rounded-xl border border-line bg-surface-2/60 px-3.5 py-2 text-[12.5px] text-ink-soft">
            <ShieldCheck size={14} className="text-positive" />
            Only @sabpadho.com accounts can sign in
          </div>
        </section>

        {/* Right Sign-In Form */}
        <section className="card mx-auto w-full max-w-md p-6 sm:p-8">
          <div className="mb-6 lg:hidden">
            <AdminBrandLockup emblemWidth={72} />
          </div>

          <div>
            <span className="eyebrow">STAFF AUTHENTICATION</span>
            <h2 className="mt-1 font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
              Sign in to Admin Console
            </h2>
            <p className="mt-1 text-[13.5px] text-muted">
              Enter your assigned @sabpadho.com staff username and password.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink">
                Staff Username
              </label>
              <input
                required
                autoFocus
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="username@sabpadho.com"
                className="field"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-ink">
                Password / One-Time Temporary Password
              </label>
              <div className="relative">
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  aria-label="Toggle password visibility"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="rounded-xl border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] text-negative">
                {error}
              </div>
            ) : null}

            <button type="submit" disabled={submitting} className="btn btn-primary w-full py-2.5">
              <Lock size={15} />
              {submitting ? 'Signing in…' : 'Sign in to Admin Portal'}
            </button>
          </form>
        </section>
      </main>
    </div>
  )
}

function SetPermanentPasswordScreen({
  session,
  theme,
  onToggleTheme,
  onCompleted,
  onSignOut,
}: {
  session: AdminSession
  theme: Theme
  onToggleTheme: () => void
  onCompleted: (admin: StaffAccount) => void
  onSignOut: () => void
}) {
  const notify = useToast()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (newPassword.length < 8) {
      setError('Permanent password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter carefully.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/admin/auth/set-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ newPassword }),
      })
      const json = await res.json()
      if (!res.ok || !json?.admin) {
        setError(json?.error || 'Could not save permanent password.')
        return
      }
      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.rpc('admin_set_permanent_password', {
            p_username: session.admin.username,
            p_current_password: null,
            p_new_password: newPassword,
          })
        } catch {
          // Non-blocking DB sync
        }
      }
      notify('Permanent password set! Welcome to SabPadho Admin.')
      onCompleted(json.admin)
    } finally {
      setSaving(false)
    }
  }

  const roleDef = ROLE_DEFINITIONS[session.admin.role] ?? ROLE_DEFINITIONS.custom

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <header className="flex h-16 items-center justify-between border-b border-line px-6">
        <div className="flex items-center gap-2.5">
          <AdminLogoMark size={30} />
          <span className="font-display text-[17.5px] font-bold">
            Sab<span className="text-brand">Padho</span>
          </span>
          <Badge tone="warning">First-Login Security Step</Badge>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onToggleTheme} className="btn btn-secondary btn-sm">
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          <button type="button" onClick={onSignOut} className="btn btn-ghost btn-sm">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-5 py-12">
        <section className="card w-full space-y-5 p-6 sm:p-8">
          <div>
            <Badge tone={roleDef.tone}>{roleDef.label}</Badge>
            <h1 className="mt-3 font-display text-[24px] font-bold tracking-[-0.02em] text-ink">
              Set Your Permanent Password
            </h1>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
              Welcome, <strong className="text-ink">{session.admin.name}</strong> (
              <code className="text-ink">{session.admin.username}</code>). Your one-time temporary password has been verified and consumed. Set a permanent password for all future logins.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                New Permanent Password (min 8 characters)
              </label>
              <div className="relative">
                <input
                  required
                  minLength={8}
                  type={showPass ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Create a strong permanent password"
                  className="field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-semibold">
                Confirm Permanent Password
              </label>
              <input
                required
                minLength={8}
                type={showPass ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter permanent password"
                className="field"
              />
            </div>

            {error ? (
              <div className="rounded-xl border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] text-negative">
                {error}
              </div>
            ) : null}

            <button type="submit" disabled={saving} className="btn btn-primary w-full py-2.5">
              <CheckCircle2 size={16} />
              {saving ? 'Activating Account…' : 'Save Permanent Password & Continue'}
            </button>
          </form>
        </section>
      </main>
    </div>
  )
}

function AdminShell({
  theme,
  onToggleTheme,
  onAdminUpdated,
  onSignOut,
}: {
  theme: Theme
  onToggleTheme: () => void
  onAdminUpdated: (admin: StaffAccount) => void
  onSignOut: () => void
}) {
  const { data, admin, token, syncing, lastSyncedAt, refreshState } = useAdmin()
  const notify = useToast()

  const allowedNavItems = NAV_ITEMS.filter((item) => canAccessPage(admin, item.id))
  const [page, setPage] = useState<AdminPage>(() => allowedNavItems[0]?.id ?? 'Dashboard')
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(RAIL_COLLAPSED_KEY) === '1'
  })
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [profileModalOpen, setProfileModalOpen] = useState(false)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false)
  const profileRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!canAccessPage(admin, page) && allowedNavItems[0]) {
      setPage(allowedNavItems[0].id)
    }
  }, [admin, allowedNavItems, page])

  // The phone navigation drawer covers the page, so stop the page behind it from scrolling.
  useEffect(() => {
    if (!mobileMenuOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [mobileMenuOpen])

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', handleOutside)
    return () => window.removeEventListener('mousedown', handleOutside)
  }, [])

  // Keep the console current without a manual "sync" button: refresh when the tab regains
  // focus and on a slow interval. All writes go through the API, so this is read-only.
  useEffect(() => {
    const interval = window.setInterval(() => {
      void refreshState()
    }, 120_000)
    const onFocus = () => {
      void refreshState()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
    }
  }, [refreshState])

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev
      window.localStorage.setItem(RAIL_COLLAPSED_KEY, next ? '1' : '0')
      return next
    })
  }

  function badgeValue(key?: NavItem['badgeKey']) {
    if (key === 'exams') return data.exams.length
    if (key === 'questions') return data.questions.length
    if (key === 'mocks') return data.mocks.length
    return null
  }

  const groups = ['Workspace', 'Content', 'Commerce', 'Governance'] as const
  const roleDef = ROLE_DEFINITIONS[admin.role] ?? ROLE_DEFINITIONS.custom

  function renderNavList(isMobile = false) {
    const isRailMini = !isMobile && collapsed
    return (
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => {
          const items = allowedNavItems.filter((i) => i.group === group)
          if (items.length === 0) return null
          return (
            <div key={group}>
              {!isRailMini ? (
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">
                  {group}
                </p>
              ) : null}
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon
                  const active = page === item.id
                  const count = badgeValue(item.badgeKey)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={isRailMini ? item.label : undefined}
                      onClick={() => {
                        setPage(item.id)
                        setMobileMenuOpen(false)
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-[14px] font-medium transition ${
                        isRailMini ? 'justify-center' : 'justify-between'
                      } ${
                        active
                          ? 'bg-brand-soft font-semibold text-brand-ink'
                          : 'text-ink-soft hover:bg-surface-2 hover:text-ink'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon
                          size={18}
                          className={active ? 'shrink-0 text-brand' : 'shrink-0 text-muted'}
                        />
                        {!isRailMini ? <span className="truncate">{item.label}</span> : null}
                      </span>
                      {!isRailMini && count !== null ? (
                        <span className="num rounded-md bg-surface-2 px-1.5 py-0.5 text-[11.5px] font-semibold text-muted">
                          {count}
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>
    )
  }

  return (
    <div className="flex min-h-screen bg-bg text-ink">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface transition-all duration-200 lg:flex ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-line px-3.5 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!collapsed ? (
            <div className="flex min-w-0 items-center gap-2">
              <AdminLogoMark size={28} />
              <span className="font-display text-[17px] font-bold tracking-[-0.02em] text-ink">
                Sab<span className="text-brand">Padho</span>
              </span>
            </div>
          ) : (
            <AdminLogoMark size={28} />
          )}

          {!collapsed ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose size={17} />
            </button>
          ) : null}
        </div>

        {renderNavList(false)}

        <div className="border-t border-line p-3">
          {collapsed ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              className="flex w-full items-center justify-center rounded-xl p-2 text-muted hover:bg-surface-2 hover:text-ink"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen size={18} />
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-[12px] font-bold text-white">
                {admin.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">{admin.name}</p>
                <p className="truncate text-[11.5px] text-muted">{roleDef.label}</p>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Slide-In Sidebar Drawer */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="flex h-full w-72 max-w-[86vw] flex-col border-r border-line bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between border-b border-line px-4">
              <div className="flex items-center gap-2">
                <AdminLogoMark size={28} />
                <span className="font-display text-[17px] font-bold">
                  Sab<span className="text-brand">Padho</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-ink"
                aria-label="Close navigation drawer"
              >
                <X size={18} />
              </button>
            </div>
            {renderNavList(true)}
            <div className="flex items-center gap-2.5 border-t border-line p-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-[12px] font-bold text-white">
                {admin.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-ink">{admin.name}</p>
                <p className="truncate text-[11.5px] text-muted">{roleDef.label}</p>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-line p-2 text-ink hover:bg-surface-2 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <div className="hidden items-center gap-2 sm:flex">
              <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-positive" />
                {syncing
                  ? 'Updating…'
                  : lastSyncedAt
                    ? `Updated ${relativeTime(lastSyncedAt)}`
                    : 'Connected'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="btn btn-secondary btn-sm"
              aria-label="Toggle light or neutral dark theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            {/* Profile Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-line bg-surface-2 px-2.5 py-1.5 text-[13.5px] font-medium text-ink transition hover:border-line-strong"
                aria-label="Administrator profile menu"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-[12px] font-bold text-white">
                  {admin.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[180px] truncate font-mono text-[12.5px] sm:inline">
                  {admin.username}
                </span>
              </button>

              {profileMenuOpen ? (
                <div className="absolute right-0 mt-2 w-68 rounded-2xl border border-line bg-surface p-2 shadow-xl">
                  <div className="border-b border-line px-3 py-2.5">
                    <p className="font-semibold text-ink">{admin.name}</p>
                    <p className="truncate font-mono text-[12px] text-ink-soft">{admin.username}</p>
                    <p className="mt-1 inline-flex rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-soft">
                      {roleDef.label}
                    </p>
                    {admin.email && admin.email !== admin.username ? (
                      <p className="mt-0.5 truncate text-[12px] text-muted">{admin.email}</p>
                    ) : null}
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setProfileModalOpen(true)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] text-ink-soft hover:bg-surface-2 hover:text-ink"
                    >
                      <User size={15} /> Account
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        setPasswordModalOpen(true)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] text-ink-soft hover:bg-surface-2 hover:text-ink"
                    >
                      <KeyRound size={15} /> Change Password
                    </button>

                    {canAccessPage(admin, 'Team & RBAC') ? (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen(false)
                          setPage('Team & RBAC')
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] text-ink-soft hover:bg-surface-2 hover:text-ink"
                      >
                        <ShieldCheck size={15} /> Team &amp; RBAC
                      </button>
                    ) : null}
                  </div>

                  <div className="border-t border-line pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false)
                        onSignOut()
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-negative hover:bg-negative-soft"
                    >
                      <LogOut size={15} /> Sign out
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-7 sm:py-8">
          {page === 'Dashboard' ? <DashboardPage onNavigate={setPage} /> : null}
          {page === 'Analytics' ? <AnalyticsPage /> : null}
          {page === 'Exams & Curriculum' ? <ExamsCurriculumPage /> : null}
          {page === 'Question Bank' ? <Questions /> : null}
          {page === 'Mock Tests' ? <Mocks /> : null}
          {page === 'Learners' ? <Learners /> : null}
          {page === 'Subscriptions & Razorpay' ? <SubscriptionsRazorpayPage /> : null}
          {page === 'Announcements' ? <Announcements /> : null}
          {page === 'Team & RBAC' ? <TeamRbacPage /> : null}
          {page === 'Audit Log' ? <ActivityPage /> : null}
        </main>
      </div>

      {profileModalOpen ? (
        <AccountProfileModal
          token={token}
          admin={admin}
          onClose={() => setProfileModalOpen(false)}
          onSaved={(updated) => {
            onAdminUpdated(updated)
            setProfileModalOpen(false)
            notify('Updated administrator account details')
          }}
        />
      ) : null}

      {passwordModalOpen ? (
        <ChangePasswordModal
          token={token}
          admin={admin}
          onClose={() => setPasswordModalOpen(false)}
          onSaved={(updated) => {
            onAdminUpdated(updated)
            setPasswordModalOpen(false)
            notify('Updated administrator password')
          }}
        />
      ) : null}
    </div>
  )
}

function AccountProfileModal({
  token,
  admin,
  onClose,
  onSaved,
}: {
  token: string
  admin: StaffAccount
  onClose: () => void
  onSaved: (admin: StaffAccount) => void
}) {
  const [name, setName] = useState(admin.name)
  const [email, setEmail] = useState(admin.email)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !email.trim()) {
      setError('Display name and email are required.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/admin/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase() }),
      })
      const json = await res.json()
      if (!res.ok || !json?.admin) {
        setError(json?.error || 'Could not update profile.')
        return
      }
      if (isSupabaseConfigured && supabase) {
        try {
          await supabase
            .from('admin_users')
            .update({ name: name.trim(), email: email.trim().toLowerCase() })
            .eq('username', admin.username)
        } catch {
          // Non-blocking DB sync
        }
      }
      onSaved(json.admin)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Administrator Account Details"
      subtitle={`Signed in as ${admin.username}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Staff Username</label>
          <input disabled value={admin.username} className="field font-mono opacity-75" />
        </div>
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Display Name *</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field"
          />
        </div>
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Contact Email *</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </div>
        {error ? <p className="text-[13px] text-negative">{error}</p> : null}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? 'Saving…' : 'Save Account Details'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ChangePasswordModal({
  token,
  admin,
  onClose,
  onSaved,
}: {
  token: string
  admin: StaffAccount
  onClose: () => void
  onSaved: (admin: StaffAccount) => void
}) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!currentPassword) {
      setError('Please enter your current password.')
      return
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/admin/auth/set-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const json = await res.json()
      if (!res.ok || !json?.admin) {
        setError(json?.error || 'Could not update password.')
        return
      }
      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.rpc('admin_set_permanent_password', {
            p_username: admin.username,
            p_current_password: currentPassword,
            p_new_password: newPassword,
          })
        } catch {
          // Non-blocking DB sync
        }
      }
      onSaved(json.admin)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Change Administrator Password"
      subtitle={`Update password for ${admin.username}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Current Password *</label>
          <div className="relative">
            <input
              required
              type={showPass ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="field pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[13px] font-semibold">
            New Password (min 8 characters) *
          </label>
          <input
            required
            minLength={8}
            type={showPass ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Enter new password"
            className="field"
          />
        </div>
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Confirm New Password *</label>
          <input
            required
            minLength={8}
            type={showPass ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="field"
          />
        </div>
        {error ? (
          <div className="rounded-xl border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] text-negative">
            {error}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            <KeyRound size={15} />
            {saving ? 'Updating…' : 'Update Password'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
