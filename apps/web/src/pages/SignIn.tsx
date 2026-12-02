import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Check, Eye, EyeOff, Lock, Sparkles, User } from 'lucide-react'
import { GoogleIcon } from '../components/AuthModals'
import { BrandLockup } from '../components/brand'
import { Button, SectionLabel } from '../components/ui'
import { isValidExam, type ExamId } from '../data/exams'
import { useCatalog } from '../lib/catalog'
import { useSeo } from '../lib/seo'
import { useAuth } from '../lib/auth'
import { useLang } from '../lib/lang'
import { useToast } from '../lib/toast'
import { useCopy } from '../lib/ui-copy'
import { cn } from '../lib/utils'

export function SignIn({ initialMode }: { initialMode?: 'signin' | 'signup' }) {
  const copy = useCopy()
  const { lang } = useLang()
  const { exams } = useCatalog()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { notify } = useToast()
  const {
    email: sessionEmail,
    signInWithUsername,
    startGoogleAuth,
    pendingGoogleIdentity,
    confirmGoogleIdentity,
    cancelGoogleIdentity,
    checkUsernameAvailable,
    oauthError,
    oauthNotFound,
    clearOAuthError,
  } = useAuth()

  const modeFromQuery = searchParams.get('mode')
  const defaultMode: 'signin' | 'signup' =
    initialMode ??
    (modeFromQuery === 'signup' || location.pathname === '/signup' ? 'signup' : 'signin')

  const [mode, setMode] = useState<'signin' | 'signup'>(defaultMode)
  useSeo({
    title:
      mode === 'signup'
        ? lang === 'hi'
          ? 'खाता बनाएँ'
          : 'Sign up'
        : copy.auth.signInTitle,
    description:
      mode === 'signup'
        ? 'Create your SabPadho account with Google and select your target exam across SSC CGL, CHSL, GD, Railways, and Banking.'
        : 'Sign in to your SabPadho study desk to continue topic sprints, timed mock tests, and spaced revision.',
    canonicalPath: mode === 'signup' ? '/signup' : '/signin',
  })

  useEffect(() => {
    if (location.pathname === '/signup') setMode('signup')
    else if (modeFromQuery === 'signup') setMode('signup')
    else if (location.pathname === '/signin' && !modeFromQuery) setMode('signin')
  }, [location.pathname, modeFromQuery])

  const preselectedExam = searchParams.get('exam')
  const [preferredExam, setPreferredExam] = useState<ExamId>(
    isValidExam(preselectedExam) ? preselectedExam : (exams[0]?.id ?? ''),
  )

  useEffect(() => {
    if (!preferredExam && exams[0]?.id) {
      setPreferredExam(exams[0].id)
    }
  }, [exams, preferredExam])

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [chosenUsername, setChosenUsername] = useState('')
  const [availability, setAvailability] = useState<{
    available: boolean
    reason: string | null
    currentUsername?: string
  } | null>(null)
  const [checkingUsername, setCheckingUsername] = useState(false)
  const [usernameEdited, setUsernameEdited] = useState(false)

  useEffect(() => {
    if (!pendingGoogleIdentity) {
      setAvailability(null)
      return
    }
    const email = pendingGoogleIdentity.email
    const initial = email.split('@')[0].toLowerCase()
    setChosenUsername(initial)
    setUsernameEdited(false)
  }, [pendingGoogleIdentity])

  useEffect(() => {
    if (!pendingGoogleIdentity || !chosenUsername.trim()) {
      setAvailability(null)
      return
    }
    let cancelled = false
    setCheckingUsername(true)
    const timer = window.setTimeout(async () => {
      const result = await checkUsernameAvailable(chosenUsername, pendingGoogleIdentity.email)
      if (!cancelled) {
        setAvailability(result ? {
          available: result.available,
          reason: result.error || result.reason,
          currentUsername: result.currentUsername,
        } : null)
        if (result?.currentUsername && !usernameEdited && chosenUsername !== result.currentUsername) {
          setChosenUsername(result.currentUsername)
        }
        setCheckingUsername(false)
      }
    }, 350)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [chosenUsername, pendingGoogleIdentity, checkUsernameAvailable, usernameEdited])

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
    clearOAuthError()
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
    clearOAuthError()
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
    clearOAuthError()
    await startGoogleAuth({
      mode: authMode,
      preferredExam,
      from,
    })
  }

  const displayError = error || oauthError

  return (
    <div className="container-page py-10 md:py-16">
      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-[0.92fr_1.08fr] md:items-stretch lg:gap-10">
        {/* LEFT PANEL ON DESKTOP: Simple, centered brand & product info */}
        <aside className="order-2 flex flex-col items-center justify-center rounded-2xl border border-line bg-surface/60 px-6 py-9 text-center md:order-1 sm:px-8">
          <BrandLockup emblemWidth={90} />

          <h2 className="mt-6 max-w-[300px] font-display text-[22px] font-semibold leading-snug text-ink sm:text-[24px]">
            {lang === 'hi'
              ? 'आपकी परीक्षा के लिए व्यवस्थित तैयारी।'
              : 'Focused preparation for your target exam.'}
          </h2>

          <p className="mt-2.5 max-w-[310px] text-[14.5px] leading-relaxed text-muted">
            {lang === 'hi'
              ? 'अंग्रेज़ी और हिंदी में अध्यायवार अभ्यास, टाइम्ड मॉक टेस्ट और गलतियों का समयबद्ध दोहराव।'
              : 'Chapter-wise practice sprints, timed mock papers, and spaced revision in English and हिंदी.'}
          </p>

          <ul className="mt-6 space-y-2 text-left text-[14px] text-ink-soft">
            {[
              lang === 'hi' ? 'विस्तृत हल के साथ टॉपिक स्प्रिंट' : 'Topic sprints with worked solutions',
              lang === 'hi' ? 'परीक्षा पैटर्न पर आधारित मॉक टेस्ट' : 'Exam-pattern timed mock tests',
              lang === 'hi' ? 'गलत प्रश्नों की स्वचालित रिवीज़न सूची' : 'Smart revision queue for missed questions',
            ].map((point) => (
              <li key={point} className="flex items-center gap-2">
                <span className="grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink">
                  <Check size={11} />
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </aside>

        {/* RIGHT PANEL ON DESKTOP: Login / Signup Form */}
        <div className="order-1 md:order-2">
          <div className="card flex h-full flex-col justify-center p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <SectionLabel>
                {mode === 'signup'
                  ? lang === 'hi'
                    ? 'नया खाता'
                    : 'Get started'
                  : copy.auth.welcome}
              </SectionLabel>
              <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5 text-[13.5px]">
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
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-brand/25 bg-brand-soft/60 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-brand-ink">
                <Sparkles size={14} className="mt-0.5 shrink-0" />
                <span>{reason}</span>
              </div>
            ) : null}

            {pendingGoogleIdentity ? (
              <section className="mt-5" aria-labelledby="google-username-heading">
                <h1 id="google-username-heading" className="text-[24px] font-semibold leading-tight">
                  {lang === 'hi' ? 'अपना यूज़रनेम चुनें' : 'Choose your username'}
                </h1>
                <p className="mt-2 text-[14px] leading-relaxed text-muted">
                  {lang === 'hi'
                    ? 'Google खाते से जारी रखने के लिए एक यूज़रनेम चुनें। आप इसे बाद में बदल सकते हैं।'
                    : 'Choose a username for your Google account. You can change it later.'}
                </p>
                <label htmlFor="google-username" className="mb-1.5 mt-5 block text-[13.5px] font-medium text-ink-soft">
                  {lang === 'hi' ? 'यूज़रनेम' : 'Username'}
                </label>
                <input
                  id="google-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={20}
                  value={chosenUsername}
                  onChange={(event) => {
                    setUsernameEdited(true)
                    setChosenUsername(event.target.value.toLowerCase())
                  }}
                  className="field w-full"
                  aria-describedby="google-username-help google-username-status"
                />
                <p id="google-username-help" className="mt-1.5 text-[12.5px] text-muted">
                  {lang === 'hi' ? '3–20 अक्षर: letters, numbers, . _ -; spaces नहीं।' : '3–20 characters: letters, numbers, . _ - only; no spaces.'}
                </p>
                <p id="google-username-status" aria-live="polite" className="mt-2 min-h-5 text-[13px]">
                  {checkingUsername ? (lang === 'hi' ? 'जाँच रहे हैं…' : 'Checking availability…') : availability?.available
                    ? (lang === 'hi' ? 'यह यूज़रनेम उपलब्ध है।' : 'Username is available.')
                    : availability?.reason ? (availability.reason === 'taken' && availability.currentUsername === chosenUsername.toLowerCase()
                      ? (lang === 'hi' ? 'आपका मौजूदा यूज़रनेम है।' : 'This is your current username.')
                      : availability.reason) : ''}
                </p>
                {oauthError ? <p role="alert" className="mb-3 text-[13px] text-negative">{oauthError}</p> : null}
                <div className="mt-4 flex gap-3">
                  <Button type="button" variant="secondary" onClick={cancelGoogleIdentity} className="flex-1">
                    {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                  </Button>
                  <Button
                    type="button"
                    disabled={busy || checkingUsername || !availability?.available}
                    onClick={async () => {
                      setBusy(true)
                      const result = await confirmGoogleIdentity(chosenUsername)
                      setBusy(false)
                      if (result.ok && result.profile) {
                        notify(copy.auth.signedIn(result.profile.firstName), 'success')
                        navigate(from, { replace: true })
                      }
                    }}
                    className="flex-1"
                  >
                    {busy ? (lang === 'hi' ? 'जारी है…' : 'Please wait…') : (lang === 'hi' ? 'जारी रखें' : 'Continue')}
                  </Button>
                </div>
              </section>
            ) : mode === 'signin' ? (
              <>
                <h1 className="mt-3 text-[26px] font-semibold leading-tight sm:text-[30px]">
                  {lang === 'hi' ? 'साइन इन करें' : 'Sign in'}
                </h1>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
                  {lang === 'hi'
                    ? 'अपने अध्ययन डेस्क पर जारी रखने के लिए साइन इन करें।'
                    : 'Sign in to continue to your study desk.'}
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
                      {lang === 'hi' ? 'Google के साथ जारी रखें' : 'Continue with Google'}
                    </span>
                  </button>
                </div>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-line" />
                  <span className="text-[12.5px] font-medium uppercase tracking-[0.08em] text-muted">
                    {lang === 'hi' ? 'या' : 'or'}
                  </span>
                  <div className="h-px flex-1 bg-line" />
                </div>

                <form onSubmit={handleUsernameSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="signin-username"
                      className="mb-1.5 block text-[13.5px] font-medium text-ink-soft"
                    >
                      {lang === 'hi' ? 'यूज़रनेम' : 'Username'}
                    </label>
                    <div className="relative">
                      <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                      <input
                        id="signin-username"
                        type="text"
                        autoComplete="username"
                        placeholder={lang === 'hi' ? 'अपना यूज़रनेम दर्ज करें' : 'Enter your username'}
                        value={username}
                        onChange={(event) => {
                          setUsername(event.target.value)
                          setError(null)
                          clearOAuthError()
                        }}
                        className="field pl-9"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="signin-password"
                      className="mb-1.5 block text-[13.5px] font-medium text-ink-soft"
                    >
                      {copy.auth.password}
                    </label>
                    <div className="relative">
                      <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                      <input
                        id="signin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder={lang === 'hi' ? 'अपना पासवर्ड दर्ज करें' : 'Enter your password'}
                        value={password}
                        onChange={(event) => {
                          setPassword(event.target.value)
                          setError(null)
                          clearOAuthError()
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

                  {displayError ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-negative/25 bg-negative-soft px-3 py-2 text-[13.5px] leading-relaxed text-negative"
                    >
                      <p>{displayError}</p>
                      {oauthNotFound ? (
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className="mt-1.5 font-semibold underline underline-offset-2"
                        >
                          {lang === 'hi' ? 'अभी Google से साइन अप करें →' : 'Sign up with Google instead →'}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <Button type="submit" className="w-full" size="lg" disabled={busy}>
                    {busy ? copy.auth.signingIn : lang === 'hi' ? 'साइन इन करें' : 'Sign in'}
                    {busy ? null : <ArrowRight size={16} />}
                  </Button>
                </form>

                <p className="mt-5 text-[14px] text-muted">
                  {lang === 'hi' ? 'खाता नहीं है?' : 'Don’t have an account?'}{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="link-underline font-medium text-ink-soft"
                  >
                    {lang === 'hi' ? 'साइन अप करें' : 'Sign up'}
                  </button>
                </p>
              </>
            ) : (
              <>
                <h1 className="mt-3 text-[26px] font-semibold leading-tight sm:text-[30px]">
                  {lang === 'hi' ? 'अपना खाता बनाएँ' : 'Create your account'}
                </h1>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">
                  {lang === 'hi'
                    ? 'अपनी लक्ष्य परीक्षा चुनें और Google के साथ जारी रखें।'
                    : 'Choose your target exam and continue with Google.'}
                </p>

                {exams.length > 0 ? (
                  <div className="mt-6">
                    <p className="mb-2 text-[13.5px] font-medium text-ink-soft">
                      {lang === 'hi' ? 'लक्ष्य परीक्षा' : 'Target exam'}
                    </p>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Target exam">
                      {exams.map((exam) => {
                        const active = exam.id === preferredExam
                        return (
                          <button
                            key={exam.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setPreferredExam(exam.id)}
                            className={cn(
                              'rounded-lg border px-3 py-1.5 text-[13.5px] font-medium transition',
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
                ) : null}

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

                {displayError ? (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg border border-negative/25 bg-negative-soft px-3 py-2 text-[13.5px] leading-relaxed text-negative"
                  >
                    {displayError}
                  </p>
                ) : null}

                <p className="mt-6 text-[14px] text-muted">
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

            <p className="mt-5 border-t border-line pt-4 text-[12.5px] leading-relaxed text-muted">
              {lang === 'hi' ? (
                <>
                  जारी रखकर आप SabPadho की{' '}
                  <Link to="/terms" className="link-underline text-ink-soft">
                    सेवा की शर्तों
                  </Link>{' '}
                  और{' '}
                  <Link to="/privacy" className="link-underline text-ink-soft">
                    गोपनीयता नीति
                  </Link>{' '}
                  से सहमत होते हैं।
                </>
              ) : (
                <>
                  By continuing, you agree to SabPadho’s{' '}
                  <Link to="/terms" className="link-underline text-ink-soft">
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" className="link-underline text-ink-soft">
                    Privacy Policy
                  </Link>
                  .
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
