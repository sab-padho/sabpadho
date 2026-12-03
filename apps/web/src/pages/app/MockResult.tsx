import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  Loader2,
  RotateCcw,
  Target,
  X,
} from 'lucide-react'
import { Badge, ButtonLink, SectionLabel, Segmented } from '../../components/ui'
import { AccuracyRing, ScoreSplitBar, SectionScoreBars } from '../../components/charts'
import { paperQuestionCount } from '../../data/mocks'
import { useCatalog } from '../../lib/catalog'
import { loadResult, scoreSnapshot } from '../../lib/attempt'
import { formatClock } from '../../lib/utils'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { useCopy, sectionName, subjectShortByLabel } from '../../lib/ui-copy'

type ReviewFilter = 'all' | 'wrong' | 'unattempted' | 'correct'

function formatScore(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export function MockResult() {
  const { lang } = useLang()
  const copy = useCopy()
  const { mockId = '' } = useParams()
  const { getMock, questionById, allChapters, chapterById, subjectById, loading } = useCatalog()
  const paper = getMock(mockId)
  const stored = loadResult(mockId)
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all')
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
  const timeUsed = formatClock(stored.timeUsedSeconds)

  let questionNumber = 0
  const allReviewItems = paper.sections.flatMap((section) =>
    (section.questionIds ?? []).flatMap((qid) => {
      const question = questionById(qid)
      if (!question) return []
      questionNumber += 1
      const picked = stored.answers[qid]
      const status: 'correct' | 'wrong' | 'unattempted' =
        picked === undefined ? 'unattempted' : picked === question.correct ? 'correct' : 'wrong'
      return [{ num: questionNumber, questionId: qid, question, picked, status }]
    }),
  )

  const filteredReviewItems =
    reviewFilter === 'all'
      ? allReviewItems
      : allReviewItems.filter((item) => item.status === reviewFilter)

  const wrongChapterIds = Array.from(
    new Set(
      allReviewItems
        .filter((item) => item.status === 'wrong')
        .map((item) => item.question.chapterId)
        .filter((value): value is string => Boolean(value)),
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
      status: 'Practise next' as const,
    }))

  const firstWeakChapter = pulse[0]?.chapter

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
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

      <section className="card relative overflow-hidden p-0">
        <div
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-brand-soft/60 blur-2xl"
          aria-hidden
        />
        <div className="relative p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <SectionLabel>{copy.result.submittedMeta(paper.exam, submittedOn)}</SectionLabel>
              <h1 className="mt-2 text-[26px] font-semibold leading-tight sm:text-[30px]">
                {paper.title}
              </h1>
              <p className="mt-1.5 max-w-md text-[13.5px] leading-relaxed text-muted">
                {copy.result.scoredFrom}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Badge tone={accuracy >= 70 ? 'positive' : accuracy >= 50 ? 'warning' : 'negative'}>
                  {copy.result.accuracyN(accuracy)}
                </Badge>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="num font-display text-[34px] font-semibold leading-none sm:text-[40px]">
                  {formatScore(score)}
                  <span className="text-[17.5px] font-normal text-muted"> / {maxScore}</span>
                </p>
                <p className="mt-1 text-[12px] text-muted">{copy.result.marksWord}</p>
              </div>
              <AccuracyRing value={accuracy} size={76} label="" />
            </div>
          </div>

          <div className="mt-5 border-t border-line pt-4">
            <ScoreSplitBar correct={correct} wrong={wrong} unattempted={unattempted} />
            <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
              {copy.result.splitBody(correct, wrong, unattempted)}{' '}
              {copy.result.negativesLost(wrong * 0.5)}
            </p>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: copy.result.correct, value: correct, tone: 'text-positive' },
              { label: copy.result.wrong, value: wrong, tone: 'text-negative' },
              { label: copy.result.unattempted, value: unattempted, tone: 'text-muted' },
              { label: copy.result.timeUsed, value: timeUsed, tone: 'text-ink' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-line bg-surface/70 px-2.5 py-2"
              >
                <dt className="text-[11.5px] text-muted">{item.label}</dt>
                <dd
                  className={`num mt-0.5 font-display text-[18.5px] font-semibold leading-none ${item.tone}`}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="space-y-4">
          <section className="card p-4 sm:p-5">
            <div className="flex items-center justify-between">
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
            <p className="mt-4 border-t border-line pt-3 text-[12.5px] leading-relaxed text-muted">
              {copy.result.additive}
            </p>
          </section>

          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div>
                <p className="text-[15.5px] font-semibold">
                  {lang === 'hi' ? 'प्रश्न-वार समाधान' : 'Solutions & review'}
                </p>
                <p className="mt-0.5 text-[12.5px] text-muted">{copy.result.reviewSub}</p>
              </div>
              <Segmented
                ariaLabel={lang === 'hi' ? 'समाधान फ़िल्टर करें' : 'Filter solutions'}
                size="sm"
                value={reviewFilter}
                onChange={setReviewFilter}
                options={[
                  { value: 'all', label: `${copy.mock.all} (${allReviewItems.length})` },
                  { value: 'wrong', label: `${copy.result.wrong} (${wrong})` },
                  { value: 'unattempted', label: `${copy.result.unattempted} (${unattempted})` },
                  { value: 'correct', label: `${copy.result.correct} (${correct})` },
                ]}
              />
            </div>

            {filteredReviewItems.length ? (
              <ul className="divide-y divide-line">
                {filteredReviewItems.map((item) => {
                  const { question } = item
                  const chapter = chapterById(question.chapterId)
                  const subject = chapter ? subjectById[chapter.subjectId] : undefined
                  const promptText = question.prompt[lang] || question.prompt.en || ''
                  const opts =
                    question.options[lang]?.length ? question.options[lang] : (question.options.en ?? [])
                  const explanationText = question.explanation[lang] || question.explanation.en || ''
                  return (
                    <li key={`${item.questionId}-${item.num}`} className="px-4 py-3.5 sm:px-5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="num text-[12px] font-semibold text-muted">
                          Q{item.num}
                        </span>
                        {item.status === 'correct' ? (
                          <Badge tone="positive">
                            <Check size={10} /> {copy.result.correctWord}
                          </Badge>
                        ) : item.status === 'wrong' ? (
                          <Badge tone="negative">
                            <X size={10} /> {copy.result.wrongBadge}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">{copy.result.unattempted}</Badge>
                        )}
                        <span className="text-[12px] text-muted">
                          {subject ? subjectShortByLabel(lang, subject.short) : null}
                          {chapter ? ` · ${chapter.title[lang]}` : null}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-[14px] leading-relaxed text-ink">
                        {promptText}
                      </p>
                      <div className="mt-1.5 grid gap-1 text-[13px] sm:grid-cols-2">
                        <p className={item.status === 'wrong' ? 'text-negative' : 'text-muted'}>
                          {copy.result.yourAnswer}:{' '}
                          <span className="text-ink-soft">
                            {item.picked !== undefined
                              ? `${'ABCD'[item.picked] ?? ''}. ${opts[item.picked] ?? copy.result.missing}`
                              : copy.result.missing}
                          </span>
                        </p>
                        <p className="text-positive">
                          {copy.result.correctWord}:{' '}
                          <span className="text-ink-soft">
                            {'ABCD'[question.correct] ?? ''}. {opts[question.correct] ?? copy.result.missing}
                          </span>
                        </p>
                      </div>
                      {explanationText ? (
                        <p className="mt-2 rounded-lg bg-surface-2/70 px-3 py-2 text-[13px] leading-relaxed text-ink-soft">
                          {explanationText}
                        </p>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="px-5 py-6 text-center">
                <p className="text-[14px] font-medium text-ink">
                  {reviewFilter === 'wrong'
                    ? copy.result.noneIncorrect
                    : lang === 'hi'
                      ? 'इस फ़िल्टर में कोई प्रश्न नहीं है।'
                      : 'No questions in this filter.'}
                </p>
                {reviewFilter === 'wrong' ? (
                  <p className="mt-1 text-[13px] text-muted">{copy.result.noneIncorrectBody}</p>
                ) : null}
              </div>
            )}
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
              to="/app/progress"
              className="mt-3 inline-flex items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline"
            >
              {copy.result.allDetail} <ArrowRight size={12} />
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
