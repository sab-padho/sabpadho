import crypto from 'node:crypto'
import {
  learnerAuthStore,
  mirrorLearnerAccount,
  mirrorLearnerSession,
  forgetLearnerSession,
  isUsernameTakenInTables,
  readLearnerSessionFromTables,
  readLearnerFromTables,
} from './stateStore.mjs'

/**
 * Learner usernames: 3–20 characters, letters, digits and the symbols
 * `.`, `_`, `-` — no spaces or anything else. Stored lower-cased so that
 * `Rahul_99` and `rahul_99` are the same handle everywhere (the tables carry
 * a unique index on lower(username) as well).
 */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,20}$/
export const USERNAME_RULE_ERROR =
  'Username must be 3–20 characters: letters, numbers and . _ - only — no spaces.'
const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'api',
  'root',
  'sabpadho',
  'staff',
  'support',
  'superadmin',
  'test',
  'www',
])

function normalizeUsername(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
}

function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(plain, salt, 32).toString('hex')
  return `scrypt:${salt}:${derived}`
}

function verifyPassword(plain, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false
  if (storedHash.startsWith('scrypt:')) {
    const [, salt, expected] = storedHash.split(':')
    if (!salt || !expected) return false
    const actual = crypto.scryptSync(plain, salt, 32).toString('hex')
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'))
  }
  return storedHash === plain
}

function defaultState() {
  return {
    directory: {},
    sessions: {},
  }
}

async function loadState() {
  const parsed = await learnerAuthStore.load()
  if (parsed && typeof parsed === 'object' && parsed.directory && parsed.sessions) {
    if (
      parsed.directory.test &&
      (parsed.directory.test.id === 'L-1040' ||
        String(parsed.directory.test.email || '').toLowerCase() === 'test@gmail.com')
    ) {
      delete parsed.directory.test
      if (parsed.sessions.test) delete parsed.sessions.test
      await saveState(parsed)
    }
    return parsed
  }
  const initial = defaultState()
  await saveState(initial)
  return initial
}

function saveState(state) {
  return learnerAuthStore.save(state)
}

/**
 * Google sign-in identifies the account by email, so a learner may hold any
 * handle — the directory is still keyed by username, hence the scan.
 */
function findEntryByEmail(state, email) {
  const target = String(email ?? '').trim().toLowerCase()
  if (!target) return undefined
  return Object.values(state.directory).find(
    (entry) => String(entry?.email ?? '').trim().toLowerCase() === target,
  )
}

/**
 * Moves an account (and its active session) to a new directory key.
 * Returns the previous username.
 */
function renameAccountInState(state, entry, nextUsername) {
  const previous = entry.username
  for (const [key, value] of Object.entries(state.directory)) {
    if (value === entry) delete state.directory[key]
  }
  entry.username = nextUsername
  entry.updatedAt = new Date().toISOString()
  state.directory[nextUsername] = entry

  const session = state.sessions[previous]
  if (session) {
    delete state.sessions[previous]
    session.username = nextUsername
    state.sessions[nextUsername] = session
  }
  return previous
}

/** Reserved words, other accounts in platform state, and accounts in the tables. */
async function isUsernameTaken(state, username, exceptUsername = '') {
  if (RESERVED_USERNAMES.has(username)) return true
  if (username !== exceptUsername && state.directory[username]) return true
  for (const [key, entry] of Object.entries(state.directory)) {
    if (key === exceptUsername || entry === state.directory[exceptUsername]) continue
    if (normalizeUsername(entry?.username || key) === username) return true
  }
  return await isUsernameTakenInTables(username)
}

function readJsonBody(req) {
  // Serverless hosts hand over an already-parsed body and a consumed stream.
  if (req.body !== undefined && req.body !== null) {
    const parsed = req.body
    if (Buffer.isBuffer(parsed)) {
      try {
        return Promise.resolve(parsed.length ? JSON.parse(parsed.toString('utf8')) : {})
      } catch (err) {
        return Promise.reject(err)
      }
    }
    if (typeof parsed === 'string') {
      if (!parsed) return Promise.resolve({})
      try {
        return Promise.resolve(JSON.parse(parsed))
      } catch (err) {
        return Promise.reject(err)
      }
    }
    return Promise.resolve(parsed)
  }

  // Some hosts consume the stream before handing over the request.
  if (req.readableEnded || req.complete) return Promise.resolve({})

  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 64_000) {
        reject(new Error('Payload too large'))
      }
    })
    req.on('end', () => {
      if (!raw) return resolve({})
      try {
        resolve(JSON.parse(raw))
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

function deriveDisplayName(rawName, username) {
  const trimmed = String(rawName ?? '').trim()
  if (trimmed) return trimmed
  return username
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ') || 'Learner'
}

export function createAuthMiddleware() {
  return async (req, res, next) => {
    const url = req.url ? req.url.split('?')[0] : ''
    if (!url.startsWith('/api/auth/')) {
      return next()
    }

    const state = await loadState()

    try {
      if (req.method === 'GET' && url === '/api/auth/google-accounts') {
        const accounts = Object.values(state.directory).map((entry) => ({
          username: entry.username,
          name: entry.name,
          email: entry.email,
        }))
        return sendJson(res, 200, { accounts })
      }

      // Live check while a learner types a username: /api/auth/username-available?username=…[&email=…]
      // `email` is the Google identity of the current sign-in; when it belongs to an
      // account, its current handle is returned so the form can prefill it.
      if (req.method === 'GET' && url === '/api/auth/username-available') {
        const params = new URLSearchParams(String(req.url || '').split('?')[1] || '')
        const username = normalizeUsername(params.get('username'))
        const current = findEntryByEmail(state, params.get('email'))
        const currentUsername = current?.username

        if (!USERNAME_PATTERN.test(username)) {
          return sendJson(res, 200, {
            available: false,
            username,
            reason: 'invalid',
            error: USERNAME_RULE_ERROR,
            currentUsername,
          })
        }
        if (RESERVED_USERNAMES.has(username)) {
          return sendJson(res, 200, {
            available: false,
            username,
            reason: 'reserved',
            error: 'That username is reserved. Please choose another one.',
            currentUsername,
          })
        }
        if (await isUsernameTaken(state, username, currentUsername)) {
          return sendJson(res, 200, {
            available: false,
            username,
            reason: 'taken',
            error: `@${username} is already taken. Please choose another username.`,
            currentUsername,
          })
        }
        return sendJson(res, 200, { available: true, username, reason: null, currentUsername })
      }

      if (req.method !== 'POST') {
        return sendJson(res, 405, { error: 'Method not allowed' })
      }

      const body = await readJsonBody(req)

      if (url === '/api/auth/google') {
        const rawEmail = String(body.email ?? '').trim().toLowerCase()
        const mode = body.mode === 'signup' ? 'signup' : 'signin'
        const preferredExam = String(body.preferredExam ?? 'SSC CGL').trim() || 'SSC CGL'
        const deviceId = String(body.deviceId ?? '').trim() || 'unknown-device'
        const deviceLabel = String(body.deviceLabel ?? '').trim() || 'Browser'
        const forceTakeover = Boolean(body.forceTakeover)

        const atIndex = rawEmail.indexOf('@')
        if (atIndex <= 0) {
          return sendJson(res, 400, { outcome: 'invalid_email', error: 'Please use a valid @gmail.com Google account.' })
        }
        const derivedUsername = rawEmail.slice(0, atIndex)
        const domain = rawEmail.slice(atIndex + 1)
        if (domain !== 'gmail.com') {
          return sendJson(res, 400, {
            outcome: 'invalid_email',
            error: 'Please use a @gmail.com Google account.',
          })
        }

        // The learner may pick a handle in the sign-in flow. An absent value means
        // "keep whatever this account has" (new accounts fall back to the Gmail one).
        const requestedUsername = normalizeUsername(body.username)
        if (requestedUsername && !USERNAME_PATTERN.test(requestedUsername)) {
          return sendJson(res, 400, { outcome: 'invalid_username', error: USERNAME_RULE_ERROR })
        }

        // Accounts are identified by email: a learner who chose a custom handle
        // would otherwise be "not found" on the next Google sign-in.
        let entry = findEntryByEmail(state, rawEmail)
        let isNewUser = false

        if (!entry) {
          if (mode === 'signin') {
            return sendJson(res, 200, {
              outcome: 'not_found',
              username: requestedUsername || derivedUsername,
              email: rawEmail,
            })
          }

          const username = requestedUsername || derivedUsername
          if (await isUsernameTaken(state, username)) {
            return sendJson(res, 409, {
              outcome: 'username_taken',
              username,
              error: `@${username} is already taken. Please choose another username.`,
            })
          }

          isNewUser = true
          const now = new Date()
          entry = {
            id: `L-${Math.floor(1000 + Math.random() * 9000)}`,
            username,
            name: deriveDisplayName(body.name, username),
            email: rawEmail,
            passwordHash: null,
            passwordSet: false,
            onboardingCompleted: false,
            status: 'Active',
            preferredExam,
            plan: 'Free plan',
            joined: now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          }
          state.directory[username] = entry
        } else if (requestedUsername && requestedUsername !== entry.username) {
          // Returning learner editing their handle at sign-in: rename, sessions follow.
          if (await isUsernameTaken(state, requestedUsername, entry.username)) {
            return sendJson(res, 409, {
              outcome: 'username_taken',
              username: requestedUsername,
              error: `@${requestedUsername} is already taken. Please choose another username.`,
            })
          }
          renameAccountInState(state, entry, requestedUsername)
        }

        // From here on everything is keyed by the account's real handle.
        const username = entry.username

        if (entry.status === 'Suspended') {
          return sendJson(res, 403, {
            outcome: 'suspended',
            error: 'This learner account has been suspended by an administrator.',
          })
        }

        const existingSession = state.sessions[username]
        if (existingSession && existingSession.deviceId !== deviceId && !forceTakeover) {
          return sendJson(res, 200, {
            outcome: 'session_conflict',
            id: entry.id,
            username: entry.username,
            name: entry.name,
            email: entry.email,
            preferredExam: entry.preferredExam,
            plan: entry.plan,
            joined: entry.joined,
            passwordSet: Boolean(entry.passwordSet),
            isNewUser,
            conflictDevice: existingSession.deviceLabel,
            conflictStartedAt: existingSession.startedAt,
          })
        }

        const sessionToken = crypto.randomBytes(24).toString('hex')
        const nowIso = new Date().toISOString()
        state.sessions[username] = {
          username,
          deviceId,
          deviceLabel,
          sessionToken,
          startedAt: nowIso,
          lastSeenAt: nowIso,
        }
        await saveState(state)
        // Project the account and its new session into learners / password_directory /
        // learner_sessions so the database reflects this sign-up like an RPC sign-up.
        const learnerId = await mirrorLearnerAccount(entry)
        await mirrorLearnerSession(state.sessions[username], learnerId)

        return sendJson(res, 200, {
          outcome: 'ok',
          id: entry.id,
          username: entry.username,
          name: entry.name,
          email: entry.email,
          preferredExam: entry.preferredExam,
          plan: entry.plan,
          joined: entry.joined,
          passwordSet: Boolean(entry.passwordSet),
          onboardingCompleted:
            typeof entry.onboardingCompleted === 'boolean'
              ? entry.onboardingCompleted
              : !isNewUser,
          sessionToken,
          isNewUser,
        })
      }

      if (url === '/api/auth/signin-username') {
        const username = String(body.username ?? '').trim().toLowerCase()
        const password = String(body.password ?? '')
        const deviceId = String(body.deviceId ?? '').trim() || 'unknown-device'
        const deviceLabel = String(body.deviceLabel ?? '').trim() || 'Browser'
        const forceTakeover = Boolean(body.forceTakeover)

        if (!username || username.includes('@')) {
          return sendJson(res, 200, { outcome: 'invalid_username' })
        }

        const entry = state.directory[username]
        if (!entry) {
          return sendJson(res, 200, { outcome: 'invalid_credentials' })
        }

        if (entry.status === 'Suspended') {
          return sendJson(res, 403, {
            outcome: 'suspended',
            error: 'This learner account has been suspended by an administrator.',
          })
        }

        if (!entry.passwordSet || !entry.passwordHash) {
          return sendJson(res, 200, {
            outcome: 'password_not_set',
            username: entry.username,
            email: entry.email,
          })
        }

        if (!verifyPassword(password, entry.passwordHash)) {
          return sendJson(res, 200, { outcome: 'invalid_credentials' })
        }

        const existingSession = state.sessions[username]
        if (existingSession && existingSession.deviceId !== deviceId && !forceTakeover) {
          return sendJson(res, 200, {
            outcome: 'session_conflict',
            id: entry.id,
            username: entry.username,
            name: entry.name,
            email: entry.email,
            preferredExam: entry.preferredExam,
            plan: entry.plan,
            joined: entry.joined,
            passwordSet: true,
            conflictDevice: existingSession.deviceLabel,
            conflictStartedAt: existingSession.startedAt,
          })
        }

        const sessionToken = crypto.randomBytes(24).toString('hex')
        const nowIso = new Date().toISOString()
        state.sessions[username] = {
          username,
          deviceId,
          deviceLabel,
          sessionToken,
          startedAt: nowIso,
          lastSeenAt: nowIso,
        }
        await saveState(state)
        const learnerId = await mirrorLearnerAccount(entry)
        await mirrorLearnerSession(state.sessions[username], learnerId)

        return sendJson(res, 200, {
          outcome: 'ok',
          id: entry.id,
          username: entry.username,
          name: entry.name,
          email: entry.email,
          preferredExam: entry.preferredExam,
          plan: entry.plan,
          joined: entry.joined,
          passwordSet: true,
          onboardingCompleted:
            typeof entry.onboardingCompleted === 'boolean' ? entry.onboardingCompleted : true,
          sessionToken,
        })
      }

      if (url === '/api/auth/set-password') {
        const username = String(body.username ?? '').trim().toLowerCase()
        const sessionToken = String(body.sessionToken ?? '')
        const newPassword = String(body.newPassword ?? '')

        if (!username || newPassword.length < 6) {
          return sendJson(res, 400, { ok: false, error: 'Password must be at least 6 characters.' })
        }

        const active = state.sessions[username]
        const entry = state.directory[username]
        if (!entry || !active || active.sessionToken !== sessionToken) {
          return sendJson(res, 403, { ok: false, error: 'Session is no longer active on this device.' })
        }

        entry.passwordHash = hashPassword(newPassword)
        entry.passwordSet = true
        entry.updatedAt = new Date().toISOString()
        await saveState(state)
        await mirrorLearnerAccount(entry)

        return sendJson(res, 200, { ok: true })
      }

      if (url === '/api/auth/verify-session') {
        const username = String(body.username ?? '').trim().toLowerCase()
        const sessionToken = String(body.sessionToken ?? '')
        const entry = state.directory[username]
        const active = state.sessions[username]

        if (!active) {
          return sendJson(res, 200, {
            valid: false,
            activeDeviceLabel: 'Another device',
            passwordSet: Boolean(entry?.passwordSet),
          })
        }

        if (active.sessionToken === sessionToken) {
          active.lastSeenAt = new Date().toISOString()
          return sendJson(res, 200, {
            valid: true,
            activeDeviceLabel: active.deviceLabel,
            passwordSet: Boolean(entry?.passwordSet),
            onboardingCompleted: entry
              ? typeof entry.onboardingCompleted === 'boolean'
                ? entry.onboardingCompleted
                : true
              : false,
          })
        }

        return sendJson(res, 200, {
          valid: false,
          activeDeviceLabel: active.deviceLabel,
          passwordSet: Boolean(entry?.passwordSet),
        })
      }

      if (url === '/api/auth/signout') {
        const username = String(body.username ?? '').trim().toLowerCase()
        const sessionToken = String(body.sessionToken ?? '')
        const active = state.sessions[username]
        if (active && (!sessionToken || active.sessionToken === sessionToken)) {
          delete state.sessions[username]
          await saveState(state)
          await forgetLearnerSession(username)
        }
        return sendJson(res, 200, { ok: true })
      }

      if (url === '/api/auth/update-exam') {
        const username = String(body.username ?? '').trim().toLowerCase()
        const sessionToken = String(body.sessionToken ?? '')
        const preferredExam = String(body.preferredExam ?? '').trim()
        const entry = state.directory[username]
        const active = state.sessions[username]
        if (entry && active && active.sessionToken === sessionToken && preferredExam) {
          entry.preferredExam = preferredExam
          entry.updatedAt = new Date().toISOString()
          await saveState(state)
          await mirrorLearnerAccount(entry)
        }
        return sendJson(res, 200, { ok: true })
      }

      if (url === '/api/auth/complete-onboarding') {
        const username = String(body.username ?? '').trim().toLowerCase()
        const email = String(body.email ?? '').trim().toLowerCase()
        const sessionToken = String(body.sessionToken ?? '')
        const exam = String(body.exam ?? '').trim()
        const stage = String(body.stage ?? '').trim()
        const dailyTime = String(body.dailyTime ?? '').trim()
        const studyLang = String(body.studyLang ?? '').trim()
        const entry = state.directory[username] || (email ? findEntryByEmail(state, email) : undefined)
        const active = entry ? state.sessions[entry.username] : undefined
        if (entry && (!active || active.sessionToken === sessionToken)) {
          entry.onboardingCompleted = true
          entry.onboardingPrefs = {
            exam: exam || entry.preferredExam,
            stage,
            dailyTime,
            studyLang,
            completedAt: new Date().toISOString(),
          }
          if (exam) entry.preferredExam = exam
          entry.updatedAt = new Date().toISOString()
          await saveState(state)
          await mirrorLearnerAccount(entry)
        }
        return sendJson(res, 200, { ok: true })
      }

      // Rename the signed-in account to a handle of the learner's choice. The
      // portal calls this when the RPC path created the account with the
      // Gmail-derived handle and the learner picked a different one.
      if (url === '/api/auth/update-username') {
        const currentUsername = normalizeUsername(body.username)
        const sessionToken = String(body.sessionToken ?? '')
        const nextUsername = normalizeUsername(body.newUsername)

        if (!USERNAME_PATTERN.test(nextUsername)) {
          return sendJson(res, 400, { ok: false, outcome: 'invalid_username', error: USERNAME_RULE_ERROR })
        }
        if (nextUsername === currentUsername) {
          return sendJson(res, 200, { ok: true, username: nextUsername })
        }

        const entry = state.directory[currentUsername]
        const platformSession = entry ? state.sessions[currentUsername] : null
        const authorisedInState = Boolean(
          entry && platformSession && platformSession.sessionToken === sessionToken,
        )

        let tableEntry = null
        let tableSession = null
        if (!authorisedInState) {
          tableSession = await readLearnerSessionFromTables(currentUsername)
          if (!tableSession || String(tableSession.session_token) !== sessionToken) {
            return sendJson(res, 403, {
              ok: false,
              error: 'Session is no longer active on this device.',
            })
          }
          tableEntry = await readLearnerFromTables(currentUsername)
          if (!tableEntry) {
            return sendJson(res, 404, { ok: false, error: 'Account not found.' })
          }
        }

        if (await isUsernameTaken(state, nextUsername, currentUsername)) {
          return sendJson(res, 409, {
            ok: false,
            outcome: 'username_taken',
            username: nextUsername,
            error: `@${nextUsername} is already taken. Please choose another username.`,
          })
        }

        if (authorisedInState) {
          renameAccountInState(state, entry, nextUsername)
          await saveState(state)
          await mirrorLearnerAccount(entry)
          return sendJson(res, 200, { ok: true, username: nextUsername })
        }

        // Account known only to the tables: rename there (learner_sessions follows
        // the directory row by cascade, the session token stays valid) and bring
        // platform state in sync so either auth path finds the account afterwards.
        await mirrorLearnerAccount({ ...tableEntry, username: nextUsername })
        const existing = findEntryByEmail(state, tableEntry.email)
        if (existing) {
          if (existing.username !== nextUsername) renameAccountInState(state, existing, nextUsername)
        } else {
          state.directory[nextUsername] = { ...tableEntry, username: nextUsername }
        }
        if (!state.sessions[nextUsername]) {
          state.sessions[nextUsername] = {
            username: nextUsername,
            deviceId: String(tableSession.device_id || 'unknown-device'),
            deviceLabel: String(tableSession.device_label || 'Browser'),
            sessionToken: String(tableSession.session_token),
            startedAt: tableSession.started_at || new Date().toISOString(),
            lastSeenAt: tableSession.last_seen_at || new Date().toISOString(),
          }
        }
        await saveState(state)
        return sendJson(res, 200, { ok: true, username: nextUsername })
      }

      return sendJson(res, 404, { error: 'Unknown auth endpoint' })
    } catch (err) {
      return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal auth error' })
    }
  }
}

export function authDirectoryPlugin() {
  const middleware = createAuthMiddleware()
  return {
    name: 'sabpadho-auth-directory',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}
