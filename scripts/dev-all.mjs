#!/usr/bin/env node
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VITE_BIN = path.resolve(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js')

const isPreview = process.argv.includes('--preview')
const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR

const ANSI = {
  reset: useColor ? '\x1b[0m' : '',
  bold: useColor ? '\x1b[1m' : '',
  cyan: useColor ? '\x1b[36m' : '',
  magenta: useColor ? '\x1b[35m' : '',
  dim: useColor ? '\x1b[2m' : '',
}

const APPS = isPreview
  ? [
      {
        name: 'web',
        color: ANSI.cyan,
        label: 'SabPadho Learner Portal (apps/web preview)',
        url: 'http://localhost:5173',
        args: ['preview', 'apps/web', '--config', 'apps/web/vite.config.ts', '--host', '0.0.0.0'],
      },
      {
        name: 'admin',
        color: ANSI.magenta,
        label: 'SabPadho Admin Console (apps/admin preview)',
        url: 'http://localhost:4174',
        args: [
          'preview',
          'apps/admin',
          '--config',
          'apps/admin/vite.config.ts',
          '--host',
          '0.0.0.0',
        ],
      },
    ]
  : [
      {
        name: 'web',
        color: ANSI.cyan,
        label: 'SabPadho Learner Portal (apps/web)',
        url: 'http://localhost:5173',
        args: ['apps/web', '--config', 'apps/web/vite.config.ts', '--host', '0.0.0.0'],
      },
      {
        name: 'admin',
        color: ANSI.magenta,
        label: 'SabPadho Admin Console (apps/admin)',
        url: 'http://localhost:5174',
        args: ['apps/admin', '--config', 'apps/admin/vite.config.ts', '--host', '0.0.0.0'],
      },
    ]

function pipePrefixed(stream, prefix, target) {
  let buffer = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk) => {
    buffer += chunk
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line.trim().length > 0) {
        target.write(`${prefix} ${line}\n`)
      }
    }
  })
  stream.on('end', () => {
    if (buffer.trim().length > 0) {
      target.write(`${prefix} ${buffer}\n`)
    }
  })
}

console.log(
  `\n${ANSI.bold}Starting all SabPadho workspace apps:${ANSI.reset}\n` +
    APPS.map(
      (app) =>
        `  ${app.color}[${app.name.padEnd(5)}]${ANSI.reset} ${app.label} ${ANSI.dim}→${ANSI.reset} ${app.url}`,
    ).join('\n') +
    '\n',
)

const children = []
let shuttingDown = false

function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children) {
    if (!child.killed) {
      try {
        child.kill('SIGTERM')
      } catch {
        // Ignore already-exited child
      }
    }
  }
  setTimeout(() => {
    for (const child of children) {
      if (!child.killed) {
        try {
          child.kill('SIGKILL')
        } catch {
          // Ignore
        }
      }
    }
    process.exit(exitCode)
  }, 400).unref()
}

for (const app of APPS) {
  const prefix = `${app.color}[${app.name.padEnd(5)}]${ANSI.reset}`
  const child = spawn(process.execPath, [VITE_BIN, ...app.args], {
    cwd: ROOT_DIR,
    env: {
      ...process.env,
      ...(useColor ? { FORCE_COLOR: '1' } : {}),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  pipePrefixed(child.stdout, prefix, process.stdout)
  pipePrefixed(child.stderr, prefix, process.stderr)

  child.on('error', (err) => {
    process.stderr.write(`${prefix} Failed to start: ${err.message}\n`)
    shutdown(1)
  })

  child.on('exit', (code, signal) => {
    if (shuttingDown) return
    const reason = signal ? `signal ${signal}` : `exit code ${code ?? 0}`
    process.stderr.write(`${prefix} Process stopped (${reason}). Shutting down...\n`)
    shutdown(code && code !== 0 ? code : 0)
  })

  children.push(child)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
process.on('SIGHUP', () => shutdown(0))
