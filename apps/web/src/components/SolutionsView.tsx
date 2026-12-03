import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flag,
  HelpCircle,
  Lightbulb,
  X,
  XCircle,
} from 'lucide-react'
import type { Question } from '../data/question-types'
import { Badge, Button, SectionLabel } from './ui'
import { useLang } from '../lib/lang'
import { useShelf } from '../lib/shelf'
import { useToast } from '../lib/toast'
import { cn } from '../lib/utils'

export type SolutionTab = 'all' | 'correct' | 'incorrect' | 'unattempted' | 'marked'

export type SolutionItem = {
  number: number
  question: Question
  sectionName?: string
  userPick: number | undefined
  marked: boolean
}

export function normalizeSolutionTab(
  raw: string | null | undefined,
  hasMarked: boolean,
): SolutionTab {
  if (raw === 'correct' || raw === 'incorrect' || raw === 'unattempted') return raw
  if (raw === 'marked' && hasMarked) return 'marked'
  return 'all'
}

export function estimatePercentile(accuracy: number, attemptedRatio: number): number {
  const composite = accuracy * 0.72 + attemptedRatio * 100 * 0.28
  if (composite <= 0) return 1
  return Math.max(1, Math.min(99.9, Number((18 + composite * 0.81).toFixed(1))))
}

export function QuickSummaryCard({
  scoreDisplay,
  maxScoreLabel,
  percentile,
  accuracy,
  attempted,
  total,
  correct,
  incorrect,
  unattempted,
  markedCount,
  onSelectTab,
}: {
  scoreDisplay: string
  maxScoreLabel?: string
  percentile: number
  accuracy: number
  attempted: number
  total: number
  correct: number
  incorrect: number
  unattempted: number
  markedCount: number
  onSelectTab: (tab: SolutionTab) => void
}) {
  const { lang } = useLang()

  return (
    <section className="card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>{lang === 'hi' ? 'त्वरित सारांश' : 'Quick summary'}</SectionLabel>
        <span className="text-[12px] text-muted">
          {lang === 'hi'
            ? 'विस्तृत समाधान देखने के लिए किसी भी पिल पर टैप करें'
            : 'Tap any pill below to open filtered solutions'}
        </span>
      </div>

      {/* 4 primary KPI tiles: Score, Percentile, Accuracy, Attempted */}
      <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
          <p className="text-[11.5px] font-medium text-muted">
            {lang === 'hi' ? 'स्कोर' : 'Score'}
          </p>
          <p className="num mt-1 text-[22px] font-bold leading-none text-ink sm:text-[26px]">
            {scoreDisplay}
          </p>
          {maxScoreLabel ? (
            <p className="num mt-1 text-[11.5px] text-muted">{maxScoreLabel}</p>
          ) : null}
        </div>

        <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
          <p className="text-[11.5px] font-medium text-muted">
            {lang === 'hi' ? 'पर्सेंटाइल' : 'Percentile'}
          </p>
          <p className="num mt-1 text-[22px] font-bold leading-none text-brand sm:text-[26px]">
            {percentile}%
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {lang === 'hi' ? 'अनुमानित रैंक' : 'Estimated rank'}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
          <p className="text-[11.5px] font-medium text-muted">
            {lang === 'hi' ? 'सटीकता' : 'Accuracy'}
          </p>
          <p className="num mt-1 text-[22px] font-bold leading-none text-positive sm:text-[26px]">
            {accuracy}%
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {lang === 'hi' ? 'हल किए गए पर' : 'On attempted'}
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">
          <p className="text-[11.5px] font-medium text-muted">
            {lang === 'hi' ? 'प्रयास किए' : 'Attempted'}
          </p>
          <p className="num mt-1 text-[22px] font-bold leading-none text-ink sm:text-[26px]">
            {attempted}
            <span className="text-[14px] font-normal text-muted">/{total}</span>
          </p>
          <p className="num mt-1 text-[11.5px] text-muted">
            {total > 0 ? Math.round((attempted / total) * 100) : 0}%{' '}
            {lang === 'hi' ? 'पेपर' : 'of paper'}
          </p>
        </div>
      </div>

      {/* Clickable count pills + separate Solutions pill */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => onSelectTab('correct')}
          className="inline-flex items-center gap-2 rounded-full border border-positive/30 bg-positive-soft px-3.5 py-2 text-[13px] font-semibold text-positive transition hover:brightness-95 active:scale-[0.98]"
        >
          <CheckCircle2 size={15} />
          <span>{lang === 'hi' ? 'सही' : 'Correct'}</span>
          <span className="num rounded-full bg-surface/80 px-2 py-0.5 text-[12px] font-bold text-positive">
            {correct}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('incorrect')}
          className="inline-flex items-center gap-2 rounded-full border border-negative/30 bg-negative-soft px-3.5 py-2 text-[13px] font-semibold text-negative transition hover:brightness-95 active:scale-[0.98]"
        >
          <XCircle size={15} />
          <span>{lang === 'hi' ? 'गलत' : 'Incorrect'}</span>
          <span className="num rounded-full bg-surface/80 px-2 py-0.5 text-[12px] font-bold text-negative">
            {incorrect}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('unattempted')}
          className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface-2 px-3.5 py-2 text-[13px] font-semibold text-ink-soft transition hover:border-ink/30 hover:text-ink active:scale-[0.98]"
        >
          <HelpCircle size={15} className="text-muted" />
          <span>{lang === 'hi' ? 'छोड़े गए' : 'Unattempted'}</span>
          <span className="num rounded-full bg-surface px-2 py-0.5 text-[12px] font-bold text-ink">
            {unattempted}
          </span>
        </button>

        {markedCount > 0 ? (
          <button
            type="button"
            onClick={() => onSelectTab('marked')}
            className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-50 px-3.5 py-2 text-[13px] font-semibold text-amber-800 transition hover:brightness-95 active:scale-[0.98] dark:bg-amber-950/40 dark:text-amber-300"
          >
            <Flag size={14} />
            <span>{lang === 'hi' ? 'समीक्षा के लिए चिह्नित' : 'Marked for review'}</span>
            <span className="num rounded-full bg-surface/80 px-2 py-0.5 text-[12px] font-bold">
              {markedCount}
            </span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => onSelectTab('all')}
          className="inline-flex items-center gap-2 rounded-full border border-brand bg-brand px-4 py-2 text-[13px] font-semibold text-white shadow-xs transition hover:brightness-105 active:scale-[0.98] sm:ml-auto"
        >
          <BookOpen size={15} />
          <span>{lang === 'hi' ? 'समाधान देखें' : 'Solutions'}</span>
          <span className="num rounded-full bg-white/20 px-2 py-0.5 text-[12px] font-bold text-white">
            {total}
          </span>
        </button>
      </div>
    </section>
  )
}

export function SolutionsView({
  title,
  subtitle,
  items,
  activeTab,
  onTabChange,
  onBack,
  backLabel,
  marking,
}: {
  title: string
  subtitle?: string
  items: SolutionItem[]
  activeTab: SolutionTab
  onTabChange: (tab: SolutionTab) => void
  onBack?: () => void
  backLabel?: string
  marking?: { right: number; wrong: number }
}) {
  const { lang } = useLang()
  const shelf = useShelf()
  const { notify } = useToast()
  const [openSolutions, setOpenSolutions] = useState<Record<string, boolean>>({})

  const counts = useMemo(() => {
    let correct = 0
    let incorrect = 0
    let unattempted = 0
    let marked = 0
    for (const item of items) {
      if (item.marked) marked += 1
      if (item.userPick === undefined) unattempted += 1
      else if (item.userPick === item.question.correct) correct += 1
      else incorrect += 1
    }
    return { all: items.length, correct, incorrect, unattempted, marked }
  }, [items])

  const hasMarked = counts.marked > 0
  const safeTab = normalizeSolutionTab(activeTab, hasMarked)

  useEffect(() => {
    if (safeTab !== activeTab) onTabChange(safeTab)
  }, [safeTab, activeTab, onTabChange])

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (safeTab === 'correct') return item.userPick === item.question.correct
      if (safeTab === 'incorrect')
        return item.userPick !== undefined && item.userPick !== item.question.correct
      if (safeTab === 'unattempted') return item.userPick === undefined
      if (safeTab === 'marked') return item.marked
      return true
    })
  }, [items, safeTab])

  const allExpanded =
    filteredItems.length > 0 && filteredItems.every((i) => openSolutions[i.question.id])

  function toggleAllSolutions() {
    if (allExpanded) {
      setOpenSolutions({})
    } else {
      const next: Record<string, boolean> = {}
      for (const item of filteredItems) next[item.question.id] = true
      setOpenSolutions(next)
    }
  }

  const tabs: Array<{
    key: SolutionTab
    label: string
    count: number
    accentClass: string
  }> = [
    {
      key: 'all',
      label: lang === 'hi' ? 'सभी' : 'All',
      count: counts.all,
      accentClass: 'border-brand bg-brand text-white',
    },
    {
      key: 'correct',
      label: lang === 'hi' ? 'सही' : 'Correct',
      count: counts.correct,
      accentClass: 'border-positive bg-positive text-white',
    },
    {
      key: 'incorrect',
      label: lang === 'hi' ? 'गलत' : 'Incorrect',
      count: counts.incorrect,
      accentClass: 'border-negative bg-negative text-white',
    },
    {
      key: 'unattempted',
      label: lang === 'hi' ? 'छोड़े गए' : 'Unattempted',
      count: counts.unattempted,
      accentClass: 'border-ink bg-ink text-surface',
    },
    ...(hasMarked
      ? [
          {
            key: 'marked' as const,
            label: lang === 'hi' ? 'समीक्षा के लिए' : 'Marked for review',
            count: counts.marked,
            accentClass: 'border-amber-600 bg-amber-600 text-white',
          },
        ]
      : []),
  ]

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="mb-2 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-muted transition hover:text-ink"
            >
              <ArrowLeft size={14} />
              <span>{backLabel || (lang === 'hi' ? 'सारांश पर वापस जाएँ' : 'Back to summary')}</span>
            </button>
          ) : null}
          <SectionLabel>{lang === 'hi' ? 'परीक्षा समाधान' : 'Test solutions'}</SectionLabel>
          <h1 className="mt-1 text-[22px] font-semibold leading-tight text-ink sm:text-[28px]">
            {title}
          </h1>
          {subtitle ? <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{subtitle}</p> : null}
        </div>

        {filteredItems.length > 0 ? (
          <div className="shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={toggleAllSolutions}
              className="w-full min-w-[172px] justify-center sm:w-auto"
            >
              <Lightbulb size={14} />
              <span>
                {allExpanded
                  ? lang === 'hi'
                    ? 'सभी समाधान छिपाएँ'
                    : 'Hide all solutions'
                  : lang === 'hi'
                    ? 'सभी समाधान दिखाएँ'
                    : 'Show all solutions'}
              </span>
            </Button>
          </div>
        ) : null}
      </header>

      {/* Sticky horizontal pill tabs */}
      <div className="sticky top-14 z-20 -mx-3.5 border-y border-line bg-canvas px-3.5 py-2.5 sm:-mx-5 sm:px-5 md:static md:mx-0 md:rounded-xl md:border md:bg-surface md:p-2">
        <div
          role="tablist"
          aria-label={lang === 'hi' ? 'समाधान फ़िल्टर' : 'Solution filters'}
          className="flex items-center gap-2 overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab) => {
            const active = safeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition',
                  active
                    ? tab.accentClass
                    : 'border-line bg-surface-2/60 text-ink-soft hover:border-line-strong hover:text-ink',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'num rounded-full px-1.5 py-0.5 text-[11.5px] font-bold',
                    active ? 'bg-white/20 text-current' : 'bg-surface text-muted',
                  )}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Exam-preview question list */}
      {filteredItems.length === 0 ? (
        <div key={`empty-${safeTab}`} className="animate-tab-in card p-8 text-center">
          <p className="text-[15.5px] font-semibold text-ink">
            {lang === 'hi' ? 'इस श्रेणी में कोई प्रश्न नहीं है' : 'No questions in this tab'}
          </p>
          <p className="mt-1 text-[13.5px] text-muted">
            {lang === 'hi'
              ? 'अन्य प्रश्न देखने के लिए ऊपर किसी अन्य टैब को चुनें।'
              : 'Pick another tab above to review your other questions.'}
          </p>
        </div>
      ) : (
        <div key={safeTab} className="animate-tab-in space-y-4">
          {filteredItems.map((item) => {
            const { question, userPick, marked, number, sectionName } = item
            const isCorrect = userPick === question.correct
            const isUnattempted = userPick === undefined
            const isExpanded = Boolean(openSolutions[question.id])
            const options = question.options[lang] ?? question.options.en
            const isSaved = shelf.has(question.id)
            const marksAwarded = marking
              ? isUnattempted
                ? '0'
                : isCorrect
                  ? `+${marking.right}`
                  : `−${marking.wrong}`
              : null

            return (
              <article
                key={question.id}
                className="card overflow-hidden border border-line bg-surface"
              >
                {/* Exam preview top bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/50 px-4 py-2.5 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-line bg-surface px-2 text-[12.5px] font-bold text-ink">
                      Q{number}
                    </span>
                    {sectionName ? (
                      <span className="text-[12.5px] font-medium text-muted">{sectionName}</span>
                    ) : null}
                    {isUnattempted ? (
                      <Badge>{lang === 'hi' ? 'छोड़ा गया' : 'Unattempted'}</Badge>
                    ) : isCorrect ? (
                      <Badge tone="positive">{lang === 'hi' ? 'सही' : 'Correct'}</Badge>
                    ) : (
                      <Badge tone="negative">{lang === 'hi' ? 'गलत' : 'Incorrect'}</Badge>
                    )}
                    {marked ? (
                      <Badge tone="warning">
                        <Flag size={11} className="mr-1 inline" />
                        {lang === 'hi' ? 'समीक्षा' : 'Marked'}
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {marksAwarded !== null ? (
                      <span
                        className={cn(
                          'num rounded-md px-2 py-0.5 text-[12px] font-semibold',
                          isUnattempted
                            ? 'bg-surface text-muted'
                            : isCorrect
                              ? 'bg-positive-soft text-positive'
                              : 'bg-negative-soft text-negative',
                        )}
                      >
                        {marksAwarded} {lang === 'hi' ? 'अंक' : 'marks'}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        shelf.toggle(question.id)
                        notify(
                          isSaved
                            ? lang === 'hi'
                              ? 'शेल्फ़ से हटाया गया'
                              : 'Removed from shelf'
                            : lang === 'hi'
                              ? 'शेल्फ़ में सहेजा गया'
                              : 'Saved to shelf',
                        )
                      }}
                      className={cn(
                        'grid h-8 w-8 place-items-center rounded-lg border transition',
                        isSaved
                          ? 'border-brand/30 bg-brand-soft text-brand-ink'
                          : 'border-line bg-surface text-muted hover:text-ink',
                      )}
                      aria-label={lang === 'hi' ? 'शेल्फ़ में सहेजें' : 'Save question'}
                      title={lang === 'hi' ? 'शेल्फ़ में सहेजें' : 'Save question'}
                    >
                      <Bookmark size={14} className={isSaved ? 'fill-current' : undefined} />
                    </button>
                  </div>
                </div>

                {/* Exam preview stem + all options */}
                <div className="p-4 sm:p-5">
                  <p className="text-[15px] font-medium leading-[1.6] text-ink sm:text-[16px]">
                    {question.prompt[lang] || question.prompt.en}
                  </p>

                  <ul className="mt-4 space-y-2">
                    {options.map((option, idx) => {
                      const letter = String.fromCharCode(65 + idx)
                      const isRightOption = idx === question.correct
                      const isUserChoice = userPick === idx
                      const isWrongChoice = isUserChoice && !isRightOption

                      return (
                        <li
                          key={idx}
                          className={cn(
                            'flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-[14px] leading-relaxed transition',
                            isRightOption
                              ? 'border-positive/45 bg-positive-soft/75 text-ink'
                              : isWrongChoice
                                ? 'border-negative/45 bg-negative-soft/75 text-ink'
                                : 'border-line bg-surface text-ink-soft',
                          )}
                        >
                          <span
                            className={cn(
                              'mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border text-[12px] font-bold',
                              isRightOption
                                ? 'border-positive bg-positive text-white'
                                : isWrongChoice
                                  ? 'border-negative bg-negative text-white'
                                  : 'border-line-strong bg-surface-2 text-muted',
                            )}
                          >
                            {isRightOption ? (
                              <Check size={13} strokeWidth={2.6} />
                            ) : isWrongChoice ? (
                              <X size={13} strokeWidth={2.6} />
                            ) : (
                              letter
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <span>{option}</span>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {isUserChoice ? (
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                    isRightOption
                                      ? 'bg-positive/15 text-positive'
                                      : 'bg-negative/15 text-negative',
                                  )}
                                >
                                  {lang === 'hi' ? 'आपका उत्तर' : 'Your choice'}
                                </span>
                              ) : null}
                              {isRightOption ? (
                                <span className="inline-flex items-center rounded-full bg-positive/15 px-2 py-0.5 text-[11px] font-semibold text-positive">
                                  {lang === 'hi' ? 'सही उत्तर' : 'Correct answer'}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>

                  {/* Per-question View Solution toggle */}
                  <div className="mt-4 flex flex-col gap-2.5 border-t border-line pt-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0 text-[12.5px] leading-relaxed text-muted">
                      {isUnattempted
                        ? lang === 'hi'
                          ? 'आपने यह प्रश्न नहीं चुना था'
                          : 'You left this question unattempted'
                        : isCorrect
                          ? lang === 'hi'
                            ? `आपने सही विकल्प (${String.fromCharCode(65 + question.correct)}) चुना`
                            : `You chose the right option (${String.fromCharCode(65 + question.correct)})`
                          : lang === 'hi'
                            ? `आपका उत्तर ${String.fromCharCode(65 + userPick)} · सही उत्तर ${String.fromCharCode(65 + question.correct)}`
                            : `Your pick: ${String.fromCharCode(65 + userPick)} · Correct: ${String.fromCharCode(65 + question.correct)}`}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenSolutions((prev) => ({
                          ...prev,
                          [question.id]: !prev[question.id],
                        }))
                      }
                      aria-expanded={isExpanded}
                      className={cn(
                        'inline-flex w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition sm:w-auto sm:min-w-[144px]',
                        isExpanded
                          ? 'border-brand/35 bg-brand-soft text-brand-ink'
                          : 'border-line bg-surface-2/70 text-ink hover:border-brand/40 hover:text-brand-ink',
                      )}
                    >
                      <Lightbulb size={14} />
                      <span>
                        {isExpanded
                          ? lang === 'hi'
                            ? 'समाधान छिपाएँ'
                            : 'Hide solution'
                          : lang === 'hi'
                            ? 'समाधान देखें'
                            : 'View solution'}
                      </span>
                      {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>

                  {isExpanded ? (
                    <div className="animate-fade-in mt-3 rounded-xl border border-brand/25 bg-brand-soft/45 p-3.5 sm:p-4">
                      <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-brand-ink">
                        {lang === 'hi' ? 'विस्तृत व्याख्या' : 'Step-by-step solution'}
                      </p>
                      <p className="mt-1.5 whitespace-pre-line break-words text-[14px] leading-relaxed text-ink">
                        {question.explanation[lang] ||
                          question.explanation.en ||
                          (lang === 'hi'
                            ? 'इस प्रश्न के लिए विस्तृत व्याख्या अभी उपलब्ध नहीं है।'
                            : 'Detailed explanation is not available for this question yet.')}
                      </p>
                    </div>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
