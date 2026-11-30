import { useMemo, useState } from 'react'
import {
  ArrowRight,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronRight,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import { Badge, Button, ButtonLink, Dialog, EmptyState, SectionLabel } from '../../components/ui'
import { buildRevisionCalendar } from '../../data/learner'
import { useCatalog } from '../../lib/catalog'
import { cn } from '../../lib/utils'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { useCopy, subjectShortHindi, weekdayShort } from '../../lib/ui-copy'
import { useExtraRevision, useRevisionDone } from '../../lib/shelf'
import { useToast } from '../../lib/toast'
import { LangToggle } from '../../components/brand'

type QueueItem = {
  questionId: string
  chapter: string
  subject: string
  lastSeen: string
}

export function Revision() {
  const { lang } = useLang()
  const copy = useCopy()
  usePageTitle(copy.nav.revision)
  const { notify } = useToast()
  const { questionById, chapterById, subjectById } = useCatalog()
  const { doneIds: done, isDone, markDone } = useRevisionDone()
  const extraRevision = useExtraRevision()

  const queue: QueueItem[] = useMemo(() => {
    return extraRevision.extraIds
      .filter((id) => !isDone(id))
      .map((questionId) => {
        const question = questionById(questionId)
        if (!question) return null
        const chapter = chapterById(question.chapterId)
        const subject = subjectById[question.subjectId]
        return {
          questionId,
          chapter: chapter ? chapter.title[lang] : copy.revision.practiceWord,
          subject: subject
            ? lang === 'hi'
              ? subjectShortHindi(subject.id)
              : subject.short
            : copy.revision.mixedWord,
          lastSeen: copy.revision.fromSprint,
        }
      })
      .filter((item): item is QueueItem => Boolean(item))
  }, [extraRevision.extraIds, isDone, questionById, chapterById, subjectById, lang, copy])

  const calendarSlots = useMemo(() => buildRevisionCalendar(queue.length), [queue.length])
  const todaySlot = calendarSlots[0]
  const tomorrowSlot = calendarSlots[1]
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => todaySlot.dateKey)
  const [retryId, setRetryId] = useState<string | null>(null)

  const activeDay =
    calendarSlots.find((day) => day.dateKey === selectedDateKey) ?? todaySlot
  const isTodaySelected = activeDay.dateKey === todaySlot.dateKey

  function handleReviewed(questionId: string, correct: boolean) {
    markDone(questionId, true)
    setRetryId(null)
    notify(correct ? copy.revision.correctToast : copy.revision.missedToast, 'success')
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <SectionLabel>{copy.revision.label}</SectionLabel>
          <h1 className="mt-1.5 text-[28px] font-semibold leading-tight sm:text-[32px]">
            {copy.revision.title}
          </h1>
          <p className="mt-1.5 max-w-xl text-[14.5px] leading-relaxed text-muted">
            {copy.revision.intro}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={queue.length > 0 ? 'brand' : 'neutral'}>
            {copy.revision.dueBadge(queue.length)}
          </Badge>
          {queue.length ? (
            <Button size="sm" onClick={() => setRetryId(queue[0].questionId)}>
              {copy.revision.startRevision} <ArrowRight size={13} />
            </Button>
          ) : null}
        </div>
      </header>

      {/* Week strip */}
      <section className="card p-4">
        <div className="flex items-center justify-between">
          <p className="label">{copy.revision.thisWeek}</p>
          <span className="text-[12px] text-muted">{copy.revision.duePerDay}</span>
        </div>
        <div className="mt-3 grid grid-cols-6 gap-2">
          {calendarSlots.map((day, idx) => {
            const active = day.dateKey === activeDay.dateKey
            const isToday = idx === 0
            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => setSelectedDateKey(day.dateKey)}
                aria-pressed={active}
                className={cn(
                  'flex flex-col items-center rounded-xl border px-2 py-2.5 text-center transition',
                  active
                    ? 'border-brand bg-brand-soft text-brand-ink'
                    : isToday
                      ? 'border-brand/35 bg-surface text-ink'
                      : 'border-line bg-surface text-ink-soft hover:border-line-strong',
                )}
              >
                <span className="text-[11px] font-medium text-muted">
                  {weekdayShort(lang, day.day)}
                </span>
                <span className="num mt-0.5 font-display text-[17px] font-semibold">
                  {day.date}
                </span>
                <span
                  className={cn(
                    'mt-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
                    day.due === 0
                      ? 'bg-surface-3 text-muted'
                      : active
                        ? 'bg-brand text-white'
                        : 'bg-brand-soft text-brand-ink',
                  )}
                >
                  {day.due === 0 ? copy.revision.clear : copy.revision.dueN(day.due)}
                </span>
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-[12px] text-muted">{copy.revision.todayLine}</p>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr] xl:items-start">
        <div className="space-y-4">
          {isTodaySelected ? (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5">
                <div>
                  <h2 className="text-[16.5px] font-semibold">{copy.revision.dueToday}</h2>
                  <p className="text-[12px] text-muted">{copy.revision.origPrompts}</p>
                </div>
                <span className="num text-[12.5px] font-medium text-muted">
                  {copy.revision.questionsN(queue.length)}
                </span>
              </div>

              {queue.length === 0 ? (
                <EmptyState
                  icon={<Sparkles size={16} />}
                  title={copy.revision.caughtUp}
                  body={copy.revision.caughtUpBody}
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <ButtonLink to="/app/practice" size="sm">
                        {copy.revision.startSprint}
                      </ButtonLink>
                      {tomorrowSlot ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setSelectedDateKey(tomorrowSlot.dateKey)}
                        >
                          {copy.revision.seeFriday}
                        </Button>
                      ) : null}
                    </div>
                  }
                />
              ) : (
                <ul className="divide-y divide-line">
                  {queue.map((item) => {
                    const question = questionById(item.questionId)
                    return (
                      <li
                        key={item.questionId}
                        className="flex flex-wrap items-start gap-3 px-4 py-3.5 sm:px-5"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[14px] font-medium text-ink">{item.chapter}</p>
                            <span className="text-[11.5px] text-muted">{item.subject}</span>
                            <Badge tone="brand">{copy.revision.new}</Badge>
                          </div>
                          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">
                            {question ? question.prompt[lang] : copy.revision.previewMissing}
                          </p>
                          <p className="mt-1 text-[11.5px] text-muted">
                            {copy.revision.prevHidden(item.lastSeen)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setRetryId(item.questionId)}
                          >
                            {copy.revision.retry} <ArrowRight size={12} />
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              markDone(item.questionId)
                              notify(copy.revision.markedReviewed)
                            }}
                            className="grid h-8 w-8 place-items-center rounded-md text-muted transition hover:bg-surface-2 hover:text-ink"
                            aria-label={copy.revision.markReviewed(item.chapter)}
                          >
                            <Check size={14} />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}

              {queue.length ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/40 px-4 py-3 sm:px-5">
                  <p className="text-[12px] text-muted">{copy.revision.gradedNote}</p>
                  {(() => {
                    const firstChapter = chapterById(
                      questionById(queue[0].questionId)?.chapterId ?? '',
                    )
                    return firstChapter ? (
                      <ButtonLink
                        to={`/app/practice/${firstChapter.slug}`}
                        variant="ghost"
                        size="sm"
                      >
                        {copy.revision.openPractice} <ArrowRight size={12} />
                      </ButtonLink>
                    ) : null
                  })()}
                </div>
              ) : null}
            </section>
          ) : (
            <section className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="label">
                    {copy.revision.scheduled(weekdayShort(lang, activeDay.day), activeDay.date)}
                  </p>
                  <p className="mt-2 text-[16.5px] font-semibold">
                    {activeDay.due === 0
                      ? copy.revision.nothingDue
                      : copy.revision.queuedFor(activeDay.due)}
                  </p>
                  <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-muted">
                    {activeDay.due === 0 ? copy.revision.clearDay : copy.revision.onlyToday}
                  </p>
                </div>
                <CalendarCheck size={20} className="shrink-0 text-muted" />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSelectedDateKey(todaySlot.dateKey)}
                >
                  {copy.revision.backToday}
                </Button>
                <ButtonLink to="/app/practice" size="sm" variant="ghost">
                  {copy.revision.startSprint} <ArrowRight size={13} />
                </ButtonLink>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-3">
          <div className="card p-4">
            <p className="label">{copy.revision.howScheduled}</p>
            <ul className="mt-3 space-y-2.5 text-[13.5px] text-ink-soft">
              <li className="flex items-start gap-2">
                <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-positive" />
                {copy.revision.correctRetry}
              </li>
              <li className="flex items-start gap-2">
                <RotateCcw size={14} className="mt-0.5 shrink-0 text-negative" />
                {copy.revision.missedRetry}
              </li>
            </ul>
            <div className="mt-3 border-t border-line pt-3">
              <p className="text-[12px] text-muted">{copy.revision.typical}</p>
              <div className="mt-2 flex items-center gap-1 text-[11.5px]">
                {(lang === 'hi'
                  ? ['1 दिन', '3 दिन', '7 दिन', '16 दिन']
                  : ['1 day', '3 days', '7 days', '16 days']
                ).map((step, index) => (
                  <span key={step} className="flex items-center gap-1">
                    <span className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-ink-soft">
                      {step}
                    </span>
                    {index < 3 ? <ChevronRight size={11} className="text-muted" /> : null}
                  </span>
                ))}
              </div>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              {copy.revision.intervalsGrow}
            </p>
          </div>

          <div className="rounded-xl border border-dashed border-line bg-surface-2/40 p-4">
            <p className="text-[13px] font-medium">{copy.revision.whyHidden}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              {copy.revision.whyHiddenBody}
            </p>
          </div>
        </aside>
      </div>

      {retryId ? (
        <RetryDialog
          questionId={retryId}
          onClose={() => setRetryId(null)}
          onReviewed={(correct) => handleReviewed(retryId, correct)}
        />
      ) : null}

      {done.length > 0 ? (
        <p className="px-1 text-[11.5px] text-muted">{copy.revision.markedN(done.length)}</p>
      ) : null}
    </div>
  )
}

function RetryDialog({
  questionId,
  onClose,
  onReviewed,
}: {
  questionId: string
  onClose: () => void
  onReviewed: (correct: boolean) => void
}) {
  const { lang } = useLang()
  const copy = useCopy()
  const { questionById, chapterById } = useCatalog()
  const question = questionById(questionId)
  const chapter = question ? chapterById(question.chapterId) : undefined
  const [picked, setPicked] = useState<number | null>(null)
  const [checked, setChecked] = useState(false)

  if (!question) return null
  const correct = picked === question.correct

  return (
    <Dialog
      open
      onClose={onClose}
      title={chapter ? copy.revision.retryTitle(chapter.title[lang]) : copy.revision.retryFallback}
      description={copy.revision.retryDesc}
      width="max-w-lg"
    >
      <div className="flex items-center justify-between">
        <Badge tone="outline">{copy.revision.retryBadge}</Badge>
        <LangToggle />
      </div>

      <p className="mt-3 text-[15px] leading-relaxed text-ink">{question.prompt[lang]}</p>

      <div className="mt-3 space-y-1.5">
        {question.options[lang].map((option, index) => {
          const isPicked = picked === index
          const showCorrect = checked && index === question.correct
          const showWrong = checked && isPicked && index !== question.correct
          return (
            <button
              key={`${question.id}-${index}`}
              type="button"
              disabled={checked}
              onClick={() => setPicked(index)}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[14px] transition',
                showCorrect
                  ? 'border-positive/35 bg-positive-soft text-ink'
                  : showWrong
                    ? 'border-negative/35 bg-negative-soft text-ink'
                    : isPicked
                      ? 'border-brand bg-brand-soft text-brand-ink'
                      : 'border-line bg-surface text-ink-soft hover:border-line-strong',
              )}
            >
              <span
                className={cn(
                  'grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11.5px] font-semibold',
                  showCorrect
                    ? 'border-positive bg-positive text-white'
                    : showWrong
                      ? 'border-negative bg-negative text-white'
                      : isPicked
                        ? 'border-brand bg-brand text-white'
                        : 'border-line text-muted',
                )}
              >
                {showCorrect ? <Check size={11} /> : showWrong ? <X size={11} /> : 'ABCD'[index]}
              </span>
              {option}
            </button>
          )
        })}
      </div>

      {checked ? (
        <div
          className={cn(
            'mt-3 rounded-lg border p-3',
            correct
              ? 'border-positive/25 bg-positive-soft/70'
              : 'border-negative/20 bg-negative-soft/60',
          )}
        >
          <p
            className={cn(
              'flex items-center gap-1.5 text-[13px] font-semibold',
              correct ? 'text-positive' : 'text-negative',
            )}
          >
            {correct ? <Check size={12} /> : <X size={12} />}
            {correct
              ? copy.revision.correctThisTime
              : copy.revision.notYet(question.options[lang][question.correct])}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
            {question.explanation[lang]}
          </p>
        </div>
      ) : null}

      <div className="mt-4 flex justify-end gap-2">
        {!checked ? (
          <>
            <Button variant="ghost" onClick={onClose}>
              {copy.revision.leaveNow}
            </Button>
            <Button disabled={picked === null} onClick={() => setChecked(true)}>
              {copy.revision.checkAnswer}
            </Button>
          </>
        ) : (
          <Button onClick={() => onReviewed(correct)}>
            {copy.revision.markReviewedBtn} <ArrowRight size={14} />
          </Button>
        )}
      </div>
    </Dialog>
  )
}
