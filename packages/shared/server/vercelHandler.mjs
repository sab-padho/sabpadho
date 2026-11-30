import { createPlatformMiddleware } from './platformApiPlugin.mjs'
import { createAuthMiddleware } from './authDirectoryPlugin.mjs'
import { describeStore } from './stateStore.mjs'

/**
 * Single entry point for the `/api/*` surface on serverless hosts.
 *
 * The two middlewares are the exact same handlers Vite mounts in development,
 * so behaviour is identical between `npm run dev` and a Vercel deployment.
 */

const platform = createPlatformMiddleware()
const auth = createAuthMiddleware()

let announced = false

function sendFallback(res) {
  if (res.writableEnded) return
  res.statusCode = 404
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify({ error: 'Unknown API endpoint.' }))
}

export default async function handler(req, res) {
  if (!announced) {
    announced = true
    console.log(`[sabpadho-api] state store: ${describeStore()}`)
  }

  const next = () => {}

  try {
    await platform(req, res, next)
    if (res.writableEnded) return
    await auth(req, res, next)
    if (res.writableEnded) return
    sendFallback(res)
  } catch (err) {
    if (res.writableEnded) return
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'API error' }))
  }
}
