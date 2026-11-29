import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MonitorSmartphone,
  Plus,
  User,
} from 'lucide-react'
import { Badge, Button, Dialog } from './ui'
import {
  extractGmailUsername,
  isValidGmailAddress,
  useAuth,
  type GoogleKnownAccount,
} from '../lib/auth'
import { useLang } from '../lib/lang'
import { useToast } from '../lib/toast'
import { cn } from '../lib/utils'

export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v2.98h3.86c2.26-2.09 3.56-5.17 3.56-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-2.98c-1.08.72-2.45 1.16-4.07 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.31a7.18 7.18 0 0 1 0-4.62V6.6H1.29a12 12 0 0 0 0 10.8l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.6l3.99 3.09c.95-2.85 3.6-4.94 6.72-4.94Z"
      />
    </svg>
  )
}

export function AuthModals() {
  return (
    <>
      <GoogleAccountDialog />
      <SessionConflictDialog />
      <DisplacedSessionDialog />
      <SetPasswordDialog />
    </>
  )
}

function GoogleAccountDialog() {
  const navigate = useNavigate()
  const { lang } = useLang()
  const { notify } = useToast()
  const {
    googleChooser,
    closeGoogleChooser,
    fetchKnownGoogleAccounts,
    completeGoogleIdentity,
  } = useAuth()

  const [accounts, setAccounts] = useState<GoogleKnownAccount[]>([])
  const [useCustom, setUseCustom] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!googleChooser) return
    setError(null)
    setName('')
    setEmail('')
    let active = true
    void fetchKnownGoogleAccounts().then((list) => {
      if (!active) return
      setAccounts(list)
      setUseCustom(googleChooser.mode === 'signup' || list.length === 0)
    })
    return () => {
      active = false
    }
  }, [fetchKnownGoogleAccounts, googleChooser])

  if (!googleChooser) return null

  const isSignup = googleChooser.mode === 'signup'
  const derivedPreview = email.includes('@')
    ? extractGmailUsername(email)
    : email.trim().toLowerCase()

  async function selectAccount(accountName: string, accountEmail: string, overrideMode?: 'signin' | 'signup') {
    setBusy(true)
    setError(null)
    try {
      const effectiveMode = overrideMode ?? googleChooser!.mode
      const res = await completeGoogleIdentity({
        name: accountName,
        email: accountEmail,
        mode: effectiveMode,
        preferredExam: googleChooser!.preferredExam,
        from: googleChooser!.from,
      })
      if (res.conflict) {
        return
      }
      if (res.ok && res.profile) {
        if (res.isNewUser) {
          notify(
            lang === 'hi'
              ? `स्वागत है ${res.profile.firstName}! आपका यूज़रनेम "${res.profile.username}" बनाया गया है।`
              : `Welcome, ${res.profile.firstName}! Your username "${res.profile.username}" is ready.`,
            'success',
          )
          navigate('/app/onboarding', { replace: true })
        } else {
          notify(
            lang === 'hi'
              ? `${res.profile.username} के रूप में साइन इन किया गया`
              : `Signed in as ${res.profile.username}`,
            'success',
          )
          navigate(googleChooser!.from || '/app', { replace: true })
        }
      } else {
        setError(res.error ?? 'Could not complete Google authentication.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleCustomSubmit(event: React.FormEvent) {
    event.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()
    if (!isValidGmailAddress(normalizedEmail)) {
      setError(
        lang === 'hi'
          ? 'कृपया वैध @gmail.com Google खाता दर्ज करें।'
          : 'Please enter a valid @gmail.com Google address.',
      )
      return
    }
    if (isSignup && !name.trim()) {
      setError(
        lang === 'hi'
          ? 'कृपया अपना नाम दर्ज करें।'
          : 'Please enter your full name for your Google profile.',
      )
      return
    }
    await selectAccount(name, normalizedEmail)
  }

  return (
    <Dialog
      open={Boolean(googleChooser)}
      onClose={closeGoogleChooser}
      title={
        isSignup
          ? lang === 'hi'
            ? 'Google से साइन अप करें'
            : 'Sign up with Google'
          : lang === 'hi'
            ? 'Google से साइन इन करें'
            : 'Sign in with Google'
      }
      description={
        lang === 'hi'
          ? 'SabPadho पर जारी रखने के लिए अपना @gmail.com खाता चुनें।'
          : 'Choose your @gmail.com Google account to continue to SabPadho.'
      }
      width="max-w-md"
    >
      <div className="space-y-3">
        {!useCustom && accounts.length > 0 ? (
          <div className="space-y-2">
            {accounts.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={busy}
                onClick={() => void selectAccount(acc.name, acc.email)}
                className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-left transition hover:border-brand/45 hover:bg-surface-2"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-[12px] font-semibold text-brand-ink">
                  {acc.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-ink">{acc.name}</span>
                  <span className="block truncate text-[11.5px] text-muted">
                    {acc.email} · <strong className="font-medium text-ink-soft">@{acc.username}</strong>
                  </span>
                </span>
                <ArrowRight size={15} className="shrink-0 text-muted" />
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setUseCustom(true)
                setError(null)
              }}
              className="flex w-full items-center gap-2.5 rounded-xl border border-dashed border-line px-3.5 py-2.5 text-[12.5px] font-medium text-ink-soft transition hover:border-line-strong hover:bg-surface-2"
            >
              <Plus size={15} className="text-brand" />
              {lang === 'hi' ? 'किसी अन्य Google खाते का उपयोग करें' : 'Use another Google account'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleCustomSubmit} className="space-y-3.5">
            {isSignup ? (
              <div>
                <label htmlFor="google-full-name" className="mb-1 block text-[12px] font-medium text-ink-soft">
                  {lang === 'hi' ? 'आपका नाम' : 'Full name'}
                </label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    id="google-full-name"
                    type="text"
                    placeholder="Priya Kulkarni"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      setError(null)
                    }}
                    className="field pl-9"
                    autoFocus
                    required
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label htmlFor="google-email" className="mb-1 block text-[12px] font-medium text-ink-soft">
                {lang === 'hi' ? 'Gmail पता (@gmail.com)' : 'Gmail address'}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
                  <GoogleIcon size={15} />
                </span>
                <input
                  id="google-email"
                  type="email"
                  placeholder="yourname@gmail.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setError(null)
                  }}
                  className="field pl-9"
                  autoFocus={!isSignup}
                  required
                />
              </div>
              {derivedPreview ? (
                <p className="mt-1.5 text-[11.5px] text-muted">
                  {lang === 'hi' ? 'आपका SabPadho यूज़रनेम:' : 'SabPadho username:'}{' '}
                  <strong className="font-semibold text-brand-ink">{derivedPreview}</strong>
                </p>
              ) : null}
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-lg border border-negative/25 bg-negative-soft px-3 py-2 text-[12px] leading-relaxed text-negative"
              >
                <p>{error}</p>
                {!isSignup && isValidGmailAddress(email) ? (
                  <button
                    type="button"
                    onClick={() =>
                      void selectAccount(
                        name || extractGmailUsername(email),
                        email.trim().toLowerCase(),
                        'signup',
                      )
                    }
                    className="mt-1.5 font-semibold underline underline-offset-2"
                  >
                    {lang === 'hi'
                      ? 'इसके बजाय इस Google खाते से साइन अप करें →'
                      : 'Sign up with this Google account instead →'}
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 pt-1">
              {accounts.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setUseCustom(false)
                    setError(null)
                  }}
                  className="text-[12px] font-medium text-muted hover:text-ink"
                >
                  {lang === 'hi' ? '← सहेजे गए खाते देखें' : '← Saved accounts'}
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={closeGoogleChooser} disabled={busy}>
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
                <Button type="submit" size="sm" disabled={busy}>
                  <GoogleIcon size={14} />
                  {busy
                    ? lang === 'hi'
                      ? 'प्रतीक्षा करें…'
                      : 'Continuing…'
                    : lang === 'hi'
                      ? 'Google के साथ जारी रखें'
                      : 'Continue with Google'}
                </Button>
              </div>
            </div>
          </form>
        )}

        {!useCustom && error ? (
          <p
            role="alert"
            className="rounded-lg border border-negative/25 bg-negative-soft px-3 py-2 text-[12px] leading-relaxed text-negative"
          >
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  )
}

function SessionConflictDialog() {
  const navigate = useNavigate()
  const { lang } = useLang()
  const { notify } = useToast()
  const { pendingConflict, confirmForceTakeover, cancelPendingLogin } = useAuth()
  const [busy, setBusy] = useState(false)

  if (!pendingConflict) return null

  async function handleTakeover() {
    setBusy(true)
    try {
      const targetRoute = pendingConflict?.from || '/app'
      const res = await confirmForceTakeover()
      if (res.ok && res.profile) {
        notify(
          lang === 'hi'
            ? `अन्य डिवाइस से लॉग आउट किया गया। अब आप यहाँ ${res.profile.username} के रूप में सक्रिय हैं।`
            : `Logged out on the other device. Continuing here as ${res.profile.username}.`,
          'success',
        )
        navigate(res.isNewUser ? '/app/onboarding' : targetRoute, { replace: true })
      }
    } finally {
      setBusy(false)
    }
  }

  function handleExit() {
    cancelPendingLogin()
    notify(
      lang === 'hi'
        ? 'लॉगिन रद्द किया गया। आपका खाता दूसरे डिवाइस पर सक्रिय है।'
        : 'Exited sign-in. Your account remains active on the other device.',
    )
    navigate('/', { replace: true })
  }

  const startedText = pendingConflict.conflictStartedAt
    ? (() => {
        try {
          return new Date(pendingConflict.conflictStartedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        } catch {
          return null
        }
      })()
    : null

  return (
    <Dialog
      open={Boolean(pendingConflict)}
      onClose={handleExit}
      title={
        lang === 'hi'
          ? 'यह खाता दूसरे डिवाइस पर लॉग इन है'
          : 'Already logged in on another device'
      }
      description={
        lang === 'hi'
          ? 'एक समय में एक खाता केवल एक ही डिवाइस पर उपयोग किया जा सकता है।'
          : 'One account can only be active on a single device at a time.'
      }
      width="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={handleExit} disabled={busy}>
            {lang === 'hi' ? 'बाहर निकलें (Exit)' : 'Exit'}
          </Button>
          <Button onClick={() => void handleTakeover()} disabled={busy}>
            <LogOut size={15} />
            {busy
              ? lang === 'hi'
                ? 'स्विच हो रहा है…'
                : 'Switching device…'
              : lang === 'hi'
                ? 'वहाँ से लॉग आउट करें और यहाँ जारी रखें'
                : 'Logout other & continue here'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft/70 p-3.5">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" />
          <div className="min-w-0 text-[12.5px] leading-relaxed text-ink">
            <p className="font-medium">
              {lang === 'hi'
                ? `@${pendingConflict.username} पहले से सक्रिय है`
                : `@${pendingConflict.username} has an active session`}
            </p>
            <p className="mt-0.5 text-muted">
              {lang === 'hi'
                ? `सक्रिय डिवाइस: ${pendingConflict.conflictDevice}${startedText ? ` (${startedText} से)` : ''}`
                : `Active device: ${pendingConflict.conflictDevice}${startedText ? ` (since ${startedText})` : ''}`}
            </p>
          </div>
        </div>

        <p className="text-[12.5px] leading-relaxed text-muted">
          {lang === 'hi'
            ? 'यदि आप यहाँ जारी रखते हैं, तो दूसरे डिवाइस से यह खाता तुरंत लॉग आउट हो जाएगा। अन्यथा बाहर निकलने के लिए "Exit" चुनें।'
            : 'Continuing here will immediately sign out the other device. Choose “Exit” if you want to keep the other device signed in.'}
        </p>
      </div>
    </Dialog>
  )
}

function DisplacedSessionDialog() {
  const navigate = useNavigate()
  const { lang } = useLang()
  const { displacedSession, clearDisplacedSession } = useAuth()

  if (!displacedSession) return null

  return (
    <Dialog
      open={Boolean(displacedSession)}
      onClose={() => {
        clearDisplacedSession()
        navigate('/', { replace: true })
      }}
      title={
        lang === 'hi'
          ? 'दूसरे डिवाइस पर लॉग इन किया गया'
          : 'Logged in on another device'
      }
      description={
        lang === 'hi'
          ? 'एक खाता एक समय में केवल एक ही डिवाइस पर सक्रिय रह सकता है।'
          : 'Your session here ended because your account was signed in elsewhere.'
      }
      width="max-w-md"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              clearDisplacedSession()
              navigate('/', { replace: true })
            }}
          >
            {lang === 'hi' ? 'बाहर निकलें (Exit)' : 'Exit'}
          </Button>
          <Button
            onClick={() => {
              clearDisplacedSession()
              navigate('/signin', { replace: true })
            }}
          >
            {lang === 'hi' ? 'यहाँ फिर से साइन इन करें' : 'Sign in here instead'}
            <ArrowRight size={15} />
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-2/80 p-3.5">
        <MonitorSmartphone size={18} className="mt-0.5 shrink-0 text-brand" />
        <div className="text-[12.5px] leading-relaxed text-ink-soft">
          {lang === 'hi' ? (
            <p>
              खाता <strong className="text-ink">@{displacedSession.username}</strong> अब{' '}
              <strong className="text-ink">{displacedSession.activeDeviceLabel}</strong> पर लॉग इन है,
              इसलिए इस डिवाइस से लॉग आउट कर दिया गया है।
            </p>
          ) : (
            <p>
              Account <strong className="text-ink">@{displacedSession.username}</strong> is now active on{' '}
              <strong className="text-ink">{displacedSession.activeDeviceLabel}</strong>, so this device
              has been signed out.
            </p>
          )}
        </div>
      </div>
    </Dialog>
  )
}

function SetPasswordDialog() {
  const { lang } = useLang()
  const { notify } = useToast()
  const {
    user,
    isPasswordModalOpen,
    passwordModalMode,
    snoozePasswordModal,
    setAccountPassword,
  } = useAuth()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isPasswordModalOpen) {
      setPassword('')
      setConfirmPassword('')
      setShowPassword(false)
      setError(null)
    }
  }, [isPasswordModalOpen])

  if (!user || !isPasswordModalOpen) return null

  const isSetup = passwordModalMode === 'setup'

  async function handleSave(event: React.FormEvent) {
    event.preventDefault()
    if (password.length < 6) {
      setError(
        lang === 'hi'
          ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
          : 'Password must be at least 6 characters.',
      )
      return
    }
    if (password !== confirmPassword) {
      setError(
        lang === 'hi'
          ? 'दोनों पासवर्ड मेल नहीं खाते।'
          : 'Passwords do not match.',
      )
      return
    }

    setSaving(true)
    setError(null)
    try {
      const res = await setAccountPassword(password)
      if (res.ok) {
        notify(
          lang === 'hi'
            ? `पासवर्ड सहेजा गया! अब आप यूज़रनेम "${user!.username}" और पासवर्ड से भी लॉग इन कर सकते हैं।`
            : `Password saved! You can now sign in with username "${user!.username}" and your password.`,
          'success',
        )
      } else {
        setError(res.error ?? 'Could not save password.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={isPasswordModalOpen}
      onClose={snoozePasswordModal}
      title={
        isSetup
          ? lang === 'hi'
            ? 'अपना खाता पासवर्ड सेट करें'
            : 'Set your account password'
          : lang === 'hi'
            ? 'खाता पासवर्ड बदलें'
            : 'Update account password'
      }
      description={
        isSetup
          ? lang === 'hi'
            ? 'पासवर्ड सेट करने के बाद आप Google या अपने यूज़रनेम और पासवर्ड दोनों से लॉग इन कर सकेंगे। यदि अभी छोड़ते हैं, तो अगली बार फिर पूछा जाएगा।'
            : 'Set a password for SabPadho’s password directory so you can log in with either Google or your username and password. If skipped now, you will be prompted again next time.'
          : lang === 'hi'
            ? 'अपने यूज़रनेम लॉगिन के लिए नया पासवर्ड चुनें।'
            : 'Choose a new password for signing in with your SabPadho username.'
      }
      width="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-brand/25 bg-brand-soft/50 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              {lang === 'hi' ? 'आपका यूज़रनेम' : 'Your username'}
            </p>
            <p className="truncate font-display text-[15px] font-semibold text-brand-ink">
              {user.username}
            </p>
            <p className="truncate text-[11px] text-muted">{user.email}</p>
          </div>
          <Badge tone="brand">
            <KeyRound size={11} />
            {isSetup
              ? lang === 'hi'
                ? 'पहली बार सेटअप'
                : 'First-time setup'
              : lang === 'hi'
                ? 'सक्रिय'
                : 'Directory'}
          </Badge>
        </div>

        <div>
          <label htmlFor="dir-new-password" className="mb-1.5 block text-[12px] font-medium text-ink-soft">
            {lang === 'hi' ? 'नया पासवर्ड' : 'Account password'}
          </label>
          <div className="relative">
            <input
              id="dir-new-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder={lang === 'hi' ? 'कम से कम 6 अक्षर' : 'At least 6 characters'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setError(null)
              }}
              className="field pr-10"
              autoFocus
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

        <div>
          <label
            htmlFor="dir-confirm-password"
            className="mb-1.5 block text-[12px] font-medium text-ink-soft"
          >
            {lang === 'hi' ? 'पासवर्ड की पुष्टि करें' : 'Confirm password'}
          </label>
          <input
            id="dir-confirm-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder={lang === 'hi' ? 'पासवर्ड दोबारा लिखें' : 'Re-enter password'}
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value)
              setError(null)
            }}
            className={cn(
              'field',
              confirmPassword.length > 0 && confirmPassword === password && 'border-positive',
            )}
            required
          />
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-negative/25 bg-negative-soft px-3 py-2 text-[12px] leading-relaxed text-negative"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <Button variant="secondary" type="button" onClick={snoozePasswordModal} disabled={saving}>
            {isSetup
              ? lang === 'hi'
                ? 'बाद में सेट करें'
                : 'Remind me later'
              : lang === 'hi'
                ? 'रद्द करें'
                : 'Cancel'}
          </Button>
          <Button type="submit" disabled={saving}>
            <Check size={15} />
            {saving
              ? lang === 'hi'
                ? 'सहेजा जा रहा है…'
                : 'Saving…'
              : lang === 'hi'
                ? 'पासवर्ड सहेजें'
                : 'Save password'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
