import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Flame } from 'lucide-react'
import { Badge, ButtonLink, SectionLabel } from '../../components/ui'
import { AccuracySpeedChart, TrendChart, WeeklyActivityChart } from '../../components/charts'
import { useCatalog } from '../../lib/catalog'
import { useAuth } from '../../lib/auth'
import { useLearnerActivity } from '../../lib/attempt'
import { tintDot, tintTile } from '../../components/subject-tint'
import { cn } from '../../lib/utils'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { localDate, mockKindLabel, subjectShortHindi, useCopy } from '../../lib/ui-copy'

export function Progress() {
  const { lang } = useLang()
  const copy = useCopy()
  usePageTitle(copy.nav.progress)

  const { preferredExam } = useAuth()
  const { subjectsForExam } = useCatalog()
  const activity = useLearnerActivity()

  const subjects = subjectsForExam(preferredExam)
  const hours = Math.floor(activity.minutesThisWeek / 60)
  const minutes = activity.minutesThisWeek % 60

  const chapterRows = useMemo(() => {
    return activity.chapterPulse.map((item) => {
      const status =
        item.attempts < 3
          ? ('Too early' as const)
          : item.accuracy >= 70
            ? ('Steady' as const)
            : ('Practise next' as const)
      return {
        ...item,
        status,
      }
    })
  }, [activity.chapterPulse])

  const mockTimeMinutes = useMemo(() => {
    return activity.mockResults.reduce(
      (sum, item) => sum + Math.max(1, Math.round(item.snapshot.timeUsedSeconds / 60)),
      0,
    )
  }, [activity.mockResults])

  const totalMins = activity.minutesThisWeek
  const mockShare = totalMins > 0 ? Math.min(100, Math.round((mockTimeMinutes / totalMins) * 100)) : 0
  const sprintShare = totalMins > 0 ? Math.max(0, 100 - mockShare) : 0

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <SectionLabel>{copy.progress.label}</SectionLabel>
          <h1 className="mt-1.5 text-[28px] font-semibold leading-tight sm:text-[32px]">
            {copy.progress.title}
          </h1>
          <p className="mt-1.5 max-w-xl text-[14.5px] leading-relaxed text-muted">
            {copy.progress.intro}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activity.streak > 0 ? (
            <Badge tone="brand">
              <Flame size={11} /> {copy.progress.streakN(activity.streak)}
            </Badge>
          ) : null}
          <ButtonLink to="/app/strengths" variant="secondary" size="sm">
            {lang === 'hi' ? 'मज़बूती व कमज़ोरी' : 'Strengths & weaknesses'}
          </ButtonLink>
          <ButtonLink to="/app/practice" size="sm">
            {copy.progress.practise} <ArrowRight size={13} />
          </ButtonLink>
        </div>
      </header>

      {/* Summary metrics */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          {
            label: copy.progress.questionsChecked,
            value: String(activity.questionsThisWeek),
            sub: copy.progress.last7,
          },
          {
            label: copy.progress.accuracy,
            value: activity.totalCheckedAnswers > 0 ? `${activity.overallAccuracy}%` : '—',
            sub:
              activity.totalCheckedAnswers > 0
                ? `${activity.totalCheckedAnswers} ${lang === 'hi' ? 'उत्तर' : 'checked'}`
                : lang === 'hi'
                  ? 'कोई प्रयास नहीं'
                  : 'No attempts yet',
          },
          {
            label: copy.progress.studyTime,
            value: copy.progress.studyTimeVal(hours, minutes),
            sub: copy.progress.last7,
          },
          {
            label: copy.progress.mockHistory,
            value: String(activity.mockResults.length),
            sub:
              activity.mockResults.length > 0
                ? `${activity.mockResults.length} ${lang === 'hi' ? 'जमा पेपर' : 'submitted'}`
                : lang === 'hi'
                  ? 'अभी कोई मॉक जमा नहीं'
                  : 'No submissions yet',
          },
        ].map((metric) => (
          <div key={metric.label} className="p-4 sm:p-5">
            <p className="text-[12px] text-muted">{metric.label}</p>
            <p className="num mt-1 font-display text-[26px] font-semibold leading-none tracking-[-0.02em]">
              {metric.value}
            </p>
            <p className="mt-1.5 text-[12px] text-muted">{metric.sub}</p>
          </div>
        ))}
      </div>

      {/* Accuracy & Speed comparison with past tests */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <SectionLabel>
              {lang === 'hi' ? 'टेस्ट तुलना विश्लेषण' : 'Test comparison analysis'}
            </SectionLabel>
            <h2 className="mt-1 text-[17px] font-semibold text-ink sm:text-[19px]">
              {lang === 'hi'
                ? 'पिछले टेस्ट के साथ सटीकता और गति की तुलना'
                : 'Accuracy & speed vs past tests'}
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {lang === 'hi'
                ? 'हर मॉक और टॉपिक टेस्ट में आपकी सटीकता (%) और गति (प्रश्न/मिनट) कैसे बदल रही है।'
                : 'Track how your accuracy (%) and answering speed (questions/min) evolve across all completed tests.'}
            </p>
          </div>
          {activity.testPerformanceHistory.length > 0 ? (
            <Badge tone="brand">
              {activity.testPerformanceHistory.length}{' '}
              {lang === 'hi' ? 'टेस्ट ट्रैक किए गए' : 'tests tracked'}
            </Badge>
          ) : null}
        </div>
        <div className="mt-4">
          <AccuracySpeedChart data={activity.testPerformanceHistory} />
        </div>
      </section>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[16.5px] font-semibold">{copy.progress.perDay}</h2>
              <p className="text-[12.5px] text-muted">{copy.progress.last7}</p>
            </div>
            <span className="num text-[12.5px] font-medium text-ink-soft">
              {copy.progress.questionsN(activity.questionsThisWeek)}
            </span>
          </div>
          <div className="mt-5">
            <WeeklyActivityChart
              data={activity.weeklyActivity.map((item) => ({
                label: item.day,
                date: item.dateKey,
                questions: item.questions,
              }))}
            />
          </div>
        </div>

        <div className="card p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[16.5px] font-semibold">{copy.progress.accuracy6}</h2>
              <p className="text-[12.5px] text-muted">{copy.progress.last6}</p>
            </div>
            <Badge tone={activity.overallAccuracy >= 70 ? 'positive' : 'neutral'}>
              {activity.totalCheckedAnswers > 0 ? `${activity.overallAccuracy}%` : '—'}
            </Badge>
          </div>
          <div className="mt-5">
            <TrendChart
              data={activity.accuracyTrend.map((item) => ({
                label: item.week,
                value: item.accuracy,
              }))}
            />
          </div>
        </div>
      </div>

      {/* Chapter pulse + sidebar */}
      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr] xl:items-start">
        <div className="space-y-4">
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-[16.5px] font-semibold">{copy.progress.pulse}</h2>
                <p className="text-[12px] text-muted">{copy.progress.pulseSub}</p>
              </div>
              <span className="text-[11.5px] text-muted">
                {chapterRows.length} {lang === 'hi' ? 'अध्याय' : 'chapters'}
              </span>
            </div>

            {chapterRows.length > 0 ? (
              <ul className="divide-y divide-line">
                {chapterRows.map((item) => (
                  <li
                    key={`${item.subject}-${item.chapter}`}
                    className="grid grid-cols-[1fr_auto] items-center gap-3 px-4 py-2.5 sm:grid-cols-[1.3fr_0.9fr_auto] sm:px-5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[14px] font-medium text-ink">{item.chapter}</p>
                      <p className="text-[11.5px] text-muted">
                        {item.subject} · {item.attempts} {copy.progress.attemptsWord(item.attempts)}
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-2 sm:justify-start">
                      <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-surface-3 sm:block">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            item.status === 'Practise next'
                              ? 'bg-warning'
                              : item.status === 'Steady'
                                ? 'bg-positive'
                                : 'bg-muted',
                          )}
                          style={{ width: `${item.accuracy}%` }}
                        />
                      </div>
                      <span className="num text-[13px] font-medium text-ink">{item.accuracy}%</span>
                      <span
                        className={cn(
                          'hidden rounded-full px-1.5 py-0.5 text-[10px] font-medium sm:inline',
                          item.status === 'Practise next'
                            ? 'bg-warning-soft text-warning'
                            : item.status === 'Steady'
                              ? 'bg-positive-soft text-positive'
                              : 'bg-surface-3 text-muted',
                        )}
                      >
                        {item.status === 'Practise next'
                          ? copy.progress.practiseNext
                          : item.status === 'Steady'
                            ? copy.progress.steady
                            : copy.progress.earlyTell}
                      </span>
                    </div>
                    <Link
                      to="/app/practice"
                      className="hidden text-[12px] text-brand-ink hover:underline sm:block"
                    >
                      {copy.progress.practise}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-8 text-center">
                <p className="text-[14px] font-medium text-ink">
                  {lang === 'hi' ? 'अभी कोई अध्याय प्रयास नहीं है' : 'No chapter attempts yet'}
                </p>
                <p className="mt-1 text-[13px] text-muted">
                  {lang === 'hi'
                    ? 'अभ्यास टेस्ट पूरा करते ही अध्याय-वार सटीकता यहाँ दिखाई देगी।'
                    : 'Complete a topic test to see chapter-by-chapter accuracy here.'}
                </p>
              </div>
            )}
            <div className="border-t border-line bg-surface-2/40 px-4 py-2.5 text-[11.5px] text-muted sm:px-5">
              {copy.progress.unlabelled}
            </div>
          </section>

          <section className="card p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[16.5px] font-semibold">{copy.progress.mockHistory}</h2>
              <Link to="/app/mocks" className="text-[12.5px] text-muted hover:text-ink">
                {copy.progress.allMocks}
              </Link>
            </div>
            {activity.recentAttempts.length > 0 ? (
              <ul className="mt-3 divide-y divide-line">
                {activity.recentAttempts.map((attempt) => (
                  <li key={attempt.id}>
                    <Link
                      to={attempt.to}
                      className="group flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] text-ink">{attempt.title}</p>
                        <p className="text-[12px] text-muted">
                          {localDate(lang, attempt.date)} · {mockKindLabel(lang, attempt.kind)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="num text-[13.5px] font-medium">{attempt.score}</span>
                        <span className="h-1 w-12 overflow-hidden rounded-full bg-surface-3">
                          <span
                            className="block h-full rounded-full bg-brand"
                            style={{ width: `${attempt.accuracy}%` }}
                          />
                        </span>
                        <ArrowUpRight
                          size={13}
                          className="text-muted transition group-hover:text-ink"
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13.5px] text-muted">
                {lang === 'hi' ? 'अभी कोई प्रयास दर्ज नहीं है।' : 'No attempts recorded yet.'}
              </p>
            )}
          </section>
        </div>

        <aside className="space-y-3">
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <p className="label">{copy.progress.subjectAccuracy}</p>
              <span className="text-[11.5px] text-muted">{copy.progress.thisMonth}</span>
            </div>
            {subjects.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {subjects.map((subject) => {
                  const acc = activity.subjectAccuracyById[subject.id] ?? 0
                  return (
                    <li key={subject.id}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <span
                            className={cn(
                              'grid h-5 w-5 place-items-center rounded font-display text-[9.5px] font-bold',
                              tintTile[subject.tint],
                            )}
                          >
                            {subject.code}
                          </span>
                          <span className="text-[13px] text-ink-soft">
                            {lang === 'hi' ? subjectShortHindi(subject.id) : subject.short}
                          </span>
                        </span>
                        <span className="num text-[13px] font-medium">
                          {acc > 0 ? `${acc}%` : '—'}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-surface-3">
                        <div
                          className={cn('h-full rounded-full', tintDot[subject.tint])}
                          style={{ width: `${acc}%` }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="mt-3 text-[13px] text-muted">
                {lang === 'hi' ? 'अभी कोई विषय प्रकाशित नहीं है।' : 'No subjects published yet.'}
              </p>
            )}
          </div>

          <div className="card p-4">
            <p className="label">{copy.progress.timeGoes}</p>
            <ul className="mt-2.5 space-y-2 text-[13px]">
              {[
                [copy.progress.sprints, `${sprintShare}%`],
                [copy.progress.papers, `${mockShare}%`],
              ].map(([label, value]) => (
                <li key={label} className="flex items-center justify-between gap-2">
                  <span className="text-muted">{label}</span>
                  <span className="num font-medium text-ink-soft">{value}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
              {copy.progress.basedOn(activity.minutesThisWeek)}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface-2/50 p-4">
            <p className="text-[13px] font-medium">{copy.progress.nextCheckin}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              {copy.progress.sundayNote}
            </p>
            <ButtonLink to="/app/mocks" variant="secondary" size="sm" className="mt-2.5">
              {copy.progress.viewSeries} <ArrowRight size={12} />
            </ButtonLink>
          </div>
        </aside>
      </div>

      <p className="px-1 text-[11.5px] text-muted">{copy.progress.footer}</p>
    </div>
  )
}
