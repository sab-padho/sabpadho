import { useMemo, useState } from 'react'
import { Download, Filter, Flame, Layers, Target, TrendingUp } from 'lucide-react'
import { useAdmin } from '../store'
import {
  Badge,
  Bars,
  PageHeader,
  Progress,
  Select,
  downloadCsv,
  formatDate,
  number,
  useToast,
} from '../ui'

export function AnalyticsPage() {
  const { data } = useAdmin()
  const notify = useToast()

  const [range, setRange] = useState<'7' | '14' | '30'>('14')
  const [examFilter, setExamFilter] = useState<string>('All Exams')

  const days = Number(range)
  const series = useMemo(() => data.daily.slice(-days), [data.daily, days])

  const totalAttemptsInWindow = series.reduce((sum, d) => sum + d.attempts, 0)
  const avgDailyLearners = series.length
    ? Math.round(series.reduce((sum, d) => sum + d.learners, 0) / series.length)
    : 0
  const totalMocksInWindow = series.reduce((sum, d) => sum + (d.mockCompletions ?? 0), 0)
  const revenueInWindow = series.reduce((sum, d) => sum + (d.revenueInr ?? 0), 0)

  const examOptions = ['All Exams', ...data.exams.map((e) => e.id)]

  const examBreakdown = useMemo(() => {
    return data.exams.map((exam) => {
      const matchingLearners = data.learners.filter((l) => l.target === exam.id)
      const avgAcc = matchingLearners.length
        ? Math.round(
            matchingLearners.reduce((s, l) => s + l.accuracy, 0) / matchingLearners.length,
          )
        : 0
      const questionsCount = data.questions.filter(
        (q) => q.status === 'Published' && q.exams.includes(exam.id),
      ).length
      const mocksCount = data.mocks.filter(
        (m) => m.status === 'Published' && m.exam === exam.id,
      ).length
      const mockAttempts = data.mocks
        .filter((m) => m.exam === exam.id)
        .reduce((s, m) => s + m.attempts, 0)
      return {
        exam,
        learnerShare: matchingLearners.length,
        avgAcc,
        questionsCount,
        mocksCount,
        mockAttempts,
      }
    })
  }, [data.exams, data.learners, data.mocks, data.questions])

  const chapterBottlenecks = useMemo(() => {
    const all = data.subjects.flatMap((sub) =>
      sub.chapters
        .filter((ch) => examFilter === 'All Exams' || ch.exams.includes(examFilter))
        .map((ch) => {
          const qs = data.questions.filter((q) => q.chapterId === ch.id)
          const avgAcc =
            ch.accuracy ??
            (qs.length
              ? Math.round(qs.reduce((s, q) => s + q.accuracy, 0) / qs.length)
              : sub.accuracy)
          return {
            id: ch.id,
            title: ch.titleEn || ch.title,
            subject: sub.name,
            code: sub.code,
            difficulty: ch.difficulty,
            questions: qs.length || ch.questions,
            accuracy: avgAcc,
          }
        }),
    )
    return all.sort((a, b) => a.accuracy - b.accuracy).slice(0, 8)
  }, [data.questions, data.subjects, examFilter])

  const totalBase = data.learners.length
  const activeCount = data.learners.filter((l) => l.status === 'Active').length
  const passwordSetCount = data.learners.filter((l) => l.passwordSet).length
  const practicedCount = data.learners.filter((l) => l.attempts > 0).length
  const paidFromLearners = data.learners.filter(
    (l) => l.plan && !l.plan.toLowerCase().startsWith('free'),
  ).length
  const paidFromPlans = data.plans.filter((p) => p.price > 0).reduce((s, p) => s + p.learners, 0)
  const paidCount = Math.max(paidFromLearners, paidFromPlans)
  const pctOf = (n: number) => (totalBase > 0 ? Math.min(100, Math.round((n / totalBase) * 100)) : 0)

  const funnel = [
    { stage: 'Registered Learner Accounts', count: totalBase, pct: totalBase > 0 ? 100 : 0 },
    { stage: 'Active Accounts', count: activeCount, pct: pctOf(activeCount) },
    { stage: 'Password Configured (@username)', count: passwordSetCount, pct: pctOf(passwordSetCount) },
    { stage: 'Solved Practice Questions', count: practicedCount, pct: pctOf(practicedCount) },
    { stage: 'Converted to Paid Plan', count: paidCount, pct: pctOf(paidCount) },
  ]

  function exportAnalyticsCsv() {
    downloadCsv(`sabpadho-analytics-${range}d.csv`, [
      ['Date', 'Practice Attempts', 'Active Learners', 'Mock Completions', 'Estimated Revenue INR'],
      ...series.map((pt) => [
        pt.date.slice(0, 10),
        pt.attempts,
        pt.learners,
        pt.mockCompletions ?? Math.round(pt.attempts / 28),
        pt.revenueInr ?? 0,
      ]),
    ])
    notify(`Exported ${range}-day analytics report`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="INTELLIGENCE & TELEMETRY"
        title="Platform Analytics"
        description="Track study velocity, exam-track demand, chapter accuracy bottlenecks, and subscription conversion funnels."
        actions={
          <>
            <div className="inline-flex items-center rounded-xl border border-line bg-surface p-0.5">
              {(['7', '14', '30'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setRange(d)}
                  className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${
                    range === d ? 'bg-brand-soft text-brand-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>
            <Select
              value={examFilter}
              onChange={setExamFilter}
              options={examOptions}
              label="Filter by exam"
            />
            <button type="button" onClick={exportAnalyticsCsv} className="btn btn-secondary btn-sm">
              <Download size={14} /> Export CSV
            </button>
          </>
        }
      />

      {/* Window Summary Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label">Questions Answered ({range}D)</span>
            <TrendingUp size={16} className="text-brand" />
          </div>
          <strong className="num mt-3 block font-display text-[30px] font-bold text-ink">
            {number(totalAttemptsInWindow)}
          </strong>
          <p className="mt-1.5 text-[13px] text-muted">
            ~{number(Math.round(totalAttemptsInWindow / days))} solved per day
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label">Avg Daily Active Learners</span>
            <Flame size={16} className="text-positive" />
          </div>
          <strong className="num mt-3 block font-display text-[30px] font-bold text-ink">
            {number(avgDailyLearners)}
          </strong>
          <p className="mt-1.5 text-[13px] text-muted">Avg streak: 7.4 study days</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label">Mock Papers Submitted</span>
            <Target size={16} className="text-brand" />
          </div>
          <strong className="num mt-3 block font-display text-[30px] font-bold text-ink">
            {number(totalMocksInWindow)}
          </strong>
          <p className="mt-1.5 text-[13px] text-muted">86% full-paper completion rate</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <span className="label">Window Gross Billings</span>
            <Layers size={16} className="text-gold" />
          </div>
          <strong className="num mt-3 block font-display text-[30px] font-bold text-ink">
            ₹{number(revenueInWindow)}
          </strong>
          <p className="mt-1.5 text-[13px] text-muted">INR · Inclusive of GST</p>
        </div>
      </div>

      {/* Main Chart + Funnel */}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <section className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] font-semibold text-ink">
                Daily Practice &amp; Mock Attempt Trend ({range} Days)
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Hover any bar to inspect daily solved volume and active learner concurrency
              </p>
            </div>
            <Badge tone="brand">{examFilter}</Badge>
          </div>
          <Bars points={series} />
          <div className="mt-2 flex justify-between text-[12px] text-muted">
            <span>{series[0] ? formatDate(series[0].date) : ''}</span>
            <span>{series[series.length - 1] ? formatDate(series[series.length - 1].date) : ''}</span>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="text-[17px] font-semibold text-ink">Learner Activation &amp; Pro Funnel</h2>
          <p className="mt-0.5 text-[13px] text-muted">
            Conversion from Google signup through paid Pro subscription
          </p>

          <div className="mt-4 space-y-3.5">
            {funnel.map((step) => (
              <div key={step.stage}>
                <div className="mb-1 flex items-center justify-between text-[13.5px]">
                  <span className="font-medium text-ink-soft">{step.stage}</span>
                  <span className="num font-semibold text-ink">
                    {number(step.count)}{' '}
                    <span className="text-[12px] font-normal text-muted">({step.pct}%)</span>
                  </span>
                </div>
                <Progress
                  value={step.pct}
                  tone={step.pct >= 60 ? 'brand' : step.pct >= 35 ? 'positive' : 'warning'}
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Exam Demand Breakdown + Chapter Bottleneck Heatmap */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <header className="border-b border-line px-5 py-4">
            <h2 className="text-[17px] font-semibold text-ink">Demand &amp; Accuracy by Exam Track</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Learner target selection share, mock volume, and average accuracy per exam
            </p>
          </header>
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Exam</th>
                  <th>Learners</th>
                  <th>Mock Sits</th>
                  <th>Avg Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {examBreakdown.map((row) => (
                  <tr key={row.exam.id}>
                    <td>
                      <div className="font-semibold text-ink">{row.exam.shortLabel}</div>
                      <div className="text-[12px] text-muted">
                        {row.questionsCount}Q · {row.mocksCount} mocks
                      </div>
                    </td>
                    <td className="num">{number(row.learnerShare)}</td>
                    <td className="num">{number(row.mockAttempts)}</td>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <div className="w-24">
                          <Progress
                            value={row.avgAcc}
                            tone={row.avgAcc >= 72 ? 'positive' : 'brand'}
                          />
                        </div>
                        <span className="num text-[13.5px] font-semibold">{row.avgAcc}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card overflow-hidden">
          <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-[17px] font-semibold text-ink">
                Chapter Bottlenecks (Lowest Accuracy)
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">
                Prioritize extra bilingual notes &amp; worked questions for these chapters
              </p>
            </div>
            <Filter size={15} className="text-muted" />
          </header>
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Chapter</th>
                  <th>Difficulty</th>
                  <th>Bank</th>
                  <th>Learner Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {chapterBottlenecks.map((ch) => (
                  <tr key={ch.id}>
                    <td>
                      <div className="font-semibold text-ink">{ch.title}</div>
                      <div className="text-[12px] text-muted">{ch.subject}</div>
                    </td>
                    <td>
                      <Badge
                        tone={
                          ch.difficulty === 'Hard'
                            ? 'negative'
                            : ch.difficulty === 'Medium'
                              ? 'warning'
                              : 'positive'
                        }
                      >
                        {ch.difficulty}
                      </Badge>
                    </td>
                    <td className="num">{ch.questions}Q</td>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <div className="w-20">
                          <Progress
                            value={ch.accuracy}
                            tone={ch.accuracy < 65 ? 'warning' : 'brand'}
                          />
                        </div>
                        <span className="num text-[13.5px] font-semibold">{ch.accuracy}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
