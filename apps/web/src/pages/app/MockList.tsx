import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ClipboardList,
  Info,
  Layers,
  Lock,
  Timer,
  Trophy,
} from 'lucide-react'
import { Badge, Button, ButtonLink, EmptyState, SectionLabel, Segmented } from '../../components/ui'
import { paperMarks, paperQuestionCount, type AttemptSnapshot, type MockKind, type MockPaper } from '../../data/mocks'
import { useCatalog } from '../../lib/catalog'
import { useAuth } from '../../lib/auth'
import { loadResult, scoreSnapshot, useLearnerActivity } from '../../lib/attempt'
import { usePageTitle } from '../../lib/hooks'
import { useToast } from '../../lib/toast'
import { useLang } from '../../lib/lang'
import { useCopy, localDate, mockKindLabel } from '../../lib/ui-copy'

type Filter = 'all' | MockKind

export function MockList() {
  const { lang } = useLang()
  const copy = useCopy()
  usePageTitle(copy.mock.label)
  const { partitionMocksByExam, questionById } = useCatalog()
  const { preferredExam } = useAuth()
  const { notify } = useToast()
  const activity = useLearnerActivity()
  const [filter, setFilter] = useState<Filter>('all')

  const { preferred: preferredMocks, other: otherMocks } = partitionMocksByExam(preferredExam)

  const visiblePreferred = preferredMocks.filter((paper) =>
    filter === 'all' ? true : paper.kind === filter,
  )
  const visibleOther = otherMocks.filter((paper) =>
    filter === 'all' ? true : paper.kind === filter,
  )

  const recordStats = useMemo(() => {
    const count = activity.mockResults.length
    if (count === 0) {
      return {
        attempted: '0',
        bestScore: '—',
        avgAccuracy: '—',
        avgMinutes: '—',
      }
    }
    let best = -Infinity
    let bestMax = 0
    let accSum = 0
    let secSum = 0
    for (const { paper, snapshot } of activity.mockResults) {
      const scored = scoreSnapshot(paper, snapshot, questionById)
      if (scored.score > best) {
        best = scored.score
        bestMax = scored.maxScore
      }
      accSum += scored.accuracy
      secSum += snapshot.timeUsedSeconds
    }
    const avgAcc = Math.round(accSum / count)
    const avgMin = Math.max(1, Math.round(secSum / count / 60))
    return {
      attempted: String(count),
      bestScore: `${best} / ${bestMax}`,
      avgAccuracy: `${avgAcc}%`,
      avgMinutes: `${avgMin} min`,
    }
  }, [activity.mockResults, questionById])

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <SectionLabel>
            {copy.mock.label}
            {preferredExam ? ` · ${preferredExam}` : ''}
          </SectionLabel>
          <h1 className="mt-1.5 text-[28px] font-semibold leading-tight sm:text-[32px]">
            {copy.mock.title}
          </h1>
          <p className="mt-1.5 max-w-xl text-[14.5px] leading-relaxed text-muted">
            {copy.mock.intro}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {preferredExam ? <Badge tone="brand">{preferredExam}</Badge> : null}
          {activity.mockResults.length > 0 ? (
            <Badge tone="positive">{recordStats.bestScore}</Badge>
          ) : null}
        </div>
      </header>

      <Segmented
        ariaLabel="Filter mock papers"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: copy.mock.all },
          { value: 'Full length', label: copy.mock.fullLength },
          { value: 'Mini', label: copy.mock.mini },
          { value: 'Sectional', label: copy.mock.sectional },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr] xl:items-start">
        <div className="space-y-6">
          {visiblePreferred.length > 0 ? (
            <ul className="space-y-3 stagger-children">
              {visiblePreferred.map((paper) => (
                <MockCard
                  key={paper.id}
                  paper={paper}
                  notify={notify}
                  remoteResult={
                    activity.mockResults.find((item) => item.paper.id === paper.id)?.snapshot ?? null
                  }
                />
              ))}
            </ul>
          ) : visibleOther.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<ClipboardList size={18} />}
                title={
                  lang === 'hi' ? 'अभी कोई मॉक पेपर प्रकाशित नहीं है' : 'No mock papers published yet'
                }
                body={
                  lang === 'hi'
                    ? 'एडमिन पोर्टल से मॉक टेस्ट प्रकाशित होते ही वे यहाँ अभ्यास के लिए उपलब्ध हो जाएँगे।'
                    : 'Mock tests published in the Admin Portal will automatically appear here.'
                }
              />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line bg-surface/50 p-5 text-center text-[13.5px] text-muted">
              {lang === 'hi'
                ? `${preferredExam} के लिए इस फ़िल्टर में कोई पेपर नहीं है।`
                : `No ${filter.toLowerCase()} papers found for ${preferredExam}.`}
            </div>
          )}

          {visibleOther.length > 0 ? (
            <div className="border-t border-line pt-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                  <Layers size={13} />
                  {lang === 'hi' ? 'अन्य परीक्षा मॉक सेट' : 'Other exam mock sets'}
                </p>
                <Link to="/app/settings" className="text-[12px] text-brand-ink hover:underline">
                  {lang === 'hi' ? 'परीक्षा बदलें' : 'Switch preferred exam'}
                </Link>
              </div>
              <ul className="space-y-3 stagger-children">
                {visibleOther.map((paper) => (
                  <MockCard
                    key={paper.id}
                    paper={paper}
                    notify={notify}
                    showExamBadge
                    remoteResult={
                      activity.mockResults.find((item) => item.paper.id === paper.id)?.snapshot ?? null
                    }
                  />
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <aside className="space-y-3">
          <div className="card p-4">
            <p className="label">{copy.mock.record}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[
                { label: copy.mock.papersAttempted, value: recordStats.attempted },
                { label: copy.mock.bestScore, value: recordStats.bestScore },
                { label: copy.mock.avgAccuracy, value: recordStats.avgAccuracy },
                { label: copy.mock.timePaper, value: recordStats.avgMinutes },
              ].map((stat) => (
                <div key={stat.label}>
                  <p className="text-[11.5px] text-muted">{stat.label}</p>
                  <p className="num mt-0.5 font-display text-[19.5px] font-semibold leading-none">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
            <Link
              to="/app/progress"
              className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline"
            >
              {copy.mock.fullProgress} <ArrowRight size={12} />
            </Link>
          </div>

          <div className="card p-4">
            <p className="label">{copy.mock.marking}</p>
            <dl className="mt-2.5 space-y-1.5 text-[13.5px]">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{copy.mock.correct}</dt>
                <dd className="font-medium text-positive">{copy.mock.correctMarks}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{copy.mock.wrong}</dt>
                <dd className="font-medium text-negative">{copy.mock.wrongMarks}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">{copy.mock.unattempted}</dt>
                <dd className="font-medium">{copy.mock.zeroMarks}</dd>
              </div>
            </dl>
          </div>

          <div className="card p-4">
            <p className="flex items-center gap-2 text-[13.5px] font-medium">
              <Info size={13} className="text-brand" /> {copy.mock.examHall}
            </p>
            <ul className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed text-muted">
              <li>{copy.mock.hall1}</li>
              <li>{copy.mock.hall2}</li>
              <li>{copy.mock.hall3}</li>
            </ul>
            <p className="mt-2.5 rounded-md bg-surface-2 px-2 py-1.5 text-[11.5px] leading-relaxed text-muted">
              {copy.mock.attemptNote}
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

function MockCard({
  paper,
  notify,
  showExamBadge = false,
  remoteResult = null,
}: {
  paper: MockPaper
  notify: (msg: string) => void
  showExamBadge?: boolean
  remoteResult?: AttemptSnapshot | null
}) {
  const { lang } = useLang()
  const copy = useCopy()
  const result = loadResult(paper.id) ?? remoteResult
  const count = paperQuestionCount(paper)
  const isCompleted = paper.status === 'completed'
  const isScheduled = paper.status === 'scheduled'

  return (
    <li className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {showExamBadge && paper.exam ? <Badge tone="brand">{paper.exam}</Badge> : null}
            <Badge tone={paper.kind === 'Full length' ? 'brand' : 'neutral'}>
              {mockKindLabel(lang, paper.kind)}
            </Badge>
            {result || isCompleted ? (
              <Badge tone="positive">
                <Check size={10} /> {result ? copy.mock.attempted : copy.mock.submitted}
              </Badge>
            ) : isScheduled ? (
              <Badge tone="gold">{copy.mock.scheduled}</Badge>
            ) : (
              <Badge tone="outline">{copy.mock.notAttempted}</Badge>
            )}
          </div>
          <h2 className="mt-2 text-[18px] font-semibold leading-snug">{paper.title}</h2>
          <p className="mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
            {lang === 'hi' ? paper.descriptionHi : paper.description}
          </p>
        </div>

        {isScheduled ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              notify(copy.mock.reminderSet(paper.opensOn?.split('·')[0] ?? 'this paper'))
            }
          >
            <Bell size={13} /> {copy.mock.remindMe}
          </Button>
        ) : result ? (
          <ButtonLink to={`/app/mocks/${paper.id}/result`} size="sm" variant="secondary">
            {copy.mock.viewResult} <ArrowRight size={13} />
          </ButtonLink>
        ) : (
          <ButtonLink to={`/app/mocks/${paper.id}/instructions`} size="sm">
            {copy.mock.startPaper} <ArrowRight size={13} />
          </ButtonLink>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <ClipboardList size={12} /> {copy.mock.questionsN(count)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Timer size={12} /> {copy.mock.minutesN(paper.durationMinutes)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Trophy size={12} /> {copy.mock.marksN(paperMarks(paper))}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays size={12} />
          {paper.opensOn
            ? copy.mock.opens(localDate(lang, paper.opensOn))
            : paper.submittedOn
              ? copy.mock.submittedOn(localDate(lang, paper.submittedOn))
              : copy.mock.openNow}
        </span>
        {paper.kind === 'Full length' ? (
          <span className="inline-flex items-center gap-1.5">
            <Lock size={11} /> {copy.mock.sections4}
          </span>
        ) : null}
      </div>
    </li>
  )
}
