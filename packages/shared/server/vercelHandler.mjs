import { createPlatformMiddleware, SUPER_ADMIN_USERNAME } from './platformApiPlugin.mjs'
import { createAuthMiddleware } from './authDirectoryPlugin.mjs'
import { describeStore, probeStore, isRemoteStore, isServerlessRuntime, storeNotice } from './stateStore.mjs'

/**
 * Single entry point for the `/api/*` surface on serverless hosts.
 *
 * The two middlewares are the exact same handlers Vite mounts in development,
 * so behaviour is identical between `npm run dev` and a Vercel deployment.
 *
 * The build (`scripts/vercel-build.mjs`) routes `/api/*` to this function. Some
 * hosts report the rewritten destination on `req.url`; the original path is
 * then recovered from the headers they add.
 */

const platform = createPlatformMiddleware()
const auth = createAuthMiddleware()

let announced = false

function resolveUrl(req) {
  const current = String(req.url || '')
  const header =
    req.headers['x-vercel-original-path'] ||
    req.headers['x-original-url'] ||
    req.headers['x-rewrite-url'] ||
    req.headers['x-invoke-path'] ||
    ''

  const original = typeof header === 'string' ? header : ''
  if (original.startsWith('/api/')) return original
  if (current === '/api' || current === '/api/' || !current) {
    return original || current
  }
  return current
}

function sendJson(res, statusCode, payload) {
  if (res.writableEnded) return
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

/**
 * Runs the public catalogue endpoint in-process and reports the result, so a
 * deployment can be checked without a browser: /api/health?probe=1
 */
async function probeCatalogue() {
  const captured = { status: 0, body: '' }
  const fakeRes = {
    statusCode: 200,
    writableEnded: false,
    setHeader() {},
    end(chunk) {
      this.writableEnded = true
      captured.status = this.statusCode
      captured.body = String(chunk ?? '').slice(0, 300)
    },
  }
  const fakeReq = { method: 'GET', url: '/api/platform/catalog', headers: {} }

  try {
    await platform(fakeReq, fakeRes, () => {})
  } catch (err) {
    return { ok: false, error: String(err?.stack || err) }
  }

  return {
    ok: captured.status === 200,
    status: captured.status,
    body: captured.body,
  }
}

export default async function handler(req, res) {
  if (!announced) {
    announced = true
    console.log(`[sabpadho-api] state store: ${describeStore()}`)
    const notice = storeNotice()
    if (notice) console.error(`[sabpadho-api] ${notice}`)
  }

  req.url = resolveUrl(req)

  if (req.url.split('?')[0] === '/api/health') {
    const store = await probeStore()
    const wantsProbe = /(?:^|[?&])probe=1(?:&|$)/.test(req.url)
    return sendJson(res, 200, {
      ok: true,
      store: describeStore(),
      persistence: store,
      // Identity and password source of the super admin; never the password itself.
      superAdminUsername: SUPER_ADMIN_USERNAME,
      superAdminBootstrap: String(process.env.SUPER_ADMIN_PASSWORD || '').trim()
        ? 'SUPER_ADMIN_PASSWORD'
        : isRemoteStore || isServerlessRuntime
          ? 'generated-and-logged-on-first-boot'
          : 'default-dev-password',
      catalogue: wantsProbe ? await probeCatalogue() : undefined,
      time: new Date().toISOString(),
    })
  }

  const next = () => {}

  try {
    await platform(req, res, next)
    if (res.writableEnded) return
    await auth(req, res, next)
    if (res.writableEnded) return
    sendJson(res, 404, { error: 'Unknown API endpoint.', path: req.url.split('?')[0] })
  } catch (err) {
    if (res.writableEnded) return
    console.error('[sabpadho-api] unhandled error', err)
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'API error' })
  }
}
