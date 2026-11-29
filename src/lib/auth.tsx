import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { getExamConfig, isValidExam, type ExamId } from '../data/exams'
import { isSupabaseConfigured, supabase } from './supabase'

const AUTH_KEY = 'sabpadho-auth-v2'
const DEVICE_ID_KEY = 'sabpadho-device-id'
const TAB_DEVICE_OVERRIDE_KEY = 'sabpadho-tab-device-override'
const LOCAL_DIRECTORY_KEY = 'sabpadho-password-directory-v1'
const LOCAL_SESSIONS_KEY = 'sabpadho-active-sessions-v1'
const OAUTH_INTENT_KEY = 'sabpadho-oauth-intent-v1'
const SYNC_CHANNEL_NAME = 'sabpadho-session-sync-v1'

export const PREVIEW_USERNAME = 'test'
export const PREVIEW_EMAIL = 'test@gmail.com'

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

export type GoogleKnownAccount = {
  username: string
  name: string
  email: string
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
    }

export type DisplacedSessionNotice = {
  username: string
  activeDeviceLabel: string
}

export type GoogleChooserRequest = {
  mode: 'signin' | 'signup'
  preferredExam: ExamId
  from?: string
}

export type AuthResult = {
  ok: boolean
  error?: string
  conflict?: boolean
  notFound?: boolean
  isNewUser?: boolean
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
  }) => Promise<AuthResult>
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
  // Preview Google account chooser state
  googleChooser: GoogleChooserRequest | null
  closeGoogleChooser: () => void
  fetchKnownGoogleAccounts: () => Promise<GoogleKnownAccount[]>
  // Exam & Sign out
  setPreferredExam: (exam: ExamId) => Promise<void>
  signOut: () => void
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
    preferredExam: isValidExam(data.preferredExam) ? data.preferredExam : 'SSC CGL',
    plan: data.plan || 'Free plan',
    joined:
      data.joined ||
      new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
    passwordSet: data.passwordSet ?? true,
    sessionToken: data.sessionToken || `tok-${randomHex(16)}`,
  }
}

function readLocalDirectory(): Record<string, LocalDirectoryEntry> {
  try {
    const raw = localStorage.getItem(LOCAL_DIRECTORY_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, LocalDirectoryEntry>) : {}
    if (!parsed[PREVIEW_USERNAME]) {
      parsed[PREVIEW_USERNAME] = {
        id: 'L-1040',
        username: PREVIEW_USERNAME,
        name: 'Aarav Deshmukh',
        email: PREVIEW_EMAIL,
        passwordHash: 'plain:test@123',
        passwordSet: true,
        preferredExam: 'SSC CGL',
        plan: 'Free plan',
        joined: 'August 2026',
        updatedAt: new Date().toISOString(),
      }
    }
    return parsed
  } catch {
    return {
      [PREVIEW_USERNAME]: {
        id: 'L-1040',
        username: PREVIEW_USERNAME,
        name: 'Aarav Deshmukh',
        email: PREVIEW_EMAIL,
        passwordHash: 'plain:test@123',
        passwordSet: true,
        preferredExam: 'SSC CGL',
        plan: 'Free plan',
        joined: 'August 2026',
        updatedAt: new Date().toISOString(),
      },
    }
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [deviceId] = useState<string>(getOrCreateDeviceId)
  const [deviceLabel] = useState<string>(detectDeviceLabel)
  const [user, setUser] = useState<LearnerProfile | null>(readStoredSession)
  const [pendingConflict, setPendingConflict] = useState<PendingSessionConflict | null>(null)
  const [displacedSession, setDisplacedSession] = useState<DisplacedSessionNotice | null>(null)
  const [googleChooser, setGoogleChooser] = useState<GoogleChooserRequest | null>(null)

  // Password modal state:
  // If user.passwordSet === false, prompt opens automatically on mount / login / reload!
  const [passwordSnoozed, setPasswordSnoozed] = useState(false)
  const [manualPasswordModal, setManualPasswordModal] = useState(false)
  const [passwordModalMode, setPasswordModalMode] = useState<'setup' | 'change'>('setup')

  const userRef = useRef<LearnerProfile | null>(user)
  userRef.current = user

  const applyAuthenticatedProfile = useCallback(
    (profile: LearnerProfile, displacedOthers: boolean) => {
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
      preferredExam = 'SSC CGL',
      from,
      forceTakeover = false,
    }: {
      name: string
      email: string
      mode: 'signin' | 'signup'
      preferredExam?: ExamId
      from?: string
      forceTakeover?: boolean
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
              setGoogleChooser(null)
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
              })
              return { ok: false, conflict: true }
            }
            if (row?.outcome === 'ok' && row.session_token) {
              setGoogleChooser(null)
              const profile = buildProfile({
                id: row.id,
                username: row.username || derivedUsername,
                name: row.name || cleanName,
                email: row.email || normalizedEmail,
                preferredExam: row.preferred_exam || preferredExam,
                plan: row.plan,
                passwordSet: Boolean(row.password_set),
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
      })

      if (serverRes?.outcome) {
        if (serverRes.outcome === 'invalid_email') {
          return { ok: false, error: serverRes.error || 'Please use a @gmail.com Google account.' }
        }
        if (serverRes.outcome === 'not_found') {
          return {
            ok: false,
            notFound: true,
            error: `No account found for ${normalizedEmail}. Switch to Sign up to create your account with Google.`,
          }
        }
        if (serverRes.outcome === 'session_conflict') {
          setGoogleChooser(null)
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
          })
          return { ok: false, conflict: true }
        }
        if (serverRes.outcome === 'ok' && serverRes.sessionToken) {
          setGoogleChooser(null)
          const profile = buildProfile({
            id: serverRes.id,
            username: serverRes.username || derivedUsername,
            name: serverRes.name || cleanName,
            email: serverRes.email || normalizedEmail,
            preferredExam: serverRes.preferredExam || preferredExam,
            plan: serverRes.plan,
            joined: serverRes.joined,
            passwordSet: Boolean(serverRes.passwordSet),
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
        setGoogleChooser(null)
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
      setGoogleChooser(null)

      const profile = buildProfile({
        id: entry.id,
        username: entry.username,
        name: entry.name,
        email: entry.email,
        preferredExam: entry.preferredExam,
        plan: entry.plan,
        joined: entry.joined,
        passwordSet: entry.passwordSet,
        sessionToken,
      })
      applyAuthenticatedProfile(profile, true)
      return { ok: true, profile, isNewUser }
    },
    [applyAuthenticatedProfile, deviceId, deviceLabel],
  )

  // Start Google Auth (uses Supabase Google OAuth when configured, otherwise opens Google Account Chooser)
  const startGoogleAuth = useCallback(
    async ({
      mode,
      preferredExam = 'SSC CGL',
      from,
    }: {
      mode: 'signin' | 'signup'
      preferredExam?: ExamId
      from?: string
    }) => {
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
          if (!error) return
        } catch {
          /* Fall back to chooser if OAuth redirect fails */
        }
      }
      setGoogleChooser({ mode, preferredExam, from })
    },
    [],
  )

  // Handle return from Supabase Google OAuth redirect
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return
    let cancelled = false

    async function checkOAuthCallback() {
      if (!supabase) return
      let rawIntent: string | null = null
      try {
        rawIntent = sessionStorage.getItem(OAUTH_INTENT_KEY)
      } catch {
        rawIntent = null
      }
      const hasOAuthQuery =
        typeof window !== 'undefined' &&
        (window.location.search.includes('oauth=callback') ||
          window.location.hash.includes('access_token='))

      if (!rawIntent && !hasOAuthQuery) return

      const { data } = await supabase.auth.getSession()
      const supaUser = data.session?.user
      if (!supaUser?.email || cancelled) return

      let parsedIntent: { mode?: 'signin' | 'signup'; preferredExam?: ExamId; from?: string } = {}
      try {
        if (rawIntent) {
          parsedIntent = JSON.parse(rawIntent)
          sessionStorage.removeItem(OAUTH_INTENT_KEY)
        }
      } catch {
        /* ignore */
      }

      const meta = supaUser.user_metadata ?? {}
      const fullName =
        (typeof meta.full_name === 'string' && meta.full_name) ||
        (typeof meta.name === 'string' && meta.name) ||
        extractGmailUsername(supaUser.email)

      await completeGoogleIdentity({
        name: fullName,
        email: supaUser.email,
        mode: parsedIntent.mode === 'signin' ? 'signin' : 'signup',
        preferredExam: isValidExam(parsedIntent.preferredExam)
          ? parsedIntent.preferredExam
          : 'SSC CGL',
        from: parsedIntent.from,
      })
    }

    void checkOAuthCallback()
    return () => {
      cancelled = true
    }
  }, [completeGoogleIdentity])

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
    }>('/api/auth/verify-session', {
      username: current.username,
      sessionToken: current.sessionToken,
    })

    if (serverRes && typeof serverRes.valid === 'boolean') {
      if (!serverRes.valid) {
        handleDisplacedLocally(current.username, serverRes.activeDeviceLabel || 'Another device')
      } else if (
        typeof serverRes.passwordSet === 'boolean' &&
        serverRes.passwordSet !== current.passwordSet
      ) {
        const next = { ...current, passwordSet: serverRes.passwordSet }
        persistSession(next)
        setUser(next)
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

  const fetchKnownGoogleAccounts = useCallback(async (): Promise<GoogleKnownAccount[]> => {
    try {
      const res = await fetch('/api/auth/google-accounts')
      const contentType = res.headers.get('content-type') || ''
      if (res.ok && contentType.includes('application/json')) {
        const json = (await res.json()) as { accounts?: GoogleKnownAccount[] }
        if (Array.isArray(json.accounts) && json.accounts.length > 0) {
          return json.accounts
        }
      }
    } catch {
      /* fall back to local directory */
    }
    const dir = readLocalDirectory()
    return Object.values(dir).map((item) => ({
      username: item.username,
      name: item.name,
      email: item.email,
    }))
  }, [])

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

  const openPasswordModal = useCallback((mode: 'setup' | 'change' = 'setup') => {
    setPasswordModalMode(mode)
    setPasswordSnoozed(false)
    setManualPasswordModal(true)
  }, [])

  const snoozePasswordModal = useCallback(() => {
    setManualPasswordModal(false)
    setPasswordSnoozed(true)
  }, [])

  const closeGoogleChooser = useCallback(() => {
    setGoogleChooser(null)
  }, [])

  const clearDisplacedSession = useCallback(() => {
    setDisplacedSession(null)
  }, [])

  const isPasswordModalOpen =
    Boolean(user) && (manualPasswordModal || (!user!.passwordSet && !passwordSnoozed))

  const preferredExam: ExamId = user?.preferredExam ?? 'SSC CGL'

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
        googleChooser,
        closeGoogleChooser,
        fetchKnownGoogleAccounts,
        setPreferredExam,
        signOut,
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
