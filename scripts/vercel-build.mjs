#!/usr/bin/env node
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Vercel build for either app.
 *
 * Two Vercel projects share this repository: set VERCEL_APP=web (default) or
 * VERCEL_APP=admin and leave the project's Root Directory empty.
 *
 * The build writes a complete Build Output API v3 directory instead of relying
 * on the framework adapter plus the zero-config `api/` folder, because with a
 * custom build command the `api/` directory was silently not deployed and every
 * /api request fell through to a 404. Everything the runtime needs is produced
 * here:
 *
 *   .vercel/output/static/                  the built app
 *   .vercel/output/functions/api.func/      the platform API (self-contained ESM)
 *   .vercel/output/config.json              routes: /api/* -> function, SPA fallback
 */

const app = String(process.env.VERCEL_APP || 'web').trim().toLowerCase()
const target = app === 'admin' ? 'admin' : app === 'web' ? 'web' : null

if (!target) {
  console.error(`[vercel] Unknown VERCEL_APP "${app}". Use "web" or "admin".`)
  process.exit(1)
}

const root = process.cwd()
const source = path.join(root, 'apps', target, 'dist')
const output = path.join(root, '.vercel', 'output')
const serverSources = path.join(root, 'packages', 'shared', 'server')

const API_MODULES = [
  'vercelHandler.mjs',
  'platformApiPlugin.mjs',
  'authDirectoryPlugin.mjs',
  'stateStore.mjs',
  'questionImport.mjs',
]

console.log(`[vercel] building apps/${target}`)
execSync(`npm run ${target}:build`, { stdio: 'inherit', cwd: root })

if (!fs.existsSync(path.join(source, 'index.html'))) {
  console.error(`[vercel] expected ${path.join(source, 'index.html')} — build produced nothing.`)
  process.exit(1)
}

// ---------------------------------------------------------------------------
// 1. Static output
// ---------------------------------------------------------------------------
fs.rmSync(output, { recursive: true, force: true })
fs.mkdirSync(output, { recursive: true })
fs.cpSync(source, path.join(output, 'static'), { recursive: true })

// ---------------------------------------------------------------------------
// 2. API function (self-contained: Node built-ins and the four local modules)
// ---------------------------------------------------------------------------
const functionDir = path.join(output, 'functions', 'api.func')
fs.mkdirSync(functionDir, { recursive: true })

for (const file of API_MODULES) {
  fs.copyFileSync(path.join(serverSources, file), path.join(functionDir, file))
}

fs.writeFileSync(
  path.join(functionDir, 'package.json'),
  `${JSON.stringify({ name: 'sabpadho-api', private: true, type: 'module' }, null, 2)}\n`,
)

fs.writeFileSync(
  path.join(functionDir, 'index.mjs'),
  "export { default } from './vercelHandler.mjs'\n",
)

fs.writeFileSync(
  path.join(functionDir, '.vc-config.json'),
  `${JSON.stringify(
    {
      runtime: 'nodejs22.x',
      handler: 'index.mjs',
      launcherType: 'Nodejs',
      shouldAddHelpers: true,
      maxDuration: 60,
      memory: 1024,
    },
    null,
    2,
  )}\n`,
)

// ---------------------------------------------------------------------------
// 3. Routes
// ---------------------------------------------------------------------------
fs.writeFileSync(
  path.join(output, 'config.json'),
  `${JSON.stringify(
    {
      version: 3,
      routes: [
        { src: '^/api/(.*)$', dest: '/api' },
        { handle: 'filesystem' },
        { src: '^/(.*)$', dest: '/index.html' },
      ],
    },
    null,
    2,
  )}\n`,
)

console.log(`[vercel] ${target}: static + api -> .vercel/output`)
