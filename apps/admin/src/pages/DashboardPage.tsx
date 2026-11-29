import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  GraduationCap,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react'
import { hasAdminPermission, ROLE_DEFINITIONS, type AdminPage } from '../rbac'
import { useAdmin } from '../store'
import { Badge, Bars, PageHeader, Progress, Sparkline, formatDate, number, relativeTime } from '../ui'

export function DashboardPage({ onNavigate }: { onNavigate: (page: AdminPage) => void }) {
  const { data, razorpay, admin, syncing, lastSyncedAt, refreshState } = useAdmin()

  const activeLearners = data.learners.filter((l) => l.status === 'Active')
  const totalLearnerCount = data.learners.length
  const publishedExams = data.exams.filter((e) => e.status === 'Published')
  const totalChapters = data.subjects.reduce((sum, s) => sum + s.chapters.length, 0)
  const publishedChapters = data.subjects.reduce(
    (sum, s) => sum + s.chapters.filter((c) => c.status === 'Published').length,
    0,
  )
  const publishedQuestions = data.questions.filter((q) => q.status === 'Published').length
  const publishedNotes = data.notes.filter((n) => n.status === 'Published').length
  const publishedMocks = data.mocks.filter((m) => m.status === 'Published').length

  const paidPlans = data.plans.filter((p) => p.price > 0)
  const paidSubscribers = paidPlans.reduce((sum, p) => sum + p.learners, 0)
  const annualRunRate = paidPlans.reduce((sum, p) => {
    const multiplier = p.period === 'month' ? 12 : p.period === 'quarter' ? 4 : 1
    return sum + p.learners * p.price * multiplier
  }, 0)

  const recent14 = data.daily.slice(-14)
  const weekAttempts = recent14.slice(-7).reduce((s, d) => s + d.attempts, 0)
  const prevWeekAttempts = recent14.slice(0, 7).reduce((s, d) => s + d.attempts, 0)
  const weekDelta = prevWeekAttempts
    ? Math.round(((weekAttempts - prevWeekAttempts) / prevWeekAttempts) * 100)
    : 0

  const draftExams = data.exams.filter((e) => e.status === 'Draft').length
  const draftChapters = data.subjects.reduce(
    (sum, s) => sum + s.chapters.filter((c) => c.status === 'Draft').length,
    0,
  )
  const draftQuestions = data.questions.filter((q) => q.status === 'Draft').length
  const draftMocks = data.mocks.filter((m) => m.status === 'Draft').length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`SABPADHO ADMIN · ${ROLE_DEFINITIONS[admin.role]?.label.toUpperCase() || 'STAFF'}`}
        title={`Welcome back, ${admin.name.split(' ')[0]}`}
        description="Real-time command center for SabPadho exam tracks, bilingual curriculum, mock papers, Razorpay billing, and team access."
        actions={
          <>
            <button
              type="button"
              onClick={() => void refreshState()}
              className="btn btn-secondary btn-sm"
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing…' : 'Sync with SabPadho'}
            </button>
            {hasAdminPermission(admin, 'curriculum.manage') ? (
              <button
                type="button"
                onClick={() => onNavigate('Exams & Curriculum')}
                className="btn btn-primary btn-sm"
              >
                <Plus size={15} />
                Exams &amp; Curriculum
              </button>
            ) : null}
          </>
        }
      />

      {/* Live Sync Banner */}
      <div className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5 text-[13.5px]">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-positive" />
          <span className="font-semibold text-ink">SabPadho Portal Live Sync Active</span>
          <span className="text-muted">
            · {publishedExams.length} exams · {publishedChapters} chapters · {publishedNotes} note decks ·{' '}
            {number(publishedQuestions)} questions · {publishedMocks} mocks live
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={razorpay.enabled ? 'positive' : 'warning'}>
            Razorpay: {razorpay.enabled ? `${razorpay.mode.toUpperCase()} Active` : 'Setup Pending'}
          </Badge>
          {lastSyncedAt ? (
            <span className="text-[12.5px] text-muted">Synced {relativeTime(lastSyncedAt)}</span>
          ) : null}
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">Active Learners</span>
            <Users size={16} className="text-brand" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              {number(totalLearnerCount)}
            </strong>
            <Badge tone="positive">{activeLearners.length} Active</Badge>
          </div>
          <div className="mt-3">
            <Sparkline values={recent14.map((d) => d.learners)} tone="positive" />
          </div>
          <p className="mt-2 text-[12.5px] text-muted">
            {totalLearnerCount} registered learners · {paidSubscribers} Pro members
          </p>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">Curriculum Footprint</span>
            <GraduationCap size={16} className="text-brand" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              {publishedExams.length} Exams
            </strong>
            <Badge tone="brand">{data.subjects.length} Subjects</Badge>
          </div>
          <div className="mt-3">
            <Progress value={Math.round((publishedChapters / Math.max(1, totalChapters)) * 100)} />
          </div>
          <p className="mt-2.5 text-[12.5px] text-muted">
            {publishedChapters}/{totalChapters} chapters · {publishedNotes} bilingual note sets
          </p>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">7-Day Practice Volume</span>
            <BookOpen size={16} className="text-brand" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              {number(weekAttempts)}
            </strong>
            <span className="inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-positive">
              <TrendingUp size={13} /> {weekDelta >= 0 ? `+${weekDelta}%` : `${weekDelta}%`}
            </span>
          </div>
          <div className="mt-3">
            <Sparkline values={recent14.map((d) => d.attempts)} tone="brand" />
          </div>
          <p className="mt-2 text-[12.5px] text-muted">
            {number(publishedQuestions)} verified bilingual questions in bank
          </p>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div className="flex items-center justify-between">
            <span className="label">Subscription ARR</span>
            <CreditCard size={16} className="text-brand" />
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <strong className="num font-display text-[30px] font-bold leading-none text-ink">
              ₹{number(annualRunRate)}
            </strong>
            <Badge tone="positive">{paidSubscribers} Paid</Badge>
          </div>
          <div className="mt-3">
            <Progress
              value={Math.round((paidSubscribers / Math.max(1, totalLearnerCount)) * 100)}
              tone="positive"
            />
          </div>
          <p className="mt-2.5 text-[12.5px] text-muted">
            {data.plans.filter((p) => p.status === 'Published').length} active plans ·{' '}
            {data.coupons.filter((c) => c.status === 'Active').length} live coupons
          </p>
        </div>
      </div>

      {/* Quick Actions for Role */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {hasAdminPermission(admin, 'curriculum.manage') ? (
          <button
            type="button"
            onClick={() => onNavigate('Exams & Curriculum')}
            className="card flex items-center justify-between p-4 text-left transition hover:border-brand/50"
          >
            <div>
              <p className="text-[14.5px] font-semibold text-ink">Setup Exam &amp; Notes</p>
              <p className="mt-0.5 text-[12.5px] text-muted">Subjects, chapters &amp; primers</p>
            </div>
            <ArrowUpRight size={17} className="text-brand" />
          </button>
        ) : null}

        {hasAdminPermission(admin, 'mocks.manage') ? (
          <button
            type="button"
            onClick={() => onNavigate('Mock Tests')}
            className="card flex items-center justify-between p-4 text-left transition hover:border-brand/50"
          >
            <div>
              <p className="text-[14.5px] font-semibold text-ink">Publish Mock Paper</p>
              <p className="mt-0.5 text-[12.5px] text-muted">{publishedMocks} live on SabPadho</p>
            </div>
            <ClipboardList size={17} className="text-brand" />
          </button>
        ) : null}

        {hasAdminPermission(admin, 'billing.manage') ? (
          <button
            type="button"
            onClick={() => onNavigate('Subscriptions & Razorpay')}
            className="card flex items-center justify-between p-4 text-left transition hover:border-brand/50"
          >
            <div>
              <p className="text-[14.5px] font-semibold text-ink">Razorpay &amp; Plans</p>
              <p className="mt-0.5 text-[12.5px] text-muted">Configure keys, plans &amp; coupons</p>
            </div>
            <CreditCard size={17} className="text-brand" />
          </button>
        ) : null}

        {hasAdminPermission(admin, 'staff.manage') ? (
          <button
            type="button"
            onClick={() => onNavigate('Team & RBAC')}
            className="card flex items-center justify-between p-4 text-left transition hover:border-brand/50"
          >
            <div>
              <p className="text-[14.5px] font-semibold text-ink">Invite Admin &amp; RBAC</p>
              <p className="mt-0.5 text-[12.5px] text-muted">Send username + temp password</p>
            </div>
            <ShieldCheck size={17} className="text-brand" />
          </button>
        ) : null}
      </div>

      {/* Main Middle Grid: Exam Coverage Table + Review Queue */}
      <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <section className="card overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[17px] font-semibold text-ink">
                Exam Curriculum Matrix (Synced with SabPadho)
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Every exam track below directly powers learner signup, study desks, sprints, and mocks.
              </p>
            </div>
            {hasAdminPermission(admin, 'curriculum.manage') ? (
              <button
                type="button"
                onClick={() => onNavigate('Exams & Curriculum')}
                className="btn btn-ghost btn-sm"
              >
                Manage curriculum <ArrowRight size={14} />
              </button>
            ) : null}
          </header>

          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Exam Track</th>
                  <th>Subjects</th>
                  <th>Chapters</th>
                  <th>Questions</th>
                  <th>Mocks</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.exams.map((exam) => {
                  const subCount = data.subjects.filter(
                    (s) => s.exams.includes(exam.id) || exam.subjects.includes(s.id),
                  ).length
                  const chCount = data.subjects.reduce(
                    (sum, s) =>
                      sum + s.chapters.filter((c) => c.exams.includes(exam.id)).length,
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

        <section className="card flex flex-col justify-between p-5">
          <div>
            <h2 className="text-[17px] font-semibold text-ink">Editorial &amp; Ops Queue</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Items in draft or awaiting configuration before going live.
            </p>

            <ul className="mt-4 space-y-2.5">
              {[
                {
                  label: 'Exam tracks in draft',
                  count: draftExams,
                  target: 'Exams & Curriculum' as AdminPage,
                  perm: 'curriculum.manage' as const,
                },
                {
                  label: 'Chapters awaiting publication',
                  count: draftChapters,
                  target: 'Exams & Curriculum' as AdminPage,
                  perm: 'curriculum.manage' as const,
                },
                {
                  label: 'Questions in review queue',
                  count: draftQuestions,
                  target: 'Question Bank' as AdminPage,
                  perm: 'questions.manage' as const,
                },
                {
                  label: 'Mock papers in draft',
                  count: draftMocks,
                  target: 'Mock Tests' as AdminPage,
                  perm: 'mocks.manage' as const,
                },
              ].map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    disabled={!hasAdminPermission(admin, item.perm)}
                    onClick={() => onNavigate(item.target)}
                    className="flex w-full items-center justify-between rounded-xl border border-line bg-surface-2/60 px-3.5 py-2.5 text-left transition hover:border-line-strong hover:bg-surface-2 disabled:cursor-default"
                  >
                    <span className="text-[14px] text-ink-soft">{item.label}</span>
                    <span className="flex items-center gap-2">
                      <Badge tone={item.count > 0 ? 'warning' : 'positive'}>{item.count}</Badge>
                      <ArrowUpRight size={14} className="text-muted" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 rounded-xl border border-line bg-surface-2/50 p-3.5 text-[13px] text-muted">
            <div className="flex items-center gap-2 font-medium text-ink">
              <CheckCircle2 size={15} className="text-positive" />
              Bilingual Integrity Verified
            </div>
            <p className="mt-1 leading-relaxed">
              Option indices across English and हिंदी stems remain locked so language toggles never alter graded answers.
            </p>
          </div>
        </section>
      </div>

      {/* Bottom Grid: 14-Day Attempt Velocity + Recent Audit Events */}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-semibold text-ink">14-Day Learner Practice Velocity</h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Daily answered questions across topic sprints and timed mocks
              </p>
            </div>
            {hasAdminPermission(admin, 'analytics.view') ? (
              <button
                type="button"
                onClick={() => onNavigate('Analytics')}
                className="btn btn-ghost btn-sm"
              >
                Full analytics <ArrowRight size={14} />
              </button>
            ) : null}
          </div>
          <Bars points={recent14} />
          <div className="mt-2 flex justify-between text-[12px] text-muted">
            <span>{recent14[0] ? formatDate(recent14[0].date) : ''}</span>
            <span>{recent14[recent14.length - 1] ? formatDate(recent14[recent14.length - 1].date) : ''}</span>
          </div>
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[17px] font-semibold text-ink">Recent Admin Activity</h2>
              <p className="mt-0.5 text-[13px] text-muted">Latest curriculum, RBAC &amp; billing events</p>
            </div>
            {hasAdminPermission(admin, 'audit.view') ? (
              <button
                type="button"
                onClick={() => onNavigate('Audit Log')}
                className="btn btn-ghost btn-sm"
              >
                View all <ArrowRight size={14} />
              </button>
            ) : null}
          </div>

          {data.activity.length === 0 ? (
            <p className="mt-4 text-[13px] text-muted">No admin audit events recorded yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {data.activity.slice(0, 5).map((entry) => (
                <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                  <p className="text-[13.5px] text-ink">
                    <strong className="font-mono text-[12.5px] font-semibold">{entry.actor}</strong>{' '}
                    {entry.action}
                  </p>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px] text-muted">
                    <span className="truncate">{entry.target}</span>
                    <span className="shrink-0">{relativeTime(entry.at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
