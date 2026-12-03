import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  BookOpenText,
  CalendarClock,
  ChartNoAxesColumn,
  CheckCircle2,
  ClipboardList,
  PenLine,
  Play,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'
import { Badge, ButtonLink, ProgressBar } from '../../components/ui'
import { TrendChart, WeeklyActivityChart } from '../../components/charts'
import { useCatalog } from '../../lib/catalog'
import { useAuth } from '../../lib/auth'
import { useLearnerActivity } from '../../lib/attempt'
import { useExtraRevision, useRevisionDone } from '../../lib/shelf'
import { getTintTile } from '../../components/subject-tint'
import { cn } from '../../lib/utils'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { useToast } from '../../lib/toast'
import {
  localDate,
  mockKindLabel,
  subjectLabel,
  subjectShortByLabel,
  useCopy,
} from '../../lib/ui-copy'

export function Dashboard() {
  const { lang } = useLang()
  const copy = useCopy()
  const { notify } = useToast()
  usePageTitle(copy.nav.desk)

  const { user, preferredExam, setPreferredExam } = useAuth()
  const {
    exams,
    subjectsForExam,
    mocksForExam,
    allChapters,
    chapterNotes,
    subjectById,
    questionById,
    questionsForChapter,
    getExam,
  } = useCatalog()
  const activity = useLearnerActivity()
  const extraRevision = useExtraRevision()
  const revisionDone = useRevisionDone()

  const examInfo = getExam(preferredExam)
  const preferredSubjects = subjectsForExam(preferredExam)
  const preferredMocks = mocksForExam(preferredExam)

  const progressSummary = useMemo(() => {
    const examChapters = preferredSubjects.flatMap((s) => s.chapters)
    const totalChapters = examChapters.length
    const practicedChapters = examChapters.filter(
      (ch) => (activity.chapterStatsById[ch.id]?.attempts ?? 0) > 0,
    ).length
    const playableMocks = preferredMocks.filter((m) => m.status !== 'scheduled').length
    const completedMocks = activity.mockResults.filter((r) =>
      preferredMocks.some((m) => m.id === r.paper.id),
    ).length
    const totalUnits = totalChapters + playableMocks
    const doneUnits = practicedChapters + completedMocks
    const percent = totalUnits > 0 ? Math.min(100, Math.round((doneUnits / totalUnits) * 100)) : 0
    return { percent, practicedChapters, totalChapters, completedMocks, playableMocks }
  }, [preferredSubjects, preferredMocks, activity.chapterStatsById, activity.mockResults])

  const strengthsSummary = useMemo(() => {
    let strong = 0
    let weak = 0
    for (const sub of preferredSubjects) {
      for (const ch of sub.chapters) {
        const stats = activity.chapterStatsById[ch.id]
        if (!stats || stats.attempts === 0 || stats.accuracy === undefined) continue
        if (stats.accuracy >= 70) strong += 1
        else weak += 1
      }
    }
    return { strong, weak }
  }, [preferredSubjects, activity.chapterStatsById])

  const totalNotesCount = useMemo(() => {
    const subIds = new Set(preferredSubjects.map((s) => s.id))
    const structured = chapterNotes.filter(
      (n) => subIds.has(n.subjectId) || !n.exams?.length || n.exams.includes(preferredExam),
    ).length
    const chaptersCount = preferredSubjects.reduce((sum, s) => sum + s.chapters.length, 0)
    return Math.max(structured, chaptersCount)
  }, [preferredSubjects, chapterNotes, preferredExam])

  const firstName = user?.firstName || (lang === 'hi' ? 'विद्यार्थी' : 'Learner')
  const hour = new Date().getHours()
  const greeting =
    hour < 12 ? copy.dashboard.morning : hour < 17 ? copy.dashboard.afternoon : copy.dashboard.evening

  const formattedDate = useMemo(() => {
    try {
      return new Date().toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    } catch {
      return ''
    }
  }, [lang])

  const liveRevisionItems = useMemo(() => {
    return extraRevision.extraIds
      .filter((id) => !revisionDone.isDone(id))
      .map((qid) => {
        const question = questionById(qid)
        if (!question) return null
        const ch = allChapters.find((c) => c.id === question.chapterId)
        const subj = subjectById[question.subjectId]
        return {
          questionId: qid,
          chapter: ch ? ch.title[lang] : question.chapterId,
          subject: subj ? subjectShortByLabel(lang, subj.short) : String(question.subjectId),
        }
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
  }, [extraRevision.extraIds, revisionDone, questionById, allChapters, subjectById, lang])

  const availableMini =
    preferredMocks.find((item) => item.status === 'available' && item.kind === 'Mini') ??
    preferredMocks.find((item) => item.status === 'available')
  const scheduledFull = preferredMocks.find((item) => item.status === 'scheduled')

  const starterChapter = useMemo(() => {
    for (const sub of preferredSubjects) {
      for (const ch of sub.chapters) {
        if (questionsForChapter(ch.id).length > 0) {
          return { subject: sub, chapter: ch }
        }
      }
    }
    const fallbackSub = preferredSubjects[0]
    const fallbackCh = fallbackSub?.chapters[0]
    return fallbackSub && fallbackCh ? { subject: fallbackSub, chapter: fallbackCh } : null
  }, [preferredSubjects, questionsForChapter])

  const bestMockScore = useMemo(() => {
    if (activity.mockResults.length === 0) return null
    let best: { score: number; maxScore: number } | null = null
    for (const { paper, snapshot } of activity.mockResults) {
      let correct = 0
      let wrong = 0
      for (const sec of paper.sections) {
        for (const qid of sec.questionIds) {
          const pick = snapshot.answers[qid]
          const q = questionById(qid)
          if (pick !== undefined) {
            if (q && pick === q.correct) correct += 1
            else wrong += 1
          }
        }
      }
      const score = correct * 2 - wrong * 0.5
      const maxScore = paper.sections.reduce((s, sec) => s + sec.questionIds.length * 2, 0)
      if (!best || score > best.score) best = { score, maxScore }
    }
    return best
  }, [activity.mockResults, questionById])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {formattedDate ? <p className="text-[13px] text-muted">{formattedDate}</p> : null}
          <h1 className="mt-1 text-[28px] font-semibold leading-tight sm:text-[32px]">
            {greeting}, {firstName}.
          </h1>
          {(examInfo.targetDisplay || examInfo.targetDate || examInfo.daysToExam > 0) ? (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-muted">
              {examInfo.targetDisplay ? <span>{examInfo.targetDisplay}</span> : null}
              {examInfo.targetDate ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{localDate(lang, examInfo.targetDate)}</span>
                </>
              ) : null}
              {examInfo.daysToExam > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-ink-soft">
                    {copy.dashboard.daysToGo(examInfo.daysToExam)}
                  </span>
                </>
              ) : null}
            </p>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {exams.length > 0 ? (
            <label className="inline-flex h-9 max-w-full min-w-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-[13.5px] font-medium text-ink shadow-[var(--shadow-xs)] transition hover:border-line-strong">
              <Target size={14} className="shrink-0 text-brand" aria-hidden="true" />
              <span className="sr-only">
                {lang === 'hi' ? 'लक्ष्य परीक्षा बदलें' : 'Switch target exam'}
              </span>
              <select
                aria-label={lang === 'hi' ? 'लक्ष्य परीक्षा बदलें' : 'Switch target exam'}
                value={preferredExam}
                onChange={async (event) => {
                  const nextExamId = event.target.value
                  await setPreferredExam(nextExamId)
                  const nextExam = exams.find((item) => item.id === nextExamId)
                  const label = nextExam?.shortLabel || nextExamId
                  notify(
                    lang === 'hi'
                      ? `लक्ष्य परीक्षा ${label} पर बदली गई`
                      : `Target exam switched to ${label}`,
                    'success',
                  )
                }}
                className="max-w-[180px] cursor-pointer truncate bg-transparent pr-1 text-[13.5px] font-medium text-ink outline-none sm:max-w-none"
              >
                {exams.map((exam) => (
                  <option key={exam.id} value={exam.id}>
                    {exam.shortLabel}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <ButtonLink to="/app/practice" size="sm" className="shrink-0">
            <PenLine size={14} /> {copy.dashboard.startSprint}
          </ButtonLink>
        </div>
      </div>

      {/* Top 4 clickable feature tiles: Mock tests, My progress, My strengths & weaknesses, Notes */}
      <div className="stagger-children grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
        {/* 1. Mock tests */}
        <Link
          to="/app/mocks"
          className="card group flex min-w-0 flex-col justify-between overflow-hidden p-3.5 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[var(--shadow-md)] sm:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-brand/25 bg-brand-soft text-brand-ink sm:h-10 sm:w-10">
              <ClipboardList size={18} />
            </span>
            <ArrowRight
              size={15}
              className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink"
            />
          </div>
          <div className="mt-3 min-w-0 sm:mt-3.5">
            <h2 className="break-words text-[14.5px] font-semibold leading-snug text-ink sm:text-[16px]">
              {lang === 'hi' ? 'मॉक टेस्ट' : 'Mock tests'}
            </h2>
            <p className="mt-1 break-words text-[12px] leading-snug text-muted sm:text-[12.5px]">
              {preferredMocks.length > 0
                ? lang === 'hi'
                  ? `${preferredMocks.length} पेपर · ${activity.mockResults.length} पूरे किए`
                  : `${preferredMocks.length} papers · ${activity.mockResults.length} done`
                : lang === 'hi'
                  ? 'पूर्ण-लंबाई और मिनी मॉक पेपर'
                  : 'Full-length & mini timed papers'}
            </p>
            {bestMockScore ? (
              <div className="mt-2">
                <Badge tone="positive">
                  {copy.dashboard.best} {bestMockScore.score}/{bestMockScore.maxScore}
                </Badge>
              </div>
            ) : null}
          </div>
        </Link>

        {/* 2. My progress (with live progress bar) */}
        <Link
          to="/app/progress"
          className="card group flex min-w-0 flex-col justify-between overflow-hidden p-3.5 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[var(--shadow-md)] sm:p-5"
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-positive/25 bg-positive-soft text-positive sm:h-10 sm:w-10">
              <ChartNoAxesColumn size={18} />
            </span>
            <span className="num shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-bold text-ink sm:px-2.5 sm:text-[12.5px]">
              {progressSummary.percent}%
            </span>
          </div>
          <div className="mt-3 min-w-0 sm:mt-3.5">
            <h2 className="break-words text-[14.5px] font-semibold leading-snug text-ink sm:text-[16px]">
              {lang === 'hi' ? 'मेरी प्रगति' : 'My progress'}
            </h2>
            <div className="mt-2">
              <ProgressBar value={progressSummary.percent} tone="positive" />
            </div>
            <p className="mt-2 break-words text-[12px] leading-snug text-muted sm:text-[12.5px]">
              {activity.totalCheckedAnswers > 0
                ? lang === 'hi'
                  ? `${activity.overallAccuracy}% सटीकता · ${progressSummary.practicedChapters}/${progressSummary.totalChapters} अध्याय`
                  : `${activity.overallAccuracy}% accuracy · ${progressSummary.practicedChapters}/${progressSummary.totalChapters} ch`
                : lang === 'hi'
                  ? 'सटीकता, गति और दैनिक प्रगति देखें'
                  : 'Track accuracy, speed & syllabus'}
            </p>
          </div>
        </Link>

        {/* 3. My strengths & weaknesses */}
        <Link
          to="/app/strengths"
          className="card group flex min-w-0 flex-col justify-between overflow-hidden p-3.5 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[var(--shadow-md)] sm:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-amber-500/25 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 sm:h-10 sm:w-10">
              <TrendingUp size={18} />
            </span>
            <ArrowRight
              size={15}
              className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink"
            />
          </div>
          <div className="mt-3 min-w-0 sm:mt-3.5">
            <h2 className="break-words text-[14.5px] font-semibold leading-snug text-ink sm:text-[16px]">
              {lang === 'hi' ? 'मज़बूती और कमज़ोरी' : 'Strengths & weaknesses'}
            </h2>
            {strengthsSummary.strong > 0 || strengthsSummary.weak > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1">
                <Badge tone="positive">
                  {strengthsSummary.strong} {lang === 'hi' ? 'मज़बूत' : 'strong'}
                </Badge>
                <Badge tone="negative">
                  {strengthsSummary.weak} {lang === 'hi' ? 'कमज़ोर' : 'weak'}
                </Badge>
              </div>
            ) : (
              <p className="mt-1 break-words text-[12px] leading-snug text-muted sm:text-[12.5px]">
                {lang === 'hi'
                  ? 'मज़बूत और कमज़ोर अध्याय जानें'
                  : 'Chapter strengths & gaps'}
              </p>
            )}
          </div>
        </Link>

        {/* 4. Notes */}
        <Link
          to="/app/notes"
          className="card group flex min-w-0 flex-col justify-between overflow-hidden p-3.5 transition hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[var(--shadow-md)] sm:p-5"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-indigo-500/25 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 sm:h-10 sm:w-10">
              <BookOpenText size={18} />
            </span>
            <ArrowRight
              size={15}
              className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand-ink"
            />
          </div>
          <div className="mt-3 min-w-0 sm:mt-3.5">
            <h2 className="break-words text-[14.5px] font-semibold leading-snug text-ink sm:text-[16px]">
              {lang === 'hi' ? 'नोट्स' : 'Notes'}
            </h2>
            <p className="mt-1 break-words text-[12px] leading-snug text-muted sm:text-[12.5px]">
              {totalNotesCount > 0
                ? lang === 'hi'
                  ? `${totalNotesCount} नोट्स और सूत्र`
                  : `${totalNotesCount} notes & formulas`
                : lang === 'hi'
                  ? 'संक्षिप्त नोट्स और सूत्र'
                  : 'Quick notes & formulas'}
            </p>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="min-w-0 space-y-5">
          {/* In-progress mock or starter sprint card */}
          {activity.inProgressMock ? (
            <div className="card relative overflow-hidden p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{copy.dashboard.mocks}</Badge>
                    <span className="text-[12.5px] text-muted">{copy.dashboard.continueLabel}</span>
                  </div>
                  <h2 className="mt-2 break-words text-[18px] font-semibold leading-snug sm:text-[20px]">
                    {activity.inProgressMock.paper.title}
                  </h2>
                  <p className="mt-1 text-[13.5px] text-muted">
                    {Object.keys(activity.inProgressMock.attempt?.answers ?? {}).length}{' '}
                    {lang === 'hi' ? 'उत्तर सहेजे गए' : 'answers saved'}
                  </p>
                </div>
                <ButtonLink to={`/app/mocks/${activity.inProgressMock.paper.id}/attempt`} size="md" className="shrink-0">
                  <Play size={14} /> {lang === 'hi' ? 'पेपर जारी रखें' : 'Resume paper'}
                </ButtonLink>
              </div>
            </div>
          ) : starterChapter ? (
            <div className="card relative overflow-hidden p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{copy.dashboard.sprintBadge}</Badge>
                    <span className="truncate text-[12.5px] text-muted">
                      {subjectLabel(lang, starterChapter.subject)}
                    </span>
                  </div>
                  <h2 className="mt-2 break-words text-[18px] font-semibold leading-snug sm:text-[20px]">
                    {starterChapter.chapter.title[lang]}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ButtonLink to={`/app/practice/${starterChapter.chapter.slug}`} size="md">
                    <Play size={14} /> {copy.dashboard.startSprint}
                  </ButtonLink>
                  <ButtonLink
                    to={`/subjects/${starterChapter.subject.slug}/${starterChapter.chapter.slug}`}
                    variant="secondary"
                    size="md"
                  >
                    <BookOpen size={14} /> {copy.practice.examPrimer}
                  </ButtonLink>
                </div>
              </div>
            </div>
          ) : (
            <div className="card p-5">
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink">
                  <Sparkles size={18} />
                </span>
                <div>
                  <h2 className="text-[17px] font-semibold">
                    {lang === 'hi'
                      ? 'पाठ्यक्रम अभी प्रकाशित नहीं हुआ है'
                      : 'No curriculum published yet'}
                  </h2>
                  <p className="mt-1 text-[14px] leading-relaxed text-muted">
                    {lang === 'hi'
                      ? 'एडमिन पोर्टल से परीक्षाएँ, विषय, अध्याय और प्रश्न प्रकाशित होते ही वे यहाँ स्वतः दिखाई देंगे।'
                      : 'As soon as exams, subjects, chapters, and questions are published from the Admin Portal, they will appear here automatically.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="card min-w-0 overflow-hidden p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-ink">{copy.dashboard.activity}</p>
                  <p className="text-[12.5px] text-muted">{copy.dashboard.activitySub}</p>
                </div>
                <span className="chip shrink-0 py-0.5! text-[12px]">
                  {copy.dashboard.weekChip(activity.questionsThisWeek)}
                </span>
              </div>
              <div className="mt-4">
                <WeeklyActivityChart
                  data={activity.weeklyActivity.map((item) => ({
                    label: item.day,
                    date: item.dateKey,
                    questions: item.questions,
                  }))}
                />
              </div>
            </div>

            <div className="card min-w-0 overflow-hidden p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-ink">
                    {copy.dashboard.weeklyAccuracy}
                  </p>
                  <p className="text-[12.5px] text-muted">{copy.dashboard.highestLowest}</p>
                </div>
                <Link
                  to="/app/progress"
                  className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-brand-ink hover:underline"
                >
                  {copy.dashboard.fullProgress} <ArrowRight size={12} />
                </Link>
              </div>
              <div className="mt-4">
                <TrendChart
                  data={activity.accuracyTrend.map((item) => ({
                    label: item.week,
                    value: item.accuracy,
                  }))}
                />
              </div>
            </div>
          </div>

          {/* Recent attempts */}
          <div className="card min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold">{copy.dashboard.attempts}</h2>
                <p className="truncate text-[12.5px] text-muted">{copy.dashboard.attemptsSub}</p>
              </div>
              <Link
                to="/app/mocks"
                className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline"
              >
                {copy.dashboard.allMocks} <ArrowRight size={12} />
              </Link>
            </div>
            {activity.recentAttempts.length > 0 ? (
              <>
                {/* Phone-native compact list */}
                <ul className="divide-y divide-line sm:hidden">
                  {activity.recentAttempts.map((attempt) => (
                    <li key={attempt.id} className="min-w-0">
                      <Link
                        to={attempt.to}
                        className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-surface-2/40"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <Badge tone={attempt.kind === 'Mock' ? 'brand' : 'neutral'}>
                              {mockKindLabel(lang, attempt.kind)}
                            </Badge>
                            <span className="truncate text-[13.5px] font-medium text-ink">
                              {attempt.title}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-[12px] text-muted">
                            {attempt.subject} · {attempt.date}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="num text-[13.5px] font-semibold text-ink">
                            {attempt.score}
                          </span>
                          <ArrowRight size={13} className="text-brand-ink" />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>

                {/* Desktop / tablet table */}
                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full text-left text-[13.5px]">
                    <thead className="border-b border-line bg-surface-2/60 text-[11.5px] uppercase tracking-[0.08em] text-muted">
                      <tr>
                        <th className="px-5 py-2.5 font-medium">{copy.dashboard.paper}</th>
                        <th className="px-3 py-2.5 font-medium">{copy.dashboard.section}</th>
                        <th className="px-3 py-2.5 font-medium">{copy.dashboard.dateLabel}</th>
                        <th className="px-3 py-2.5 font-medium text-right">{copy.dashboard.score}</th>
                        <th className="px-5 py-2.5 font-medium text-right"> </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {activity.recentAttempts.map((attempt) => (
                        <tr key={attempt.id} className="hover:bg-surface-2/40">
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2">
                              <Badge tone={attempt.kind === 'Mock' ? 'brand' : 'neutral'}>
                                {mockKindLabel(lang, attempt.kind)}
                              </Badge>
                              <span className="font-medium text-ink">{attempt.title}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-muted">{attempt.subject}</td>
                          <td className="px-3 py-3 text-muted">{attempt.date}</td>
                          <td className="num px-3 py-3 text-right font-medium text-ink">
                            {attempt.score}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <Link
                              to={attempt.to}
                              className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-ink hover:underline"
                            >
                              <ArrowRight size={13} />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="px-5 py-8 text-center">
                <p className="text-[14px] font-medium text-ink">
                  {lang === 'hi' ? 'अभी कोई प्रयास दर्ज नहीं है' : 'No attempts recorded yet'}
                </p>
                <p className="mt-1 text-[13px] text-muted">
                  {lang === 'hi'
                    ? 'अभ्यास टेस्ट या मॉक पेपर पूरा करने पर आपके स्कोर यहाँ दिखेंगे।'
                    : 'Complete a practice test or submit a mock test to see your scores here.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="min-w-0 space-y-5">
          {/* Subjects */}
          <div className="card min-w-0 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold">{copy.dashboard.subjects}</h2>
                {preferredExam ? <Badge tone="outline">{preferredExam}</Badge> : null}
              </div>
              <Link
                to="/app/practice"
                className="text-[13px] font-medium text-brand-ink hover:underline"
              >
                {copy.dashboard.practise}
              </Link>
            </div>
            {preferredSubjects.length > 0 ? (
              <ul className="mt-3 divide-y divide-line">
                {preferredSubjects.map((subject) => {
                  const liveAcc = activity.subjectAccuracyById[subject.id] ?? 0
                  return (
                    <li key={subject.id} className="py-2.5 first:pt-1 last:pb-0">
                      <Link
                        to={`/subjects/${subject.slug}`}
                        className="group flex items-center gap-3"
                      >
                        <span
                          className={cn(
                            'grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-[12px] font-bold',
                            getTintTile(subject.tint, subject.id),
                          )}
                        >
                          {subject.code}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="truncate text-[14px] font-medium text-ink group-hover:text-brand-ink">
                              {subjectLabel(lang, subject)}
                            </p>
                            <span className="num text-[12.5px] text-muted">
                              {liveAcc > 0
                                ? `${liveAcc}%`
                                : copy.dashboard.chapterCount(subject.chapters.length)}
                            </span>
                          </div>
                          <ProgressBar
                            value={liveAcc}
                            className="mt-1.5 h-1"
                            tone={liveAcc >= 70 ? 'brand' : 'positive'}
                            label={`${subjectLabel(lang, subject)} accuracy`}
                          />
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="mt-3 text-[13.5px] text-muted">
                {lang === 'hi'
                  ? 'अभी कोई विषय प्रकाशित नहीं है।'
                  : 'No subjects have been published yet.'}
              </p>
            )}
          </div>

          {/* Revision queue */}
          <div className="card p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <RotateCcw size={15} className="text-brand" />
                <h2 className="text-[16px] font-semibold">{copy.dashboard.revision}</h2>
              </div>
              <Badge tone={liveRevisionItems.length > 0 ? 'brand' : 'neutral'}>
                {copy.dashboard.dueCount(liveRevisionItems.length)}
              </Badge>
            </div>
            {liveRevisionItems.length > 0 ? (
              <ul className="mt-3 divide-y divide-line">
                {liveRevisionItems.slice(0, 4).map((item) => (
                  <li
                    key={item.questionId}
                    className="flex items-center justify-between gap-3 py-2.5 text-[13.5px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{item.chapter}</p>
                      <p className="text-[12px] text-muted">{item.subject}</p>
                    </div>
                    <Badge tone="outline">{copy.dashboard.due}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13.5px] text-muted">{copy.revision.caughtUpBody}</p>
            )}
            <ButtonLink to="/app/revision" variant="secondary" size="sm" className="mt-3 w-full">
              {copy.dashboard.openQueue} <ArrowRight size={13} />
            </ButtonLink>
          </div>

          {/* Available mock */}
          {availableMini ? (
            <div className="card p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="positive">
                  <CheckCircle2 size={11} /> {copy.dashboard.ready}
                </Badge>
                <span className="text-[12px] text-muted">
                  {mockKindLabel(lang, availableMini.kind)}
                </span>
              </div>
              <h3 className="mt-2.5 text-[16px] font-semibold">{availableMini.title}</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">
                {availableMini.sections.length}{' '}
                {lang === 'hi' ? 'सेक्शन' : 'sections'} ·{' '}
                {availableMini.sections.reduce(
                  (sum, item) => sum + (item.questionIds?.length ?? 0),
                  0,
                )}{' '}
                {lang === 'hi' ? 'प्रश्न' : 'questions'} · {availableMini.durationMinutes}{' '}
                {lang === 'hi' ? 'मिनट' : 'minutes'}
              </p>
              <ButtonLink
                to={`/app/mocks/${availableMini.id}/instructions`}
                size="sm"
                className="mt-3 w-full"
              >
                {copy.dashboard.openPaper} <ArrowRight size={13} />
              </ButtonLink>
            </div>
          ) : null}

          {scheduledFull ? (
            <div className="rounded-xl border border-dashed border-line-strong bg-surface/60 p-4">
              <div className="flex items-center gap-2 text-[12px] font-medium text-muted">
                <CalendarClock size={14} className="text-gold" />
                {copy.dashboard.nextRehearsal}
              </div>
              <p className="mt-1.5 text-[14.5px] font-semibold text-ink">{scheduledFull.title}</p>
              {scheduledFull.opensOn ? (
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {copy.dashboard.opensLine(localDate(lang, scheduledFull.opensOn))}
                </p>
              ) : null}
              <Link
                to="/app/mocks"
                className="mt-2.5 inline-flex items-center gap-1 text-[12.5px] font-medium text-brand-ink hover:underline"
              >
                {copy.dashboard.viewSeries} <ArrowRight size={12} />
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
