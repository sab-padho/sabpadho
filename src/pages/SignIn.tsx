import { useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MonitorSmartphone,
  Sparkles,
  User,
} from 'lucide-react'
import { GoogleIcon } from '../components/AuthModals'
import { Button, SectionLabel } from '../components/ui'
import { EXAM_OPTIONS, getExamConfig, isValidExam, type ExamId } from '../data/exams'
import { usePageTitle } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import { useLang } from '../lib/lang'
import { useToast } from '../lib/toast'
import { useCopy } from '../lib/ui-copy'
import { cn } from '../lib/utils'

export function SignIn({ initialMode }: { initialMode?: 'signin' | 'signup' }) {
  const copy = useCopy()
  const { lang } = useLang()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { notify } = useToast()
  const { email: sessionEmail, signInWithUsername, startGoogleAuth } = useAuth()

  const modeFromQuery = searchParams.get('mode')
  const defaultMode: 'signin' | 'signup' =
    initialMode ??
    (modeFromQuery === 'signup' || location.pathname === '/signup' ? 'signup' : 'signin')

  const [mode, setMode] = useState<'signin' | 'signup'>(defaultMode)
  usePageTitle(
    mode === 'signup'
      ? lang === 'hi'
        ? 'Google से साइन अप करें'
        : 'Sign up with Google'
      : copy.auth.signInTitle,
  )

  useEffect(() => {
    if (location.pathname === '/signup') setMode('signup')
    else if (modeFromQuery === 'signup') setMode('signup')
    else if (location.pathname === '/signin' && !modeFromQuery) setMode('signin')
  }, [location.pathname, modeFromQuery])

  const preselectedExam = searchParams.get('exam')
  const [preferredExam, setPreferredExam] = useState<ExamId>(
    isValidExam(preselectedExam) ? preselectedExam : 'SSC CGL',
  )

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const stateFrom = (location.state as { from?: string; reason?: string } | null)?.from
  const reason = (location.state as { reason?: string } | null)?.reason
  const from =
    stateFrom && (stateFrom.startsWith('/app') || stateFrom.startsWith('/subjects'))
      ? stateFrom
      : '/app'

  if (sessionEmail) return <Navigate to={from} replace />

  function switchMode(next: 'signin' | 'signup') {
    setMode(next)
    setError(null)
    const deviceParam = searchParams.get('device')
    const suffix = deviceParam ? `?device=${encodeURIComponent(deviceParam)}` : ''
    navigate(next === 'signup' ? `/signup${suffix}` : `/signin${suffix}`, {
      replace: true,
      state: location.state,
    })
  }

  async function handleUsernameSubmit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await signInWithUsername(username, password, { from })
      if (res.conflict) {
        return
      }
      if (res.ok && res.profile) {
        notify(copy.auth.signedIn(res.profile.firstName), 'success')
        navigate(from, { replace: true })
      } else {
        setError(res.error ?? 'Incorrect username or password.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogleClick(authMode: 'signin' | 'signup') {
    setError(null)
    await startGoogleAuth({
      mode: authMode,
      preferredExam,
      from,
    })
  }

  const selectedExamInfo = getExamConfig(preferredExam)
  const hasAtSign = username.includes('@')

  return (
    <div className="container-page py-10 md:py-16">
      <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-[0.95fr_1.05fr] md:items-start lg:gap-14">
        {/* LEFT PANEL ON DESKTOP: Info Panel */}
        <aside className="order-2 md:order-1 md:sticky md:top-24">
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
            <div className="w-fit overflow-hidden rounded-xl border border-line bg-[#0b0f1a]">
              <img
                src="/brand/sabpadho-lockup.webp"
                alt="SabPadho: Sab padho, sab badho."
                width={640}
                height={685}
                className="block w-[168px]"
              />
            </div>

            <h2 className="mt-5 font-display text-[22px] font-semibold leading-snug text-ink sm:text-[24px]">
              {mode === 'signup'
                ? lang === 'hi'
                  ? 'एक Google खाता। आपकी परीक्षा पर पूरा फोकस।'
                  : 'One Google account. Focused exam prep.'
                : lang === 'hi'
                  ? 'अपने अध्ययन डेस्क पर वापस स्वागत है।'
                  : 'Welcome back to your study desk.'}
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              {mode === 'signup'
                ? lang === 'hi'
                  ? 'Google से साइन अप करें — आपके @gmail.com के पहले वाला हिस्सा आपका यूज़रनेम बन जाता है। पहली बार लॉग इन पर आप अपना पासवर्ड सेट कर सकते हैं।'
                  : 'Sign up with Google to get your automatic SabPadho username (the part before @gmail.com) and set your password for quick sign-in.'
                : lang === 'hi'
                  ? 'Google या अपने यूज़रनेम और पासवर्ड का उपयोग करके जहाँ छोड़ा था वहीं से अभ्यास शुरू करें।'
                  : 'Sign in with Google or use your SabPadho username and password to continue your sprints, mocks, and revision queue.'}
            </p>

            <ul className="mt-5 space-y-3.5 border-t border-line pt-5">
              {[
                {
                  icon: KeyRound,
                  title:
                    lang === 'hi'
                      ? 'स्वचालित यूज़रनेम और पासवर्ड डायरेक्टरी'
                      : 'Username & password directory',
                  body:
                    lang === 'hi'
                      ? '@gmail.com से पहले का नाम आपका यूज़रनेम होता है; पासवर्ड सेट करने के बाद दोनों तरीकों से लॉग इन करें।'
                      : 'Your username is the portion before @gmail.com. Set your password once after signup to log in either way.',
                },
                {
                  icon: Check,
                  title:
                    lang === 'hi'
                      ? 'आपकी चुनी हुई परीक्षा का पाठ्यक्रम'
                      : 'Tailored to your target exam',
                  body:
                    lang === 'hi'
                      ? 'SSC CGL, CHSL, GD, Railways या Banking — केवल चुनी हुई परीक्षा सामने दिखती है।'
                      : 'SSC CGL, CHSL, GD, Railways, or Banking — your workspace stays focused on one track.',
                },
                {
                  icon: MonitorSmartphone,
                  title:
                    lang === 'hi'
                      ? 'एक खाता · केवल एक सक्रिय डिवाइस'
                      : 'Single-device account security',
                  body:
                    lang === 'hi'
                      ? 'सुरक्षा के लिए एक खाता एक समय में केवल एक ही डिवाइस पर लॉग इन रह सकता है।'
                      : 'Each account can only be active on one device at a time to protect your attempts and progress.',
                },
              ].map((item) => (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-ink">
                    <item.icon size={13} />
                  </span>
                  <div>
                    <p className="text-[12.5px] font-medium text-ink">{item.title}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-5 rounded-xl border border-line bg-surface-2/60 px-3.5 py-3">
              <p className="label">
                {lang === 'hi' ? 'चयनित परीक्षा पैटर्न' : 'Target exam pattern'}
              </p>
              <p className="mt-1 text-[13px] font-semibold text-ink">{selectedExamInfo.label}</p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {selectedExamInfo.sectionsCount} sections · {selectedExamInfo.questionsCount} questions ·{' '}
                {selectedExamInfo.durationMinutes} min
              </p>
            </div>
          </div>
        </aside>

        {/* RIGHT PANEL ON DESKTOP: Login / Signup Forms */}
        <div className="order-1 md:order-2">
          <div className="card p-5 sm:p-7">
            <div className="flex items-center justify-between gap-3">
              <SectionLabel>
                {mode === 'signup'
                  ? lang === 'hi'
                    ? 'नया खाता'
                    : 'Create account'
                  : copy.auth.welcome}
              </SectionLabel>
              <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition',
                    mode === 'signin' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  {lang === 'hi' ? 'साइन इन' : 'Sign in'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={cn(
                    'rounded-md px-2.5 py-1 font-medium transition',
                    mode === 'signup' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink',
                  )}
                >
                  {lang === 'hi' ? 'साइन अप' : 'Sign up'}
                </button>
              </div>
            </div>

            {reason ? (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-brand/25 bg-brand-soft/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-brand-ink">
                <Sparkles size={14} className="mt-0.5 shrink-0" />
                <span>{reason}</span>
              </div>
            ) : null}

            {mode === 'signin' ? (
              <>
                <h1 className="mt-3 text-[25px] font-semibold leading-tight sm:text-[29px]">
                  {lang === 'hi' ? 'अपने खाते में साइन इन करें' : 'Sign in to SabPadho'}
                </h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                  {lang === 'hi'
                    ? 'Google के साथ लॉग इन करें, या अपना यूज़रनेम (@gmail.com से पहले का भाग) और पासवर्ड दर्ज करें।'
                    : 'Continue with Google, or sign in with your username (the part before @gmail.com) and password.'}
                </p>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => void handleGoogleClick('signin')}
                    disabled={busy}
                    className="btn btn-secondary btn-lg w-full font-medium"
                  >
                    <GoogleIcon size={18} />
                    <span>
                      {lang === 'hi' ? 'Google के साथ साइन इन करें' : 'Sign in with Google'}
                    </span>
                  </button>
                </div>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-line" />
                  <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                    {lang === 'hi' ? 'या यूज़रनेम से लॉग इन करें' : 'or username & password'}
                  </span>
                  <div className="h-px flex-1 bg-line" />
                </div>

                <form onSubmit={handleUsernameSubmit} className="space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="signin-username" className="text-[12px] font-medium text-ink-soft">
                        {lang === 'hi' ? 'यूज़रनेम (Username)' : 'Username'}
                      </label>
                      <span className="text-[11px] text-muted">
                        {lang === 'hi' ? '@gmail.com से पहले का नाम' : 'portion before @gmail.com'}
                      </span>
                    </div>
                    <div className="relative">
                      <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                      <input
                        id="signin-username"
                        type="text"
                        autoComplete="username"
                        placeholder="e.g. aarav.deshmukh"
                        value={username}
                        onChange={(event) => {
                          setUsername(event.target.value)
                          setError(null)
                        }}
                        className={cn('field pl-9', hasAtSign && 'border-warning')}
                        required
                      />
                    </div>
                    {hasAtSign ? (
                      <p className="mt-1 text-[11px] text-warning">
                        {lang === 'hi'
                          ? 'ईमेल नहीं — केवल @gmail.com से पहले का यूज़रनेम दर्ज करें।'
                          : 'Enter only your username (before @gmail.com), not your full email address.'}
                      </p>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="signin-password"
                      className="mb-1.5 block text-[12px] font-medium text-ink-soft"
                    >
                      {copy.auth.password}
                    </label>
                    <div className="relative">
                      <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                      <input
                        id="signin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        value={password}
                        onChange={(event) => {
                          setPassword(event.target.value)
                          setError(null)
                        }}
                        className="field pl-9 pr-10"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  {error ? (
                    <p
                      role="alert"
                      className="rounded-lg border border-negative/25 bg-negative-soft px-3 py-2 text-[12px] leading-relaxed text-negative"
                    >
                      {error}
                    </p>
                  ) : null}

                  <Button type="submit" className="w-full" size="lg" disabled={busy}>
                    {busy ? copy.auth.signingIn : lang === 'hi' ? 'साइन इन करें' : 'Sign in'}
                    {busy ? null : <ArrowRight size={16} />}
                  </Button>
                </form>

                <p className="mt-4 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-[11px] leading-relaxed text-muted">
                  {lang === 'hi' ? 'डेमो यूज़रनेम:' : 'Demo login:'}{' '}
                  <strong className="text-ink-soft">test</strong> /{' '}
                  <strong className="text-ink-soft">test@123</strong>
                </p>

                <p className="mt-5 text-[12px] text-muted">
                  {lang === 'hi' ? 'खाता नहीं है?' : 'New to SabPadho?'}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="link-underline font-medium text-ink-soft"
                  >
                    {lang === 'hi' ? 'Google से साइन अप करें' : 'Sign up with Google'}
                  </button>
                </p>
              </>
            ) : (
              <>
                <h1 className="mt-3 text-[25px] font-semibold leading-tight sm:text-[29px]">
                  {lang === 'hi'
                    ? 'Google के साथ खाता बनाएँ'
                    : 'Sign up with Google'}
                </h1>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                  {lang === 'hi'
                    ? 'साइन अप केवल Google (@gmail.com) के माध्यम से होता है। आपका यूज़रनेम स्वतः @gmail.com के पहले वाले हिस्से से बन जाएगा और साइन अप के तुरंत बाद आप अपना पासवर्ड सेट करेंगे।'
                    : 'New accounts are created exclusively with Google (@gmail.com). Your username is automatically set from the portion before @gmail.com, and you will be prompted to set your account password right after signing up.'}
                </p>

                <div className="mt-5">
                  <p className="mb-2 text-[12px] font-medium text-ink-soft">
                    {lang === 'hi' ? 'अपनी मुख्य परीक्षा चुनें' : 'Select your target exam'}
                  </p>
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Target exam">
                    {EXAM_OPTIONS.map((exam) => {
                      const active = exam.id === preferredExam
                      return (
                        <button
                          key={exam.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setPreferredExam(exam.id)}
                          className={cn(
                            'rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition',
                            active
                              ? 'border-brand bg-brand-soft text-brand-ink'
                              : 'border-line bg-surface text-muted hover:border-line-strong hover:text-ink',
                          )}
                        >
                          {exam.shortLabel}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => void handleGoogleClick('signup')}
                    className="btn btn-primary btn-lg w-full font-medium"
                  >
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-white">
                      <GoogleIcon size={15} />
                    </span>
                    <span>
                      {lang === 'hi' ? 'Google के साथ साइन अप करें' : 'Continue with Google'}
                    </span>
                  </button>
                </div>

                <div className="mt-5 space-y-2 rounded-xl border border-line bg-surface-2/60 p-3.5 text-[12px] leading-relaxed text-muted">
                  <p className="font-medium text-ink-soft">
                    {lang === 'hi' ? 'यह कैसे काम करता है:' : 'How your login works:'}
                  </p>
                  <p>
                    1.{' '}
                    {lang === 'hi' ? (
                      <>
                        यदि आपका ईमेल <strong className="text-ink-soft">rahul@gmail.com</strong> है, तो
                        आपका यूज़रनेम <strong className="text-ink-soft">rahul</strong> होगा।
                      </>
                    ) : (
                      <>
                        If your Google account is{' '}
                        <strong className="text-ink-soft">rahul@gmail.com</strong>, your username becomes{' '}
                        <strong className="text-ink-soft">rahul</strong>.
                      </>
                    )}
                  </p>
                  <p>
                    2.{' '}
                    {lang === 'hi'
                      ? 'साइन अप के बाद अपना खाता पासवर्ड सेट करें ताकि आप आगे Google या यूज़रनेम व पासवर्ड दोनों से लॉग इन कर सकें।'
                      : 'Once signed in, set your account password when prompted so you can log in next time with either Google or your username & password.'}
                  </p>
                </div>

                <p className="mt-5 text-[12px] text-muted">
                  {lang === 'hi' ? 'पहले से खाता है?' : 'Already have an account?'}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="link-underline font-medium text-ink-soft"
                  >
                    {lang === 'hi' ? 'साइन इन करें' : 'Sign in'}
                  </button>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
