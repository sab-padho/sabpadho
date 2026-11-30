#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

/**
 * Sets a staff password in the platform store, without needing a signed-in session.
 *
 *   node scripts/set-admin-password.mjs <newPassword> [username]
 *     (username defaults to SUPER_ADMIN_USERNAME, else superadmin@sabpadho.com)
 *   node --env-file=.env scripts/set-admin-password.mjs <newPassword>
 *
 * With SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in the environment (or in .env)
 * it writes the shared platform_state row, i.e. the deployment the console talks
 * to. Without them it edits the local .cache file used by `npm run dev`.
 *
 * Every active session for the account is revoked, so a leaked token stops
 * working as soon as the password is rotated.
 */

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')

function loadDotEnv() {
  const file = path.join(repoRoot, '.env')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!match) continue
    const [, key, rawValue] = match
    if (process.env[key]) continue
    process.env[key] = rawValue.replace(/^['"]|['"]$/g, '')
  }
}

loadDotEnv()

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'))
if (args.length === 0) {
  console.error('Usage: node scripts/set-admin-password.mjs <newPassword> [username]')
  process.exit(1)
}

const password = args[0]
// Defaults to the configured super admin (SUPER_ADMIN_USERNAME), which is the
// address the API itself bootstraps.
const username = (args[1] || SUPER_ADMIN_USERNAME).trim().toLowerCase()

if (password.length < 8) {
  console.error('Password must be at least 8 characters.')
  process.exit(1)
}

const { platformStore, describeStore } = await import('../packages/shared/server/stateStore.mjs')
const { hashPassword, SUPER_ADMIN_USERNAME } = await import(
  '../packages/shared/server/platformApiPlugin.mjs'
)

const state = await platformStore.load()
if (!state || typeof state !== 'object' || !state.staff) {
  console.error('No platform state found — boot the API once (or run `npm run dev`) first.')
  process.exit(1)
}

const account = state.staff[username]
if (!account) {
  console.error(`No staff account "${username}". Accounts: ${Object.keys(state.staff).join(', ')}`)
  process.exit(1)
}

account.passwordHash = hashPassword(password)
account.mustChangePassword = false
account.updatedAt = new Date().toISOString()
account.passwordChangedAt = account.updatedAt

const revoked = Object.keys(state.staffTokens || {}).length
state.staffTokens = {}

await platformStore.save(state)

console.log(`store:        ${describeStore()}`)
console.log(`account:      ${username} (${account.role})`)
console.log(`password:     updated`)
console.log(`sessions:     ${revoked} revoked`)
