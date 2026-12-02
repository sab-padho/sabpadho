import crypto from 'node:crypto'
import {
  learnerAuthStore,
  mirrorLearnerAccount,
  mirrorLearnerSession,
  forgetLearnerSession,
} from './stateStore.mjs'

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
        const username = rawEmail.slice(0, atIndex)
        const domain = rawEmail.slice(atIndex + 1)
        if (domain !== 'gmail.com') {
          return sendJson(res, 400, {
            outcome: 'invalid_email',
            error: 'Please use a @gmail.com Google account.',
          })
        }

        let entry = state.directory[username]
        let isNewUser = false

        if (!entry) {
          if (mode === 'signin') {
            return sendJson(res, 200, {
              outcome: 'not_found',
              username,
              email: rawEmail,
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
            status: 'Active',
            preferredExam,
            plan: 'Free plan',
            joined: now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          }
          state.directory[username] = entry
          await saveState(state)
        }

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
