import { useMemo, useState, type FormEvent } from 'react'
import {
  Download,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  ShieldAlert,
  Smartphone,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react'
import type { Learner, LearnerStatus } from '../data'
import { useAdmin } from '../store'
import {
  Badge,
  Drawer,
  Modal,
  PageHeader,
  Progress,
  SearchInput,
  Select,
  downloadCsv,
  formatDate,
  number,
  relativeTime,
  statusTone,
  useToast,
} from '../ui'

export function Learners() {
  const {
    data,
    setLearnerStatus,
    createLearner,
    updateLearner,
    setLearnerPassword,
    revokeLearnerSession,
    deleteLearner,
  } = useAdmin()
  const notify = useToast()

  const [query, setQuery] = useState('')
  const [examFilter, setExamFilter] = useState('All Exams')
  const [statusFilter, setStatusFilter] = useState('All Status')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editingLearner, setEditingLearner] = useState<Learner | null>(null)
  const [passwordTarget, setPasswordTarget] = useState<Learner | null>(null)

  const selected = useMemo(
    () => (selectedId ? data.learners.find((l) => l.id === selectedId) ?? null : null),
    [data.learners, selectedId],
  )

  const examIds = useMemo(() => data.exams.map((e) => e.id), [data.exams])
  const planNames = useMemo(() => {
    const fromDb = data.plans.map((p) => p.name)
    return fromDb.length > 0 ? fromDb : ['Free Starter']
  }, [data.plans])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return data.learners.filter((l) => {
      if (examFilter !== 'All Exams' && l.target !== examFilter) return false
      if (statusFilter !== 'All Status' && l.status !== statusFilter) return false
      if (!term) return true
      return (
        l.name.toLowerCase().includes(term) ||
        l.email.toLowerCase().includes(term) ||
        (l.username ?? '').toLowerCase().includes(term)
      )
    })
  }, [data.learners, examFilter, query, statusFilter])

  function exportCsv() {
    downloadCsv('sabpadho-learners.csv', [
      [
        'ID',
        'Name',
        'Username',
        'Email',
        'Target Exam',
        'Plan',
        'Password Set',
        'Status',
        'Attempts',
        'Accuracy %',
        'Streak',
      ],
      ...filtered.map((l) => [
        l.id,
        l.name,
        l.username ? `@${l.username}` : '',
        l.email,
        l.target,
        l.plan ?? 'Free Starter',
        l.passwordSet ? 'Yes' : 'No',
        l.status,
        l.attempts,
        l.accuracy,
        l.streak,
      ]),
    ])
    notify(`Exported ${filtered.length} learner accounts`)
  }

  async function handleRevokeDevice(learner: Learner) {
    const res = await revokeLearnerSession(learner.id)
    if (!res.ok) {
      notify(res.error || 'Could not revoke learner session')
      return
    }
    notify(`Signed out active device sessions for ${learner.name}`)
  }

  async function handleDelete(learner: Learner) {
    if (
      !window.confirm(
        `Permanently delete learner account "${learner.name}" (${learner.email})? This cannot be undone.`,
      )
    ) {
      return
    }
    const res = await deleteLearner(learner.id)
    if (!res.ok) {
      notify(res.error || 'Could not delete learner account')
      return
    }
    if (selectedId === learner.id) setSelectedId(null)
    notify(`Deleted learner account ${learner.name}`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Learners"
        title="Learners"
        description={`${number(data.learners.length)} database learner ${
          data.learners.length === 1 ? 'account' : 'accounts'
        } · Manage learner profiles, @username credentials, passwords, plans, and active device sessions.`}
        actions={
          <>
            <button type="button" onClick={exportCsv} className="btn btn-secondary btn-sm">
              <Download size={14} /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="btn btn-primary btn-sm"
            >
              <Plus size={15} /> Add Learner Account
            </button>
          </>
        }
      />

      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, @username, or email…"
          />
          <Select
            value={examFilter}
            onChange={setExamFilter}
            options={['All Exams', ...examIds]}
            label="Filter by exam"
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            options={['All Status', 'Active', 'Suspended']}
            label="Filter by status"
          />
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Learner</th>
                <th>Target Exam</th>
                <th>Plan</th>
                <th>Credentials</th>
                <th>Solved</th>
                <th>Accuracy</th>
                <th>Status</th>
                <th>Last Active</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center">
                    <p className="text-[14px] font-medium text-ink">
                      {data.learners.length === 0
                        ? 'No learner accounts in database yet.'
                        : 'No learners match the current search or filters.'}
                    </p>
                    <p className="mt-1 text-[12.5px] text-muted">
                      {data.learners.length === 0
                        ? 'Learner signups from the SabPadho web app appear here automatically, or you can create an account directly.'
                        : 'Try clearing the search query or switching filter dropdowns.'}
                    </p>
                    {data.learners.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setCreating(true)}
                        className="btn btn-primary btn-sm mt-3"
                      >
                        <Plus size={14} /> Add First Learner Account
                      </button>
                    ) : null}
                  </td>
                </tr>
              ) : (
                filtered.map((learner) => (
                  <tr
                    key={learner.id}
                    onClick={() => setSelectedId(learner.id)}
                    className="cursor-pointer"
                  >
                    <td>
                      <div className="font-semibold text-ink">{learner.name}</div>
                      <div className="text-[12.5px] text-muted">
                        {learner.username ? (
                          <span className="font-mono text-ink-soft">@{learner.username} · </span>
                        ) : null}
                        {learner.email}
                      </div>
                    </td>
                    <td>
                      {learner.target ? (
                        <Badge tone="brand">{learner.target}</Badge>
                      ) : (
                        <span className="text-[12.5px] text-muted">Unassigned</span>
                      )}
                    </td>
                    <td className="text-[13.5px]">{learner.plan ?? 'Free Starter'}</td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {learner.passwordSet ? (
                          <Badge tone="positive">Password Set</Badge>
                        ) : (
                          <Badge tone="neutral">Google Only</Badge>
                        )}
                        {learner.activeDevice ? (
                          <span
                            className="inline-flex items-center gap-1 text-[11.5px] text-muted"
                            title={`Active session: ${learner.activeDevice}`}
                          >
                            <Smartphone size={12} className="text-brand" />
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="num">{number(learner.attempts)}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="w-16">
                          <Progress
                            value={learner.accuracy}
                            tone={learner.accuracy >= 70 ? 'positive' : 'brand'}
                          />
                        </div>
                        <span className="num text-[13px] font-semibold">{learner.accuracy}%</span>
                      </div>
                    </td>
                    <td>
                      <Badge tone={statusTone(learner.status)}>{learner.status}</Badge>
                    </td>
                    <td className="text-[13px] text-muted">{relativeTime(learner.lastActive)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingLearner(learner)}
                          className="btn btn-ghost btn-sm"
                          title="Edit learner account details"
                        >
                          <Edit3 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPasswordTarget(learner)}
                          className="btn btn-ghost btn-sm"
                          title="Set or change learner password"
                        >
                          <KeyRound size={13} /> Password
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = learner.status === 'Suspended' ? 'Active' : 'Suspended'
                            setLearnerStatus(learner.id, next)
                            notify(`Set ${learner.name} to ${next}`)
                          }}
                          className="btn btn-ghost btn-sm"
                          title={learner.status === 'Suspended' ? 'Activate account' : 'Suspend account'}
                        >
                          {learner.status === 'Suspended' ? (
                            <UserCheck size={14} className="text-positive" />
                          ) : (
                            <UserX size={14} className="text-warning" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected ? (
        <Drawer
          title={selected.name}
          subtitle={`${selected.username ? `@${selected.username} · ` : ''}${selected.email} · Joined ${formatDate(selected.joined)}`}
          onClose={() => setSelectedId(null)}
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Username</span>
                <p className="mt-1 font-mono text-[14px] font-semibold text-ink">
                  {selected.username ? `@${selected.username}` : 'Not set'}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Password Auth</span>
                <p className="mt-1 text-[14px] font-semibold text-ink">
                  {selected.passwordSet ? 'Configured' : 'Not configured (Google OAuth)'}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Target Exam</span>
                <p className="mt-1 font-semibold text-ink">{selected.target || 'Unassigned'}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Subscription Plan</span>
                <p className="mt-1 font-semibold text-ink">{selected.plan ?? 'Free Starter'}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Questions Solved</span>
                <p className="num mt-1 text-[20px] font-bold text-ink">
                  {number(selected.attempts)}
                </p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Study Streak</span>
                <p className="num mt-1 text-[20px] font-bold text-ink">{selected.streak} days</p>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface p-4">
              <h3 className="text-[14px] font-semibold text-ink">Account &amp; Security Controls</h3>
              <p className="mt-0.5 text-[12.5px] text-muted">
                Update learner profile details, reset or assign a password, or revoke single-device sessions.
              </p>

              {selected.activeDevice ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface-2/60 px-3 py-2 text-[12.5px]">
                  <span className="flex items-center gap-2 text-ink-soft">
                    <Smartphone size={14} className="text-brand" />
                    Active device: <strong className="text-ink">{selected.activeDevice}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleRevokeDevice(selected)}
                    className="btn btn-ghost btn-sm"
                  >
                    <LogOut size={13} /> Sign Out Device
                  </button>
                </div>
              ) : null}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setEditingLearner(selected)}
                  className="btn btn-secondary btn-sm"
                >
                  <Edit3 size={14} /> Edit Account
                </button>
                <button
                  type="button"
                  onClick={() => setPasswordTarget(selected)}
                  className="btn btn-primary btn-sm"
                >
                  <KeyRound size={14} /> Change / Set Password
                </button>
                <button
                  type="button"
                  onClick={() => void handleRevokeDevice(selected)}
                  className="btn btn-secondary btn-sm"
                >
                  <LogOut size={14} /> Revoke Sessions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = selected.status === 'Suspended' ? 'Active' : 'Suspended'
                    setLearnerStatus(selected.id, next)
                    notify(`Set ${selected.name} to ${next}`)
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  <ShieldAlert size={14} />
                  {selected.status === 'Suspended' ? 'Reactivate Account' : 'Suspend Account'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(selected)}
                  className="btn btn-ghost btn-sm text-negative"
                >
                  <Trash2 size={14} /> Delete Account
                </button>
              </div>
            </div>
          </div>
        </Drawer>
      ) : null}

      {creating ? (
        <LearnerEditorModal
          examIds={examIds}
          planNames={planNames}
          onClose={() => setCreating(false)}
          onSubmitCreate={async (input) => {
            const res = await createLearner(input)
            if (!res.ok) return res.error || 'Could not create learner account.'
            setCreating(false)
            notify(`Created learner account for ${input.name}`)
            return null
          }}
        />
      ) : null}

      {editingLearner ? (
        <LearnerEditorModal
          initial={editingLearner}
          examIds={examIds}
          planNames={planNames}
          onClose={() => setEditingLearner(null)}
          onSubmitUpdate={async (patch) => {
            const res = await updateLearner(editingLearner.id, patch)
            if (!res.ok) return res.error || 'Could not update learner account.'
            setEditingLearner(null)
            notify(`Updated account details for ${patch.name || editingLearner.name}`)
            return null
          }}
        />
      ) : null}

      {passwordTarget ? (
        <LearnerPasswordModal
          learner={passwordTarget}
          onClose={() => setPasswordTarget(null)}
          onSave={async (newPassword, username, revokeSessions) => {
            if (username && username !== passwordTarget.username) {
              const up = await updateLearner(passwordTarget.id, { username })
              if (!up.ok) return up.error || 'Could not assign username before setting password.'
            }
            const res = await setLearnerPassword(passwordTarget.id, newPassword, revokeSessions)
            if (!res.ok) return res.error || 'Could not update learner password.'
            setPasswordTarget(null)
            notify(`Updated password for ${passwordTarget.name}`)
            return null
          }}
        />
      ) : null}
    </div>
  )
}

function LearnerEditorModal({
  initial,
  examIds,
  planNames,
  onClose,
  onSubmitCreate,
  onSubmitUpdate,
}: {
  initial?: Learner
  examIds: string[]
  planNames: string[]
  onClose: () => void
  onSubmitCreate?: (input: {
    name: string
    email: string
    username?: string
    password?: string
    target: string
    plan: string
  }) => Promise<string | null>
  onSubmitUpdate?: (patch: {
    name?: string
    email?: string
    username?: string
    target?: string
    plan?: string
    status?: LearnerStatus
  }) => Promise<string | null>
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [username, setUsername] = useState(initial?.username ?? '')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [target, setTarget] = useState(initial?.target || examIds[0] || '')
  const [plan, setPlan] = useState(initial?.plan || planNames[0] || 'Free Starter')
  const [status, setStatus] = useState<LearnerStatus>(initial?.status ?? 'Active')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !email.trim()) {
      setError('Full name and email address are required.')
      return
    }
    if (!initial && password && password.length < 8) {
      setError('Initial password must be at least 8 characters long.')
      return
    }
    setSaving(true)
    try {
      const err = initial
        ? await onSubmitUpdate?.({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            username: username.trim().toLowerCase().replace(/^@+/, ''),
            target: target.trim(),
            plan,
            status,
          })
        : await onSubmitCreate?.({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            username: username.trim().toLowerCase().replace(/^@+/, '') || undefined,
            password: password || undefined,
            target: target.trim(),
            plan,
          })
      if (err) setError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={initial ? `Edit Learner · ${initial.name}` : 'Create Learner Account'}
      subtitle={
        initial
          ? 'Update learner profile, @username login handle, exam track, plan, or account status.'
          : 'Provision a learner account in the database with optional @username + password credentials.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Full Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Email Address *</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="username@gmail.com"
              className="field"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Login Handle (@username)
            </label>
            <input
              value={username}
              onChange={(e) =>
                setUsername(
                  e.target.value
                    .toLowerCase()
                    .replace(/^@+/, '')
                    .replace(/[^a-z0-9_]/g, ''),
                )
              }
              placeholder="aarav_k"
              className="field font-mono"
            />
          </div>

          {!initial ? (
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Initial Password (optional, min 8 chars)
              </label>
              <div className="relative">
                <input
                  minLength={8}
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Set password for @username login"
                  className="field pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Account Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LearnerStatus)}
                className="field"
              >
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Target Exam</label>
            {examIds.length > 0 ? (
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                className="field"
              >
                {examIds.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="e.g. SSC CGL"
                className="field"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-[13px] font-semibold">Subscription Plan</label>
            <select value={plan} onChange={(e) => setPlan(e.target.value)} className="field">
              {Array.from(new Set([...planNames, plan])).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error ? (
          <div className="rounded-xl border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] text-negative">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? 'Saving…' : initial ? 'Save Account Changes' : 'Create Learner Account'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function LearnerPasswordModal({
  learner,
  onClose,
  onSave,
}: {
  learner: Learner
  onClose: () => void
  onSave: (newPassword: string, username: string, revokeSessions: boolean) => Promise<string | null>
}) {
  const [username, setUsername] = useState(
    learner.username ||
      learner.email
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 20),
  )
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [revokeSessions, setRevokeSessions] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function generateStrongPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    let out = 'SP-'
    for (let i = 0; i < 9; i += 1) {
      out += chars[Math.floor(Math.random() * chars.length)]
    }
    setNewPassword(out)
    setConfirmPassword(out)
    setShowPass(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!username.trim() || username.trim().length < 3) {
      setError('A valid @username (at least 3 characters) is required for password sign-in.')
      return
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    setSaving(true)
    try {
      const err = await onSave(newPassword, username.trim().toLowerCase(), revokeSessions)
      if (err) setError(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Set Password · ${learner.name}`}
      subtitle={`Assign or reset the @username login password for ${learner.email}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Learner @username *</label>
          <input
            required
            minLength={3}
            value={username}
            onChange={(e) =>
              setUsername(
                e.target.value
                  .toLowerCase()
                  .replace(/^@+/, '')
                  .replace(/[^a-z0-9_]/g, ''),
              )
            }
            placeholder="learner_handle"
            className="field font-mono"
          />
          <p className="mt-1 text-[11.5px] text-muted">
            The learner signs in on SabPadho using <code>@{username || 'username'}</code> and this password.
          </p>
        </div>

        <div>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <label className="text-[13px] font-semibold">New Password (min 8 characters)</label>
            <button
              type="button"
              onClick={generateStrongPassword}
              className="text-[12px] font-semibold text-brand hover:underline"
            >
              Generate password
            </button>
          </div>
          <div className="relative">
            <input
              required
              minLength={8}
              type={showPass ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              className="field pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">Confirm New Password</label>
          <input
            required
            minLength={8}
            type={showPass ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter new password"
            className="field"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-[13px] text-ink-soft">
          <input
            type="checkbox"
            checked={revokeSessions}
            onChange={(e) => setRevokeSessions(e.target.checked)}
          />
          <span>Sign out any currently active device session after updating password</span>
        </label>

        {error ? (
          <div className="rounded-xl border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] text-negative">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            <KeyRound size={15} />
            {saving ? 'Updating…' : 'Save Learner Password'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
