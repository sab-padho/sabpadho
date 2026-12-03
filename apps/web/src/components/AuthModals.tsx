import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  MonitorSmartphone,
} from 'lucide-react'
import { Badge, Button, Dialog } from './ui'
import { useAuth } from '../lib/auth'
import { useLang } from '../lib/lang'
import { usePrepSetupComplete } from '../lib/onboarding'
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
      <SessionConflictDialog />
      <DisplacedSessionDialog />
      <SetPasswordDialog />
    </>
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
        navigate(targetRoute, { replace: true })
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
          <div className="min-w-0 text-[14px] leading-relaxed text-ink">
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

        <p className="text-[14px] leading-relaxed text-muted">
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
        <div className="text-[14px] leading-relaxed text-ink-soft">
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
  const { pathname } = useLocation()
  const { lang } = useLang()
  const { notify } = useToast()
  const {
    user,
    username,
    isPasswordModalOpen,
    passwordModalMode,
    snoozePasswordModal,
    setAccountPassword,
  } = useAuth()
  const setupDone = usePrepSetupComplete(username, user?.email)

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
  if (passwordModalMode === 'setup' && (!setupDone || pathname === '/app/onboarding')) {
    return null
  }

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
            ? 'पासवर्ड सेट करें ताकि आप Google के अलावा अपने यूज़रनेम और पासवर्ड से भी साइन इन कर सकें।'
            : 'Create a password so you can also sign in using your username and password.'
          : lang === 'hi'
            ? 'अपने खाते के लिए नया पासवर्ड चुनें।'
            : 'Choose a new password for your account.'
      }
      width="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-brand/25 bg-brand-soft/50 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">
              {lang === 'hi' ? 'आपका यूज़रनेम' : 'Username'}
            </p>
            <p className="truncate font-display text-[16.5px] font-semibold text-brand-ink">
              {user.username}
            </p>
            <p className="truncate text-[12.5px] text-muted">{user.email}</p>
          </div>
          <Badge tone="brand">
            <KeyRound size={11} />
            {lang === 'hi' ? 'खाता' : 'Account'}
          </Badge>
        </div>

        <div>
          <label htmlFor="dir-new-password" className="mb-1.5 block text-[13.5px] font-medium text-ink-soft">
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
            className="mb-1.5 block text-[13.5px] font-medium text-ink-soft"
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
            className="rounded-lg border border-negative/25 bg-negative-soft px-3 py-2 text-[13.5px] leading-relaxed text-negative"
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
