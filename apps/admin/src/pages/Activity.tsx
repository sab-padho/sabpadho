import { useMemo, useState } from 'react'
import { Download, Shield } from 'lucide-react'
import { ROLE_DEFINITIONS, type AdminRole } from '../rbac'
import { useAdmin } from '../store'
import {
  Badge,
  PageHeader,
  SearchInput,
  downloadCsv,
  formatDate,
  relativeTime,
  useToast,
} from '../ui'

export function ActivityPage() {
  const { data } = useAdmin()
  const notify = useToast()
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return data.activity
    return data.activity.filter(
      (item) =>
        item.actor.toLowerCase().includes(term) ||
        item.action.toLowerCase().includes(term) ||
        item.target.toLowerCase().includes(term),
    )
  }, [data.activity, query])

  function exportCsv() {
    downloadCsv('sabpadho-audit-log.csv', [
      ['Timestamp', 'Actor', 'Role', 'Action', 'Target'],
      ...filtered.map((e) => [e.at, e.actor, e.actorRole ?? 'staff', e.action, e.target]),
    ])
    notify('Exported security & curriculum audit log')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="COMPLIANCE & GOVERNANCE"
        title="Security & Audit Log"
        description="Chronological trail of every curriculum edit, Razorpay configuration update, learner moderation, and RBAC event."
        actions={
          <button type="button" onClick={exportCsv} className="btn btn-secondary btn-sm">
            <Download size={14} /> Export Audit CSV
          </button>
        }
      />

      <div className="card p-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Filter by @actor, action, or curriculum target…"
        />
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Actor</th>
                <th>Role</th>
                <th>Action</th>
                <th>Target</th>
                <th>When</th>
              </tr>
            </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[13.5px] text-muted">
                      No audit events recorded yet.
                    </td>
                  </tr>
                ) : (
                  filtered.map((entry) => {
                    const roleDef =
                      entry.actorRole && ROLE_DEFINITIONS[entry.actorRole as AdminRole]
                        ? ROLE_DEFINITIONS[entry.actorRole as AdminRole]
                        : null
                    return (
                      <tr key={entry.id}>
                        <td className="font-mono text-[13px] font-semibold text-ink">
                          {entry.actor}
                        </td>
                        <td>
                          <Badge tone={roleDef?.tone ?? 'neutral'}>
                            <Shield size={11} /> {roleDef?.label ?? (entry.actorRole || 'Admin')}
                          </Badge>
                        </td>
                        <td className="text-ink-soft">{entry.action}</td>
                        <td className="font-medium text-ink">{entry.target}</td>
                        <td className="text-[12.5px] text-muted" title={formatDate(entry.at)}>
                          {relativeTime(entry.at)}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
