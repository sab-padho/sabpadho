import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  Copy,
  Edit3,
  KeyRound,
  Mail,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react'
import {
  PERMISSION_CATALOG,
  ROLE_DEFINITIONS,
  type AdminPermission,
  type AdminRole,
  type InviteDispatchRecord,
  type StaffAccount,
} from '../rbac'
import { useAdmin } from '../store'
import { Badge, Modal, PageHeader, relativeTime, statusTone, useToast } from '../ui'

type DispatchedResult = {
  account: StaffAccount
  tempPassword: string
  dispatch: InviteDispatchRecord
}

export function TeamRbacPage() {
  const { token, admin, data } = useAdmin()
  const notify = useToast()

  const [staff, setStaff] = useState<StaffAccount[]>([])
  const [dispatches, setDispatches] = useState<InviteDispatchRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editingStaff, setEditingStaff] = useState<StaffAccount | null>(null)
  const [dispatchedResult, setDispatchedResult] = useState<DispatchedResult | null>(null)

  const loadStaff = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/staff', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      if (res.ok) {
        const json = await res.json()
        setStaff(Array.isArray(json.staff) ? json.staff : [])
        setDispatches(Array.isArray(json.dispatches) ? json.dispatches : [])
      }
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void loadStaff()
  }, [loadStaff])

  async function handleResetTempPassword(account: StaffAccount) {
    if (
      !window.confirm(
        `Issue a new one-time temporary password for @${account.username} (${account.email})? They will be required to set a new permanent password on next login.`,
      )
    ) {
      return
    }
    const res = await fetch('/api/admin/staff/reset-temp-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ username: account.username }),
    })
    const json = await res.json()
    if (!res.ok) {
      notify(json.error || 'Could not reset temporary password')
      return
    }
    setDispatchedResult(json)
    await loadStaff()
    notify(`Dispatched new temporary password to ${account.email}`)
  }

  async function handleToggleSuspend(account: StaffAccount) {
    const nextStatus = account.status === 'Suspended' ? 'Active' : 'Suspended'
    const res = await fetch(`/api/admin/staff/${encodeURIComponent(account.username)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    })
    if (res.ok) {
      await loadStaff()
      notify(`Set @${account.username} to ${nextStatus}`)
    }
  }

  async function handleDeleteStaff(account: StaffAccount) {
    if (!window.confirm(`Permanently remove staff account @${account.username}?`)) return
    const res = await fetch(`/api/admin/staff/${encodeURIComponent(account.username)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (res.ok) {
      await loadStaff()
      notify(`Removed @${account.username}`)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="ACCESS GOVERNANCE & ONBOARDING"
        title="Team Accounts & RBAC"
        description="Add staff accounts by name and email — SabPadho dispatches their username and a one-time temporary password, enforces permanent password setup on first login, and scopes permissions by role and exam."
        actions={
          <>
            <button type="button" onClick={() => void loadStaff()} className="btn btn-secondary btn-sm">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="btn btn-primary btn-sm"
            >
              <Plus size={15} /> Add Admin Account
            </button>
          </>
        }
      />

      {/* Role Reference Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(
          [
            'super_admin',
            'curriculum_lead',
            'content_editor',
            'operations_analyst',
            'billing_manager',
          ] as AdminRole[]
        ).map((roleKey) => {
          const def = ROLE_DEFINITIONS[roleKey]
          const count = staff.filter((s) => s.role === roleKey).length
          return (
            <div key={roleKey} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={def.tone}>{def.label}</Badge>
                <span className="num text-[12.5px] font-semibold text-muted">{count}</span>
              </div>
              <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{def.summary}</p>
            </div>
          )
        })}
      </div>

      {/* Staff Accounts Table */}
      <section className="card overflow-hidden">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[17px] font-semibold text-ink">
              Portal Administrators ({staff.length})
            </h2>
            <p className="text-[13px] text-muted">
              Seeded Super Admin (<code className="text-ink">@superadmin</code>) cannot be suspended or removed.
            </p>
          </div>
          <ShieldCheck size={18} className="text-brand" />
        </header>

        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Administrator</th>
                <th>Role &amp; Permissions</th>
                <th>Exam Scope</th>
                <th>Security State</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((member) => {
                const isSeededSuper = member.username === 'superadmin'
                const roleDef = ROLE_DEFINITIONS[member.role] ?? ROLE_DEFINITIONS.custom
                return (
                  <tr key={member.username}>
                    <td>
                      <div className="flex items-center gap-2">
                        <strong className="font-semibold text-ink">{member.name}</strong>
                        {isSeededSuper ? <Badge tone="brand">Seeded Super User</Badge> : null}
                        {member.username === admin.username ? (
                          <Badge tone="neutral">You</Badge>
                        ) : null}
                      </div>
                      <div className="text-[12.5px] text-muted">
                        <span className="font-mono text-ink-soft">@{member.username}</span> ·{' '}
                        {member.email}
                      </div>
                    </td>
                    <td>
                      <Badge tone={roleDef.tone}>{roleDef.label}</Badge>
                      <div className="mt-1 text-[12px] text-muted">
                        {member.permissions.includes('*')
                          ? 'All 11 permissions (*)'
                          : `${member.permissions.length} module permissions`}
                      </div>
                    </td>
                    <td>
                      <span className="text-[13px] text-ink-soft">
                        {member.allowedExams.includes('*')
                          ? 'All Exams'
                          : member.allowedExams.join(', ')}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={statusTone(member.status)}>{member.status}</Badge>
                        {member.mustChangePassword ? (
                          <Badge tone="warning">1-Time Temp Password</Badge>
                        ) : (
                          <Badge tone="positive">Permanent Password Set</Badge>
                        )}
                      </div>
                    </td>
                    <td className="text-[13px] text-muted">
                      {member.lastLoginAt ? relativeTime(member.lastLoginAt) : 'Never signed in'}
                    </td>
                    <td>
                      {isSeededSuper ? (
                        <span className="text-[12px] text-muted">Protected</span>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingStaff(member)}
                            className="btn btn-ghost btn-sm"
                            title="Edit Role & Permissions"
                          >
                            <Edit3 size={13} /> RBAC
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleResetTempPassword(member)}
                            className="btn btn-ghost btn-sm"
                            title="Send new one-time temporary password"
                          >
                            <KeyRound size={13} /> Temp Pass
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleSuspend(member)}
                            className="btn btn-ghost btn-sm"
                            title={member.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
                          >
                            {member.status === 'Suspended' ? (
                              <UserCheck size={14} className="text-positive" />
                            ) : (
                              <UserX size={14} className="text-warning" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteStaff(member)}
                            className="btn btn-ghost btn-sm text-negative"
                            title="Delete account"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Outbound Onboarding Email Dispatch Log */}
      <section className="card overflow-hidden">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[16.5px] font-semibold text-ink">
              Credential Email Dispatch Log ({dispatches.length})
            </h2>
            <p className="text-[13px] text-muted">
              Record of onboarding &amp; temporary-password emails dispatched to staff members.
            </p>
          </div>
          <Mail size={17} className="text-muted" />
        </header>

        {dispatches.length === 0 ? (
          <p className="px-5 py-6 text-center text-[13.5px] text-muted">
            No staff invitation emails sent yet. Click <strong>Add Admin Account</strong> above to onboard team members.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Username</th>
                  <th>Assigned Role</th>
                  <th>Delivery</th>
                  <th>Invited By</th>
                  <th>Sent</th>
                </tr>
              </thead>
              <tbody>
                {dispatches.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="font-medium text-ink">{d.name}</div>
                      <div className="text-[12px] text-muted">{d.email}</div>
                    </td>
                    <td className="font-mono text-[13px]">@{d.username}</td>
                    <td>
                      <Badge tone="brand">{ROLE_DEFINITIONS[d.role]?.label || d.role}</Badge>
                    </td>
                    <td>
                      <Badge tone="positive">
                        {d.channel === 'resend_api' ? 'Sent via Resend' : 'Dispatched to Outbox'}
                      </Badge>
                    </td>
                    <td>@{d.invitedBy}</td>
                    <td className="text-[12.5px] text-muted">{relativeTime(d.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Invite / Create Staff Modal */}
      {inviteOpen ? (
        <StaffEditorModal
          token={token}
          exams={data.exams.map((e) => e.id)}
          onClose={() => setInviteOpen(false)}
          onInvited={async (result) => {
            setInviteOpen(false)
            setDispatchedResult(result)
            await loadStaff()
            notify(`Created @${result.account.username} & dispatched temp password to ${result.account.email}`)
          }}
        />
      ) : null}

      {/* Edit Existing Staff RBAC Modal */}
      {editingStaff ? (
        <StaffEditorModal
          token={token}
          initial={editingStaff}
          exams={data.exams.map((e) => e.id)}
          onClose={() => setEditingStaff(null)}
          onUpdated={async () => {
            setEditingStaff(null)
            await loadStaff()
            notify('Updated staff role & permissions')
          }}
        />
      ) : null}

      {/* Dispatched Credentials Confirmation & Email Preview Modal */}
      {dispatchedResult ? (
        <Modal
          title="Login Credentials Dispatched"
          subtitle={`Sent to ${dispatchedResult.account.email} · One-time temporary password active`}
          onClose={() => setDispatchedResult(null)}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-positive/30 bg-positive-soft/60 p-4 text-[13.5px] text-ink">
              <p className="font-semibold text-positive">
                Account provisioned for {dispatchedResult.account.name}
              </p>
              <p className="mt-1 text-ink-soft">
                When <strong>@{dispatchedResult.account.username}</strong> signs in with this one-time temporary password, the portal will immediately require them to set their own permanent password.
              </p>
            </div>

            <div className="grid gap-3 rounded-xl border border-line bg-surface-2 p-4 sm:grid-cols-2">
              <div>
                <span className="label">Assigned Username</span>
                <p className="mt-1 font-mono text-[16px] font-bold text-ink">
                  {dispatchedResult.account.username}
                </p>
              </div>
              <div>
                <span className="label">One-Time Temp Password</span>
                <p className="mt-1 font-mono text-[16px] font-bold text-brand-ink">
                  {dispatchedResult.tempPassword}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[12.5px] font-semibold uppercase tracking-wide text-muted">
                Dispatched Email Content ({dispatchedResult.account.email})
              </p>
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-surface-2/50 p-3.5 font-sans text-[13px] leading-relaxed text-ink-soft">
                {dispatchedResult.dispatch.bodyPreview}
              </pre>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => {
                  const text = `SabPadho Admin Login\nUsername: ${dispatchedResult.account.username}\nOne-Time Temporary Password: ${dispatchedResult.tempPassword}`
                  void navigator.clipboard?.writeText(text)
                  notify('Copied username & one-time temp password')
                }}
                className="btn btn-secondary"
              >
                <Copy size={14} /> Copy Credentials
              </button>
              <button
                type="button"
                onClick={() => setDispatchedResult(null)}
                className="btn btn-primary"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}

function StaffEditorModal({
  token,
  initial,
  exams,
  onClose,
  onInvited,
  onUpdated,
}: {
  token: string
  initial?: StaffAccount
  exams: string[]
  onClose: () => void
  onInvited?: (res: DispatchedResult) => Promise<void>
  onUpdated?: () => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [username, setUsername] = useState(initial?.username ?? '')
  const [usernameTouched, setUsernameTouched] = useState(Boolean(initial))
  const [role, setRole] = useState<AdminRole>(initial?.role ?? 'curriculum_lead')
  const [permissions, setPermissions] = useState<string[]>(
    initial?.permissions.includes('*')
      ? PERMISSION_CATALOG.map((p) => p.id)
      : (initial?.permissions ?? ROLE_DEFINITIONS.curriculum_lead.defaultPermissions),
  )
  const [allExamsAccess, setAllExamsAccess] = useState(
    !initial || initial.allowedExams.includes('*'),
  )
  const [allowedExams, setAllowedExams] = useState<string[]>(
    initial && !initial.allowedExams.includes('*') ? initial.allowedExams : exams,
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function handleRoleChange(nextRole: AdminRole) {
    setRole(nextRole)
    setPermissions([...ROLE_DEFINITIONS[nextRole].defaultPermissions])
  }

  function togglePermission(perm: AdminPermission) {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    )
    if (role !== 'super_admin' && role !== 'custom') {
      setRole('custom')
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const finalExams = allExamsAccess ? ['*'] : allowedExams.length ? allowedExams : ['*']
      const finalPermissions = role === 'super_admin' ? ['*'] : permissions

      if (initial) {
        const res = await fetch(`/api/admin/staff/${encodeURIComponent(initial.username)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            role,
            permissions: finalPermissions,
            allowedExams: finalExams,
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          setError(json.error || 'Could not update account.')
          return
        }
        if (onUpdated) await onUpdated()
      } else {
        const res = await fetch('/api/admin/staff/invite', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            username: username.trim() || undefined,
            role,
            permissions: finalPermissions,
            allowedExams: finalExams,
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          setError(json.error || 'Could not create admin account.')
          return
        }
        if (onInvited) await onInvited(json)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={initial ? `Edit RBAC · @${initial.username}` : 'Add Admin Account & Send Temp Password'}
      subtitle={
        initial
          ? 'Update role preset, granular module permissions, and allowed exam tracks.'
          : 'Enter staff name & email. Their username and one-time temporary password will be sent immediately.'
      }
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Full Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rohan Deshmukh"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Email Address *</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (!usernameTouched) {
                  setUsername(
                    e.target.value
                      .split('@')[0]
                      .toLowerCase()
                      .replace(/[^a-z0-9._-]/g, ''),
                  )
                }
              }}
              placeholder="rohan@sabpadho.in"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Login Username</label>
            <input
              disabled={Boolean(initial)}
              value={username}
              onChange={(e) => {
                setUsernameTouched(true)
                setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))
              }}
              placeholder="rohan"
              className="field font-mono"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold">Role Preset</label>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(ROLE_DEFINITIONS) as AdminRole[]).map((rKey) => {
              const def = ROLE_DEFINITIONS[rKey]
              const active = role === rKey
              return (
                <button
                  key={rKey}
                  type="button"
                  onClick={() => handleRoleChange(rKey)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-brand bg-brand-soft/50'
                      : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[13.5px] font-semibold text-ink">{def.label}</span>
                    {active ? <Check size={14} className="text-brand" /> : null}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11.5px] text-muted">{def.summary}</p>
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold">
            Granular Module Permissions
          </label>
          <div className="grid gap-2 rounded-xl border border-line bg-surface-2/40 p-3 sm:grid-cols-2">
            {PERMISSION_CATALOG.map((perm) => {
              const checked = role === 'super_admin' || permissions.includes(perm.id)
              return (
                <label
                  key={perm.id}
                  className="flex cursor-pointer items-start gap-2.5 rounded-lg p-1.5 text-[13px] hover:bg-surface"
                >
                  <input
                    type="checkbox"
                    disabled={role === 'super_admin'}
                    checked={checked}
                    onChange={() => togglePermission(perm.id)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong className="block font-medium text-ink">{perm.label}</strong>
                    <span className="text-[11.5px] text-muted">{perm.description}</span>
                  </span>
                </label>
              )
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-[13px] font-semibold">Allowed Exam Scope</label>
            <label className="inline-flex items-center gap-1.5 text-[12.5px] font-medium">
              <input
                type="checkbox"
                checked={allExamsAccess}
                onChange={(e) => setAllExamsAccess(e.target.checked)}
              />
              Access All Exams
            </label>
          </div>
          {!allExamsAccess ? (
            <div className="flex flex-wrap gap-1.5">
              {exams.map((ex) => {
                const active = allowedExams.includes(ex)
                return (
                  <button
                    key={ex}
                    type="button"
                    onClick={() =>
                      setAllowedExams((prev) =>
                        prev.includes(ex) ? prev.filter((i) => i !== ex) : [...prev, ex],
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[12.5px] font-medium ${
                      active
                        ? 'border-brand bg-brand-soft text-brand-ink'
                        : 'border-line text-muted'
                    }`}
                  >
                    {ex}
                  </button>
                )
              })}
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="rounded-xl border border-negative/30 bg-negative-soft px-3.5 py-2.5 text-[13px] text-negative">
            {error}
          </div>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            <Shield size={15} />
            {saving
              ? 'Saving…'
              : initial
                ? 'Save RBAC Changes'
                : 'Create & Send Temp Password'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
