import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  CreditCard,
  FileQuestion,
  Plus,
  Users,
} from 'lucide-react'
import { hasAdminPermission, type AdminPage } from '../rbac'
import { useAdmin } from '../store'
import { Badge, Bars, PageHeader, Progress, Sparkline, formatDate, number, relativeTime } from '../ui'

export function DashboardPage({ onNavigate }: { onNavigate: (page: AdminPage) => void }) {
  const { data, razorpay, admin, lastSyncedAt } = useAdmin()

  const totalLearners = data.learners.length
  const activeLearners = data.learners.filter((l) => l.status === 'Active').length
  const totalChapters = data.subjects.reduce((sum, s) => sum + s.chapters.length, 0)
  const publishedChapters = data.subjects.reduce(
    (sum, s) => sum + s.chapters.filter((c) => c.status === 'Published').length,
    0,
  )
  const publishedExams = data.exams.filter((e) => e.status === 'Published').length
  const publishedQuestions = data.publishedQuestions
  const publishedNotes = data.notes.filter((n) => n.status === 'Published').length
  const publishedMocks = data.mocks.filter((m) => m.status === 'Published').length
  const aiUsageEvents = data.aiUsage ?? []
  const aiUsageTotals = aiUsageEvents.reduce((totals, event) => ({
    uploads: totals.uploads + 1,
    promptTokens: totals.promptTokens + event.promptTokens,
    completionTokens: totals.completionTokens + event.completionTokens,
    totalTokens: totals.totalTokens + event.totalTokens,
  }), { uploads: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0 })
  const aiUsageByUser = Array.from(aiUsageEvents.reduce((users, event) => {
    const existing = users.get(event.adminUsername) ?? {
      username: event.adminUsername,
      name: event.adminName || event.adminUsername,
      uploads: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
    }
    existing.uploads += 1
    existing.promptTokens += event.promptTokens
    existing.completionTokens += event.completionTokens
    existing.totalTokens += event.totalTokens
    users.set(event.adminUsername, existing)
    return users
  }, new Map<string, { username: string; name: string; uploads: number; promptTokens: number; completionTokens: number; totalTokens: number }>()).values())
    .sort((a, b) => b.totalTokens - a.totalTokens)
  const canSeeAiUsage = hasAdminPermission(admin, 'analytics.view') || hasAdminPermission(admin, 'curriculum.manage') || hasAdminPermission(admin, 'questions.manage')

  const paidPlans = data.plans.filter((p) => p.price > 0)
  const paidSubscribers = paidPlans.reduce((sum, p) => sum + p.learners, 0)
  const annualRunRate = paidPlans.reduce((sum, p) => {
    const multiplier = p.period === 'month' ? 12 : p.period === 'quarter' ? 4 : 1
    return sum + p.learners * p.price * multiplier
  }, 0)

  const recent14 = data.daily.slice(-14)
  const hasDaily = recent14.some((d) => d.attempts > 0 || d.learners > 0)
  const weekAttempts = recent14.slice(-7).reduce((s, d) => s + d.attempts, 0)
  const prevWeekAttempts = recent14.slice(0, 7).reduce((s, d) => s + d.attempts, 0)
  const weekDelta =
    prevWeekAttempts > 0 ? Math.round(((weekAttempts - prevWeekAttempts) / prevWeekAttempts) * 100) : null

  const queue = [
    {
      label: 'Exam tracks in draft',
      count: data.exams.filter((e) => e.status === 'Draft').length,
      target: 'Exams & Curriculum' as AdminPage,
      perm: 'curriculum.manage' as const,
    },
    {
      label: 'Chapters not published',
      count: data.subjects.reduce(
        (sum, s) => sum + s.chapters.filter((c) => c.status !== 'Published').length,
        0,
      ),
      target: 'Exams & Curriculum' as AdminPage,
      perm: 'curriculum.manage' as const,
    },
    {
      label: 'Questions not published',
      count: data.questionsTotal - data.publishedQuestions,
      target: 'Question Bank' as AdminPage,
      perm: 'questions.manage' as const,
    },
    {
      label: 'Mock papers in draft',
      count: data.mocks.filter((m) => m.status !== 'Published').length,
      target: 'Mock Tests' as AdminPage,
      perm: 'mocks.manage' as const,
    },
  ].filter((item) => hasAdminPermission(admin, item.perm))

  const recentActivity = data.activity.slice(0, 6)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="Content, learners and billing across the SabPadho platform."
        actions={
          hasAdminPermission(admin, 'curriculum.manage') ? (
            <button
              type="button"
              onClick={() => onNavigate('Exams & Curriculum')}
              className="btn btn-primary btn-sm"
            >
              <Plus size={15} /> New exam track
            </button>
          ) : null
        }
      />

      {/* Status summary */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line pb-4 text-[13px] text-muted">
        <span>
          <strong className="num font-semibold text-ink">{publishedExams}</strong> exams live
        </span>
        <span>
          <strong className="num font-semibold text-ink">{data.subjects.length}</strong> subjects ·{' '}
          <strong className="num font-semibold text-ink">{publishedChapters}</strong>
          {totalChapters ? `/${totalChapters}` : ''} chapters
        </span>
        <span>
          <strong className="num font-semibold text-ink">{number(publishedQuestions)}</strong>{' '}
          questions
        </span>
        <span>
          <strong className="num font-semibold text-ink">{publishedNotes}</strong> note sets
        </span>
        <span>
          <strong className="num font-semibold text-ink">{publishedMocks}</strong> mock papers
        </span>
        <Badge tone={razorpay.enabled ? 'positive' : 'neutral'}>
          Razorpay {razorpay.enabled ? razorpay.mode.toUpperCase() : 'not configured'}
        </Badge>
        <span className="ml-auto text-[12.5px]">
          Updated {lastSyncedAt ? relativeTime(lastSyncedAt) : 'on load'}
        </span>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">Learners</span>
            <Users size={16} className="text-muted" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              {number(totalLearners)}
            </strong>
            <span className="text-[12.5px] text-muted">{activeLearners} active</span>
          </div>
          {hasDaily ? (
            <div className="mt-3">
              <Sparkline values={recent14.map((d) => d.learners)} tone="positive" />
            </div>
          ) : null}
          <p className="mt-2 text-[12.5px] text-muted">{paidSubscribers} on a paid plan</p>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">Question bank</span>
            <FileQuestion size={16} className="text-muted" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              {number(data.questionsTotal)}
            </strong>
            <span className="text-[12.5px] text-muted">published {publishedQuestions}</span>
          </div>
          <div className="mt-3">
            <Progress
              value={Math.round((publishedQuestions / Math.max(1, data.questionsTotal)) * 100)}
            />
          </div>
          <p className="mt-2 text-[12.5px] text-muted">
            {data.questionsTotal - publishedQuestions} awaiting publication
          </p>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">Practice volume (7d)</span>
            <BookOpen size={16} className="text-muted" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              {number(weekAttempts)}
            </strong>
            {weekDelta !== null ? (
              <span
                className={`text-[12.5px] font-medium ${weekDelta >= 0 ? 'text-positive' : 'text-negative'}`}
              >
                {weekDelta >= 0 ? '+' : ''}
                {weekDelta}% vs previous week
              </span>
            ) : null}
          </div>
          {hasDaily ? (
            <div className="mt-3">
              <Sparkline values={recent14.map((d) => d.attempts)} />
            </div>
          ) : null}
          <p className="mt-2 text-[12.5px] text-muted">
            {data.mocks.length} mock papers · {totalChapters} chapters across{' '}
            {data.subjects.length} subjects
          </p>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">Annual run rate</span>
            <CreditCard size={16} className="text-muted" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              ₹{number(annualRunRate)}
            </strong>
            <span className="text-[12.5px] text-muted">{paidSubscribers} paid</span>
          </div>
          <div className="mt-3">
            <Progress
              value={Math.round((paidSubscribers / Math.max(1, totalLearners)) * 100)}
              tone="positive"
            />
          </div>
          <p className="mt-2 text-[12.5px] text-muted">
            {data.plans.filter((p) => p.status === 'Published').length} plans ·{' '}
            {data.coupons.filter((c) => c.status === 'Active').length} active coupons
          </p>
        </div>
      </div>

      {canSeeAiUsage ? (
        <section className="card overflow-hidden">
          <header className="border-b border-line px-5 py-4">
            <h2 className="text-[16px] font-semibold text-ink">AI upload token usage</h2>
            <p className="mt-0.5 text-[13px] text-muted">Latest {number(aiUsageEvents.length)} upload events (up to 250), with per-admin totals.</p>
          </header>
          <div className="grid gap-3 border-b border-line p-4 sm:grid-cols-3">
            <div className="rounded-lg bg-surface-2/50 p-3">
              <p className="label">Uploads shown</p>
              <p className="num mt-1 text-[21px] font-semibold text-ink">{number(aiUsageTotals.uploads)}</p>
            </div>
            <div className="rounded-lg bg-surface-2/50 p-3">
              <p className="label">Input tokens</p>
              <p className="num mt-1 text-[21px] font-semibold text-ink">{number(aiUsageTotals.promptTokens)}</p>
            </div>
            <div className="rounded-lg bg-surface-2/50 p-3">
              <p className="label">Output · total tokens</p>
              <p className="num mt-1 text-[21px] font-semibold text-ink">{number(aiUsageTotals.completionTokens)} <span className="text-[12px] font-normal text-muted">· {number(aiUsageTotals.totalTokens)} total</span></p>
            </div>
          </div>
          <div className="grid gap-5 p-4 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <h3 className="mb-2 text-[13px] font-semibold text-ink">Usage by admin</h3>
              {aiUsageByUser.length ? (
                <div className="overflow-x-auto">
                  <table className="admin-table min-w-[440px]">
                    <thead><tr><th>Admin</th><th>Uploads</th><th>Input</th><th>Output</th><th>Total</th></tr></thead>
                    <tbody>{aiUsageByUser.map((user) => <tr key={user.username}><td><span className="block font-medium text-ink">{user.name}</span><span className="text-[11px] text-muted">{user.username}</span></td><td>{number(user.uploads)}</td><td>{number(user.promptTokens)}</td><td>{number(user.completionTokens)}</td><td className="font-semibold">{number(user.totalTokens)}</td></tr>)}</tbody>
                  </table>
                </div>
              ) : <p className="rounded-lg bg-surface-2/50 p-3 text-[12.5px] text-muted">No AI uploads have been tracked yet.</p>}
            </div>
            <div>
              <h3 className="mb-2 text-[13px] font-semibold text-ink">Recent uploads</h3>
              {aiUsageEvents.length ? (
                <div className="overflow-x-auto">
                  <table className="admin-table min-w-[650px]">
                    <thead><tr><th>Uploaded by</th><th>File · model</th><th>Mode</th><th>Input</th><th>Output</th><th>Total</th><th>When</th></tr></thead>
                    <tbody>{aiUsageEvents.slice(0, 15).map((event) => <tr key={event.id}><td><span className="block font-medium text-ink">{event.adminName}</span><span className="text-[11px] text-muted">{event.adminUsername}</span></td><td><span className="block max-w-[180px] truncate" title={event.sourceFilename}>{event.sourceFilename}</span><span className="text-[11px] text-muted">{event.model}</span></td><td className="capitalize">{event.extractionMode}</td><td>{number(event.promptTokens)}</td><td>{number(event.completionTokens)}</td><td className="font-semibold">{number(event.totalTokens)}</td><td className="whitespace-nowrap">{formatDate(event.createdAt)}</td></tr>)}</tbody>
                  </table>
                </div>
              ) : <p className="rounded-lg bg-surface-2/50 p-3 text-[12.5px] text-muted">Upload a PDF or image from the notes/question importer to start tracking usage.</p>}
            </div>
          </div>
        </section>
      ) : null}

      {/* Curriculum coverage + review queue */}
      <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <section className="card overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Curriculum coverage</h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Published content per exam track.
              </p>
            </div>
            {hasAdminPermission(admin, 'curriculum.manage') ? (
              <button
                type="button"
                onClick={() => onNavigate('Exams & Curriculum')}
                className="btn btn-ghost btn-sm"
              >
                Open curriculum <ArrowRight size={14} />
              </button>
            ) : null}
          </header>

          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Exam track</th>
                  <th>Subjects</th>
                  <th>Chapters</th>
                  <th>Questions</th>
                  <th>Mocks</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.exams.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <div className="px-4 py-10 text-center">
                        <p className="text-[14.5px] font-medium text-ink">No exam tracks yet</p>
                        <p className="mt-1 text-[13px] text-muted">
                          Create an exam track, then add subjects and their content.
                        </p>
                        {hasAdminPermission(admin, 'curriculum.manage') ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('Exams & Curriculum')}
                            className="btn btn-primary btn-sm mt-3"
                          >
                            <Plus size={14} /> Create exam track
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ) : null}
                {data.exams.map((exam) => {
                  const subCount = data.subjects.filter(
                    (s) => s.exams.includes(exam.id) || exam.subjects.includes(s.id),
                  ).length
                  const chCount = data.subjects.reduce(
                    (sum, s) => sum + s.chapters.filter((c) => c.exams.includes(exam.id)).length,
                    0,
                  )
                  const qCount = data.questions.filter((q) => q.exams.includes(exam.id)).length
                  const mCount = data.mocks.filter((m) => m.exam === exam.id).length
                  return (
                    <tr key={exam.id}>
                      <td>
                        <div className="font-semibold text-ink">{exam.label}</div>
                        <div className="text-[12.5px] text-muted">
                          {exam.targetDisplay} · {exam.questionsCount}Q / {exam.durationMinutes}m
                        </div>
                      </td>
                      <td className="num">{subCount}</td>
                      <td className="num">{chCount}</td>
                      <td className="num">{number(qCount)}</td>
                      <td className="num">{mCount}</td>
                      <td>
                        <Badge tone={exam.status === 'Published' ? 'positive' : 'warning'}>
                          {exam.status}
                        </Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[16px] font-semibold text-ink">Needs attention</h2>
          <p className="mt-0.5 text-[13px] text-muted">Content that is not published yet.</p>

          {queue.length === 0 ? (
            <p className="mt-4 text-[13px] text-muted">No content queues available for your role.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {queue.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.target)}
                    className="flex w-full items-center justify-between rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5 text-left transition hover:border-line-strong hover:bg-surface-2"
                  >
                    <span className="text-[13.5px] text-ink-soft">{item.label}</span>
                    <span className="flex items-center gap-2">
                      <Badge tone={item.count > 0 ? 'warning' : 'neutral'}>{item.count}</Badge>
                      <ArrowRight size={13} className="text-muted" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex items-center justify-between rounded-xl border border-line bg-surface-2/50 px-3.5 py-2.5">
            <span className="inline-flex items-center gap-2 text-[13px] text-ink-soft">
              <ClipboardList size={14} className="text-muted" />
              Mock papers
            </span>
            <span className="num text-[13px] font-medium text-ink-soft">
              {publishedMocks} / {data.mocks.length}
            </span>
          </div>
        </section>
      </div>

      {/* Activity */}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Learner activity</h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Attempts per day over the last {recent14.length || 14} days.
              </p>
            </div>
            {hasAdminPermission(admin, 'analytics.view') ? (
              <button
                type="button"
                onClick={() => onNavigate('Analytics')}
                className="btn btn-ghost btn-sm"
              >
                Analytics <ArrowRight size={14} />
              </button>
            ) : null}
          </div>
          <div className="mt-2">
            {hasDaily ? (
              <>
                <Bars points={recent14} />
                <div className="mt-2 flex justify-between text-[12px] text-muted">
                  <span>{recent14[0] ? formatDate(recent14[0].date) : ''}</span>
                  <span>
                    {recent14[recent14.length - 1]
                      ? formatDate(recent14[recent14.length - 1].date)
                      : ''}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-line text-[13px] text-muted">
                No practice activity recorded yet.
              </div>
            )}
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-ink">Recent activity</h2>
            {hasAdminPermission(admin, 'audit.view') ? (
              <button
                type="button"
                onClick={() => onNavigate('Audit Log')}
                className="btn btn-ghost btn-sm"
              >
                Audit log <ArrowRight size={13} />
              </button>
            ) : null}
          </div>

          {recentActivity.length === 0 ? (
            <p className="mt-4 text-[13px] text-muted">No administrative changes recorded yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {recentActivity.map((entry) => (
                <li key={entry.id} className="py-2.5">
                  <p className="text-[13.5px] text-ink">{entry.action}</p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {entry.actor} · {entry.target} · {relativeTime(entry.at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
