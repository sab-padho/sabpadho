import fs from 'node:fs'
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
 *  - `file` — the local development fallback, writing to `.cache/` in the repo.
 *
 * The server key never reaches the browser: it is only read from non-`VITE_`
 * environment variables on the server.
 */

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const CACHE_DIR = path.join(REPO_ROOT, '.cache')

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

/** True when the process runs on a serverless host with an ephemeral filesystem. */
export const isServerlessRuntime = Boolean(
  process.env.VERCEL ||
    process.env.VERCEL_ENV ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NETLIFY,
)

/** Verifies the remote store answers; used by /api/health. */
export async function probeStore() {
  if (!isRemoteStore) {
    return {
      backend: 'file',
      persistent: !isServerlessRuntime,
      ok: !isServerlessRuntime,
      detail: isServerlessRuntime
        ? 'no server key: set SUPABASE_SECRET_KEY (sb_secret_…) or SUPABASE_SERVICE_ROLE_KEY, otherwise state is written to the ephemeral function filesystem'
        : 'local .cache files',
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

export function describeStore() {
  return isRemoteStore
    ? `supabase:${STATE_TABLE}`
    : `file:${path.relative(REPO_ROOT, CACHE_DIR)}`
}
