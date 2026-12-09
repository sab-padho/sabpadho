import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Durable state for the platform API.
 *
 * Two backends, chosen at runtime:
 *
 *  - `supabase` — used when SUPABASE_URL and a server key are both available in
 *    the server environment. The key is SUPABASE_SECRET_KEY (the current
 *    `sb_secret_…` key) or SUPABASE_SERVICE_ROLE_KEY (the legacy JWT). State lives in the `platform_state`
 *    table (see database/migrations/..._011_platform_state_store.sql) as one
 *    JSON document per key. This is what makes the API work on serverless hosts
 *    such as Vercel, where the filesystem is read-only and per-invocation.
 *  - `file` — the fallback when no server key is configured. In a checkout it
 *    writes to `.cache/` in the repo; in a serverless bundle (no repo around
 *    the module) it writes to a folder under the OS temp directory, the only
 *    writable location, which lives as long as one warm instance.
 *
 * The server key never reaches the browser: it is only read from non-`VITE_`
 * environment variables on the server.
 */

/** True when the process runs on a serverless host with an ephemeral filesystem. */
export const isServerlessRuntime = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NETLIFY,
)

/**
 * Repository root when this module runs from a checkout, `null` otherwise.
 *
 * Serverless builds copy this file next to the handler (Vercel:
 * `/var/task/api.func/`), so walking up three levels lands on `/` rather than
 * on a repository — and `/.cache` is not a directory a function can create.
 */
const REPO_ROOT = (() => {
  const candidate = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
  try {
    return fs.existsSync(path.join(candidate, 'package.json')) ? candidate : null
  } catch {
    return null
  }
})()

const EPHEMERAL_CACHE_DIR = path.join(os.tmpdir(), 'sabpadho-cache')
const CACHE_DIR =
  REPO_ROOT && !isServerlessRuntime ? path.join(REPO_ROOT, '.cache') : EPHEMERAL_CACHE_DIR

/** Human-readable location of the file backend: relative to the repo, or absolute. */
function describeFileLocation() {
  return REPO_ROOT ? path.relative(REPO_ROOT, CACHE_DIR) : CACHE_DIR
}

function readEnv(...names) {
  for (const name of names) {
    const value = process.env[name]
    if (value && String(value).trim()) return String(value).trim()
  }
  return ''
}

const SUPABASE_URL = readEnv('SUPABASE_URL', 'VITE_SUPABASE_URL').replace(/\/+$/, '')
const SUPABASE_SERVICE_KEY = readEnv(
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SERVICE_KEY',
  'SUPABASE_SECRET_KEY',
)
const STATE_TABLE = readEnv('SUPABASE_STATE_TABLE') || 'platform_state'

export const storeBackend = SUPABASE_URL && SUPABASE_SERVICE_KEY ? 'supabase' : 'file'
const SERVER_KEY_IS_JWT = SUPABASE_SERVICE_KEY.split('.').length === 3
export const isRemoteStore = storeBackend === 'supabase'

/** Verifies the remote store answers; used by /api/health. */
export async function probeStore() {
  if (!isRemoteStore) {
    return {
      backend: 'file',
      persistent: !isServerlessRuntime,
      ok: !isServerlessRuntime,
      detail: isServerlessRuntime
        ? `no server key: set SUPABASE_SECRET_KEY (sb_secret_…) or SUPABASE_SERVICE_ROLE_KEY; until then state is written to the ephemeral filesystem (${CACHE_DIR}) and lost on every cold start`
        : `local ${describeFileLocation()} files`,
    }
  }
  try {
    await readRemote('platform')
    return { backend: 'supabase', persistent: true, ok: true, detail: `table ${STATE_TABLE} reachable` }
  } catch (err) {
    return {
      backend: 'supabase',
      persistent: true,
      ok: false,
      detail: String(err?.message || err),
    }
  }
}

const warned = new Set()

function warn(message) {
  // Serverless hosts log every invocation; report each distinct problem once.
  if (warned.has(message)) return
  warned.add(message)
  console.warn(`[sabpadho-store] ${message}`)
}

/**
 * PostgREST takes the database role from the API key. `sb_secret_…` keys are
 * opaque — sending one as a Bearer token is pointless and can be rejected as a
 * malformed JWT, so the Authorization header is only added for legacy
 * service-role keys, which are JWTs.
 */
function serverKeyHeaders(extra = {}) {
  const headers = { apikey: SUPABASE_SERVICE_KEY, ...extra }
  if (SERVER_KEY_IS_JWT) headers.Authorization = `Bearer ${SUPABASE_SERVICE_KEY}`
  return headers
}

async function readRemote(key) {
  const url = `${SUPABASE_URL}/rest/v1/${STATE_TABLE}?key=eq.${encodeURIComponent(key)}&select=value`
  const response = await fetch(url, {
    headers: serverKeyHeaders({ Accept: 'application/json' }),
  })
  if (!response.ok) {
    throw new Error(`read ${key} failed with ${response.status} ${await response.text()}`)
  }
  const rows = await response.json()
  if (!Array.isArray(rows) || rows.length === 0) return null
  return rows[0]?.value ?? null
}

async function writeRemote(key, value) {
  const url = `${SUPABASE_URL}/rest/v1/${STATE_TABLE}?on_conflict=key`
  const response = await fetch(url, {
    method: 'POST',
    headers: serverKeyHeaders({
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify([{ key, value, updated_at: new Date().toISOString() }]),
  })
  if (!response.ok) {
    throw new Error(`write ${key} failed with ${response.status} ${await response.text()}`)
  }
}

function readFileStore(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'))
    }
  } catch (err) {
    warn(`could not read ${path.basename(filePath)}: ${err?.message || err}`)
  }
  return null
}

function writeFileStore(filePath, value) {
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf8')
  } catch (err) {
    warn(`could not write ${path.basename(filePath)}: ${err?.message || err}`)
  }
}

/**
 * Creates a lazily-initialised JSON document store.
 *
 * `fallback` is called when neither backend has a document yet; the result is
 * persisted immediately so the first writer wins and later requests read it
 * back instead of re-seeding.
 */
export function createStore({ key, fileName, fallback }) {
  const filePath = path.join(CACHE_DIR, fileName)

  async function save(value) {
    if (isRemoteStore) {
      try {
        await writeRemote(key, value)
        return
      } catch (err) {
        warn(`${err?.message || err} — falling back to the local cache file`)
      }
    }
    writeFileStore(filePath, value)
  }

  async function load() {
    let stored = null
    if (isRemoteStore) {
      try {
        stored = await readRemote(key)
      } catch (err) {
        warn(`${err?.message || err} — falling back to the local cache file`)
      }
    }
    if (stored == null) stored = readFileStore(filePath)
    if (stored == null) {
      const initial = fallback()
      await save(initial)
      return initial
    }
    return stored
  }

  return { load, save, key, filePath }
}

export const platformStore = createStore({
  key: 'platform',
  fileName: 'sabpadho-platform.json',
  fallback: () => ({}),
})

export const learnerAuthStore = createStore({
  key: 'learner_auth',
  fileName: 'sabpadho-auth-directory.json',
  fallback: () => ({ directory: {}, sessions: {} }),
})

/**
 * Mirrors the Razorpay settings into public.payment_gateway_configs so the
 * learner portal can read them with the anon key through
 * get_public_razorpay_config() (migration 012). Best effort: a missing table or
 * key must not fail the admin request.
 */
export async function mirrorPaymentGatewayConfig(rzp) {
  if (!isRemoteStore || !rzp) return
  const row = {
    provider: 'razorpay',
    enabled: Boolean(rzp.enabled),
    mode: rzp.mode === 'live' ? 'live' : 'test',
    key_id: rzp.keyId || '',
    key_secret: rzp.keySecret || '',
    webhook_secret: rzp.webhookSecret || '',
    currency: rzp.currency || 'INR',
    auto_capture: rzp.autoCapture !== false,
    brand_name: rzp.brandName || 'SabPadho',
    checkout_description: rzp.checkoutDescription || '',
    theme_color: rzp.themeColor || '#5b4585',
    support_email: rzp.supportEmail || '',
    support_phone: rzp.supportPhone || '',
    allowed_methods: rzp.allowedMethods || {},
    webhook_events: Array.isArray(rzp.webhookEvents) ? rzp.webhookEvents : [],
    updated_by: rzp.updatedBy || null,
    updated_at: new Date().toISOString(),
  }

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/payment_gateway_configs?on_conflict=provider`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_SERVICE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify([row]),
      },
    )
    if (!response.ok) {
      throw new Error(`${response.status} ${await response.text()}`)
    }
  } catch (err) {
    warn(`could not mirror razorpay settings: ${err?.message || err}`)
  }
}

// ---------------------------------------------------------------------------
// Exam catalog: admin-created tracks are mirrored into the queryable catalog table.
// The admin browser uses a custom session and may not have a Supabase Auth JWT, so
// use the server-only key instead of relying on a best-effort browser upsert.
export async function syncExamsToTable(exams) {
  if (!isRemoteStore) return { synced: false, count: Array.isArray(exams) ? exams.length : 0 }
  const list = Array.isArray(exams) ? exams : []
  if (!list.length) return { synced: true, count: 0 }
  const rows = list.map((exam, index) => ({
    id: String(exam.id),
    label: String(exam.label || exam.id),
    short_label: String(exam.shortLabel || exam.label || exam.id),
    tagline_en: String(exam.tagline || ''),
    tagline_hi: String(exam.taglineHi || ''),
    target_display: String(exam.targetDisplay || ''),
    target_date: String(exam.targetDate || ''),
    days_to_exam: Number(exam.daysToExam ?? 90),
    subjects: Array.isArray(exam.subjects) ? exam.subjects.map(String) : [],
    questions_count: Number(exam.questionsCount ?? 100),
    duration_minutes: Number(exam.durationMinutes ?? 60),
    sections_count: Number(exam.sectionsCount ?? 4),
    positive_marks: Number(exam.positiveMarks ?? 2),
    negative_marks: Number(exam.negativeMarks ?? 0.5),
    status: ['Published', 'Draft', 'Archived'].includes(exam.status) ? exam.status : 'Published',
    sort_order: index,
    updated_at: exam.updated || new Date().toISOString(),
  }))
  await rest('exams?on_conflict=id', {
    method: 'POST',
    body: rows,
    prefer: 'resolution=merge-duplicates,return=minimal',
  })
  return { synced: true, count: rows.length }
}

/** Server-authoritative taxonomy for exam-level AI classification and save validation. */
export async function readQuestionImportCurriculum() {
  if (!isRemoteStore) return null
  const [subjects, chapters] = await Promise.all([
    rest('subjects?select=id,name_en,exams,status&limit=10000'),
    rest('chapters?select=id,subject_id,title_en,exams,status&limit=10000'),
  ])
  return { subjects: subjects || [], chapters: chapters || [] }
}

/** Insert only the reviewed import batch, never replace unrelated question-bank rows. */
export async function insertImportedQuestions(rows) {
  if (!isRemoteStore) return { synced: false, count: rows.length }
  // A single PostgREST insert is transactional: an invalid FK rejects the whole batch.
  await rest('questions', {
    method: 'POST',
    body: rows,
    prefer: 'return=minimal',
  })
  return { synced: true, count: rows.length }
}

/**
 * Mirrors the complete admin mock catalog into public.mock_tests. Question IDs
 * stay with their section in the JSONB `sections` column, for example
 * `{ id, subjectIds, questionIds, minutes, marksPerQuestion }`.
 */
export async function syncMocksToTable(mocks) {
  if (!isRemoteStore) return { synced: false, count: Array.isArray(mocks) ? mocks.length : 0 }
  const list = Array.isArray(mocks) ? mocks : []
  const rows = list.map((mock) => {
    const sections = Array.isArray(mock.sectionDetails) ? mock.sectionDetails : []
    const questions = sections.length
      ? sections.reduce(
          (sum, section) => sum + (Array.isArray(section.questionIds) ? section.questionIds.length : 0),
          0,
        )
      : Number(mock.questions ?? 0)
    const marks = sections.length
      ? sections.reduce((sum, section) => {
          const count = Array.isArray(section.questionIds) ? section.questionIds.length : 0
          return sum + count * Number(section.marksPerQuestion ?? 2)
        }, 0)
      : Number(mock.totalMarks ?? 0)
    return {
      id: String(mock.id),
      title: String(mock.title || mock.id),
      exam: String(mock.exam || ''),
      kind: ['Full length', 'Sectional', 'Mini'].includes(mock.kind) ? mock.kind : 'Full length',
      learner_status: ['available', 'scheduled', 'completed'].includes(mock.learnerStatus)
        ? mock.learnerStatus
        : 'available',
      status: ['Published', 'Draft', 'Archived'].includes(mock.status) ? mock.status : 'Published',
      duration_minutes: Number(mock.minutes ?? 60),
      total_questions: questions,
      total_marks: Math.round(marks),
      sections,
      description_en: String(mock.descriptionEn || ''),
      description_hi: String(mock.descriptionHi || ''),
      opens_on: mock.opensOn || null,
      attempts: Number(mock.attempts ?? 0),
      avg_score: Number(mock.avgScore ?? 0),
      updated_at: mock.updated || new Date().toISOString(),
    }
  })

  if (rows.length) {
    await rest('mock_tests?on_conflict=id', {
      method: 'POST',
      body: rows,
      prefer: 'resolution=merge-duplicates,return=minimal',
    })
  }

  // The request contains the full catalog, so remove rows explicitly deleted in admin.
  const existing = await rest('mock_tests?select=id')
  const wanted = new Set(rows.map((row) => row.id))
  const removed = (Array.isArray(existing) ? existing : [])
    .map((row) => String(row.id))
    .filter((id) => !wanted.has(id))
  await Promise.all(removed.map((id) => rest(`mock_tests?${eqFilter('id', id)}`, { method: 'DELETE' })))
  return { synced: true, count: rows.length }
}

// ---------------------------------------------------------------------------
// Learner accounts: projection into the Supabase tables
// ---------------------------------------------------------------------------
//
// The portal's primary auth path is the `learner_*` RPCs (migration 006), which
// write `learners`, `password_directory` and `learner_sessions` straight from
// the browser. When those RPCs are missing or not executable by anon, the
// portal falls back to /api/auth/*, whose state lives in platform_state
// (`learner_auth`). The helpers below project that fallback into the same
// tables, so the database holds the same account, password flag and active
// session whichever path ran. They write to the tables directly rather than
// through the RPCs on purpose: the fallback only runs because the RPCs are
// unavailable. Best effort — a failure is logged once and never fails the
// auth request. No-ops for the local file backend.

async function rest(path, { method = 'GET', body, prefer } = {}) {
  const headers = serverKeyHeaders({ Accept: 'application/json' })
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (prefer) headers.Prefer = prefer
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error(`${method} ${path.split('?')[0]} -> ${response.status} ${await response.text()}`)
  }
  const text = await response.text()
  return text ? JSON.parse(text) : null
}

export async function recordAdminAiUploadUsage(event) {
  if (!isRemoteStore) return null
  const rows = await rest('admin_ai_upload_usage', {
    method: 'POST',
    body: event,
    prefer: 'return=representation',
  })
  return Array.isArray(rows) ? rows[0] ?? null : rows
}

export async function listAdminAiUploadUsage(limit = 250) {
  if (!isRemoteStore) return []
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 250)))
  const rows = await rest(`admin_ai_upload_usage?select=*&order=created_at.desc&limit=${safeLimit}`)
  return Array.isArray(rows) ? rows : []
}

const eqFilter = (column, value) => `${column}=eq.${encodeURIComponent(value)}`

/**
 * Upserts the `password_directory` row. Keyed by `learner_id` rather than by
 * username so that a rename updates the existing row in place — its primary
 * key is the username, and `learner_sessions.username` cascades from it.
 */
async function upsertLearnerDirectory(learnerId, username, email, entry) {
  const row = {
    username,
    learner_id: learnerId,
    email,
    password_hash: entry.passwordHash || null,
    password_set: Boolean(entry.passwordSet && entry.passwordHash),
    updated_at: new Date().toISOString(),
  }
  const updated = await rest(`password_directory?${eqFilter('learner_id', learnerId)}&select=username`, {
    method: 'PATCH',
    body: row,
    prefer: 'return=representation',
  })
  if (Array.isArray(updated) && updated.length > 0) return
  await rest('password_directory', { method: 'POST', body: [row], prefer: 'return=minimal' })
}

/**
 * Upserts the `learners` and `password_directory` rows for a platform-state
 * directory entry and resolves the `learners.id` both rows share — an account
 * first created by the RPC path keeps its original id. The username travels
 * with the entry, so a renamed account is renamed here too (one active
 * `learner_sessions` row follows by cascade). `status` is admin-owned and
 * therefore only set on insert.
 */
export async function mirrorLearnerAccount(entry) {
  if (!isRemoteStore || !entry?.email) return entry?.id || null
  const email = String(entry.email).trim().toLowerCase()
  const username = String(entry.username || email.split('@')[0]).trim().toLowerCase()
  const profile = {
    username,
    name: entry.name || username,
    preferred_exam: entry.preferredExam || 'SSC CGL',
    plan: entry.plan || 'Free plan',
    last_active_at: new Date().toISOString(),
  }
  try {
    const existing = await rest(`learners?select=id&${eqFilter('email', email)}`)
    let learnerId = entry.id || null
    if (Array.isArray(existing) && existing.length > 0) {
      learnerId = String(existing[0].id)
      await rest(`learners?${eqFilter('id', learnerId)}`, {
        method: 'PATCH',
        body: profile,
        prefer: 'return=minimal',
      })
    } else {
      if (!learnerId) learnerId = `L-${Math.floor(1000 + Math.random() * 9000)}`
      await rest('learners', {
        method: 'POST',
        body: [
          { id: learnerId, username, email, auth_provider: 'google', status: 'Active', ...profile },
        ],
        prefer: 'return=minimal',
      })
    }
    await upsertLearnerDirectory(learnerId, username, email, entry)
    return learnerId
  } catch (err) {
    warn(`could not mirror learner account ${username}: ${err?.message || err}`)
    return entry?.id || null
  }
}

/** Upserts the account's single active `learner_sessions` row. */
export async function mirrorLearnerSession(session, learnerId) {
  if (!isRemoteStore || !session?.username || !learnerId) return
  const username = String(session.username).trim().toLowerCase()
  const now = new Date().toISOString()
  try {
    await rest('learner_sessions?on_conflict=username', {
      method: 'POST',
      body: [
        {
          username,
          learner_id: learnerId,
          device_id: session.deviceId || 'unknown-device',
          device_label: session.deviceLabel || 'Browser',
          session_token: session.sessionToken || '',
          started_at: session.startedAt || now,
          last_seen_at: session.lastSeenAt || session.startedAt || now,
        },
      ],
      prefer: 'resolution=merge-duplicates,return=minimal',
    })
  } catch (err) {
    warn(`could not mirror learner session ${username}: ${err?.message || err}`)
  }
}

/** Removes the `learner_sessions` row when the portal signs the account out. */
export async function forgetLearnerSession(username) {
  if (!isRemoteStore || !username) return
  const handle = String(username).trim().toLowerCase()
  try {
    await rest(`learner_sessions?${eqFilter('username', handle)}`, {
      method: 'DELETE',
      prefer: 'return=minimal',
    })
  } catch (err) {
    warn(`could not remove learner session ${handle}: ${err?.message || err}`)
  }
}

/** True when `username` already belongs to an account in the Supabase tables. */
export async function isUsernameTakenInTables(username) {
  if (!isRemoteStore || !username) return false
  const handle = String(username).trim().toLowerCase()
  try {
    const [directoryRows, learnerRows] = await Promise.all([
      rest(`password_directory?select=username&${eqFilter('username', handle)}`),
      rest(`learners?select=id&${eqFilter('username', handle)}`),
    ])
    return (
      (Array.isArray(directoryRows) && directoryRows.length > 0) ||
      (Array.isArray(learnerRows) && learnerRows.length > 0)
    )
  } catch (err) {
    warn(`could not check username ${handle}: ${err?.message || err}`)
    return false
  }
}

/** The active `learner_sessions` row for `username`, or null. */
export async function readLearnerSessionFromTables(username) {
  if (!isRemoteStore || !username) return null
  const handle = String(username).trim().toLowerCase()
  try {
    const rows = await rest(`learner_sessions?select=*&${eqFilter('username', handle)}`)
    return Array.isArray(rows) && rows[0] ? rows[0] : null
  } catch (err) {
    warn(`could not read learner session ${handle}: ${err?.message || err}`)
    return null
  }
}

/**
 * Account details for `username` from the tables, shaped like a platform-state
 * directory entry — for accounts the RPC path created, which the platform
 * state has never seen.
 */
export async function readLearnerFromTables(username) {
  if (!isRemoteStore || !username) return null
  const handle = String(username).trim().toLowerCase()
  try {
    const directory = await rest(`password_directory?select=*&${eqFilter('username', handle)}`)
    const dir = Array.isArray(directory) && directory[0] ? directory[0] : null
    if (!dir) return null
    const learners = await rest(`learners?select=*&${eqFilter('id', String(dir.learner_id))}`)
    const learner = Array.isArray(learners) && learners[0] ? learners[0] : {}
    return {
      id: String(dir.learner_id),
      username: handle,
      name: learner.name || handle,
      email: String(dir.email || '').toLowerCase(),
      passwordHash: dir.password_hash || null,
      passwordSet: Boolean(dir.password_set),
      status: learner.status || 'Active',
      preferredExam: learner.preferred_exam || 'SSC CGL',
      plan: learner.plan || 'Free plan',
      createdAt: dir.created_at || learner.joined_at || new Date().toISOString(),
      updatedAt: dir.updated_at || new Date().toISOString(),
    }
  } catch (err) {
    warn(`could not read learner ${handle}: ${err?.message || err}`)
    return null
  }
}

export function describeStore() {
  if (isRemoteStore) return `supabase:${STATE_TABLE}`
  return `file:${describeFileLocation()}${isServerlessRuntime ? ' (ephemeral)' : ''}`
}

/**
 * Operator-facing explanation for a deployment that cannot keep state, or ''
 * when the store is durable. Logged once per cold start by the API handler so
 * the function log says what to configure, not only where a write failed.
 *
 * This is the misconfiguration behind "sign-up answers ok, then the session is
 * reported invalid a second later": the account was written to a temp folder
 * on one instance and the next request landed on another.
 */
export function storeNotice() {
  if (isRemoteStore || !isServerlessRuntime) return ''
  return (
    'state is NOT persistent — SUPABASE_SECRET_KEY (sb_secret_…) or SUPABASE_SERVICE_ROLE_KEY ' +
    'is not set in this deployment. Sign-up and sign-in will answer ok, but accounts and sessions ' +
    `are kept in ${CACHE_DIR}, which disappears on the next cold start, so a later request on ` +
    'another instance finds no session and reports it invalid. Add the key under Vercel → ' +
    'Project → Settings → Environment Variables (Production and Preview) and redeploy.'
  )
}
