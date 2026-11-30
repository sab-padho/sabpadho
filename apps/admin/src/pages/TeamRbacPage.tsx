import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from '../../../web/src/lib/supabase'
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
  tempPassword?: string
  dispatch?: InviteDispatchRecord | null
}

function toSabPadhoUsername(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/^@+/, '')
  const local = (cleaned.includes('@') ? cleaned.split('@')[0] : cleaned).replace(
    /[^a-z0-9._-]/g,
    '',
  )
  return local ? `${local}@sabpadho.com` : ''
}

function extractLocalHandle(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/^@+/, '')
  return (cleaned.includes('@') ? cleaned.split('@')[0] : cleaned).replace(/[^a-z0-9._-]/g, '')
}

export function TeamRbacPage() {
  const { token, admin, data, refreshState } = useAdmin()
  const notify = useToast()

  const [staff, setStaff] = useState<StaffAccount[]>([])
  const [primaryOwner, setPrimaryOwner] = useState('')
  const [dispatches, setDispatches] = useState<InviteDispatchRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editingStaff, setEditingStaff] = useState<StaffAccount | null>(null)
  const [passwordStaff, setPasswordStaff] = useState<StaffAccount | null>(null)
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
        setPrimaryOwner(typeof json.primaryOwner === 'string' ? json.primaryOwner : '')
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
        `Issue a new one-time temporary password for ${account.username} (${account.email})? They will be required to set a new permanent password on next login.`,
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
    if (isSupabaseConfigured && supabase && json.tempPassword) {
      try {
        await supabase.rpc('admin_set_staff_password', {
          p_target_username: account.username,
          p_new_password: json.tempPassword,
          p_must_change: true,
        })
      } catch {
        // Non-blocking DB sync
      }
    }
    setDispatchedResult(json)
    await loadStaff()
    await refreshState()
    notify(`Issued new temporary password for ${account.username}`)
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
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      notify(json.error || 'Could not update staff status')
      return
    }
    await loadStaff()
    await refreshState()
    notify(`Set ${account.username} to ${nextStatus}`)
  }

  async function handleDeleteStaff(account: StaffAccount) {
    if (!window.confirm(`Permanently remove staff account ${account.username}?`)) return
    const res = await fetch(`/api/admin/staff/${encodeURIComponent(account.username)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      notify(json.error || 'Could not delete staff account')
      return
    }
    await loadStaff()
    await refreshState()
    notify(`Removed ${account.username}`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Team"
        title="Team & access"
        description="Staff accounts, passwords and module permissions."
        actions={
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="btn btn-primary btn-sm"
          >
            <Plus size={15} /> Add staff account
          </button>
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
              All staff sign in using their <code className="text-ink">username@sabpadho.com</code> identity and password.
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
              {loading && staff.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="px-4 py-8 text-center text-[13px] text-muted">
                      Loading staff accounts…
                    </div>
                  </td>
                </tr>
              ) : null}
              {staff.map((member) => {
                const isPrimaryOwner = Boolean(primaryOwner) && member.username === primaryOwner
                const isSelf = member.username === admin.username
                const roleDef = ROLE_DEFINITIONS[member.role] ?? ROLE_DEFINITIONS.custom
                return (
                  <tr key={member.username}>
                    <td>
                      <div className="flex items-center gap-2">
                        <strong className="font-semibold text-ink">{member.name}</strong>
                        {isSelf ? <Badge tone="neutral">You</Badge> : null}
                      </div>
                      <div className="text-[12.5px] text-muted">
                        <span className="font-mono text-ink-soft">{member.username}</span>
                        {member.email && member.email !== member.username
                          ? ` · ${member.email}`
                          : ''}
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
                          <Badge tone="warning">Temp Password</Badge>
                        ) : (
                          <Badge tone="positive">Password Active</Badge>
                        )}
                      </div>
                    </td>
                    <td className="text-[13px] text-muted">
                      {member.lastLoginAt ? relativeTime(member.lastLoginAt) : 'Never signed in'}
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingStaff(member)}
                          className="btn btn-ghost btn-sm"
                          title="Edit account details, role & permissions"
                        >
                          <Edit3 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setPasswordStaff(member)}
                          className="btn btn-ghost btn-sm"
                          title="Set or change staff password"
                        >
                          <KeyRound size={13} /> Password
                        </button>
                        {!isPrimaryOwner ? (
                          <button
                            type="button"
                            onClick={() => void handleResetTempPassword(member)}
                            className="btn btn-ghost btn-sm"
                            title="Issue one-time temporary password"
                          >
                            Temp Reset
                          </button>
                        ) : null}
                        {!isPrimaryOwner && !isSelf ? (
                          <>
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
                          </>
                        ) : null}
                      </div>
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
              Credential Dispatch Log ({dispatches.length})
            </h2>
            <p className="text-[13px] text-muted">
              Record of onboarding &amp; temporary-password dispatches to staff members.
            </p>
          </div>
          <Mail size={17} className="text-muted" />
        </header>

        {dispatches.length === 0 ? (
          <p className="px-5 py-6 text-center text-[13.5px] text-muted">
            No staff invitation dispatches recorded yet. Click <strong>Add Staff Account</strong> above to onboard team members.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Staff Username</th>
                  <th>Assigned Role</th>
                  <th>Delivery</th>
                  <th>Issued By</th>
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
                    <td className="font-mono text-[13px]">{d.username}</td>
                    <td>
                      <Badge tone="brand">{ROLE_DEFINITIONS[d.role]?.label || d.role}</Badge>
                    </td>
                    <td>
                      <Badge tone="positive">
                        {d.channel === 'resend_api' ? 'Sent via Resend' : 'Dispatched to Outbox'}
                      </Badge>
                    </td>
                    <td className="font-mono text-[12.5px]">{d.invitedBy}</td>
                    <td className="text-[12.5px] text-muted">{relativeTime(d.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create Staff Modal */}
      {inviteOpen ? (
        <StaffEditorModal
          token={token}
          exams={data.exams.map((e) => e.id)}
          onClose={() => setInviteOpen(false)}
          onInvited={async (result) => {
            setInviteOpen(false)
            if (result.tempPassword && result.dispatch) {
              setDispatchedResult(result)
            }
            await loadStaff()
            await refreshState()
            notify(`Created staff account ${result.account.username}`)
          }}
        />
      ) : null}

      {/* Edit Existing Staff Account & RBAC Modal */}
      {editingStaff ? (
        <StaffEditorModal
          token={token}
          initial={editingStaff}
          primaryOwner={primaryOwner}
          exams={data.exams.map((e) => e.id)}
          onClose={() => setEditingStaff(null)}
          onUpdated={async () => {
            setEditingStaff(null)
            await loadStaff()
            await refreshState()
            notify('Updated staff account & RBAC settings')
          }}
        />
      ) : null}

      {/* Set / Change Staff Password Modal */}
      {passwordStaff ? (
        <StaffPasswordModal
          token={token}
          account={passwordStaff}
          onClose={() => setPasswordStaff(null)}
          onSaved={async () => {
            const target = passwordStaff.username
            setPasswordStaff(null)
            await loadStaff()
            await refreshState()
            notify(`Updated password for ${target}`)
          }}
        />
      ) : null}

      {/* Dispatched Credentials Confirmation Modal */}
      {dispatchedResult && dispatchedResult.tempPassword ? (
        <Modal
          title="Login Credentials Dispatched"
          subtitle={`Sent to ${dispatchedResult.account.email} · One-time temporary password active`}
          onClose={() => setDispatchedResult(null)}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-positive/30 bg-positive-soft/60 p-4 text-[13.5px] text-ink">
              <p className="font-semibold text-positive">
                Account ready for {dispatchedResult.account.name}
              </p>
              <p className="mt-1 text-ink-soft">
                When <strong>{dispatchedResult.account.username}</strong> signs in with this temporary password, they will be prompted to set a permanent password.
              </p>
            </div>

            <div className="grid gap-3 rounded-xl border border-line bg-surface-2 p-4 sm:grid-cols-2">
              <div>
                <span className="label">Staff Username</span>
                <p className="mt-1 font-mono text-[15px] font-bold text-ink">
                  {dispatchedResult.account.username}
                </p>
              </div>
              <div>
                <span className="label">Temporary Password</span>
                <p className="mt-1 font-mono text-[15px] font-bold text-brand-ink">
                  {dispatchedResult.tempPassword}
                </p>
              </div>
            </div>

            {dispatchedResult.dispatch?.bodyPreview ? (
              <div>
                <p className="mb-1.5 text-[12.5px] font-semibold uppercase tracking-wide text-muted">
                  Dispatched Email Content ({dispatchedResult.account.email})
                </p>
                <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-surface-2/50 p-3.5 font-sans text-[13px] leading-relaxed text-ink-soft">
                  {dispatchedResult.dispatch.bodyPreview}
                </pre>
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={() => {
                  const text = `SabPadho Admin Login\nUsername: ${dispatchedResult.account.username}\nPassword: ${dispatchedResult.tempPassword}`
                  void navigator.clipboard?.writeText(text)
                  notify('Copied username & password')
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

function StaffPasswordModal({
  token,
  account,
  onClose,
  onSaved,
}: {
  token: string
  account: StaffAccount
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [mustChangePassword, setMustChangePassword] = useState(false)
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
      const res = await fetch('/api/admin/staff/set-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          username: account.username,
          newPassword,
          mustChangePassword,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error || 'Could not update staff password.')
        return
      }
      if (isSupabaseConfigured && supabase) {
        try {
          await supabase.rpc('admin_set_staff_password', {
            p_target_username: account.username,
            p_new_password: newPassword,
            p_must_change: mustChangePassword,
          })
        } catch {
          // Non-blocking DB sync
        }
      }
      await onSaved()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Set Password · ${account.name}`}
      subtitle={`Update password for ${account.username}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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
            checked={mustChangePassword}
            onChange={(e) => setMustChangePassword(e.target.checked)}
          />
          <span>Require staff member to choose a new password on next sign-in</span>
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
            {saving ? 'Updating…' : 'Save Staff Password'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function StaffEditorModal({
  token,
  initial,
  primaryOwner = '',
  exams,
  onClose,
  onInvited,
  onUpdated,
}: {
  token: string
  initial?: StaffAccount
  primaryOwner?: string
  exams: string[]
  onClose: () => void
  onInvited?: (res: DispatchedResult) => Promise<void>
  onUpdated?: () => Promise<void>
}) {
  const isPrimaryOwner = Boolean(primaryOwner) && initial?.username === primaryOwner

  const [name, setName] = useState(initial?.name ?? '')
  const [email, setEmail] = useState(initial?.email ?? '')
  const [handle, setHandle] = useState(initial ? extractLocalHandle(initial.username) : '')
  const [handleTouched, setHandleTouched] = useState(Boolean(initial))
  const [customPassword, setCustomPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [mustChangePassword, setMustChangePassword] = useState(true)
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

  const resolvedUsername = handle ? `${handle}@sabpadho.com` : ''

  function handleRoleChange(nextRole: AdminRole) {
    if (isPrimaryOwner) return
    setRole(nextRole)
    setPermissions([...ROLE_DEFINITIONS[nextRole].defaultPermissions])
  }

  function togglePermission(perm: AdminPermission) {
    if (isPrimaryOwner) return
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
    if (!handle || handle.length < 2) {
      setError('Please enter a valid @sabpadho.com username handle.')
      return
    }
    if (!initial && customPassword && customPassword.length < 8) {
      setError('Custom password must be at least 8 characters long.')
      return
    }
    setSaving(true)
    try {
      const finalExams = allExamsAccess ? ['*'] : allowedExams.length ? allowedExams : ['*']
      const finalPermissions = role === 'super_admin' ? ['*'] : permissions
      const normalizedUsername = toSabPadhoUsername(handle)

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
            newUsername: !isPrimaryOwner ? normalizedUsername : undefined,
            role: isPrimaryOwner ? 'super_admin' : role,
            permissions: isPrimaryOwner ? ['*'] : finalPermissions,
            allowedExams: isPrimaryOwner ? ['*'] : finalExams,
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          setError(json.error || 'Could not update staff account.')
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
            username: normalizedUsername,
            customPassword: customPassword || undefined,
            mustChangePassword: customPassword ? mustChangePassword : true,
            role,
            permissions: finalPermissions,
            allowedExams: finalExams,
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          setError(json.error || 'Could not create staff account.')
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
      title={initial ? `Edit Staff Account · ${initial.username}` : 'Add Staff Account (@sabpadho.com)'}
      subtitle={
        initial
          ? 'Update profile details, @sabpadho.com login identity, role preset, and module permissions.'
          : 'Provision a new @sabpadho.com administrator with either a custom password or an auto-dispatched temporary password.'
      }
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Full Name *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Staff full name"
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
                if (!handleTouched) {
                  setHandle(extractLocalHandle(e.target.value))
                }
              }}
              placeholder="username@sabpadho.com"
              className="field"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Staff Login Username (@sabpadho.com) *
            </label>
            <div className="flex items-center overflow-hidden rounded-xl border border-line bg-surface focus-within:border-brand">
              <input
                required
                disabled={isPrimaryOwner}
                value={handle}
                onChange={(e) => {
                  setHandleTouched(true)
                  setHandle(extractLocalHandle(e.target.value))
                }}
                placeholder="username"
                className="w-full min-w-0 bg-transparent px-3 py-2 font-mono text-[13.5px] text-ink outline-none"
              />
              <span className="shrink-0 border-l border-line bg-surface-2 px-3 py-2 font-mono text-[12.5px] text-muted">
                @sabpadho.com
              </span>
            </div>
            {resolvedUsername ? (
              <p className="mt-1 text-[11.5px] text-muted">
                Signs in as <code className="text-ink">{resolvedUsername}</code>
              </p>
            ) : null}
          </div>

          {!initial ? (
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Initial Password (optional)
              </label>
              <div className="relative">
                <input
                  minLength={8}
                  type={showPass ? 'text' : 'password'}
                  value={customPassword}
                  onChange={(e) => setCustomPassword(e.target.value)}
                  placeholder="Leave blank to auto-generate temp password"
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
              {customPassword ? (
                <label className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] text-muted">
                  <input
                    type="checkbox"
                    checked={mustChangePassword}
                    onChange={(e) => setMustChangePassword(e.target.checked)}
                  />
                  Require password change on first login
                </label>
              ) : null}
            </div>
          ) : null}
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
                  disabled={isPrimaryOwner}
                  onClick={() => handleRoleChange(rKey)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-brand bg-brand-soft/50'
                      : 'border-line bg-surface hover:border-line-strong'
                  } ${isPrimaryOwner ? 'opacity-75' : ''}`}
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
                    disabled={role === 'super_admin' || isPrimaryOwner}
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

        {exams.length > 0 ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-[13px] font-semibold">Allowed Exam Scope</label>
              <label className="inline-flex items-center gap-1.5 text-[12.5px] font-medium">
                <input
                  type="checkbox"
                  disabled={isPrimaryOwner}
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
        ) : null}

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
            <Shield size={15} />
            {saving
              ? 'Saving…'
              : initial
                ? 'Save Account Changes'
                : customPassword
                  ? 'Create Staff Account'
                  : 'Create & Dispatch Temp Password'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
