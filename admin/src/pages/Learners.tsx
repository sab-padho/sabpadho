import { useMemo, useState } from 'react'
import { Download, UserCheck, UserX } from 'lucide-react'
import { TOTAL_LEARNERS, type Learner } from '../data'
import { useAdmin } from '../store'
import {
  Badge,
  Drawer,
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
  const { data, setLearnerStatus } = useAdmin()
  const notify = useToast()

  const [query, setQuery] = useState('')
  const [examFilter, setExamFilter] = useState('All Exams')
  const [statusFilter, setStatusFilter] = useState('All Status')
  const [selected, setSelected] = useState<Learner | null>(null)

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
      ['ID', 'Name', 'Email', 'Target Exam', 'Plan', 'Status', 'Attempts', 'Accuracy %', 'Streak'],
      ...filtered.map((l) => [
        l.id,
        l.name,
        l.email,
        l.target,
        l.plan ?? 'Free Starter',
        l.status,
        l.attempts,
        l.accuracy,
        l.streak,
      ]),
    ])
    notify(`Exported ${filtered.length} learner accounts`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="LEARNER OPERATIONS"
        title="Learners Directory"
        description={`${number(Math.max(TOTAL_LEARNERS, data.learners.length))} total learners · Automatically merges Google signups from the SabPadho portal.`}
        actions={
          <button type="button" onClick={exportCsv} className="btn btn-secondary btn-sm">
            <Download size={14} /> Export CSV
          </button>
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
            options={['All Exams', ...data.exams.map((e) => e.id)]}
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
                <th>Solved</th>
                <th>Accuracy</th>
                <th>Status</th>
                <th>Last Active</th>
                <th>Moderation</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((learner) => (
                <tr
                  key={learner.id}
                  onClick={() => setSelected(learner)}
                  className="cursor-pointer"
                >
                  <td>
                    <div className="font-semibold text-ink">{learner.name}</div>
                    <div className="text-[12.5px] text-muted">
                      {learner.username ? `@${learner.username} · ` : ''}
                      {learner.email}
                    </div>
                  </td>
                  <td>
                    <Badge tone="brand">{learner.target}</Badge>
                  </td>
                  <td className="text-[13.5px]">{learner.plan ?? 'Free Starter'}</td>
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
                    <button
                      type="button"
                      onClick={() => {
                        const next = learner.status === 'Suspended' ? 'Active' : 'Suspended'
                        setLearnerStatus(learner.id, next)
                        notify(`Set ${learner.name} to ${next}`)
                      }}
                      className="btn btn-ghost btn-sm"
                    >
                      {learner.status === 'Suspended' ? (
                        <>
                          <UserCheck size={14} className="text-positive" /> Activate
                        </>
                      ) : (
                        <>
                          <UserX size={14} className="text-warning" /> Suspend
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {selected ? (
        <Drawer
          title={selected.name}
          subtitle={`${selected.email} · Joined ${formatDate(selected.joined)}`}
          onClose={() => setSelected(null)}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Target Exam</span>
                <p className="mt-1 font-semibold text-ink">{selected.target}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
                <span className="label">Subscription</span>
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
          </div>
        </Drawer>
      ) : null}
    </div>
  )
}
