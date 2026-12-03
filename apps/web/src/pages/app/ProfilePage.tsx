import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarDays, GraduationCap, KeyRound, LogOut, Mail, ShieldCheck, User } from 'lucide-react'
import { Avatar, Badge, Button, SectionLabel } from '../../components/ui'
import { learner } from '../../data/learner'
import { useCatalog } from '../../lib/catalog'
import { useAuth } from '../../lib/auth'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { useToast } from '../../lib/toast'
import { localDate, planLabel, useCopy } from '../../lib/ui-copy'

export function ProfilePage() {
  const { lang } = useLang()
  const copy = useCopy()
  const navigate = useNavigate()
  const { notify } = useToast()
  const { user, preferredExam, openPasswordModal, signOutWithAnimation } = useAuth()
  const { getExam } = useCatalog()

  usePageTitle(lang === 'hi' ? 'प्रोफ़ाइल' : 'Profile')

  const examInfo = getExam(preferredExam)
  const displayName = user?.name ?? learner.name
  const initials = user?.initials ?? learner.initials
  const joined = user?.joined ?? learner.joined
  const plan = user?.plan ?? learner.plan

  function handleLogout() {
    signOutWithAnimation(() => {
      notify(copy.auth.signedOut)
      navigate('/signin', { replace: true })
    })
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <SectionLabel>{lang === 'hi' ? 'खाता' : 'Account'}</SectionLabel>
          <h1 className="mt-1.5 text-[28px] font-semibold leading-tight sm:text-[32px]">
            {lang === 'hi' ? 'आपकी प्रोफ़ाइल' : 'Profile'}
          </h1>
        </div>
        <Button variant="secondary" size="sm" onClick={handleLogout}>
          <LogOut size={14} />
          {copy.settings.signOut}
        </Button>
      </header>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar initials={initials} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[20px] font-semibold text-ink">{displayName}</h2>
              <Badge tone="brand">{planLabel(lang, plan)}</Badge>
            </div>
            {user?.username ? (
              <p className="mt-0.5 truncate text-[14.5px] font-medium text-brand-ink">
                @{user.username}
              </p>
            ) : null}
            {user?.email ? (
              <p className="mt-0.5 truncate text-[14px] text-muted">{user.email}</p>
            ) : null}
          </div>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
              <User size={13} />
              {lang === 'hi' ? 'यूज़रनेम' : 'Username'}
            </dt>
            <dd className="mt-1 text-[15.5px] font-semibold text-ink">
              {user?.username ? `@${user.username}` : '—'}
            </dd>
          </div>

          <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
              <Mail size={13} />
              {lang === 'hi' ? 'ईमेल' : 'Email'}
            </dt>
            <dd className="mt-1 truncate text-[15.5px] font-semibold text-ink">
              {user?.email || '—'}
            </dd>
          </div>

          <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
              <GraduationCap size={13} />
              {copy.settings.target}
            </dt>
            <dd className="mt-1 flex items-center justify-between gap-2">
              <span className="text-[15.5px] font-semibold text-ink">
                {examInfo.targetDisplay || '—'}
              </span>
              <Link
                to="/app/settings"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline"
              >
                {lang === 'hi' ? 'बदलें' : 'Change'} <ArrowRight size={11} />
              </Link>
            </dd>
          </div>

          <div className="rounded-xl border border-line bg-surface-2/50 p-3.5">
            <dt className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted">
              <CalendarDays size={13} />
              {copy.settings.joined}
            </dt>
            <dd className="mt-1 text-[15.5px] font-semibold text-ink">
              {joined ? localDate(lang, joined) : '—'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-surface-2 text-ink-soft">
            <ShieldCheck size={17} />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-semibold text-ink">
                {lang === 'hi' ? 'खाता पासवर्ड' : 'Account password'}
              </h2>
              {user?.passwordSet ? (
                <Badge tone="positive">{lang === 'hi' ? 'सेट है' : 'Active'}</Badge>
              ) : (
                <Badge tone="warning">{lang === 'hi' ? 'लंबित' : 'Not set'}</Badge>
              )}
            </div>
            <p className="mt-0.5 text-[13.5px] text-muted">
              {lang === 'hi'
                ? 'Google के साथ-साथ अपने यूज़रनेम और पासवर्ड से साइन इन करने के लिए पासवर्ड प्रबंधित करें।'
                : 'Manage the password used when signing in with your username.'}
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => openPasswordModal(user?.passwordSet ? 'change' : 'setup')}
        >
          <KeyRound size={13} />
          {user?.passwordSet
            ? lang === 'hi'
              ? 'पासवर्ड बदलें'
              : 'Update password'
            : lang === 'hi'
              ? 'पासवर्ड सेट करें'
              : 'Set password'}
        </Button>
      </section>
    </div>
  )
}
