import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  Flag,
  Loader2,
  RotateCcw,
  Send,
} from 'lucide-react'
import { Badge, Button, ButtonLink, ProgressBar } from '../../components/ui'
import { AccuracySpeedChart } from '../../components/charts'
import {
  estimatePercentile,
  QuickSummaryCard,
  SolutionsView,
  type SolutionItem,
  type SolutionTab,
} from '../../components/SolutionsView'
import { useCatalog } from '../../lib/catalog'
import { tintTile } from '../../components/subject-tint'
import { cn, clamp } from '../../lib/utils'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { useCopy, subjectShortHindi } from '../../lib/ui-copy'
import { useShelf, useExtraRevision, formatSavedOn } from '../../lib/shelf'
import { recordPracticeSprint, useLearnerActivity } from '../../lib/attempt'
import { useToast } from '../../lib/toast'
import { LangToggle } from '../../components/brand'

export function PracticeSession() {
  const { chapterSlug = '' } = useParams()
  const [searchParams] = useSearchParams()
  const { lang } = useLang()
  const copy = useCopy()
  const { notify } = useToast()
  const shelf = useShelf()
  const extraRevision = useExtraRevision()
  const { allChapters, subjectById, questionsForChapter, loading } = useCatalog()

  const chapter = allChapters.find(
    (item) => item.slug === chapterSlug && questionsForChapter(item.id).length > 0,
  )
  const subject = chapter ? subjectById[chapter.subjectId] : undefined
  usePageTitle(chapter ? `${chapter.title[lang]} · ${copy.practice.backPractice}` : copy.practice.backPractice)

  const pool = useMemo(
    () => (chapter ? questionsForChapter(chapter.id) : []),
    [chapter, questionsForChapter],
  )
  const requested = Number(searchParams.get('len')) || 5
  const session = useMemo(
    () => pool.slice(0, clamp(requested, 1, pool.length || 1)),
    [pool, requested],
  )

  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [marked, setMarked] = useState<string[]>([])
  const [finished, setFinished] = useState(false)
  const [postView, setPostView] = useState<'summary' | 'solutions'>('summary')
  const [solutionTab, setSolutionTab] = useState<SolutionTab>('all')
  const startedAtRef = useRef<number>(Date.now())
  const activity = useLearnerActivity()

  const safeIndex = session.length > 0 ? clamp(index, 0, session.length - 1) : 0
  const question = session[safeIndex]
  const selected = question ? answers[question.id] : undefined
  const answeredCount = session.filter((item) => answers[item.id] !== undefined).length
  const lastQuestion = safeIndex === session.length - 1

  const results = session.map((item, idx) => {
    const pick = answers[item.id]
    const status: 'correct' | 'wrong' | 'unattempted' =
      pick === undefined ? 'unattempted' : pick === item.correct ? 'correct' : 'wrong'
    return {
      num: idx + 1,
      question: item,
      pick,
      status,
      correct: status === 'correct',
      attempted: pick !== undefined,
    }
  })
  const correctCount = results.filter((item) => item.correct).length
  const wrongCount = results.filter((item) => item.status === 'wrong').length
  const unattemptedCount = results.filter((item) => item.status === 'unattempted').length
  const attemptedCount = correctCount + wrongCount
  const accuracy = attemptedCount ? Math.round((correctCount / attemptedCount) * 100) : 0
  const missed = results.filter((item) => item.status === 'wrong').map((item) => item.question.id)

  useEffect(() => {
    if (!finished) return
    if (missed.length > 0) {
      extraRevision.addMany(missed)
    }
    if (chapter && subject && session.length > 0) {
      const elapsedSec = Math.max(15, Math.round((Date.now() - startedAtRef.current) / 1000))
      recordPracticeSprint({
        subjectId: String(subject.id),
        subjectShort: subject.short,
        chapterId: chapter.id,
        chapterSlug: chapter.slug,
        chapterTitle: chapter.title.en,
        totalQuestions: session.length,
        correctCount,
        accuracy,
        durationMinutes: Math.max(1, Math.round(elapsedSec / 60)),
        durationSeconds: elapsedSec,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (finished || !question) return
      const opts = question.options[lang]?.length ? question.options[lang] : (question.options.en ?? [])
      if (event.key >= '1' && event.key <= '4') {
        const optionIndex = Number(event.key) - 1
        if (optionIndex < opts.length) {
          setAnswers((current) => ({ ...current, [question.id]: optionIndex }))
        }
      } else if (event.key === 'ArrowLeft') {
        setIndex((current) => Math.max(0, current - 1))
      } else if (event.key === 'ArrowRight') {
        setIndex((current) => Math.min(session.length - 1, current + 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [finished, question, lang, session.length])

  function submitTest() {
    setPostView('summary')
    setSolutionTab('all')
    setFinished(true)
  }

  function clearResponse() {
    if (!question) return
    setAnswers((current) => {
      const next = { ...current }
      delete next[question.id]
      return next
    })
  }

  if (loading && (!chapter || !subject)) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <Loader2 size={22} className="mx-auto animate-spin text-brand" />
        <p className="mt-3 text-[15px] font-medium">
          {lang === 'hi' ? 'टेस्ट लोड हो रहा है…' : 'Loading test…'}
        </p>
        <ButtonLink to="/app/practice" variant="ghost" size="sm" className="mt-4">
          {copy.practice.chooseChapter}
        </ButtonLink>
      </div>
    )
  }

  if (!chapter || !subject || !question) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="text-[16.5px] font-semibold">{copy.practice.notAvailableTitle}</p>
        <p className="mt-1.5 text-[14px] text-muted">{copy.practice.notAvailableBody}</p>
        <ButtonLink to="/app/practice" className="mt-4">
          {copy.practice.chooseChapter}
        </ButtonLink>
      </div>
    )
  }

  if (finished) {
    const markedSet = new Set(marked)
    const solutionItems: SolutionItem[] = results.map((item) => ({
      number: item.num,
      question: item.question,
      sectionName: chapter.title[lang],
      userPick: item.pick,
      marked: markedSet.has(item.question.id),
    }))

    if (postView === 'solutions') {
      return (
        <div className="mx-auto max-w-3xl space-y-4">
          <SolutionsView
            title={chapter.title[lang]}
            subtitle={`${lang === 'hi' ? subjectShortHindi(subject.id) : subject.short} · ${correctCount}/${session.length} ${lang === 'hi' ? 'सही' : 'correct'} · ${accuracy}% ${lang === 'hi' ? 'सटीकता' : 'accuracy'}`}
            items={solutionItems}
            activeTab={solutionTab}
            onTabChange={setSolutionTab}
            onBack={() => setPostView('summary')}
            backLabel={lang === 'hi' ? 'सारांश पर वापस जाएँ' : 'Back to summary'}
          />
        </div>
      )
    }

    const percentile = estimatePercentile(
      accuracy,
      session.length > 0 ? attemptedCount / session.length : 0,
    )

    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/app/practice"
            className="inline-flex items-center gap-1.5 text-[13.5px] text-muted hover:text-ink"
          >
            <ArrowLeft size={14} /> {copy.practice.backSetup}
          </Link>
          <LangToggle />
        </div>

        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="label">{copy.practice.sprintComplete}</p>
            <h1 className="mt-1 text-[22px] font-semibold leading-tight text-ink sm:text-[28px]">
              {chapter.title[lang]}
            </h1>
            <p className="mt-0.5 text-[13.5px] text-muted">
              {lang === 'hi' ? subjectShortHindi(subject.id) : subject.short}
            </p>
          </div>
          <Badge tone={accuracy >= 70 ? 'positive' : accuracy >= 40 ? 'warning' : 'negative'}>
            {accuracy >= 70
              ? copy.practice.holdingUp
              : accuracy >= 40
                ? copy.practice.needsLook
                : copy.practice.roughStart}
          </Badge>
        </header>

        <QuickSummaryCard
          scoreDisplay={`${correctCount} / ${session.length}`}
          maxScoreLabel={lang === 'hi' ? 'सही प्रश्न' : 'correct answers'}
          percentile={percentile}
          accuracy={accuracy}
          attempted={attemptedCount}
          total={session.length}
          correct={correctCount}
          incorrect={wrongCount}
          unattempted={unattemptedCount}
          markedCount={marked.length}
          onSelectTab={(tab) => {
            setSolutionTab(tab)
            setPostView('solutions')
          }}
        />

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
                  ? 'पिछले टेस्ट के साथ इस टेस्ट की तुलना करें।'
                  : 'See how this test compares with your past attempts.'}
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
            <AccuracySpeedChart data={activity.testPerformanceHistory} />
          </div>
        </section>

        <div className="card p-4 sm:p-5">
          <p className="flex items-start gap-2 text-[13.5px] leading-relaxed text-muted">
            <RotateCcw size={14} className="mt-0.5 shrink-0 text-brand" />
            <span>
              {missed.length
                ? copy.practice.missedReturn(missed.length)
                : copy.practice.nothingRevisit}{' '}
              {accuracy < 40 ? (
                <Link
                  to={`/subjects/${subject.slug}/${chapter.slug}`}
                  className="link-underline text-brand-ink"
                >
                  {copy.practice.readPrimerLink}
                </Link>
              ) : null}
            </span>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setIndex(0)
                setAnswers({})
                setMarked([])
                startedAtRef.current = Date.now()
                setFinished(false)
                setPostView('summary')
                setSolutionTab('all')
              }}
            >
              <RotateCcw size={13} /> {copy.practice.tryAgain}
            </Button>
            <ButtonLink to="/app/revision" variant="secondary" size="sm">
              {copy.practice.queue}
            </ButtonLink>
            <ButtonLink to="/app/practice" size="sm" className="sm:ml-auto">
              {copy.practice.anotherSprint} <ArrowRight size={14} />
            </ButtonLink>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <ButtonLink to="/app" variant="ghost" size="sm">
            <ChevronLeft size={14} /> {copy.practice.studyDesk}
          </ButtonLink>
        </div>
      </div>
    )
  }

  const promptText = question.prompt[lang] || question.prompt.en || ''
  const optionList =
    question.options[lang]?.length ? question.options[lang] : (question.options.en ?? [])

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px]">
        <Link
          to="/app/practice"
          className="inline-flex items-center gap-1.5 text-muted transition hover:text-ink"
        >
          <ArrowLeft size={14} /> {copy.practice.backPractice}
        </Link>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1 text-positive sm:inline-flex">
            <Check size={12} />{' '}
            {answeredCount > 0 ? copy.practice.answerSaved : copy.practice.answersSave}
          </span>
          <LangToggle />
          <Button size="sm" variant="secondary" onClick={submitTest}>
            <Send size={13} /> {copy.practice.finish}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <span
          className={cn(
            'grid h-8 w-8 place-items-center rounded-lg font-display text-[11.5px] font-bold',
            tintTile[subject.tint],
          )}
        >
          {subject.code}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">
            {chapter.title[lang]} · {copy.practice.sprintWord}
          </p>
          <p className="text-[12.5px] text-muted">
            {copy.practice.questionOf(safeIndex + 1, session.length, subject.name[lang])}
          </p>
        </div>
        <Link
          to={`/subjects/${subject.slug}/${chapter.slug}`}
          className="hidden text-[12.5px] text-muted hover:text-ink sm:inline"
        >
          {copy.practice.examPrimer}
        </Link>
      </div>

      <div className="mt-2.5">
        <ProgressBar
          value={(answeredCount / session.length) * 100}
          height={4}
          label={copy.practice.sprintProgress}
        />
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <p className="label">
            {copy.practice.question(safeIndex + 1, session.length)} · {chapter.title[lang]}
          </p>
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] text-muted">{question.difficulty}</span>
          </div>
        </div>

        <div key={question.id} className="animate-tab-in px-4 py-4 sm:px-5">
          <p className="whitespace-pre-line text-[16.5px] leading-relaxed text-ink">{promptText}</p>

          <div className="mt-4 space-y-2">
            {optionList.map((option, optionIndex) => {
              const isSelected = selected === optionIndex
              return (
                <button
                  key={`${question.id}-${optionIndex}`}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() =>
                    setAnswers((current) => ({ ...current, [question.id]: optionIndex }))
                  }
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-[15px] transition',
                    isSelected
                      ? 'border-brand bg-brand-soft text-brand-ink'
                      : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-2/60',
                  )}
                >
                  <span
                    className={cn(
                      'grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12px] font-semibold transition-colors',
                      isSelected ? 'border-brand bg-brand text-white' : 'border-line text-muted',
                    )}
                  >
                    {'ABCD'[optionIndex] ?? optionIndex + 1}
                  </span>
                  <span className="flex-1">{option}</span>
                  {isSelected ? <Check size={14} className="animate-check-pop text-brand" /> : null}
                </button>
              )
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={clearResponse}
                disabled={selected === undefined}
              >
                {copy.attempt.clear}
              </Button>
              <button
                type="button"
                onClick={() => {
                  shelf.toggle(question.id)
                  notify(
                    shelf.has(question.id)
                      ? copy.practice.removedShelf
                      : copy.practice.savedOn(formatSavedOn()),
                    shelf.has(question.id) ? 'default' : 'success',
                  )
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[13px] transition',
                  shelf.has(question.id) ? 'text-brand-ink' : 'text-muted hover:text-ink',
                )}
              >
                {shelf.has(question.id) ? <BookmarkCheck size={13} /> : <Bookmark size={13} />}
                {shelf.has(question.id) ? copy.practice.savedShelf : copy.practice.saveShelf}
              </button>
              <span className="text-[11.5px] text-muted">·</span>
              <button
                type="button"
                onClick={() => {
                  setMarked((current) =>
                    current.includes(question.id)
                      ? current.filter((id) => id !== question.id)
                      : [...current, question.id],
                  )
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[13px] transition',
                  marked.includes(question.id) ? 'text-gold' : 'text-muted hover:text-ink',
                )}
              >
                <Flag size={13} />
                {marked.includes(question.id) ? copy.practice.marked : copy.practice.markReview}
              </button>
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              <Button
                variant="secondary"
                size="sm"
                disabled={safeIndex === 0}
                onClick={() => setIndex((current) => Math.max(0, current - 1))}
                className="w-full sm:w-auto"
              >
                <ChevronLeft size={14} /> {copy.attempt.previous}
              </Button>

              {lastQuestion ? (
                <Button size="sm" onClick={submitTest} className="w-full sm:w-auto">
                  {copy.practice.finish} <Check size={14} />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => setIndex((current) => Math.min(session.length - 1, current + 1))}
                  className="w-full sm:w-auto"
                >
                  {copy.practice.next} <ArrowRight size={14} />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          {session.map((item, sessionIndex) => {
            const isAnswered = answers[item.id] !== undefined
            const isMarked = marked.includes(item.id)
            const state = isMarked
              ? isAnswered
                ? 'answered-marked'
                : 'marked'
              : isAnswered
                ? 'answered'
                : 'blank'
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setIndex(sessionIndex)}
                aria-label={copy.practice.goTo(sessionIndex + 1)}
                aria-current={sessionIndex === safeIndex}
                className={cn(
                  'relative grid h-7 w-7 place-items-center rounded-[5px] border text-[11.5px] font-medium transition',
                  state === 'answered' && 'border-brand/30 bg-brand-soft text-brand-ink',
                  (state === 'marked' || state === 'answered-marked') &&
                    'border-gold/40 bg-gold-soft text-gold',
                  state === 'blank' && 'border-line bg-surface text-muted',
                  sessionIndex === safeIndex &&
                    'ring-2 ring-brand/50 ring-offset-1 ring-offset-canvas',
                )}
              >
                {sessionIndex + 1}
                {state === 'answered-marked' ? (
                  <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-brand" />
                ) : null}
              </button>
            )
          })}
        </div>
        <p className="text-[12px] text-muted">{copy.practice.tip}</p>
      </div>

      <p className="mt-5 text-[12px] leading-relaxed text-muted">{copy.practice.previewNote}</p>
    </div>
  )
}
