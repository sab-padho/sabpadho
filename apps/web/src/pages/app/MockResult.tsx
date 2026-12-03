import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  Loader2,
  RotateCcw,
  Target,
} from 'lucide-react'
import { Badge, ButtonLink, SectionLabel } from '../../components/ui'
import {
  AccuracySpeedChart,
  ScoreSplitBar,
  SectionScoreBars,
} from '../../components/charts'
import {
  estimatePercentile,
  QuickSummaryCard,
  type SolutionTab,
} from '../../components/SolutionsView'
import { paperQuestionCount } from '../../data/mocks'
import { useCatalog } from '../../lib/catalog'
import { loadResult, scoreSnapshot, useLearnerActivity } from '../../lib/attempt'
import { formatClock } from '../../lib/utils'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { useCopy, sectionName } from '../../lib/ui-copy'

function formatScore(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export function MockResult() {
  const { lang } = useLang()
  const copy = useCopy()
  const navigate = useNavigate()
  const { mockId = '' } = useParams()
  const { getMock, questionById, allChapters, loading } = useCatalog()
  const activity = useLearnerActivity()
  const paper = getMock(mockId)
  const stored =
    loadResult(mockId) ??
    activity.mockResults.find((item) => item.paper.id === mockId)?.snapshot ??
    null
  usePageTitle(paper ? copy.result.title(paper.title) : copy.result.fallback)

  if (loading && !paper) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <Loader2 size={22} className="mx-auto animate-spin text-brand" />
        <p className="mt-3 text-[15px] font-medium">
          {lang === 'hi' ? 'परिणाम लोड हो रहा है…' : 'Loading result…'}
        </p>
        <ButtonLink to="/app/mocks" variant="ghost" size="sm" className="mt-4">
          {copy.result.backToMocks}
        </ButtonLink>
      </div>
    )
  }

  if (!paper) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="text-[16.5px] font-semibold">{copy.result.notAvailable}</p>
        <ButtonLink to="/app/mocks" className="mt-4">
          {copy.result.backToMocks}
        </ButtonLink>
      </div>
    )
  }

  if (!stored) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="text-[16.5px] font-semibold">{copy.result.noSubmission}</p>
        <p className="mt-1.5 text-[14px] text-muted">
          {copy.result.noSubmissionBody(paper.title)}
        </p>
        <ButtonLink to={`/app/mocks/${paper.id}/instructions`} className="mt-4">
          {copy.result.openPaper} <ArrowRight size={14} />
        </ButtonLink>
      </div>
    )
  }

  const scored = scoreSnapshot(paper, stored, questionById)
  const submittedOn = new Date(stored.submittedAt).toLocaleDateString(
    lang === 'hi' ? 'hi-IN' : 'en-GB',
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    },
  )
  const { score, maxScore, correct, wrong, unattempted, accuracy, sections } = scored
  const totalQuestions = correct + wrong + unattempted
  const attempted = correct + wrong
  const markedCount = (stored.marked ?? []).length
  const percentile = estimatePercentile(
    accuracy,
    totalQuestions > 0 ? attempted / totalQuestions : 0,
  )
  const timeUsed = formatClock(stored.timeUsedSeconds)
  const currentPerfId = `${paper.id}-${stored.submittedAt}`

  const wrongChapterIds = Array.from(
    new Set(
      paper.sections.flatMap((section) =>
        (section.questionIds ?? []).flatMap((qid) => {
          const q = questionById(qid)
          const pick = stored.answers[qid]
          if (!q || pick === undefined || pick === q.correct) return []
          return q.chapterId ? [q.chapterId] : []
        }),
      ),
    ),
  )

  const pulse = wrongChapterIds
    .map((id) => allChapters.find((chapter) => chapter.id === id))
    .filter((chapter): chapter is NonNullable<typeof chapter> => Boolean(chapter))
    .slice(0, 4)
    .map((chapter) => ({
      chapter: chapter.title[lang],
      attempts: 1,
      accuracy: chapter.accuracy ?? null,
    }))

  const firstWeakChapter = pulse[0]?.chapter

  function openSolutions(tab: SolutionTab) {
    navigate(`/app/mocks/${paper!.id}/solutions?tab=${tab}`)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/mocks"
          className="inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-ink"
        >
          <ArrowLeft size={14} /> {copy.nav.mocks}
        </Link>
        <Badge tone="positive">
          <Check size={10} /> {copy.result.finalised}
        </Badge>
      </div>

      <header className="space-y-1">
        <SectionLabel>{copy.result.submittedMeta(paper.exam, submittedOn)}</SectionLabel>
        <h1 className="text-[24px] font-semibold leading-tight text-ink sm:text-[30px]">
          {paper.title}
        </h1>
        <p className="text-[13.5px] text-muted">
          {copy.result.scoredFrom} · {copy.result.timeUsed}:{' '}
          <span className="num font-medium text-ink">{timeUsed}</span>
        </p>
      </header>

      {/* Post-test Quick Summary + clickable count pills + separate Solutions pill */}
      <QuickSummaryCard
        scoreDisplay={formatScore(score)}
        maxScoreLabel={lang === 'hi' ? `${maxScore} में से` : `out of ${maxScore}`}
        percentile={percentile}
        accuracy={accuracy}
        attempted={attempted}
        total={totalQuestions}
        correct={correct}
        incorrect={wrong}
        unattempted={unattempted}
        markedCount={markedCount}
        onSelectTab={openSolutions}
      />

      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr] lg:items-start">
        <div className="space-y-4">
          {/* Accuracy & Speed comparison with past tests */}
          <section className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="label">
                  {lang === 'hi'
                    ? 'सटीकता और गति बनाम पिछले टेस्ट'
                    : 'Accuracy & speed vs past tests'}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {lang === 'hi'
                    ? 'देखें इस टेस्ट में आपकी सटीकता और गति पिछले टेस्ट की तुलना में कैसी रही।'
                    : 'Compare how your accuracy and pace in this test stack up against earlier attempts.'}
                </p>
              </div>
              <Link
                to="/app/progress"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-ink hover:underline"
              >
                {lang === 'hi' ? 'पूरा विश्लेषण' : 'Full analysis'} <ArrowRight size={12} />
              </Link>
            </div>
            <div className="mt-4">
              <AccuracySpeedChart
                data={activity.testPerformanceHistory}
                highlightId={currentPerfId}
              />
            </div>
          </section>

          {/* Score split & Section breakdown */}
          <section className="card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="label">{copy.result.bySection}</p>
              <span className="text-[11.5px] text-muted">{copy.result.correctPerQ}</span>
            </div>
            <div className="mt-4">
              <SectionScoreBars
                sections={sections.map((section) => ({
                  ...section,
                  name: sectionName(lang, section.name),
                }))}
              />
            </div>
            <div className="mt-5 border-t border-line pt-4">
              <ScoreSplitBar correct={correct} wrong={wrong} unattempted={unattempted} />
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-muted">
                {copy.result.splitBody(correct, wrong, unattempted)}{' '}
                {copy.result.negativesLost(
                  wrong * (paper.sections[0]?.negativeMarksPerQuestion ?? 0.5),
                )}
              </p>
            </div>
          </section>
        </div>

        <aside className="space-y-3">
          <section className="card p-4">
            <p className="label">{copy.result.pulse}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">{copy.result.pulseSub}</p>
            <ul className="mt-3 space-y-2.5">
              {pulse.map((item) => (
                <li key={item.chapter} className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] text-ink-soft">{item.chapter}</p>
                    <p className="text-[11.5px] text-muted">
                      {item.attempts}{' '}
                      {item.attempts === 1 ? copy.result.attempt1 : copy.result.attemptsN}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="num text-[13.5px] font-medium">
                      {item.accuracy === null ? copy.result.missing : `${item.accuracy}%`}
                    </p>
                    <p className="text-[11px] text-muted">{copy.result.practiseNext}</p>
                  </div>
                </li>
              ))}
              {wrongChapterIds.length === 0 ? (
                <li className="text-[13px] text-muted">{copy.result.noChapter}</li>
              ) : null}
            </ul>
            <Link
              to="/app/strengths"
              className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline"
            >
              {lang === 'hi' ? 'मज़बूती और कमज़ोरी देखें' : 'View strengths & weaknesses'}{' '}
              <ArrowRight size={12} />
            </Link>
          </section>

          <section className="card p-4">
            <p className="flex items-center gap-2 text-[13.5px] font-medium">
              <Flag size={13} className="text-brand" /> {copy.result.nextTitle}
            </p>
            <ul className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-muted">
              {firstWeakChapter ? (
                <li className="flex gap-2">
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-brand" />
                  {copy.result.nextSpend(firstWeakChapter)}
                </li>
              ) : null}
              <li className="flex gap-2">
                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-brand" />
                {copy.result.nextReattempt}
              </li>
              <li className="flex gap-2">
                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-brand" />
                {copy.result.nextSectional}
              </li>
            </ul>
            <ButtonLink to="/app/practice" variant="secondary" size="sm" className="mt-3 w-full">
              <RotateCcw size={13} /> {copy.result.practiseWeak}
            </ButtonLink>
          </section>

          <section className="rounded-xl border border-line bg-surface-2/50 p-4">
            <p className="flex items-center gap-2 text-[13px] font-medium">
              <Clock size={13} className="text-muted" /> {copy.result.timeCheck}
            </p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              {copy.result.timeUsedOf(timeUsed, paper.durationMinutes)}
            </p>
          </section>

          <div className="flex flex-col gap-2">
            <ButtonLink to="/app/mocks" size="sm">
              <Target size={13} /> {copy.result.backSeries}
            </ButtonLink>
            <ButtonLink to="/app" variant="ghost" size="sm">
              {copy.result.studyDesk}
            </ButtonLink>
          </div>
        </aside>
      </div>

      <p className="px-1 text-[11.5px] text-muted">
        {copy.result.footer(paperQuestionCount(paper), paper.sections.length)}
      </p>
    </div>
  )
}
