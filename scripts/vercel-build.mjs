#!/usr/bin/env node
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Vercel builds one app per project. Set VERCEL_APP=web (default) or
 * VERCEL_APP=admin on the project, and this script builds that app and copies
 * its output to `dist/`, which is the output directory in vercel.json.
 *
 * Both projects can therefore share the repository root (Root Directory empty),
 * which also keeps the shared `/api` functions and packages/shared in scope.
 */

const app = String(process.env.VERCEL_APP || 'web').trim().toLowerCase()
const target = app === 'admin' ? 'admin' : app === 'web' ? 'web' : null

if (!target) {
  console.error(`[vercel] Unknown VERCEL_APP "${app}". Use "web" or "admin".`)
  process.exit(1)
}

const root = process.cwd()
const source = path.join(root, 'apps', target, 'dist')
const out = path.join(root, 'dist')

console.log(`[vercel] building apps/${target}`)
execSync(`npm run ${target}:build`, { stdio: 'inherit', cwd: root })

if (!fs.existsSync(source)) {
  console.error(`[vercel] expected build output at ${source}, found nothing.`)
  process.exit(1)
}

fs.rmSync(out, { recursive: true, force: true })
fs.cpSync(source, out, { recursive: true })
console.log(`[vercel] apps/${target}/dist -> dist`)
