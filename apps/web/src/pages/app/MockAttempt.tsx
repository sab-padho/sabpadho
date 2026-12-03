import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  Clock,
  Flag,
  Grid2x2,
  Loader2,
  Send,
} from 'lucide-react'
import { Button, ButtonLink, Dialog } from '../../components/ui'
import { LangToggle, ThemeToggle } from '../../components/brand'
import type { MockPaper } from '../../data/mocks'
import type { Difficulty, Question } from '../../data/question-types'
import type { SubjectId } from '../../data/subjects'
import type { ExamId } from '../../data/exams'
import { useCatalog } from '../../lib/catalog'
import { clearAttempt, loadAttempt, saveAttempt, saveResult } from '../../lib/attempt'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import { clamp, cn, formatClock } from '../../lib/utils'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { useCopy, localDate, sectionName, sectionShort } from '../../lib/ui-copy'
import { useToast } from '../../lib/toast'

export function MockAttempt() {
  const { mockId = '' } = useParams()
  const { getMock, loading } = useCatalog()
  const paper = getMock(mockId)
  const { lang } = useLang()
  const copy = useCopy()
  usePageTitle(paper ? copy.attempt.title(paper.title) : copy.attempt.fallback)

  if (loading && !paper) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <Loader2 size={22} className="mx-auto animate-spin text-brand" />
        <p className="mt-3 text-[15px] font-medium">
          {lang === 'hi' ? 'मॉक टेस्ट लोड हो रहा है…' : 'Loading mock test…'}
        </p>
        <ButtonLink to="/app/mocks" variant="ghost" size="sm" className="mt-4">
          {copy.attempt.backToMocks}
        </ButtonLink>
      </div>
    )
  }

  if (!paper) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="text-[16.5px] font-semibold">{copy.attempt.notAvailableTitle}</p>
        <p className="mt-1.5 text-[14px] text-muted">{copy.attempt.notAvailableBody}</p>
        <ButtonLink to="/app/mocks" className="mt-4">
          {copy.attempt.backToMocks}
        </ButtonLink>
      </div>
    )
  }

  if (paper.status === 'scheduled') {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="text-[16.5px] font-semibold">{copy.attempt.notOpenTitle}</p>
        <p className="mt-1.5 text-[14px] text-muted">
          {paper.opensOn ? copy.attempt.opensBody(localDate(lang, paper.opensOn)) : null}
        </p>
        <ButtonLink to="/app/mocks" className="mt-4">
          {copy.attempt.backToMocks}
        </ButtonLink>
      </div>
    )
  }

  if (!paper.sections.some((section) => (section.questionIds ?? []).length > 0)) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="text-[16.5px] font-semibold">{copy.attempt.alreadyTitle}</p>
        <p className="mt-1.5 text-[14px] text-muted">{copy.attempt.alreadyBody}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <ButtonLink to={`/app/mocks/${paper.id}/result`}>{copy.attempt.viewResult}</ButtonLink>
          <ButtonLink to="/app/mocks" variant="secondary">
            {copy.attempt.backToMocks}
          </ButtonLink>
        </div>
      </div>
    )
  }

  return <AttemptRunner paper={paper} />
}

function AttemptRunner({ paper }: { paper: MockPaper }) {
  const navigate = useNavigate()
  const { lang } = useLang()
  const copy = useCopy()
  const { notify } = useToast()
  const { questionById, loading: catalogLoading } = useCatalog()

  const rawEntries = useMemo(
    () =>
      paper.sections.flatMap((section) =>
        (section.questionIds ?? []).map((questionId) => ({
          questionId,
          sectionId: section.id,
          sectionName: section.name,
        })),
      ),
    [paper],
  )

  const [extraQuestions, setExtraQuestions] = useState<Record<string, Question>>({})
  const [fetchingMissing, setFetchingMissing] = useState(false)

  const missingQuestionIds = useMemo(() => {
    const ids = new Set<string>()
    for (const entry of rawEntries) {
      if (!questionById(entry.questionId) && !extraQuestions[entry.questionId]) {
        ids.add(entry.questionId)
      }
    }
    return Array.from(ids)
  }, [rawEntries, questionById, extraQuestions])

  // Safety net: if a mock references questions not in the cached catalog (e.g., freshly
  // published or archived), fetch them directly so the exam hall never gets stuck.
  const fetchedOnceRef = useRef<string>('')
  useEffect(() => {
    if (catalogLoading || missingQuestionIds.length === 0) return
    if (!isSupabaseConfigured || !supabase) return
    const key = `${paper.id}:${missingQuestionIds.join(',')}`
    if (fetchedOnceRef.current === key) return
    fetchedOnceRef.current = key

    let cancelled = false
    setFetchingMissing(true)
    const chunks: string[][] = []
    for (let i = 0; i < missingQuestionIds.length; i += 100) {
      chunks.push(missingQuestionIds.slice(i, i + 100))
    }

    Promise.all(chunks.map((chunk) => supabase!.from('questions').select('*').in('id', chunk)))
      .then((responses) => {
        if (cancelled) return
        const fetched: Record<string, Question> = {}
        for (const res of responses) {
          if (res.error || !Array.isArray(res.data)) continue
          for (const q of res.data) {
            fetched[String(q.id)] = {
              id: String(q.id),
              subjectId: String(q.subject_id) as SubjectId,
              chapterId: String(q.chapter_id),
              difficulty: (q.difficulty as Difficulty) ?? 'Medium',
              exams: Array.isArray(q.exams) ? (q.exams as ExamId[]) : undefined,
              prompt: { en: String(q.prompt_en ?? ''), hi: String(q.prompt_hi ?? q.prompt_en ?? '') },
              options: {
                en: Array.isArray(q.options_en) ? (q.options_en as string[]) : [],
                hi: Array.isArray(q.options_hi)
                  ? (q.options_hi as string[])
                  : Array.isArray(q.options_en)
                    ? (q.options_en as string[])
                    : [],
              },
              correct: Number(q.correct_index ?? 0),
              explanation: {
                en: String(q.explanation_en ?? ''),
                hi: String(q.explanation_hi ?? q.explanation_en ?? ''),
              },
            }
          }
        }
        if (Object.keys(fetched).length > 0) {
          setExtraQuestions((prev) => ({ ...prev, ...fetched }))
        }
      })
      .finally(() => {
        if (!cancelled) setFetchingMissing(false)
      })

    return () => {
      cancelled = true
    }
  }, [catalogLoading, missingQuestionIds, paper.id])

  const resolveQuestion = useCallback(
    (id: string) => questionById(id) ?? extraQuestions[id],
    [questionById, extraQuestions],
  )

  const entries = useMemo(
    () => rawEntries.filter((entry) => Boolean(resolveQuestion(entry.questionId))),
    [rawEntries, resolveQuestion],
  )

  const durationSeconds = Math.max(60, Math.round((Number(paper.durationMinutes) || 60) * 60))

  const [boot] = useState(() => {
    const saved = loadAttempt(paper.id)
    if (!saved || !Number.isFinite(saved.startedAt) || saved.startedAt <= 0) return null
    const expired = Date.now() - saved.startedAt >= durationSeconds * 1000
    const hasAnswers = Object.keys(saved.answers ?? {}).length > 0
    if (expired && !hasAnswers) {
      clearAttempt(paper.id)
      return null
    }
    return saved
  })
  const [answers, setAnswers] = useState<Record<string, number>>(boot?.answers ?? {})
  const [marked, setMarked] = useState<string[]>(boot?.marked ?? [])
  const [index, setIndex] = useState(() => Math.max(0, boot?.index ?? 0))
  const [startedAt] = useState(() => boot?.startedAt ?? Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [saving, setSaving] = useState(false)
  const [confirmSubmit, setConfirmSubmit] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const saveTimer = useRef<number | undefined>(undefined)
  const submitted = useRef(false)

  const ready = entries.length > 0 && !fetchingMissing
  const safeIndex = entries.length > 0 ? clamp(index, 0, entries.length - 1) : 0

  useEffect(() => {
    if (entries.length > 0 && index !== safeIndex) {
      setIndex(safeIndex)
    }
  }, [entries.length, index, safeIndex])

  const remaining = Math.max(0, durationSeconds - Math.floor((now - startedAt) / 1000))
  const warning = remaining <= 120
  const currentEntry = entries[safeIndex]
  const question = currentEntry ? resolveQuestion(currentEntry.questionId) : undefined
  const currentSectionIndex = currentEntry
    ? Math.max(
        0,
        paper.sections.findIndex((section) => section.id === currentEntry.sectionId),
      )
    : 0
  const currentSection = paper.sections[currentSectionIndex]
  const positiveMarks = currentSection?.marksPerQuestion ?? 2
  const negativeMarks = currentSection?.negativeMarksPerQuestion ?? 0.5
  const answeredCount = entries.filter((entry) => answers[entry.questionId] !== undefined).length
  const markedCount = entries.filter((entry) => marked.includes(entry.questionId)).length

  useEffect(() => {
    if (!ready) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    saveAttempt({
      paperId: paper.id,
      answers,
      marked,
      startedAt,
      durationSeconds,
      sectionIndex: currentSectionIndex,
      index: safeIndex,
    })
  }, [ready, answers, marked, startedAt, durationSeconds, currentSectionIndex, safeIndex, paper.id])

  function finish(auto = false) {
    if (submitted.current) return
    submitted.current = true
    saveResult({
      paperId: paper.id,
      answers,
      marked,
      timeUsedSeconds: Math.max(0, durationSeconds - remaining),
      submittedAt: new Date().toISOString(),
    })
    clearAttempt(paper.id)
    if (auto) notify(copy.attempt.timeUp)
    navigate(`/app/mocks/${paper.id}/result`, { replace: true })
  }

  useEffect(() => {
    if (!ready || remaining > 0 || submitted.current) return
    finish(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, remaining])

  useEffect(() => {
    if (!ready || confirmSubmit || confirmExit || paletteOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'ArrowLeft') {
        setIndex((current) => Math.max(0, current - 1))
      } else if (event.key === 'ArrowRight') {
        setIndex((current) => Math.min(entries.length - 1, current + 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ready, confirmSubmit, confirmExit, paletteOpen, entries.length])

  function touchSaved() {
    setSaving(true)
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => setSaving(false), 500)
  }

  function choose(optionIndex: number) {
    if (!currentEntry) return
    setAnswers((current) => ({ ...current, [currentEntry.questionId]: optionIndex }))
    touchSaved()
  }

  function clearResponse() {
    if (!currentEntry) return
    setAnswers((current) => {
      const next = { ...current }
      delete next[currentEntry.questionId]
      return next
    })
    touchSaved()
  }

  function toggleMark() {
    if (!currentEntry) return
    setMarked((current) =>
      current.includes(currentEntry.questionId)
        ? current.filter((id) => id !== currentEntry.questionId)
        : [...current, currentEntry.questionId],
    )
  }

  function go(offset: number) {
    const next = safeIndex + offset
    if (next < 0 || next >= entries.length) return
    setIndex(next)
  }

  function sectionStart(sectionId: string) {
    const found = entries.findIndex((entry) => entry.sectionId === sectionId)
    if (found >= 0) setIndex(found)
  }

  function statusOf(questionId: string) {
    const answered = answers[questionId] !== undefined
    const isMarked = marked.includes(questionId)
    if (isMarked) return answered ? 'answered-marked' : 'marked'
    return answered ? 'answered' : 'blank'
  }

  if (catalogLoading || fetchingMissing) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <Loader2 size={22} className="mx-auto animate-spin text-brand" />
        <p className="mt-3 text-[15px] font-medium">
          {lang === 'hi' ? 'प्रश्न लोड हो रहे हैं…' : 'Loading test questions…'}
        </p>
        <ButtonLink to="/app/mocks" variant="ghost" size="sm" className="mt-4">
          {copy.attempt.backToMocks}
        </ButtonLink>
      </div>
    )
  }

  if (!currentEntry || !question) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <p className="text-[16.5px] font-semibold">
          {lang === 'hi' ? 'इस मॉक टेस्ट के प्रश्न उपलब्ध नहीं हैं' : 'Questions for this mock test could not be loaded'}
        </p>
        <p className="mt-1.5 text-[14px] text-muted">
          {lang === 'hi'
            ? 'यह पेपर अभी अपडेट किया जा रहा है या इसके प्रश्न प्रकाशित नहीं हैं।'
            : 'This paper may have unpublished or removed questions. Please try another mock test.'}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <ButtonLink to="/app/mocks">{copy.attempt.backToMocks}</ButtonLink>
          <ButtonLink to="/app" variant="secondary">
            {copy.result.studyDesk}
          </ButtonLink>
        </div>
      </div>
    )
  }

  const promptText = question.prompt[lang] || question.prompt.en || ''
  const optionList =
    question.options[lang]?.length ? question.options[lang] : (question.options.en ?? [])

  const palette = (
    <div>
      {paper.sections.map((section, sectionIndex) => {
        const sectionEntries = entries.filter((entry) => entry.sectionId === section.id)
        if (sectionEntries.length === 0) return null
        return (
          <div key={section.id} className={sectionIndex > 0 ? 'mt-4' : ''}>
            <div className="flex items-center justify-between">
              <p className="text-[12px] font-medium text-ink-soft">
                {sectionName(lang, section.name)}
              </p>
              <span className="text-[11px] text-muted">
                {sectionEntries.filter((e) => answers[e.questionId] !== undefined).length}/
                {sectionEntries.length}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-7 lg:grid-cols-5 lg:gap-1">
              {entries.map((entry, entryIndex) => {
                if (entry.sectionId !== section.id) return null
                const status = statusOf(entry.questionId)
                const current = entryIndex === safeIndex
                return (
                  <button
                    key={`${entry.sectionId}-${entry.questionId}-${entryIndex}`}
                    type="button"
                    onClick={() => {
                      setIndex(entryIndex)
                      setPaletteOpen(false)
                    }}
                    aria-label={copy.attempt.ariaQuestion(
                      entryIndex + 1,
                      status.replace('-', lang === 'hi' ? ' और ' : ' and '),
                    )}
                    aria-current={current}
                    className={cn(
                      'relative grid h-9 place-items-center rounded-[7px] border text-[13px] font-medium transition lg:h-7 lg:rounded-[5px] lg:text-[12px]',
                      status === 'blank' && 'border-line bg-surface text-muted hover:border-line-strong',
                      status === 'answered' && 'border-brand/25 bg-brand-soft text-brand-ink',
                      status === 'marked' && 'border-gold/40 bg-gold-soft text-gold',
                      status === 'answered-marked' && 'border-gold/40 bg-gold-soft text-gold',
                      current && 'ring-2 ring-brand ring-offset-1 ring-offset-surface',
                    )}
                  >
                    {entryIndex + 1}
                    {status === 'answered-marked' ? (
                      <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-brand lg:right-0 lg:top-0 lg:h-1 lg:w-1" />
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}

      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-line pt-3 text-[11px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[3px] border border-brand/30 bg-brand-soft" />{' '}
          {copy.attempt.answered}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[3px] border border-gold/40 bg-gold-soft" />{' '}
          {copy.attempt.marked}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[3px] border border-line bg-surface" />{' '}
          {copy.attempt.notAnswered}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[3px] ring-2 ring-brand" /> {copy.attempt.current}
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted">{copy.attempt.paletteNote}</p>
    </div>
  )

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmExit(true)}
            className="inline-flex items-center gap-1 rounded-md text-[13px] text-muted transition hover:text-ink"
          >
            <ArrowLeft size={14} /> {copy.attempt.exit}
          </button>
          <span className="h-3 w-px bg-line" />
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-medium">{paper.title}</p>
            <p className="text-[11.5px] text-muted">
              {copy.attempt.meta(paper.sections.length, entries.length)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <LangToggle />
          <ThemeToggle className="hidden sm:inline-flex" />
          <div
            className={cn(
              'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5',
              warning
                ? 'border-negative/30 bg-negative-soft text-negative'
                : 'border-line bg-surface',
            )}
          >
            <Clock size={14} className={warning ? 'text-negative' : 'text-muted'} />
            <span className="num text-[16.5px] font-semibold leading-none">
              {formatClock(remaining)}
            </span>
            <span className="hidden text-[11px] text-muted sm:inline">{copy.attempt.left}</span>
          </div>
          <Button size="sm" onClick={() => setConfirmSubmit(true)}>
            <Send size={13} /> {copy.attempt.submit}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1 overflow-x-auto border-b border-line pb-2 no-scrollbar">
        {paper.sections.map((section, sectionIndex) => {
          const sectionEntries = entries.filter((e) => e.sectionId === section.id)
          if (sectionEntries.length === 0) return null
          const active = sectionIndex === currentSectionIndex
          const sectionAnswered = sectionEntries.filter(
            (e) => answers[e.questionId] !== undefined,
          ).length
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => sectionStart(section.id)}
              aria-pressed={active}
              className={cn(
                'whitespace-nowrap rounded-md px-2.5 py-1.5 text-[13px] transition',
                active
                  ? 'bg-brand-soft font-medium text-brand-ink'
                  : 'text-muted hover:bg-surface-2 hover:text-ink',
              )}
            >
              {sectionShort(lang, section.name)}
              <span className="ml-1.5 text-[11px] opacity-70">
                {sectionAnswered}/{sectionEntries.length}
              </span>
            </button>
          )
        })}
        <span className="ml-auto hidden items-center gap-1.5 pl-3 text-[11.5px] text-positive sm:inline-flex">
          <Check size={11} /> {copy.attempt.allSaved}
        </span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_272px] lg:items-start">
        <div className="card flex min-h-[calc(100dvh-320px)] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
            <div className="flex items-center gap-2">
              <p className="text-[12.5px] font-medium text-ink-soft">
                {copy.attempt.questionOf(safeIndex + 1, entries.length)}
              </p>
              <span className="h-1 w-1 rounded-full bg-line-strong" />
              <p className="text-[12px] text-muted">
                {sectionName(lang, currentEntry.sectionName)}
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-muted">
              <span
                className={cn(
                  'inline-flex items-center gap-1 transition',
                  saving ? 'text-muted' : 'text-positive',
                )}
              >
                {saving ? (
                  <>
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" />{' '}
                    {copy.attempt.saving}
                  </>
                ) : (
                  <>
                    <Check size={11} /> {copy.attempt.saved}
                  </>
                )}
              </span>
              <span>
                +{positiveMarks} / −{negativeMarks}
              </span>
            </div>
          </div>

          <div key={question.id} className="animate-tab-in flex-1 px-4 py-5 sm:px-5">
            <p className="whitespace-pre-line text-[16.5px] leading-relaxed text-ink">
              {promptText}
            </p>

            <div className="mt-5 space-y-2">
              {optionList.map((option, optionIndex) => {
                const selected = answers[question.id] === optionIndex
                return (
                  <button
                    key={`${question.id}-${optionIndex}`}
                    type="button"
                    onClick={() => choose(optionIndex)}
                    aria-pressed={selected}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-[15px] transition',
                      selected
                        ? 'border-brand bg-brand-soft text-brand-ink'
                        : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-2/60',
                    )}
                  >
                    <span
                      className={cn(
                        'grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12px] font-semibold transition-colors',
                        selected ? 'border-brand bg-brand text-white' : 'border-line text-muted',
                      )}
                    >
                      {'ABCD'[optionIndex] ?? optionIndex + 1}
                    </span>
                    <span className="flex-1">{option}</span>
                    {selected ? <Check size={14} className="animate-check-pop text-brand" /> : null}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-line px-3.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-4">
            <div className="flex items-center justify-between gap-1 sm:justify-start">
              <Button
                variant="ghost"
                size="sm"
                onClick={clearResponse}
                disabled={answers[question.id] === undefined}
              >
                {copy.attempt.clear}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={toggleMark}
                className={marked.includes(question.id) ? 'text-gold' : undefined}
              >
                <Flag size={13} />
                {marked.includes(question.id) ? copy.attempt.markedShort : copy.attempt.markReview}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => go(-1)}
                disabled={safeIndex === 0}
                className="w-full sm:w-auto"
              >
                <ChevronLeft size={14} /> {copy.attempt.previous}
              </Button>
              {safeIndex === entries.length - 1 ? (
                <Button size="sm" onClick={() => setConfirmSubmit(true)} className="w-full sm:w-auto">
                  {copy.attempt.reviewSubmit} <ArrowRight size={14} />
                </Button>
              ) : (
                <Button size="sm" onClick={() => go(1)} className="w-full sm:w-auto">
                  {copy.attempt.saveNext} <ArrowRight size={14} />
                </Button>
              )}
            </div>
          </div>
        </div>

        <aside className="hidden lg:sticky lg:top-20 lg:block">
          <div className="card flex max-h-[calc(100dvh-6.5rem)] flex-col overflow-hidden p-3.5">
            <div className="flex shrink-0 items-center justify-between pb-2.5">
              <p className="text-[13px] font-semibold">{copy.attempt.paletteTitle}</p>
              <span className="text-[11px] text-muted">
                {answeredCount}/{entries.length}
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">{palette}</div>
          </div>
        </aside>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted">
        <span>
          {copy.attempt.summary(answeredCount, markedCount, entries.length - answeredCount)}
        </span>
        <span className="lg:hidden">
          <Button variant="secondary" size="sm" onClick={() => setPaletteOpen(true)}>
            <Grid2x2 size={13} /> {copy.attempt.openPalette}
          </Button>
        </span>
      </div>

      <Dialog
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        title={copy.attempt.paletteTitle}
        description={copy.attempt.paletteDesc}
        width="max-w-md"
      >
        {palette}
      </Dialog>

      <Dialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title={copy.attempt.submitTitle}
        description={copy.attempt.submitDesc}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmSubmit(false)}>
              {copy.attempt.keepAttempting}
            </Button>
            <Button onClick={() => finish(false)}>
              {copy.attempt.submitPaper} <Send size={14} />
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: copy.attempt.answered, value: answeredCount, tone: 'text-positive' },
            { label: copy.attempt.marked, value: markedCount, tone: 'text-gold' },
            {
              label: copy.attempt.notAnswered,
              value: entries.length - answeredCount,
              tone: 'text-muted',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-line bg-surface-2/60 px-2.5 py-2"
            >
              <p className="text-[11.5px] text-muted">{item.label}</p>
              <p className={cn('num mt-0.5 text-[20px] font-semibold', item.tone)}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-[12.5px] leading-relaxed text-warning">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          {entries.length - answeredCount > 0
            ? copy.attempt.unansweredWarn(entries.length - answeredCount)
            : copy.attempt.allAnswered}
        </p>
      </Dialog>

      <Dialog
        open={confirmExit}
        onClose={() => setConfirmExit(false)}
        title={copy.attempt.exitTitle}
        description={copy.attempt.exitDesc}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmExit(false)}>
              {copy.attempt.stay}
            </Button>
            <Link to="/app/mocks" className="btn btn-secondary">
              {copy.attempt.leave}
            </Link>
          </>
        }
      >
        <div className="flex items-start gap-2 rounded-lg border border-line bg-surface-2/60 px-3 py-2.5 text-[13px] leading-relaxed text-muted">
          <Clock size={14} className="mt-0.5 shrink-0" />
          {copy.attempt.remainingBody(formatClock(remaining))}
        </div>
      </Dialog>

      <p className="mt-6 hidden text-[11px] text-muted sm:block">{copy.attempt.sampleNote}</p>

      <div className="sr-only" aria-live="polite">
        {saving ? copy.attempt.ariaSaving : copy.attempt.ariaSaved} ·{' '}
        {copy.attempt.ariaOf(answeredCount, entries.length)}
      </div>
    </div>
  )
}
