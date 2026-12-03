import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { getExamConfig, isValidExam, readRuntimeExams, type ExamId } from '../data/exams'
import { isSupabaseConfigured, supabase } from './supabase'
import {
  isPrepSetupComplete,
  markPrepSetupComplete,
  syncPrepSetupFromProfile,
} from './onboarding'

function defaultExamId(): ExamId {
  return readRuntimeExams()[0]?.id ?? ''
}

const AUTH_KEY = 'sabpadho-auth-v2'
const DEVICE_ID_KEY = 'sabpadho-device-id'
const TAB_DEVICE_OVERRIDE_KEY = 'sabpadho-tab-device-override'
const LOCAL_DIRECTORY_KEY = 'sabpadho-password-directory-v1'
const LOCAL_SESSIONS_KEY = 'sabpadho-active-sessions-v1'
const OAUTH_INTENT_KEY = 'sabpadho-oauth-intent-v1'
const SYNC_CHANNEL_NAME = 'sabpadho-session-sync-v1'
const GOOGLE_GSI_SCRIPT_ID = 'sabpadho-google-gsi-client'

const googleClientId =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || ''

type GoogleTokenResponse = {
  access_token?: string
  error?: string
  error_description?: string
}

type GoogleAccountsOAuth2 = {
  initTokenClient: (config: {
    client_id: string
    scope: string
    prompt?: string
    callback: (response: GoogleTokenResponse) => void
    error_callback?: (error: { type?: string; message?: string }) => void
  }) => {
    requestAccessToken: (overrideConfig?: { prompt?: string }) => void
  }
}

export type LearnerProfile = {
  id: string
  username: string
  name: string
  firstName: string
  initials: string
  email: string
  preferredExam: ExamId
  plan: string
  joined: string
  passwordSet: boolean
  onboardingCompleted?: boolean
  sessionToken: string
}

type LocalDirectoryEntry = {
  id: string
  username: string
  name: string
  email: string
  passwordHash: string | null
  passwordSet: boolean
  preferredExam: ExamId
  plan: string
  joined: string
  updatedAt: string
}

type LocalActiveSession = {
  username: string
  deviceId: string
  deviceLabel: string
  sessionToken: string
  startedAt: string
}

export type PendingSessionConflict =
  | {
      kind: 'username'
      username: string
      password: string
      conflictDevice: string
      conflictStartedAt?: string
      from?: string
    }
  | {
      kind: 'google'
      username: string
      name: string
      email: string
      mode: 'signin' | 'signup'
      preferredExam: ExamId
      conflictDevice: string
      conflictStartedAt?: string
      from?: string
      /** Handle the learner chose in the username step, replayed after "logout other device". */
      requestedUsername?: string
    }

/** Google identity collected by the OAuth flow, waiting for the learner's username choice. */
export type PendingGoogleIdentity = {
  name: string
  email: string
  mode: 'signin' | 'signup'
  preferredExam: ExamId
  from?: string
}

export type UsernameAvailability = {
  available: boolean
  username: string
  reason: 'invalid' | 'reserved' | 'taken' | null
  error?: string
  /** Current handle of the account behind `email`, when there is one. */
  currentUsername?: string
}

export type DisplacedSessionNotice = {
  username: string
  activeDeviceLabel: string
}

export type AuthTransitionState = {
  kind: 'login' | 'logout'
  name?: string
}

export type AuthResult = {
  ok: boolean
  error?: string
  conflict?: boolean
  notFound?: boolean
  isNewUser?: boolean
  /** The chosen username was invalid or taken: keep the username step open. */
  usernameRejected?: boolean
  profile?: LearnerProfile
}

type AuthValue = {
  user: LearnerProfile | null
  email: string | null
  username: string | null
  preferredExam: ExamId
  deviceId: string
  deviceLabel: string
  // Auth actions
  signInWithUsername: (
    username: string,
    password: string,
    options?: { forceTakeover?: boolean; from?: string },
  ) => Promise<AuthResult>
  startGoogleAuth: (input: {
    mode: 'signin' | 'signup'
    preferredExam?: ExamId
    from?: string
  }) => Promise<void>
  completeGoogleIdentity: (input: {
    name: string
    email: string
    mode: 'signin' | 'signup'
    preferredExam?: ExamId
    from?: string
    forceTakeover?: boolean
    username?: string
  }) => Promise<AuthResult>
  // Username step between Google and the account
  pendingGoogleIdentity: PendingGoogleIdentity | null
  confirmGoogleIdentity: (username?: string) => Promise<AuthResult>
  cancelGoogleIdentity: () => void
  checkUsernameAvailable: (username: string, email?: string) => Promise<UsernameAvailability | null>
  updateUsername: (newUsername: string) => Promise<{ ok: boolean; error?: string; username?: string }>
  oauthError: string | null
  oauthNotFound: boolean
  clearOAuthError: () => void
  // Single-device conflict & displacement controls
  pendingConflict: PendingSessionConflict | null
  confirmForceTakeover: () => Promise<AuthResult>
  cancelPendingLogin: () => void
  displacedSession: DisplacedSessionNotice | null
  clearDisplacedSession: () => void
  // Password directory controls
  isPasswordModalOpen: boolean
  passwordModalMode: 'setup' | 'change'
  openPasswordModal: (mode?: 'setup' | 'change') => void
  snoozePasswordModal: () => void
  setAccountPassword: (newPassword: string) => Promise<{ ok: boolean; error?: string }>
  // Exam, Onboarding & Sign out
  setPreferredExam: (exam: ExamId) => Promise<void>
  completeOnboarding: (payload: {
    exam: string
    stage: string
    dailyTime: string
    studyLang: string
  }) => Promise<void>
  signOut: () => void
  signOutWithAnimation: (onComplete?: () => void) => void
  authTransition: AuthTransitionState | null
}

const AuthContext = createContext<AuthValue | null>(null)

export function isValidGmailAddress(email: string): boolean {
  const clean = email.trim().toLowerCase()
  return /^[a-z0-9._+-]+@gmail\.com$/.test(clean)
}

export function extractGmailUsername(email: string): string {
  const clean = email.trim().toLowerCase()
  const atIndex = clean.indexOf('@')
  return atIndex > 0 ? clean.slice(0, atIndex) : clean
}

/**
 * Learner usernames — the same rule the API enforces: 3–20 characters, letters,
 * numbers and the symbols `.`, `_`, `-`; no spaces. Stored lower-cased.
 */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,20}$/
export const USERNAME_RULE_HINT = '3–20 characters — letters, numbers and . _ - only, no spaces.'

export function normalizeUsername(raw: string): string {
  return String(raw ?? '').trim().toLowerCase()
}

/** Returns the problem with `raw` as a username, or null when it is acceptable. */
export function validateUsername(raw: string): string | null {
  const value = normalizeUsername(raw)
  if (!value) return 'Enter a username.'
  if (/\s/.test(value)) return 'Usernames cannot contain spaces.'
  if (!/^[a-z0-9._-]+$/.test(value)) return 'Use letters, numbers and . _ - only.'
  if (value.length < 3) return 'At least 3 characters.'
  if (value.length > 20) return 'At most 20 characters.'
  return null
}

function randomHex(bytes = 16): string {
  try {
    const arr = new Uint8Array(bytes)
    crypto.getRandomValues(arr)
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
  } catch {
    return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`
  }
}

async function sha256Hex(value: string): Promise<string> {
  try {
    const data = new TextEncoder().encode(`sabpadho:${value}`)
    const digest = await crypto.subtle.digest('SHA-256', data)
    return `sha256:${Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')}`
  } catch {
    return `plain:${value}`
  }
}

function getTabDeviceOverride(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const params = new URLSearchParams(window.location.search)
    const fromQuery = params.get('device')
    if (fromQuery && fromQuery.trim()) {
      const clean = fromQuery.trim()
      sessionStorage.setItem(TAB_DEVICE_OVERRIDE_KEY, clean)
      return clean
    }
    return sessionStorage.getItem(TAB_DEVICE_OVERRIDE_KEY)
  } catch {
    return null
  }
}

function getAuthStorageKey(): { storage: Storage; key: string } {
  const override = getTabDeviceOverride()
  if (override && typeof sessionStorage !== 'undefined') {
    return { storage: sessionStorage, key: `${AUTH_KEY}:${override}` }
  }
  return { storage: localStorage, key: AUTH_KEY }
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server-device'
  const override = getTabDeviceOverride()
  if (override) {
    return `dev-override-${override}`
  }
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY)
    if (existing) return existing
    const next = `dev-${randomHex(12)}`
    localStorage.setItem(DEVICE_ID_KEY, next)
    return next
  } catch {
    return `dev-${randomHex(8)}`
  }
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser'
  const ua = navigator.userAgent || ''
  let browser = 'Browser'
  if (/Edg\//i.test(ua)) browser = 'Edge'
  else if (/OPR\//i.test(ua)) browser = 'Opera'
  else if (/Chrome\//i.test(ua)) browser = 'Chrome'
  else if (/Firefox\//i.test(ua)) browser = 'Firefox'
  else if (/Safari\//i.test(ua)) browser = 'Safari'

  let os = 'Desktop'
  if (/iPhone/i.test(ua)) os = 'iPhone'
  else if (/iPad/i.test(ua)) os = 'iPad'
  else if (/Android/i.test(ua)) os = 'Android'
  else if (/Windows/i.test(ua)) os = 'Windows'
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS'
  else if (/Linux/i.test(ua)) os = 'Linux'

  const override = getTabDeviceOverride()
  return override ? `${browser} on ${os} (${override})` : `${browser} on ${os}`
}

function deriveNameParts(fullName: string, fallbackUsername?: string) {
  const fallback = fallbackUsername
    ? fallbackUsername
        .split(/[._-]+/)
        .filter(Boolean)
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ')
    : 'Learner'
  const clean = fullName.trim() || fallback || 'Learner'
  const parts = clean.split(/\s+/).filter(Boolean)
  const firstName = parts[0] ?? 'Learner'
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : firstName.slice(0, 2).toUpperCase()
  return { name: clean, firstName, initials }
}

function buildProfile(data: {
  id?: string
  username?: string
  name: string
  email: string
  preferredExam?: string | null
  plan?: string
  joined?: string
  passwordSet?: boolean
  onboardingCompleted?: boolean
  sessionToken?: string
}): LearnerProfile {
  const email = data.email.trim().toLowerCase()
  const username = (data.username?.trim() || extractGmailUsername(email)).toLowerCase()
  const { name, firstName, initials } = deriveNameParts(data.name, username)
  return {
    id: data.id || `L-${Date.now().toString().slice(-4)}`,
    username,
    name,
    firstName,
    initials,
    email,
    preferredExam: isValidExam(data.preferredExam) ? data.preferredExam : defaultExamId(),
    plan: data.plan || 'Free plan',
    joined:
      data.joined ||
      new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
    passwordSet: data.passwordSet ?? true,
    onboardingCompleted: data.onboardingCompleted,
    sessionToken: data.sessionToken || `tok-${randomHex(16)}`,
  }
}

function readLocalDirectory(): Record<string, LocalDirectoryEntry> {
  try {
    const raw = localStorage.getItem(LOCAL_DIRECTORY_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, LocalDirectoryEntry>) : {}
    if (
      parsed.test &&
      (parsed.test.id === 'L-1040' || parsed.test.email?.toLowerCase() === 'test@gmail.com')
    ) {
      delete parsed.test
      localStorage.setItem(LOCAL_DIRECTORY_KEY, JSON.stringify(parsed))
    }
    return parsed
  } catch {
    return {}
  }
}

function writeLocalDirectory(dir: Record<string, LocalDirectoryEntry>) {
  try {
    localStorage.setItem(LOCAL_DIRECTORY_KEY, JSON.stringify(dir))
  } catch {
    /* ignore */
  }
}

function readLocalSessions(): Record<string, LocalActiveSession> {
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY)
    return raw ? (JSON.parse(raw) as Record<string, LocalActiveSession>) : {}
  } catch {
    return {}
  }
}

function writeLocalSessions(sessions: Record<string, LocalActiveSession>) {
  try {
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(sessions))
  } catch {
    /* ignore */
  }
}

async function verifyLocalPassword(plain: string, storedHash: string | null): Promise<boolean> {
  if (!storedHash) return false
  if (storedHash.startsWith('plain:')) {
    return storedHash.slice('plain:'.length) === plain
  }
  const hashed = await sha256Hex(plain)
  return hashed === storedHash
}

function readStoredSession(): LearnerProfile | null {
  try {
    const { storage, key } = getAuthStorageKey()
    const raw = storage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LearnerProfile>
    if (
      parsed &&
      (parsed.id === 'L-1040' || parsed.email?.toLowerCase() === 'test@gmail.com')
    ) {
      storage.removeItem(key)
      return null
    }
    if (
      parsed &&
      typeof parsed.email === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.sessionToken === 'string' &&
      parsed.sessionToken.length > 0
    ) {
      return buildProfile({
        id: parsed.id,
        username: parsed.username,
        name: parsed.name,
        email: parsed.email,
        preferredExam: parsed.preferredExam,
        plan: parsed.plan,
        joined: parsed.joined,
        passwordSet: parsed.passwordSet,
        onboardingCompleted:
          typeof parsed.onboardingCompleted === 'boolean'
            ? parsed.onboardingCompleted
            : isPrepSetupComplete(parsed.username, parsed.email),
        sessionToken: parsed.sessionToken,
      })
    }
    return null
  } catch {
    return null
  }
}

function persistSession(profile: LearnerProfile | null) {
  try {
    const { storage, key } = getAuthStorageKey()
    if (profile) {
      storage.setItem(key, JSON.stringify(profile))
      // Keep base AUTH_KEY updated for same-device learner activity persistence when not overridden
      if (key === AUTH_KEY) {
        localStorage.setItem(AUTH_KEY, JSON.stringify(profile))
      }
    } else {
      storage.removeItem(key)
      if (key === AUTH_KEY) {
        localStorage.removeItem('sabpadho-auth')
      }
    }
  } catch {
    /* ignore */
  }
}

async function postServerAuth<T>(endpoint: string, payload: Record<string, unknown>): Promise<T | null> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

/** Renames the signed-in account server-side (platform state + the Supabase tables). */
async function requestUsernameChange(
  currentUsername: string,
  sessionToken: string,
  newUsername: string,
): Promise<{ ok: boolean; error?: string; username?: string }> {
  const res = await postServerAuth<{ ok?: boolean; error?: string; username?: string }>(
    '/api/auth/update-username',
    { username: currentUsername, sessionToken, newUsername },
  )
  if (!res) {
    return { ok: false, error: 'Could not reach the server to update your username. Please try again.' }
  }
  if (!res.ok) return { ok: false, error: res.error || 'Could not update your username.' }
  return { ok: true, username: res.username || newUsername }
}

function broadcastSessionEvent(message: {
  type: 'session_claimed' | 'session_signed_out'
  username: string
  sessionToken?: string
  deviceLabel?: string
}) {
  if (typeof BroadcastChannel === 'undefined') return
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME)
    channel.postMessage(message)
    channel.close()
  } catch {
    /* ignore */
  }
}

function getGoogleOAuth2(): GoogleAccountsOAuth2 | undefined {
  if (typeof window === 'undefined') return undefined
  return (
    window as Window & {
      google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } }
    }
  ).google?.accounts?.oauth2
}

function redirectToGoogleAccountPicker(clientId: string) {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${window.location.origin}/signin`,
    response_type: 'token',
    scope: 'openid email profile',
    prompt: 'select_account',
    include_granted_scopes: 'true',
    state: 'sabpadho_google_oauth',
  })
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
}

async function fetchGoogleUserInfo(
  accessToken: string,
): Promise<{ email: string; name: string } | null> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    if (!res.ok) return null
    const info = (await res.json()) as {
      email?: string
      name?: string
      given_name?: string
      family_name?: string
    }
    if (!info.email) return null
    const fullName =
      info.name ||
      [info.given_name, info.family_name].filter(Boolean).join(' ') ||
      extractGmailUsername(info.email)
    return { email: info.email, name: fullName }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [deviceId] = useState<string>(getOrCreateDeviceId)
  const [deviceLabel] = useState<string>(detectDeviceLabel)
  const [user, setUser] = useState<LearnerProfile | null>(readStoredSession)
  const [pendingConflict, setPendingConflict] = useState<PendingSessionConflict | null>(null)
  const [displacedSession, setDisplacedSession] = useState<DisplacedSessionNotice | null>(null)
  const [oauthError, setOAuthError] = useState<string | null>(null)
  const [oauthNotFound, setOAuthNotFound] = useState(false)
  const [pendingGoogleIdentity, setPendingGoogleIdentity] = useState<PendingGoogleIdentity | null>(
    null,
  )
  const [authTransition, setAuthTransition] = useState<AuthTransitionState | null>(null)
  const transitionTimerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    return () => {
      window.clearTimeout(transitionTimerRef.current)
    }
  }, [])

  // Preload Google Identity Services script so the native Google Account Picker opens synchronously on click
  useEffect(() => {
    if (!googleClientId || typeof document === 'undefined') return
    if (document.getElementById(GOOGLE_GSI_SCRIPT_ID)) return
    const script = document.createElement('script')
    script.id = GOOGLE_GSI_SCRIPT_ID
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    document.head.appendChild(script)
  }, [])

  // Password modal state:
  // If user.passwordSet === false, prompt opens automatically on mount / login / reload!
  const [passwordSnoozed, setPasswordSnoozed] = useState(false)
  const [manualPasswordModal, setManualPasswordModal] = useState(false)
  const [passwordModalMode, setPasswordModalMode] = useState<'setup' | 'change'>('setup')

  const userRef = useRef<LearnerProfile | null>(user)
  userRef.current = user

  const applyAuthenticatedProfile = useCallback(
    (profile: LearnerProfile, displacedOthers: boolean) => {
      window.clearTimeout(transitionTimerRef.current)
      setAuthTransition({ kind: 'login', name: profile.firstName })
      transitionTimerRef.current = window.setTimeout(() => {
        setAuthTransition(null)
      }, 950)
      if (profile.onboardingCompleted) {
        syncPrepSetupFromProfile(profile.username, profile.email, profile.preferredExam)
      }
      persistSession(profile)
      setUser(profile)
      setDisplacedSession(null)
      setPendingConflict(null)
      if (!profile.passwordSet) {
        setPasswordModalMode('setup')
        setPasswordSnoozed(false)
      } else {
        setManualPasswordModal(false)
      }
      if (displacedOthers) {
        broadcastSessionEvent({
          type: 'session_claimed',
          username: profile.username,
          sessionToken: profile.sessionToken,
          deviceLabel,
        })
      }
    },
    [deviceLabel],
  )

  const handleDisplacedLocally = useCallback((username: string, activeDeviceLabel: string) => {
    persistSession(null)
    setUser(null)
    setManualPasswordModal(false)
    setDisplacedSession({
      username,
      activeDeviceLabel: activeDeviceLabel || 'Another device',
    })
  }, [])

  // Sign in with Username (portion before @gmail.com) + Password from Password Directory
  const signInWithUsername = useCallback(
    async (
      rawUsername: string,
      password: string,
      options?: { forceTakeover?: boolean; from?: string },
    ): Promise<AuthResult> => {
      const trimmed = rawUsername.trim().toLowerCase()
      const forceTakeover = Boolean(options?.forceTakeover)

      if (!trimmed) {
        return { ok: false, error: 'Please enter your username.' }
      }
      if (trimmed.includes('@')) {
        return {
          ok: false,
          error:
            'Enter your username only (the part before @gmail.com), not your email address.',
        }
      }
      if (!password) {
        return { ok: false, error: 'Please enter your account password.' }
      }

      // 1. Supabase Password Directory RPC
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.rpc('learner_signin_username', {
            p_username: trimmed,
            p_password: password,
            p_device_id: deviceId,
            p_device_label: deviceLabel,
            p_force_takeover: forceTakeover,
          })
          if (!error && data) {
            const row = (Array.isArray(data) ? data[0] : data) as {
              outcome?: string
              id?: string
              username?: string
              name?: string
              email?: string
              preferred_exam?: string
              plan?: string
              password_set?: boolean
              session_token?: string
              conflict_device?: string
              conflict_started_at?: string
            } | null

            if (row?.outcome === 'password_not_set') {
              return {
                ok: false,
                error: `You have not set an account password for "${trimmed}" yet. Sign in with Google to set your password.`,
              }
            }
            if (row?.outcome === 'invalid_credentials' || row?.outcome === 'invalid_username') {
              return { ok: false, error: 'Incorrect username or password.' }
            }
            if (row?.outcome === 'suspended') {
              return { ok: false, error: 'This account has been suspended.' }
            }
            if (row?.outcome === 'session_conflict') {
              setPendingConflict({
                kind: 'username',
                username: trimmed,
                password,
                conflictDevice: row.conflict_device || 'Another device',
                conflictStartedAt: row.conflict_started_at,
                from: options?.from,
              })
              return { ok: false, conflict: true }
            }
            if (row?.outcome === 'ok' && row.email && row.session_token) {
              const profile = buildProfile({
                id: row.id,
                username: row.username || trimmed,
                name: row.name || trimmed,
                email: row.email,
                preferredExam: row.preferred_exam,
                plan: row.plan,
                passwordSet: row.password_set ?? true,
                onboardingCompleted: true,
                sessionToken: row.session_token,
              })
              applyAuthenticatedProfile(profile, true)
              return { ok: true, profile }
            }
          }
        } catch {
          /* Fall through to server / local password directory */
        }
      }

      // 2. Server Password Directory API (/api/auth/signin-username)
      const serverRes = await postServerAuth<{
        outcome?: string
        id?: string
        username?: string
        name?: string
        email?: string
        preferredExam?: string
        plan?: string
        joined?: string
        passwordSet?: boolean
        onboardingCompleted?: boolean
        sessionToken?: string
        conflictDevice?: string
        conflictStartedAt?: string
      }>('/api/auth/signin-username', {
        username: trimmed,
        password,
        deviceId,
        deviceLabel,
        forceTakeover,
      })

      if (serverRes?.outcome) {
        if (serverRes.outcome === 'password_not_set') {
          return {
            ok: false,
            error: `No password set for "${trimmed}" yet. Please sign in with Google to set your account password.`,
          }
        }
        if (serverRes.outcome === 'invalid_credentials' || serverRes.outcome === 'invalid_username') {
          return { ok: false, error: 'Incorrect username or password.' }
        }
        if (serverRes.outcome === 'session_conflict') {
          setPendingConflict({
            kind: 'username',
            username: trimmed,
            password,
            conflictDevice: serverRes.conflictDevice || 'Another device',
            conflictStartedAt: serverRes.conflictStartedAt,
            from: options?.from,
          })
          return { ok: false, conflict: true }
        }
        if (serverRes.outcome === 'ok' && serverRes.email && serverRes.sessionToken) {
          const profile = buildProfile({
            id: serverRes.id,
            username: serverRes.username || trimmed,
            name: serverRes.name || trimmed,
            email: serverRes.email,
            preferredExam: serverRes.preferredExam,
            plan: serverRes.plan,
            joined: serverRes.joined,
            passwordSet: serverRes.passwordSet ?? true,
            onboardingCompleted: serverRes.onboardingCompleted ?? true,
            sessionToken: serverRes.sessionToken,
          })
          applyAuthenticatedProfile(profile, true)
          return { ok: true, profile }
        }
      }

      // 3. Static local Password Directory fallback
      const directory = readLocalDirectory()
      const entry = directory[trimmed]
      if (!entry) {
        return { ok: false, error: 'Incorrect username or password.' }
      }
      if (!entry.passwordSet || !entry.passwordHash) {
        return {
          ok: false,
          error: `No password set for "${trimmed}" yet. Please sign in with Google to set your account password.`,
        }
      }
      const matches = await verifyLocalPassword(password, entry.passwordHash)
      if (!matches) {
        return { ok: false, error: 'Incorrect username or password.' }
      }

      const sessions = readLocalSessions()
      const existing = sessions[trimmed]
      if (existing && existing.deviceId !== deviceId && !forceTakeover) {
        setPendingConflict({
          kind: 'username',
          username: trimmed,
          password,
          conflictDevice: existing.deviceLabel,
          conflictStartedAt: existing.startedAt,
          from: options?.from,
        })
        return { ok: false, conflict: true }
      }

      const sessionToken = `tok-${randomHex(18)}`
      sessions[trimmed] = {
        username: trimmed,
        deviceId,
        deviceLabel,
        sessionToken,
        startedAt: new Date().toISOString(),
      }
      writeLocalSessions(sessions)

      const profile = buildProfile({
        id: entry.id,
        username: entry.username,
        name: entry.name,
        email: entry.email,
        preferredExam: entry.preferredExam,
        plan: entry.plan,
        joined: entry.joined,
        passwordSet: true,
        onboardingCompleted: true,
        sessionToken,
      })
      applyAuthenticatedProfile(profile, true)
      return { ok: true, profile }
    },
    [applyAuthenticatedProfile, deviceId, deviceLabel],
  )

  // Complete Google Sign-Up / Sign-In after receiving verified Google account identity
  const completeGoogleIdentity = useCallback(
    async ({
      name,
      email,
      mode,
      preferredExam = defaultExamId(),
      from,
      forceTakeover = false,
      username,
    }: {
      name: string
      email: string
      mode: 'signin' | 'signup'
      preferredExam?: ExamId
      from?: string
      forceTakeover?: boolean
      username?: string
    }): Promise<AuthResult> => {
      const normalizedEmail = email.trim().toLowerCase()
      if (!isValidGmailAddress(normalizedEmail)) {
        return {
          ok: false,
          error: 'Please continue with a valid @gmail.com Google account.',
        }
      }

      const derivedUsername = extractGmailUsername(normalizedEmail)
      const cleanName = name.trim() || deriveNameParts('', derivedUsername).name

      // Handle chosen in the username step. Absent means "keep what this account has";
      // for a new account that is the Gmail handle.
      const requestedUsername = normalizeUsername(username ?? '')
      const requestedProblem = requestedUsername ? validateUsername(requestedUsername) : null
      if (requestedProblem) {
        return { ok: false, usernameRejected: true, error: requestedProblem }
      }

      // 1. Supabase Google Auth RPC
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.rpc('learner_google_auth', {
            p_name: cleanName,
            p_email: normalizedEmail,
            p_mode: mode,
            p_preferred_exam: preferredExam,
            p_device_id: deviceId,
            p_device_label: deviceLabel,
            p_force_takeover: forceTakeover,
          })

          if (!error && data) {
            const row = (Array.isArray(data) ? data[0] : data) as {
              outcome?: string
              id?: string
              username?: string
              name?: string
              email?: string
              preferred_exam?: string
              plan?: string
              password_set?: boolean
              session_token?: string
              is_new_user?: boolean
              conflict_device?: string
              conflict_started_at?: string
            } | null

            if (row?.outcome === 'not_found') {
              return {
                ok: false,
                notFound: true,
                error: `No account found for ${normalizedEmail}. Please sign up with Google first.`,
              }
            }
            if (row?.outcome === 'suspended') {
              return { ok: false, error: 'This account has been suspended.' }
            }
            if (row?.outcome === 'session_conflict') {
              setPendingConflict({
                kind: 'google',
                username: row.username || derivedUsername,
                name: row.name || cleanName,
                email: normalizedEmail,
                mode,
                preferredExam,
                conflictDevice: row.conflict_device || 'Another device',
                conflictStartedAt: row.conflict_started_at,
                from,
                requestedUsername: requestedUsername || undefined,
              })
              return { ok: false, conflict: true }
            }
            if (row?.outcome === 'ok' && row.session_token) {
              const rpcUsername = row.username || derivedUsername
              // The RPC derives the handle from the email; apply the learner's choice on top.
              const renamed =
                requestedUsername && requestedUsername !== normalizeUsername(rpcUsername)
                  ? await requestUsernameChange(rpcUsername, row.session_token, requestedUsername)
                  : null
              if (renamed && !renamed.ok) {
                return { ok: false, usernameRejected: true, error: renamed.error }
              }
              const profile = buildProfile({
                id: row.id,
                username: renamed?.username || rpcUsername,
                name: row.name || cleanName,
                email: row.email || normalizedEmail,
                preferredExam: row.preferred_exam || preferredExam,
                plan: row.plan,
                passwordSet: Boolean(row.password_set),
                onboardingCompleted: !row.is_new_user,
                sessionToken: row.session_token,
              })
              applyAuthenticatedProfile(profile, true)
              return { ok: true, profile, isNewUser: Boolean(row.is_new_user) }
            }
          }
        } catch {
          /* Fall through to server / local directory */
        }
      }

      // 2. Server Password Directory API (/api/auth/google)
      const serverRes = await postServerAuth<{
        outcome?: string
        error?: string
        id?: string
        username?: string
        name?: string
        email?: string
        preferredExam?: string
        plan?: string
        joined?: string
        passwordSet?: boolean
        onboardingCompleted?: boolean
        sessionToken?: string
        isNewUser?: boolean
        conflictDevice?: string
        conflictStartedAt?: string
      }>('/api/auth/google', {
        name: cleanName,
        email: normalizedEmail,
        mode,
        preferredExam,
        deviceId,
        deviceLabel,
        forceTakeover,
        ...(requestedUsername ? { username: requestedUsername } : {}),
      })

      if (serverRes?.outcome) {
        if (serverRes.outcome === 'invalid_email') {
          return { ok: false, error: serverRes.error || 'Please use a @gmail.com Google account.' }
        }
        if (serverRes.outcome === 'invalid_username' || serverRes.outcome === 'username_taken') {
          return { ok: false, usernameRejected: true, error: serverRes.error || 'That username is unavailable.' }
        }
        if (serverRes.outcome === 'not_found') {
          return {
            ok: false,
            notFound: true,
            error: `No account found for ${normalizedEmail}. Switch to Sign up to create your account with Google.`,
          }
        }
        if (serverRes.outcome === 'session_conflict') {
          setPendingConflict({
            kind: 'google',
            username: serverRes.username || derivedUsername,
            name: serverRes.name || cleanName,
            email: normalizedEmail,
            mode,
            preferredExam,
            conflictDevice: serverRes.conflictDevice || 'Another device',
            conflictStartedAt: serverRes.conflictStartedAt,
            from,
            requestedUsername: requestedUsername || undefined,
          })
          return { ok: false, conflict: true }
        }
        if (serverRes.outcome === 'ok' && serverRes.sessionToken) {
          const profile = buildProfile({
            id: serverRes.id,
            username: serverRes.username || derivedUsername,
            name: serverRes.name || cleanName,
            email: serverRes.email || normalizedEmail,
            preferredExam: serverRes.preferredExam || preferredExam,
            plan: serverRes.plan,
            joined: serverRes.joined,
            passwordSet: Boolean(serverRes.passwordSet),
            onboardingCompleted:
              typeof serverRes.onboardingCompleted === 'boolean'
                ? serverRes.onboardingCompleted
                : !serverRes.isNewUser,
            sessionToken: serverRes.sessionToken,
          })
          applyAuthenticatedProfile(profile, true)
          return { ok: true, profile, isNewUser: Boolean(serverRes.isNewUser) }
        }
      }

      // 3. Static local Password Directory fallback
      const directory = readLocalDirectory()
      let entry = directory[derivedUsername]
      let isNewUser = false

      if (!entry) {
        if (mode === 'signin') {
          return {
            ok: false,
            notFound: true,
            error: `No account found for ${normalizedEmail}. Switch to Sign up to create your account with Google.`,
          }
        }
        isNewUser = true
        entry = {
          id: `L-${Math.floor(1000 + Math.random() * 9000)}`,
          username: derivedUsername,
          name: cleanName,
          email: normalizedEmail,
          passwordHash: null,
          passwordSet: false,
          preferredExam,
          plan: 'Free plan',
          joined: new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
          updatedAt: new Date().toISOString(),
        }
        directory[derivedUsername] = entry
        writeLocalDirectory(directory)
      }

      const sessions = readLocalSessions()
      const existing = sessions[derivedUsername]
      if (existing && existing.deviceId !== deviceId && !forceTakeover) {
        setPendingConflict({
          kind: 'google',
          username: entry.username,
          name: entry.name,
          email: entry.email,
          mode,
          preferredExam,
          conflictDevice: existing.deviceLabel,
          conflictStartedAt: existing.startedAt,
          from,
        })
        return { ok: false, conflict: true }
      }

      const sessionToken = `tok-${randomHex(18)}`
      sessions[derivedUsername] = {
        username: derivedUsername,
        deviceId,
        deviceLabel,
        sessionToken,
        startedAt: new Date().toISOString(),
      }
      writeLocalSessions(sessions)

      const profile = buildProfile({
        id: entry.id,
        username: entry.username,
        name: entry.name,
        email: entry.email,
        preferredExam: entry.preferredExam,
        plan: entry.plan,
        joined: entry.joined,
        passwordSet: entry.passwordSet,
        onboardingCompleted: !isNewUser,
        sessionToken,
      })
      applyAuthenticatedProfile(profile, true)
      return { ok: true, profile, isNewUser }
    },
    [applyAuthenticatedProfile, deviceId, deviceLabel],
  )

  // Route a verified Google OAuth identity: returning learners sign straight in with their
  // existing username; only brand-new sign-ups are prompted to choose a username.
  const handleGoogleOAuthResult = useCallback(
    async (identity: PendingGoogleIdentity) => {
      setOAuthError(null)
      setOAuthNotFound(false)

      const existingResult = await completeGoogleIdentity({
        name: identity.name,
        email: identity.email,
        mode: 'signin',
        preferredExam: identity.preferredExam,
        from: identity.from,
      })

      if (existingResult.ok || existingResult.conflict) {
        return
      }

      if (existingResult.notFound) {
        if (identity.mode === 'signup') {
          setPendingGoogleIdentity(identity)
          return
        }
        setOAuthNotFound(true)
        setOAuthError(existingResult.error || 'No account found for this Google account.')
        return
      }

      setOAuthError(existingResult.error || 'Could not sign in with Google.')
    },
    [completeGoogleIdentity],
  )

  // Launch Google's official Account Picker directly (via Google Identity Services / OAuth 2.0 or Supabase Google OAuth)
  const startGoogleAuth = useCallback(
    async ({
      mode,
      preferredExam = defaultExamId(),
      from,
    }: {
      mode: 'signin' | 'signup'
      preferredExam?: ExamId
      from?: string
    }) => {
      setOAuthError(null)
      setOAuthNotFound(false)

      // 1. Direct Google OAuth 2.0 Account Picker (when VITE_GOOGLE_CLIENT_ID is set)
      if (googleClientId) {
        try {
          sessionStorage.setItem(
            OAUTH_INTENT_KEY,
            JSON.stringify({ mode, preferredExam, from }),
          )
        } catch {
          /* ignore */
        }

        const googleOAuth2 = getGoogleOAuth2()
        if (googleOAuth2) {
          const tokenClient = googleOAuth2.initTokenClient({
            client_id: googleClientId,
            scope: 'openid email profile',
            prompt: 'select_account',
            callback: async (response) => {
              if (response.error || !response.access_token) {
                if (response.error && response.error !== 'access_denied') {
                  setOAuthError(
                    response.error_description || 'Could not complete Google sign-in.',
                  )
                }
                return
              }
              const info = await fetchGoogleUserInfo(response.access_token)
              if (!info) {
                setOAuthError('Could not retrieve your Google account profile.')
                return
              }
              try {
                sessionStorage.removeItem(OAUTH_INTENT_KEY)
              } catch {
                /* ignore */
              }
              await handleGoogleOAuthResult({ name: info.name, email: info.email, mode, preferredExam, from })
            },
            error_callback: (err) => {
              if (err?.type === 'popup_failed_to_open') {
                redirectToGoogleAccountPicker(googleClientId)
              }
            },
          })
          tokenClient.requestAccessToken({ prompt: 'select_account' })
          return
        }

        // If the GIS script hasn't finished loading yet, redirect straight to Google's Account Picker URL
        redirectToGoogleAccountPicker(googleClientId)
        return
      }

      // 2. Supabase Google OAuth Account Picker (when VITE_SUPABASE_URL + key are set)
      if (isSupabaseConfigured && supabase) {
        try {
          sessionStorage.setItem(
            OAUTH_INTENT_KEY,
            JSON.stringify({ mode, preferredExam, from }),
          )
          const redirectTo = `${window.location.origin}/signin?oauth=callback`
          const { error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
              redirectTo,
              queryParams: { prompt: 'select_account' },
            },
          })
          if (error) {
            setOAuthError(error.message || 'Could not open Google Account Picker.')
          }
          return
        } catch {
          setOAuthError('Could not connect to Google sign-in right now. Please try again.')
          return
        }
      }

      // 3. Neither VITE_GOOGLE_CLIENT_ID nor Supabase Google OAuth is configured in .env yet
      setOAuthError(
        'Google OAuth is not configured in this environment yet. Set VITE_GOOGLE_CLIENT_ID (or VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY) in your environment variables.',
      )
    },
    [handleGoogleOAuthResult],
  )

  // Handle return from direct Google OAuth 2.0 redirect (#state=sabpadho_google_oauth&access_token=...)
  // OR Supabase Google OAuth redirect (/signin?oauth=callback)
  const handledOAuthCallbackRef = useRef(false)
  useEffect(() => {
    if (typeof window === 'undefined') return
    let cancelled = false

    function consumeIntent(): {
      mode?: 'signin' | 'signup'
      preferredExam?: ExamId
      from?: string
    } {
      try {
        const rawIntent = sessionStorage.getItem(OAUTH_INTENT_KEY)
        if (rawIntent) {
          sessionStorage.removeItem(OAUTH_INTENT_KEY)
          return JSON.parse(rawIntent)
        }
      } catch {
        /* ignore */
      }
      return {}
    }

    // 1. Direct Google OAuth hash token return
    if (window.location.hash.includes('state=sabpadho_google_oauth')) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const accessToken = hashParams.get('access_token')
      const oauthErr = hashParams.get('error')
      window.history.replaceState(
        null,
        document.title,
        window.location.pathname + window.location.search,
      )

      if (oauthErr && oauthErr !== 'access_denied') {
        setOAuthError(hashParams.get('error_description') || 'Google sign-in failed.')
        return
      }
      if (accessToken && !handledOAuthCallbackRef.current) {
        handledOAuthCallbackRef.current = true
        const parsedIntent = consumeIntent()
        void fetchGoogleUserInfo(accessToken).then(async (info) => {
          if (cancelled || !info) return
          await handleGoogleOAuthResult({
            name: info.name,
            email: info.email,
            mode: parsedIntent.mode === 'signin' ? 'signin' : 'signup',
            preferredExam: isValidExam(parsedIntent.preferredExam) ? parsedIntent.preferredExam : defaultExamId(),
            from: parsedIntent.from,
          })
        })
      }
      return
    }

    // 2. Supabase Google OAuth return
    if (!isSupabaseConfigured || !supabase) return

    const hasOAuthCallback =
      window.location.search.includes('oauth=callback') ||
      window.location.hash.includes('access_token=') ||
      (() => {
        try {
          return Boolean(sessionStorage.getItem(OAUTH_INTENT_KEY))
        } catch {
          return false
        }
      })()

    if (!hasOAuthCallback) return

    async function completeFromSupabaseUser(supaUser: {
      email?: string
      user_metadata?: Record<string, unknown>
    }) {
      if (!supaUser.email || cancelled || handledOAuthCallbackRef.current) return
      handledOAuthCallbackRef.current = true

      if (window.location.search.includes('oauth=callback')) {
        const cleanUrl = new URL(window.location.href)
        cleanUrl.searchParams.delete('oauth')
        cleanUrl.hash = ''
        window.history.replaceState(null, document.title, cleanUrl.pathname + cleanUrl.search)
      }

      const parsedIntent = consumeIntent()
      const meta = supaUser.user_metadata ?? {}
      const fullName =
        (typeof meta.full_name === 'string' && meta.full_name) ||
        (typeof meta.name === 'string' && meta.name) ||
        extractGmailUsername(supaUser.email)

      await handleGoogleOAuthResult({
        name: fullName,
        email: supaUser.email,
        mode: parsedIntent.mode === 'signin' ? 'signin' : 'signup',
        preferredExam: isValidExam(parsedIntent.preferredExam) ? parsedIntent.preferredExam : defaultExamId(),
        from: parsedIntent.from,
      })
    }

    void supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        void completeFromSupabaseUser(data.session.user)
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        void completeFromSupabaseUser(session.user)
      }
    })

    return () => {
      cancelled = true
      listener.subscription.unsubscribe()
    }
  }, [handleGoogleOAuthResult])

  const checkUsernameAvailable = useCallback(async (raw: string, email?: string) => {
    const username = normalizeUsername(raw)
    try {
      const query = new URLSearchParams({ username })
      if (email) query.set('email', email.trim().toLowerCase())
      const response = await fetch(`/api/auth/username-available?${query.toString()}`)
      if (!response.ok) return null
      return (await response.json()) as UsernameAvailability
    } catch {
      return null
    }
  }, [])

  const confirmGoogleIdentity = useCallback(async (username?: string): Promise<AuthResult> => {
    if (!pendingGoogleIdentity) return { ok: false, error: 'No Google sign-in is waiting.' }
    const identity = pendingGoogleIdentity
    const result = await completeGoogleIdentity({ ...identity, username })
    if (result.ok) setPendingGoogleIdentity(null)
    if (!result.ok && !result.conflict) {
      setOAuthNotFound(Boolean(result.notFound))
      setOAuthError(result.error || 'Could not sign in with Google.')
    }
    return result
  }, [completeGoogleIdentity, pendingGoogleIdentity])

  const cancelGoogleIdentity = useCallback(() => {
    setPendingGoogleIdentity(null)
    setOAuthError(null)
    setOAuthNotFound(false)
  }, [])

  const updateUsername = useCallback(async (raw: string) => {
    const current = userRef.current
    const newUsername = normalizeUsername(raw)
    const problem = validateUsername(newUsername)
    if (problem) return { ok: false, error: problem }
    if (!current) return { ok: false, error: 'Please sign in first.' }
    const result = await requestUsernameChange(current.username, current.sessionToken, newUsername)
    if (!result.ok) return result
    const updated = { ...current, username: result.username || newUsername }
    persistSession(updated)
    setUser(updated)
    return { ok: true, username: updated.username }
  }, [])

  // Confirm "Logout other device & continue here"
  const confirmForceTakeover = useCallback(async (): Promise<AuthResult> => {
    if (!pendingConflict) return { ok: false, error: 'No pending login request.' }
    if (pendingConflict.kind === 'username') {
      return signInWithUsername(pendingConflict.username, pendingConflict.password, {
        forceTakeover: true,
        from: pendingConflict.from,
      })
    }
    return completeGoogleIdentity({
      name: pendingConflict.name,
      email: pendingConflict.email,
      mode: pendingConflict.mode,
      preferredExam: pendingConflict.preferredExam,
      from: pendingConflict.from,
      forceTakeover: true,
      username: pendingConflict.requestedUsername,
    })
  }, [completeGoogleIdentity, pendingConflict, signInWithUsername])

  // Cancel pending login ("Exit" — leaves other device untouched)
  const cancelPendingLogin = useCallback(() => {
    setPendingConflict(null)
    if (isSupabaseConfigured && supabase) {
      void supabase.auth.signOut({ scope: 'local' })
    }
  }, [])

  // Set or update password in our Password Directory
  const setAccountPassword = useCallback(
    async (newPassword: string): Promise<{ ok: boolean; error?: string }> => {
      const current = userRef.current
      if (!current) {
        return { ok: false, error: 'You must be signed in to set your password.' }
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' }
      }

      let persistedRemotely = false

      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase.rpc('learner_set_password', {
            p_username: current.username,
            p_session_token: current.sessionToken,
            p_new_password: newPassword,
          })
          if (!error && data === true) {
            persistedRemotely = true
          }
        } catch {
          /* continue to server/local sync */
        }
      }

      const serverRes = await postServerAuth<{ ok?: boolean; error?: string }>(
        '/api/auth/set-password',
        {
          username: current.username,
          sessionToken: current.sessionToken,
          newPassword,
        },
      )
      if (serverRes?.ok) {
        persistedRemotely = true
      } else if (serverRes && serverRes.ok === false && !persistedRemotely) {
        return { ok: false, error: serverRes.error || 'Could not update password.' }
      }

      // Also sync local directory fallback
      const directory = readLocalDirectory()
      const hashed = await sha256Hex(newPassword)
      directory[current.username] = {
        id: current.id,
        username: current.username,
        name: current.name,
        email: current.email,
        passwordHash: hashed,
        passwordSet: true,
        preferredExam: current.preferredExam,
        plan: current.plan,
        joined: current.joined,
        updatedAt: new Date().toISOString(),
      }
      writeLocalDirectory(directory)

      const updated: LearnerProfile = { ...current, passwordSet: true }
      persistSession(updated)
      setUser(updated)
      setManualPasswordModal(false)
      setPasswordSnoozed(false)
      return { ok: true }
    },
    [],
  )

  // Live single-device verification (polling + focus/visibility + BroadcastChannel + storage)
  const verifyCurrentSession = useCallback(async () => {
    const current = userRef.current
    if (!current?.username || !current.sessionToken) return

    // 1. Check Supabase session lock if configured
    if (isSupabaseConfigured && supabase) {
      try {
        const { data, error } = await supabase.rpc('learner_verify_session', {
          p_username: current.username,
          p_session_token: current.sessionToken,
        })
        if (!error && data) {
          const row = (Array.isArray(data) ? data[0] : data) as {
            valid?: boolean
            active_device_label?: string
            password_set?: boolean
          } | null
          if (row && row.valid === false) {
            handleDisplacedLocally(current.username, row.active_device_label || 'Another device')
          } else if (row && typeof row.password_set === 'boolean' && row.password_set !== current.passwordSet) {
            const next = { ...current, passwordSet: row.password_set }
            persistSession(next)
            setUser(next)
          }
          return
        }
      } catch {
        /* Fall back below */
      }
    }

    // 2. Check Server session lock (/api/auth/verify-session)
    const serverRes = await postServerAuth<{
      valid?: boolean
      activeDeviceLabel?: string
      passwordSet?: boolean
      onboardingCompleted?: boolean
    }>('/api/auth/verify-session', {
      username: current.username,
      sessionToken: current.sessionToken,
    })

    if (serverRes && typeof serverRes.valid === 'boolean') {
      if (!serverRes.valid) {
        handleDisplacedLocally(current.username, serverRes.activeDeviceLabel || 'Another device')
      } else {
        const nextPasswordSet =
          typeof serverRes.passwordSet === 'boolean'
            ? serverRes.passwordSet
            : current.passwordSet
        const nextOnboarding =
          serverRes.onboardingCompleted === true ? true : current.onboardingCompleted
        if (
          nextPasswordSet !== current.passwordSet ||
          nextOnboarding !== current.onboardingCompleted
        ) {
          const next = {
            ...current,
            passwordSet: nextPasswordSet,
            onboardingCompleted: nextOnboarding,
          }
          if (nextOnboarding) {
            syncPrepSetupFromProfile(next.username, next.email, next.preferredExam)
          }
          persistSession(next)
          setUser(next)
        }
      }
      return
    }

    // 3. Local sessions fallback check
    const localSessions = readLocalSessions()
    const active = localSessions[current.username]
    if (active && active.sessionToken !== current.sessionToken) {
      handleDisplacedLocally(current.username, active.deviceLabel)
    }
  }, [handleDisplacedLocally])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      const { storage, key } = getAuthStorageKey()
      if (storage !== localStorage || event.key !== key) return
      const synced = readStoredSession()
      setUser(synced)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!user) return

    void verifyCurrentSession()
    const timer = window.setInterval(() => {
      void verifyCurrentSession()
    }, 3500)

    const onFocus = () => {
      void verifyCurrentSession()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void verifyCurrentSession()
      }
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)

    let channel: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME)
        channel.onmessage = (event) => {
          const msg = event.data as {
            type?: string
            username?: string
            sessionToken?: string
            deviceLabel?: string
          } | null
          const current = userRef.current
          if (!msg || !current || msg.username !== current.username) return
          if (msg.type === 'session_claimed' && msg.sessionToken !== current.sessionToken) {
            handleDisplacedLocally(current.username, msg.deviceLabel || 'Another device')
          } else if (msg.type === 'session_signed_out' && msg.sessionToken === current.sessionToken) {
            persistSession(null)
            setUser(null)
          }
        }
      } catch {
        channel = null
      }
    }

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      channel?.close()
    }
  }, [handleDisplacedLocally, user, verifyCurrentSession])

  const setPreferredExam = useCallback(
    async (exam: ExamId) => {
      const current = userRef.current
      if (!current) return

      const updated: LearnerProfile = { ...current, preferredExam: exam }
      persistSession(updated)
      setUser(updated)

      const dir = readLocalDirectory()
      if (dir[current.username]) {
        dir[current.username] = { ...dir[current.username], preferredExam: exam }
        writeLocalDirectory(dir)
      }

      void postServerAuth('/api/auth/update-exam', {
        username: current.username,
        sessionToken: current.sessionToken,
        preferredExam: exam,
      })

      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.rpc('update_learner_exam', {
            p_email: current.email,
            p_preferred_exam: exam,
          })
        } catch {
          /* ignore */
        }
      }
    },
    [],
  )

  const completeOnboarding = useCallback(
    async (payload: {
      exam: string
      stage: string
      dailyTime: string
      studyLang: string
    }) => {
      const current = userRef.current
      markPrepSetupComplete(current?.username, payload, current?.email)
      if (!current) return

      const nextExam =
        payload.exam && isValidExam(payload.exam) ? payload.exam : current.preferredExam
      const updated: LearnerProfile = {
        ...current,
        preferredExam: nextExam,
        onboardingCompleted: true,
      }
      persistSession(updated)
      setUser(updated)

      await postServerAuth('/api/auth/complete-onboarding', {
        username: current.username,
        email: current.email,
        sessionToken: current.sessionToken,
        exam: nextExam,
        stage: payload.stage,
        dailyTime: payload.dailyTime,
        studyLang: payload.studyLang,
      })

      if (isSupabaseConfigured && supabase && nextExam) {
        try {
          await supabase.rpc('update_learner_exam', {
            p_email: current.email,
            p_preferred_exam: nextExam,
          })
        } catch {
          /* ignore */
        }
      }
    },
    [],
  )

  const signOut = useCallback(() => {
    const current = userRef.current
    persistSession(null)
    setUser(null)
    setManualPasswordModal(false)
    setPasswordSnoozed(false)

    if (current) {
      const sessions = readLocalSessions()
      if (sessions[current.username]?.sessionToken === current.sessionToken) {
        delete sessions[current.username]
        writeLocalSessions(sessions)
      }
      broadcastSessionEvent({
        type: 'session_signed_out',
        username: current.username,
        sessionToken: current.sessionToken,
      })
      void postServerAuth('/api/auth/signout', {
        username: current.username,
        sessionToken: current.sessionToken,
      })
      if (isSupabaseConfigured && supabase) {
        void supabase.rpc('learner_signout_session', {
          p_username: current.username,
          p_session_token: current.sessionToken,
        })
      }
    }

    if (isSupabaseConfigured && supabase) {
      void supabase.auth.signOut({ scope: 'local' })
    }
  }, [])

  const signOutWithAnimation = useCallback(
    (onComplete?: () => void) => {
      const current = userRef.current
      window.clearTimeout(transitionTimerRef.current)
      setAuthTransition({ kind: 'logout', name: current?.firstName })
      transitionTimerRef.current = window.setTimeout(() => {
        signOut()
        onComplete?.()
        transitionTimerRef.current = window.setTimeout(() => {
          setAuthTransition(null)
        }, 180)
      }, 720)
    },
    [signOut],
  )

  const openPasswordModal = useCallback((mode: 'setup' | 'change' = 'setup') => {
    setPasswordModalMode(mode)
    setPasswordSnoozed(false)
    setManualPasswordModal(true)
  }, [])

  const snoozePasswordModal = useCallback(() => {
    setManualPasswordModal(false)
    setPasswordSnoozed(true)
  }, [])

  const clearOAuthError = useCallback(() => {
    setOAuthError(null)
    setOAuthNotFound(false)
  }, [])

  const clearDisplacedSession = useCallback(() => {
    setDisplacedSession(null)
  }, [])

  const isPasswordModalOpen =
    Boolean(user) && (manualPasswordModal || (!user!.passwordSet && !passwordSnoozed))

  const preferredExam: ExamId = user?.preferredExam || defaultExamId()

  return (
    <AuthContext.Provider
      value={{
        user,
        email: user?.email ?? null,
        username: user?.username ?? null,
        preferredExam,
        deviceId,
        deviceLabel,
        signInWithUsername,
        startGoogleAuth,
        completeGoogleIdentity,
        pendingGoogleIdentity,
        confirmGoogleIdentity,
        cancelGoogleIdentity,
        checkUsernameAvailable,
        updateUsername,
        oauthError,
        oauthNotFound,
        clearOAuthError,
        pendingConflict,
        confirmForceTakeover,
        cancelPendingLogin,
        displacedSession,
        clearDisplacedSession,
        isPasswordModalOpen,
        passwordModalMode: user?.passwordSet ? passwordModalMode : 'setup',
        openPasswordModal,
        snoozePasswordModal,
        setAccountPassword,
        setPreferredExam,
        completeOnboarding,
        signOut,
        signOutWithAnimation,
        authTransition,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}

export function useActiveExamConfig() {
  const { preferredExam } = useAuth()
  return getExamConfig(preferredExam)
}
