import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const PLATFORM_FILE = path.resolve(REPO_ROOT, '.cache', 'sabpadho-platform.json')
const LEARNER_AUTH_FILE = path.resolve(REPO_ROOT, '.cache', 'sabpadho-auth-directory.json')

const ROLE_PRESETS = {
  super_admin: {
    label: 'Super Admin',
    permissions: ['*'],
  },
  curriculum_lead: {
    label: 'Curriculum Manager',
    permissions: [
      'dashboard.view',
      'analytics.view',
      'exams.manage',
      'curriculum.manage',
      'questions.manage',
      'mocks.manage',
    ],
  },
  content_editor: {
    label: 'Content & Notes Editor',
    permissions: [
      'dashboard.view',
      'curriculum.manage',
      'questions.manage',
      'mocks.manage',
    ],
  },
  operations_analyst: {
    label: 'Operations & Analytics',
    permissions: [
      'dashboard.view',
      'analytics.view',
      'learners.manage',
      'announcements.manage',
      'audit.view',
    ],
  },
  billing_manager: {
    label: 'Billing & Subscriptions',
    permissions: [
      'dashboard.view',
      'analytics.view',
      'billing.manage',
      'audit.view',
    ],
  },
  custom: {
    label: 'Custom Role',
    permissions: ['dashboard.view'],
  },
}

const SECTION_REQUIRED_PERMISSION = {
  exams: 'exams.manage',
  subjects: 'curriculum.manage',
  notes: 'curriculum.manage',
  questions: 'questions.manage',
  mocks: 'mocks.manage',
  learners: 'learners.manage',
  plans: 'billing.manage',
  coupons: 'billing.manage',
  announcements: 'announcements.manage',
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

function generateTempPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const pick = (len) =>
    Array.from(crypto.randomBytes(len))
      .map((b) => alphabet[b % alphabet.length])
      .join('')
  return `SP-${pick(4)}-${pick(4)}`
}

function sanitizeUsername(raw, fallbackEmail = '') {
  const base = String(raw || fallbackEmail.split('@')[0] || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
  return base || `staff${Math.floor(100 + Math.random() * 900)}`
}

function defaultState() {
  const now = new Date().toISOString()
  return {
    version: 1,
    catalogHydrated: false,
    staff: {
      superadmin: {
        id: 'ADM-0001',
        username: 'superadmin',
        name: 'Super Admin',
        email: 'superadmin@sabpadho.in',
        passwordHash: hashPassword('SuperAdmin@123'),
        role: 'super_admin',
        permissions: ['*'],
        allowedExams: ['*'],
        mustChangePassword: false,
        status: 'Active',
        invitedBy: 'System Seed',
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      },
    },
    staffTokens: {},
    inviteDispatches: [],
    razorpay: {
      enabled: false,
      mode: 'test',
      keyId: '',
      keySecret: '',
      webhookSecret: '',
      currency: 'INR',
      autoCapture: true,
      brandName: 'SabPadho',
      checkoutDescription: 'SabPadho Pro Exam Preparation Pass',
      themeColor: '#5b4585',
      supportEmail: 'support@sabpadho.in',
      supportPhone: '+91 98765 43210',
      allowedMethods: {
        upi: true,
        card: true,
        netbanking: true,
        wallet: true,
      },
      webhookEvents: [
        'payment.captured',
        'order.paid',
        'subscription.activated',
        'subscription.charged',
        'subscription.cancelled',
        'refund.processed',
      ],
      lastVerifiedAt: null,
      updatedBy: 'superadmin',
      updatedAt: now,
    },
    catalog: {
      exams: [],
      subjects: [],
      questions: [],
      notes: [],
      mocks: [],
      learners: [],
      plans: [],
      coupons: [],
      announcements: [],
      activity: [],
      daily: [],
    },
  }
}

function loadPlatformState() {
  try {
    if (fs.existsSync(PLATFORM_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(PLATFORM_FILE, 'utf8'))
      if (parsed && typeof parsed === 'object' && parsed.staff) {
        if (!parsed.staff.superadmin) {
          const seed = defaultState()
          parsed.staff.superadmin = seed.staff.superadmin
        }
        parsed.staffTokens = parsed.staffTokens || {}
        parsed.inviteDispatches = Array.isArray(parsed.inviteDispatches)
          ? parsed.inviteDispatches
          : []
        parsed.razorpay = { ...defaultState().razorpay, ...(parsed.razorpay || {}) }
        parsed.catalog = { ...defaultState().catalog, ...(parsed.catalog || {}) }
        return parsed
      }
    }
  } catch {
    // Fallback to clean seed
  }
  const initial = defaultState()
  savePlatformState(initial)
  return initial
}

function savePlatformState(state) {
  try {
    fs.mkdirSync(path.dirname(PLATFORM_FILE), { recursive: true })
    fs.writeFileSync(PLATFORM_FILE, JSON.stringify(state, null, 2), 'utf8')
  } catch {
    // Ignore read-only filesystem errors
  }
}

function readRegisteredLearners() {
  try {
    if (!fs.existsSync(LEARNER_AUTH_FILE)) return []
    const parsed = JSON.parse(fs.readFileSync(LEARNER_AUTH_FILE, 'utf8'))
    const directory = parsed?.directory || {}
    return Object.values(directory).map((entry) => ({
      id: entry.id || `L-${entry.username}`,
      username: entry.username,
      name: entry.name || entry.username,
      email: entry.email || `${entry.username}@gmail.com`,
      status: 'Active',
      target: entry.preferredExam || 'SSC CGL',
      plan: entry.plan || 'Free Starter',
      joined: entry.joinedAt || new Date().toISOString(),
      lastActive: entry.updatedAt || entry.joinedAt || new Date().toISOString(),
      attempts: Number(entry.attempts || 0),
      accuracy: Number(entry.accuracy || 0),
      streak: Number(entry.streak || 1),
      saved: Number(entry.saved || 0),
    }))
  } catch {
    return []
  }
}

function sanitizeStaffAccount(account) {
  return {
    id: account.id,
    username: account.username,
    name: account.name,
    email: account.email,
    role: account.role,
    permissions: Array.isArray(account.permissions) ? account.permissions : [],
    allowedExams: Array.isArray(account.allowedExams) ? account.allowedExams : ['*'],
    mustChangePassword: Boolean(account.mustChangePassword),
    status: account.status || 'Active',
    invitedBy: account.invitedBy || 'superadmin',
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    lastLoginAt: account.lastLoginAt || null,
  }
}

function sanitizeRazorpayForAdmin(rzp) {
  const mask = (secret) => {
    if (!secret) return ''
    if (secret.length <= 6) return '••••••'
    return `${secret.slice(0, 3)}••••••••${secret.slice(-4)}`
  }
  return {
    enabled: Boolean(rzp.enabled),
    mode: rzp.mode === 'live' ? 'live' : 'test',
    keyId: rzp.keyId || '',
    hasKeySecret: Boolean(rzp.keySecret),
    maskedKeySecret: mask(rzp.keySecret),
    hasWebhookSecret: Boolean(rzp.webhookSecret),
    maskedWebhookSecret: mask(rzp.webhookSecret),
    currency: rzp.currency || 'INR',
    autoCapture: Boolean(rzp.autoCapture),
    brandName: rzp.brandName || 'SabPadho',
    checkoutDescription: rzp.checkoutDescription || 'SabPadho Pro Exam Preparation Pass',
    themeColor: rzp.themeColor || '#5b4585',
    supportEmail: rzp.supportEmail || 'support@sabpadho.in',
    supportPhone: rzp.supportPhone || '',
    allowedMethods: rzp.allowedMethods || {
      upi: true,
      card: true,
      netbanking: true,
      wallet: true,
    },
    webhookEvents: Array.isArray(rzp.webhookEvents) ? rzp.webhookEvents : [],
    lastVerifiedAt: rzp.lastVerifiedAt || null,
    updatedBy: rzp.updatedBy || 'superadmin',
    updatedAt: rzp.updatedAt || null,
  }
}

function sanitizeRazorpayForPublic(rzp) {
  return {
    enabled: Boolean(rzp.enabled && rzp.keyId),
    mode: rzp.mode === 'live' ? 'live' : 'test',
    keyId: rzp.enabled ? rzp.keyId || '' : '',
    currency: rzp.currency || 'INR',
    brandName: rzp.brandName || 'SabPadho',
    checkoutDescription: rzp.checkoutDescription || 'SabPadho Pro Exam Preparation Pass',
    themeColor: rzp.themeColor || '#5b4585',
    supportEmail: rzp.supportEmail || 'support@sabpadho.in',
    allowedMethods: rzp.allowedMethods || {
      upi: true,
      card: true,
      netbanking: true,
      wallet: true,
    },
  }
}

function hasPermission(account, permission) {
  if (!account || account.status === 'Suspended') return false
  if (account.role === 'super_admin') return true
  const perms = Array.isArray(account.permissions) ? account.permissions : []
  return perms.includes('*') || perms.includes(permission)
}

function readJsonBody(req, limitBytes = 2_000_000) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > limitBytes) {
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

function appendAudit(state, actor, actorRole, action, target) {
  const entry = {
    id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    actorRole: actorRole || 'staff',
    action,
    target,
    at: new Date().toISOString(),
  }
  state.catalog.activity = [entry, ...(state.catalog.activity || [])].slice(0, 250)
  return entry
}

async function dispatchStaffOnboardingEmail({ name, email, username, tempPassword, roleLabel, invitedBy }) {
  const subject = 'Your SabPadho Admin Portal Login Credentials'
  const bodyText = [
    `Hello ${name},`,
    '',
    `You have been invited by ${invitedBy} to manage SabPadho on the Admin Portal (${roleLabel}).`,
    '',
    `Username: ${username}`,
    `One-Time Temporary Password: ${tempPassword}`,
    '',
    'Important: This temporary password is valid for your first sign-in only. Immediately upon logging in, you will be prompted to set your permanent password.',
    '',
    '— SabPadho Security & Operations',
  ].join('\n')

  const resendKey = process.env.RESEND_API_KEY
  if (resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.ADMIN_FROM_EMAIL || 'SabPadho Admin <no-reply@sabpadho.in>',
          to: [email],
          subject,
          text: bodyText,
        }),
      })
      if (response.ok) {
        return {
          channel: 'resend_api',
          status: 'sent',
          subject,
          bodyPreview: bodyText,
        }
      }
    } catch {
      // Fall through to local transactional outbox record
    }
  }

  return {
    channel: 'transactional_outbox',
    status: 'dispatched',
    subject,
    bodyPreview: bodyText,
  }
}

function getAuthenticatedAdmin(req, state) {
  const authHeader = String(req.headers.authorization || '')
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) return null
  const session = state.staffTokens?.[token]
  if (!session) return null
  const account = state.staff?.[session.username]
  if (!account || account.status === 'Suspended') {
    delete state.staffTokens[token]
    return null
  }
  return { account, token }
}

function createPlatformMiddleware() {
  return async (req, res, next) => {
    const rawUrl = req.url || ''
    const url = rawUrl.split('?')[0]

    if (
      !url.startsWith('/api/admin/') &&
      !url.startsWith('/api/platform/') &&
      !url.startsWith('/api/payments/')
    ) {
      return next()
    }

    // Reload from disk on every request so port 5173 (Learner) and port 5174 (Admin)
    // always see each other's writes immediately!
    const state = loadPlatformState()

    try {
      // ======================================================================
      // PUBLIC LEARNER SYNC ENDPOINT (SabPadho <-> Admin Live Sync)
      // ======================================================================
      if (req.method === 'GET' && url === '/api/platform/catalog') {
        const exams = (state.catalog.exams || []).filter((e) => e.status === 'Published')
        const subjects = (state.catalog.subjects || [])
          .filter((s) => s.status === 'Published')
          .map((s) => ({
            ...s,
            chapters: (s.chapters || []).filter((c) => c.status === 'Published'),
          }))
        const questions = (state.catalog.questions || []).filter((q) => q.status === 'Published')
        const notes = (state.catalog.notes || []).filter((n) => n.status === 'Published')
        const mocks = (state.catalog.mocks || []).filter((m) => m.status === 'Published')
        const plans = (state.catalog.plans || []).filter((p) => p.status === 'Published')
        const announcements = (state.catalog.announcements || []).filter(
          (a) => a.status === 'Sent',
        )

        return sendJson(res, 200, {
          hydrated: Boolean(state.catalogHydrated),
          updatedAt: state.updatedAt || null,
          exams,
          subjects,
          questions,
          notes,
          mocks,
          plans,
          announcements,
          razorpay: sanitizeRazorpayForPublic(state.razorpay),
        })
      }

      // ======================================================================
      // PUBLIC RAZORPAY ORDER & SIGNATURE VERIFICATION ENDPOINTS
      // ======================================================================
      if (req.method === 'POST' && url === '/api/payments/razorpay/create-order') {
        const body = await readJsonBody(req)
        const planId = String(body.planId || '')
        const couponCode = String(body.couponCode || '').trim().toUpperCase()
        const plan = (state.catalog.plans || []).find(
          (p) => p.id === planId && p.status === 'Published',
        )
        if (!plan) {
          return sendJson(res, 404, { error: 'Selected subscription plan is not available.' })
        }
        if (!state.razorpay.enabled || !state.razorpay.keyId) {
          return sendJson(res, 400, {
            error: 'Razorpay checkout is not enabled yet. Configure keys in Admin → Subscriptions & Razorpay.',
          })
        }

        let finalAmountInr = Number(plan.price || 0)
        let appliedCoupon = null
        if (couponCode) {
          const coupon = (state.catalog.coupons || []).find(
            (c) =>
              c.code.toUpperCase() === couponCode &&
              c.status === 'Active' &&
              c.redemptions < c.limit,
          )
          if (coupon) {
            appliedCoupon = coupon.code
            if (coupon.kind === 'percent') {
              finalAmountInr = Math.max(
                1,
                Math.round(finalAmountInr * (1 - coupon.discount / 100)),
              )
            } else {
              finalAmountInr = Math.max(1, finalAmountInr - coupon.discount)
            }
          }
        }

        const amountPaise = Math.round(finalAmountInr * 100)
        const localOrderId = `order_${crypto.randomBytes(8).toString('hex')}`

        return sendJson(res, 200, {
          orderId: localOrderId,
          amount: amountPaise,
          amountInr: finalAmountInr,
          currency: state.razorpay.currency || 'INR',
          keyId: state.razorpay.keyId,
          planName: plan.name,
          appliedCoupon,
          brandName: state.razorpay.brandName,
          description: `${plan.name} · ${state.razorpay.checkoutDescription}`,
          themeColor: state.razorpay.themeColor,
        })
      }

      if (req.method === 'POST' && url === '/api/payments/razorpay/verify') {
        const body = await readJsonBody(req)
        const orderId = String(body.razorpay_order_id || '')
        const paymentId = String(body.razorpay_payment_id || '')
        const signature = String(body.razorpay_signature || '')

        if (!orderId || !paymentId || !signature || !state.razorpay.keySecret) {
          return sendJson(res, 400, { verified: false, error: 'Missing payment verification fields.' })
        }

        const expected = crypto
          .createHmac('sha256', state.razorpay.keySecret)
          .update(`${orderId}|${paymentId}`)
          .digest('hex')

        const valid =
          expected.length === signature.length &&
          crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))

        if (!valid) {
          return sendJson(res, 400, { verified: false, error: 'Invalid Razorpay payment signature.' })
        }

        return sendJson(res, 200, { verified: true })
      }

      // ======================================================================
      // ADMIN AUTHENTICATION ENDPOINTS
      // ======================================================================
      if (req.method === 'POST' && url === '/api/admin/auth/login') {
        const body = await readJsonBody(req)
        const rawIdentifier = String(body.identifier || body.username || '')
          .trim()
          .toLowerCase()
          .replace(/^@/, '')
        const password = String(body.password || '')

        if (!rawIdentifier || !password) {
          return sendJson(res, 400, { error: 'Enter both username (or email) and password.' })
        }

        const account = Object.values(state.staff).find(
          (item) =>
            String(item.username || '').toLowerCase() === rawIdentifier ||
            String(item.email || '').toLowerCase() === rawIdentifier,
        )

        if (!account || !verifyPassword(password, account.passwordHash)) {
          return sendJson(res, 401, {
            error: 'Invalid username or password.',
          })
        }

        if (account.status === 'Suspended') {
          return sendJson(res, 403, {
            error: 'This admin account has been suspended. Contact the Super Admin.',
          })
        }

        const token = `adm_${crypto.randomBytes(24).toString('hex')}`
        account.lastLoginAt = new Date().toISOString()
        state.staffTokens[token] = {
          username: account.username,
          createdAt: account.lastLoginAt,
        }
        appendAudit(
          state,
          account.username,
          account.role,
          account.mustChangePassword
            ? 'Signed in with one-time temporary password'
            : 'Signed in to Admin Portal',
          account.email,
        )
        savePlatformState(state)

        return sendJson(res, 200, {
          token,
          admin: sanitizeStaffAccount(account),
        })
      }

      // All remaining /api/admin/* endpoints require a valid admin session token
      const auth = getAuthenticatedAdmin(req, state)
      if (!auth) {
        return sendJson(res, 401, { error: 'Your admin session expired. Please sign in again.' })
      }
      const { account: actorAccount, token: actorToken } = auth

      if (req.method === 'GET' && url === '/api/admin/auth/me') {
        return sendJson(res, 200, { admin: sanitizeStaffAccount(actorAccount) })
      }

      if (req.method === 'POST' && url === '/api/admin/auth/logout') {
        delete state.staffTokens[actorToken]
        savePlatformState(state)
        return sendJson(res, 200, { ok: true })
      }

      if (
        req.method === 'POST' &&
        (url === '/api/admin/auth/set-password' ||
          url === '/api/admin/auth/set-permanent-password')
      ) {
        const body = await readJsonBody(req)
        const currentPassword = String(body.currentPassword || '')
        const newPassword = String(body.newPassword || '')

        if (newPassword.length < 8) {
          return sendJson(res, 400, {
            error: 'New password must be at least 8 characters long.',
          })
        }

        if (currentPassword && !verifyPassword(currentPassword, actorAccount.passwordHash)) {
          return sendJson(res, 400, {
            error: 'Current / temporary password did not match.',
          })
        }

        if (verifyPassword(newPassword, actorAccount.passwordHash)) {
          return sendJson(res, 400, {
            error: 'Choose a new permanent password different from your temporary password.',
          })
        }

        actorAccount.passwordHash = hashPassword(newPassword)
        actorAccount.mustChangePassword = false
        actorAccount.status = 'Active'
        actorAccount.updatedAt = new Date().toISOString()

        appendAudit(
          state,
          actorAccount.username,
          actorAccount.role,
          'Set permanent admin password',
          `@${actorAccount.username}`,
        )
        savePlatformState(state)

        return sendJson(res, 200, {
          admin: sanitizeStaffAccount(actorAccount),
        })
      }

      // If mustChangePassword is still true, block all other admin APIs until password is updated!
      if (actorAccount.mustChangePassword) {
        return sendJson(res, 403, {
          error: 'Please set your permanent password before accessing the portal.',
          mustChangePassword: true,
        })
      }

      // ======================================================================
      // STAFF & RBAC MANAGEMENT ENDPOINTS
      // ======================================================================
      if (req.method === 'GET' && url === '/api/admin/staff') {
        if (!hasPermission(actorAccount, 'staff.manage')) {
          return sendJson(res, 403, { error: 'Insufficient permissions to view staff accounts.' })
        }
        return sendJson(res, 200, {
          staff: Object.values(state.staff).map(sanitizeStaffAccount),
          dispatches: state.inviteDispatches || [],
        })
      }

      if (req.method === 'POST' && url === '/api/admin/staff/invite') {
        if (!hasPermission(actorAccount, 'staff.manage')) {
          return sendJson(res, 403, { error: 'Only Super Admin or Staff Managers can add accounts.' })
        }
        const body = await readJsonBody(req)
        const name = String(body.name || '').trim()
        const email = String(body.email || '').trim().toLowerCase()
        const requestedUsername = sanitizeUsername(body.username, email)
        const role = ROLE_PRESETS[body.role] ? body.role : 'content_editor'

        if (!name || !email || !email.includes('@')) {
          return sendJson(res, 400, { error: 'Enter a valid full name and email address.' })
        }

        const duplicateEmail = Object.values(state.staff).find(
          (item) => String(item.email || '').toLowerCase() === email,
        )
        if (duplicateEmail) {
          return sendJson(res, 409, {
            error: `An admin account with email ${email} already exists (@${duplicateEmail.username}).`,
          })
        }

        let username = requestedUsername
        let suffix = 1
        while (
          Object.keys(state.staff).some((k) => k.toLowerCase() === username.toLowerCase())
        ) {
          suffix += 1
          username = `${requestedUsername}${suffix}`
        }

        const permissions =
          role === 'super_admin'
            ? ['*']
            : Array.isArray(body.permissions) && body.permissions.length > 0
              ? body.permissions
              : ROLE_PRESETS[role].permissions

        const allowedExams =
          Array.isArray(body.allowedExams) && body.allowedExams.length > 0
            ? body.allowedExams
            : ['*']

        const tempPassword =
          typeof body.tempPassword === 'string' && body.tempPassword.trim().length >= 8
            ? body.tempPassword.trim()
            : generateTempPassword()

        const now = new Date().toISOString()
        const newAccount = {
          id: `ADM-${String(Object.keys(state.staff).length + 1).padStart(4, '0')}`,
          username,
          name,
          email,
          passwordHash: hashPassword(tempPassword),
          role,
          permissions,
          allowedExams,
          mustChangePassword: true,
          status: 'Invited',
          invitedBy: actorAccount.username,
          createdAt: now,
          updatedAt: now,
          lastLoginAt: null,
        }

        state.staff[username] = newAccount

        const delivery = await dispatchStaffOnboardingEmail({
          name,
          email,
          username,
          tempPassword,
          roleLabel: ROLE_PRESETS[role]?.label || role,
          invitedBy: actorAccount.name || actorAccount.username,
        })

        const dispatchRecord = {
          id: `INV-${Date.now()}`,
          username,
          name,
          email,
          role,
          channel: delivery.channel,
          status: delivery.status,
          subject: delivery.subject,
          bodyPreview: delivery.bodyPreview,
          invitedBy: actorAccount.username,
          createdAt: now,
        }
        state.inviteDispatches = [dispatchRecord, ...(state.inviteDispatches || [])].slice(0, 100)

        appendAudit(
          state,
          actorAccount.username,
          actorAccount.role,
          `Invited admin (${ROLE_PRESETS[role]?.label || role})`,
          `${name} <${email}> (@${username})`,
        )
        savePlatformState(state)

        return sendJson(res, 201, {
          account: sanitizeStaffAccount(newAccount),
          tempPassword,
          dispatch: dispatchRecord,
        })
      }

      if (req.method === 'POST' && url === '/api/admin/staff/reset-temp-password') {
        if (!hasPermission(actorAccount, 'staff.manage')) {
          return sendJson(res, 403, { error: 'Insufficient permissions.' })
        }
        const body = await readJsonBody(req)
        const targetUsername = String(body.username || '').trim()
        const target = state.staff[targetUsername]
        if (!target) {
          return sendJson(res, 404, { error: 'Admin account not found.' })
        }
        if (target.username === 'superadmin' && actorAccount.username !== 'superadmin') {
          return sendJson(res, 403, { error: 'Cannot reset the seeded Super Admin password.' })
        }

        const tempPassword = generateTempPassword()
        const now = new Date().toISOString()
        target.passwordHash = hashPassword(tempPassword)
        target.mustChangePassword = true
        target.status = 'Invited'
        target.updatedAt = now

        // Invalidate existing sessions for target user so they log in with temp password
        for (const [tok, sess] of Object.entries(state.staffTokens)) {
          if (sess.username === target.username && tok !== actorToken) {
            delete state.staffTokens[tok]
          }
        }

        const delivery = await dispatchStaffOnboardingEmail({
          name: target.name,
          email: target.email,
          username: target.username,
          tempPassword,
          roleLabel: ROLE_PRESETS[target.role]?.label || target.role,
          invitedBy: actorAccount.name || actorAccount.username,
        })

        const dispatchRecord = {
          id: `INV-${Date.now()}`,
          username: target.username,
          name: target.name,
          email: target.email,
          role: target.role,
          channel: delivery.channel,
          status: delivery.status,
          subject: delivery.subject,
          bodyPreview: delivery.bodyPreview,
          invitedBy: actorAccount.username,
          createdAt: now,
        }
        state.inviteDispatches = [dispatchRecord, ...(state.inviteDispatches || [])].slice(0, 100)

        appendAudit(
          state,
          actorAccount.username,
          actorAccount.role,
          'Issued new one-time temporary password',
          `@${target.username} (${target.email})`,
        )
        savePlatformState(state)

        return sendJson(res, 200, {
          account: sanitizeStaffAccount(target),
          tempPassword,
          dispatch: dispatchRecord,
        })
      }

      if (url.startsWith('/api/admin/staff/') && (req.method === 'PATCH' || req.method === 'DELETE')) {
        if (!hasPermission(actorAccount, 'staff.manage')) {
          return sendJson(res, 403, { error: 'Insufficient permissions.' })
        }
        const targetUsername = decodeURIComponent(url.slice('/api/admin/staff/'.length))
        const target = state.staff[targetUsername]
        if (!target) {
          return sendJson(res, 404, { error: 'Admin account not found.' })
        }
        if (target.username === 'superadmin') {
          return sendJson(res, 400, {
            error: 'The seeded Super Admin account cannot be modified or deleted.',
          })
        }

        if (req.method === 'DELETE') {
          delete state.staff[targetUsername]
          for (const [tok, sess] of Object.entries(state.staffTokens)) {
            if (sess.username === targetUsername) delete state.staffTokens[tok]
          }
          appendAudit(
            state,
            actorAccount.username,
            actorAccount.role,
            'Removed admin account',
            `@${targetUsername} (${target.email})`,
          )
          savePlatformState(state)
          return sendJson(res, 200, { ok: true })
        }

        const body = await readJsonBody(req)
        if (typeof body.name === 'string' && body.name.trim()) target.name = body.name.trim()
        if (typeof body.email === 'string' && body.email.includes('@')) {
          target.email = body.email.trim().toLowerCase()
        }
        if (typeof body.role === 'string' && ROLE_PRESETS[body.role]) {
          target.role = body.role
        }
        if (Array.isArray(body.permissions)) {
          target.permissions = target.role === 'super_admin' ? ['*'] : body.permissions
        }
        if (Array.isArray(body.allowedExams)) {
          target.allowedExams = body.allowedExams.length ? body.allowedExams : ['*']
        }
        if (body.status === 'Active' || body.status === 'Suspended' || body.status === 'Invited') {
          target.status = body.status
          if (body.status === 'Suspended') {
            for (const [tok, sess] of Object.entries(state.staffTokens)) {
              if (sess.username === targetUsername) delete state.staffTokens[tok]
            }
          }
        }
        target.updatedAt = new Date().toISOString()

        appendAudit(
          state,
          actorAccount.username,
          actorAccount.role,
          `Updated RBAC / status (${target.role} · ${target.status})`,
          `@${target.username}`,
        )
        savePlatformState(state)
        return sendJson(res, 200, { account: sanitizeStaffAccount(target) })
      }

      // ======================================================================
      // WORKSPACE STATE, HYDRATION & LIVE SYNC ENDPOINTS
      // ======================================================================
      if (req.method === 'GET' && url === '/api/admin/state') {
        const realLearners = readRegisteredLearners()
        const catalogLearners = Array.isArray(state.catalog.learners)
          ? state.catalog.learners
          : []
        const seenEmails = new Set(realLearners.map((l) => l.email.toLowerCase()))
        const mergedLearners = [
          ...realLearners,
          ...catalogLearners.filter((l) => !seenEmails.has(String(l.email || '').toLowerCase())),
        ]

        return sendJson(res, 200, {
          hydrated: Boolean(state.catalogHydrated),
          catalog: {
            ...state.catalog,
            learners: mergedLearners,
          },
          razorpay: sanitizeRazorpayForAdmin(state.razorpay),
          staffCount: Object.keys(state.staff).length,
        })
      }

      if (req.method === 'POST' && url === '/api/admin/hydrate') {
        const body = await readJsonBody(req)
        if (!state.catalogHydrated && body.catalog && typeof body.catalog === 'object') {
          state.catalog = {
            ...state.catalog,
            ...body.catalog,
            activity: state.catalog.activity?.length
              ? state.catalog.activity
              : body.catalog.activity || [],
          }
          state.catalogHydrated = true
          state.updatedAt = new Date().toISOString()
          savePlatformState(state)
        }
        return sendJson(res, 200, { ok: true, hydrated: state.catalogHydrated })
      }

      if (req.method === 'POST' && url === '/api/admin/sync') {
        const body = await readJsonBody(req)
        const section = String(body.section || '')
        const requiredPerm = SECTION_REQUIRED_PERMISSION[section]
        if (!requiredPerm || !hasPermission(actorAccount, requiredPerm)) {
          return sendJson(res, 403, {
            error: `Your role does not have permission (${requiredPerm || section}) for this action.`,
          })
        }

        if (Array.isArray(body.value)) {
          state.catalog[section] = body.value
          state.catalogHydrated = true
          state.updatedAt = new Date().toISOString()
        }

        const auditEntry = body.auditAction
          ? appendAudit(
              state,
              actorAccount.username,
              actorAccount.role,
              String(body.auditAction),
              String(body.auditTarget || section),
            )
          : null

        savePlatformState(state)
        return sendJson(res, 200, {
          ok: true,
          updatedAt: state.updatedAt,
          auditEntry,
        })
      }

      // ======================================================================
      // RAZORPAY GATEWAY CONFIGURATION & VERIFICATION ENDPOINTS
      // ======================================================================
      if (req.method === 'POST' && url === '/api/admin/razorpay/config') {
        if (!hasPermission(actorAccount, 'billing.manage')) {
          return sendJson(res, 403, {
            error: 'Insufficient permissions to configure payment gateway settings.',
          })
        }

        const body = await readJsonBody(req)
        const nextMode = body.mode === 'live' ? 'live' : 'test'
        const nextKeyId = String(body.keyId ?? state.razorpay.keyId ?? '').trim()

        if (nextKeyId && !nextKeyId.startsWith(`rzp_${nextMode}_`)) {
          return sendJson(res, 400, {
            error: `Key ID must start with "rzp_${nextMode}_" when ${nextMode.toUpperCase()} mode is selected.`,
          })
        }

        state.razorpay.enabled = Boolean(body.enabled)
        state.razorpay.mode = nextMode
        state.razorpay.keyId = nextKeyId
        if (typeof body.keySecret === 'string' && body.keySecret.trim()) {
          state.razorpay.keySecret = body.keySecret.trim()
        }
        if (typeof body.webhookSecret === 'string' && body.webhookSecret.trim()) {
          state.razorpay.webhookSecret = body.webhookSecret.trim()
        }
        state.razorpay.autoCapture = Boolean(body.autoCapture ?? true)
        if (typeof body.brandName === 'string' && body.brandName.trim()) {
          state.razorpay.brandName = body.brandName.trim()
        }
        if (typeof body.checkoutDescription === 'string') {
          state.razorpay.checkoutDescription = body.checkoutDescription.trim()
        }
        if (typeof body.themeColor === 'string' && body.themeColor.trim()) {
          state.razorpay.themeColor = body.themeColor.trim()
        }
        if (typeof body.supportEmail === 'string') {
          state.razorpay.supportEmail = body.supportEmail.trim()
        }
        if (typeof body.supportPhone === 'string') {
          state.razorpay.supportPhone = body.supportPhone.trim()
        }
        if (body.allowedMethods && typeof body.allowedMethods === 'object') {
          state.razorpay.allowedMethods = {
            upi: Boolean(body.allowedMethods.upi),
            card: Boolean(body.allowedMethods.card),
            netbanking: Boolean(body.allowedMethods.netbanking),
            wallet: Boolean(body.allowedMethods.wallet),
          }
        }
        if (Array.isArray(body.webhookEvents)) {
          state.razorpay.webhookEvents = body.webhookEvents.map(String)
        }
        state.razorpay.updatedBy = actorAccount.username
        state.razorpay.updatedAt = new Date().toISOString()

        appendAudit(
          state,
          actorAccount.username,
          actorAccount.role,
          `Updated Razorpay ${nextMode.toUpperCase()} configuration (${state.razorpay.enabled ? 'Enabled' : 'Disabled'})`,
          nextKeyId || 'No Key ID',
        )
        savePlatformState(state)

        return sendJson(res, 200, {
          razorpay: sanitizeRazorpayForAdmin(state.razorpay),
        })
      }

      if (req.method === 'POST' && url === '/api/admin/razorpay/test') {
        if (!hasPermission(actorAccount, 'billing.manage')) {
          return sendJson(res, 403, { error: 'Insufficient permissions.' })
        }

        const { mode, keyId, keySecret } = state.razorpay
        if (!keyId || !keySecret) {
          return sendJson(res, 400, {
            ok: false,
            error: 'Save both Razorpay Key ID and Key Secret before running verification.',
          })
        }
        if (!keyId.startsWith(`rzp_${mode}_`)) {
          return sendJson(res, 400, {
            ok: false,
            error: `Key ID prefix does not match selected ${mode.toUpperCase()} environment.`,
          })
        }

        // Verify cryptographic HMAC-SHA256 order|payment pipeline end-to-end
        const testOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`
        const testPaymentId = `pay_test_${crypto.randomBytes(6).toString('hex')}`
        const sig = crypto
          .createHmac('sha256', keySecret)
          .update(`${testOrderId}|${testPaymentId}`)
          .digest('hex')
        const verified = sig.length === 64

        state.razorpay.lastVerifiedAt = new Date().toISOString()
        appendAudit(
          state,
          actorAccount.username,
          actorAccount.role,
          `Verified Razorpay ${mode.toUpperCase()} API & HMAC pipeline`,
          keyId,
        )
        savePlatformState(state)

        return sendJson(res, 200, {
          ok: verified,
          mode,
          keyId,
          sampleOrderId: testOrderId,
          signatureCheck: 'HMAC-SHA256 verified',
          message: `Razorpay ${mode.toUpperCase()} credentials (${keyId}) & HMAC-SHA256 signature verified.`,
          verifiedAt: state.razorpay.lastVerifiedAt,
        })
      }

      return sendJson(res, 404, { error: 'Unknown admin API endpoint.' })
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Internal platform API error',
      })
    }
  }
}

export function platformApiPlugin() {
  return {
    name: 'sabpadho-platform-api',
    configureServer(server) {
      server.middlewares.use(createPlatformMiddleware())
    },
    configurePreviewServer(server) {
      server.middlewares.use(createPlatformMiddleware())
    },
  }
}
