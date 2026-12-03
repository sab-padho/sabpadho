import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  Compass,
  PenLine,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { Badge, ButtonLink, ProgressBar, SectionLabel } from '../../components/ui'
import { getTintDot, getTintTile } from '../../components/subject-tint'
import { useAuth } from '../../lib/auth'
import { useLearnerActivity } from '../../lib/attempt'
import { useCatalog } from '../../lib/catalog'
import { usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { subjectShortHindi } from '../../lib/ui-copy'
import { cn } from '../../lib/utils'

type FocusFilter = 'all' | 'weak' | 'strong' | 'untested'

export function StrengthsWeaknesses() {
  const { lang } = useLang()
  const { preferredExam } = useAuth()
  const { subjectsForExam, questionsForChapter, notesForChapter } = useCatalog()
  const activity = useLearnerActivity()
  const [subjectFilter, setSubjectFilter] = useState<string>('all')
  const [focusFilter, setFocusFilter] = useState<FocusFilter>('all')

  usePageTitle(
    lang === 'hi' ? 'मेरी मज़बूती और कमज़ोरी' : 'My strengths & weaknesses',
  )

  const subjects = subjectsForExam(preferredExam)

  const subjectCards = useMemo(() => {
    return subjects.map((subject) => {
      const chapters = subject.chapters
      const testedChapters = chapters.filter(
        (ch) => (activity.chapterStatsById[ch.id]?.attempts ?? 0) > 0,
      )
      const accuracy = activity.subjectAccuracyById[subject.id]
      const hasData = testedChapters.length > 0 || accuracy !== undefined
      const tier: 'strong' | 'developing' | 'weak' | 'untested' = !hasData
        ? 'untested'
        : (accuracy ?? 0) >= 75
          ? 'strong'
          : (accuracy ?? 0) >= 50
            ? 'developing'
            : 'weak'
      return {
        subject,
        totalChapters: chapters.length,
        testedChapters: testedChapters.length,
        accuracy: hasData ? (accuracy ?? 0) : null,
        tier,
      }
    })
  }, [subjects, activity.chapterStatsById, activity.subjectAccuracyById])

  const allChapterRows = useMemo(() => {
    return subjects.flatMap((subject) =>
      subject.chapters.map((chapter) => {
        const stats = activity.chapterStatsById[chapter.id]
        const attempts = stats?.attempts ?? 0
        const accuracy = stats?.accuracy
        const questionCount = questionsForChapter(chapter.id).length
        const hasNotes = notesForChapter(chapter.id).length > 0
        const status: 'strong' | 'weak' | 'untested' =
          attempts === 0 || accuracy === undefined
            ? 'untested'
            : accuracy >= 70
              ? 'strong'
              : 'weak'
        return {
          chapter,
          subject,
          attempts,
          accuracy: accuracy ?? null,
          questionCount,
          hasNotes,
          status,
        }
      }),
    )
  }, [subjects, activity.chapterStatsById, questionsForChapter, notesForChapter])

  const filteredRows = useMemo(() => {
    return allChapterRows.filter((row) => {
      if (subjectFilter !== 'all' && row.subject.id !== subjectFilter) return false
      if (focusFilter !== 'all' && row.status !== focusFilter) return false
      return true
    })
  }, [allChapterRows, subjectFilter, focusFilter])

  const strongRows = useMemo(
    () =>
      allChapterRows
        .filter((r) => r.status === 'strong')
        .sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0)),
    [allChapterRows],
  )

  const weakRows = useMemo(
    () =>
      allChapterRows
        .filter((r) => r.status === 'weak')
        .sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0)),
    [allChapterRows],
  )

  const untestedRows = useMemo(
    () => allChapterRows.filter((r) => r.status === 'untested' && r.questionCount > 0),
    [allChapterRows],
  )

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <SectionLabel>
            {lang === 'hi' ? 'प्रदर्शन अंतर्दृष्टि' : 'Performance insights'}
          </SectionLabel>
          <h1 className="mt-1.5 text-[26px] font-semibold leading-tight text-ink sm:text-[32px]">
            {lang === 'hi' ? 'मेरी मज़बूती और कमज़ोरी' : 'My strengths & weaknesses'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink to="/app/progress" variant="secondary" size="sm">
            {lang === 'hi' ? 'प्रगति चार्ट' : 'Progress charts'}
          </ButtonLink>
          <ButtonLink to="/app/practice" size="sm">
            {lang === 'hi' ? 'अभ्यास शुरू करें' : 'Start practice'} <ArrowRight size={13} />
          </ButtonLink>
        </div>
      </header>

      {/* Top 4 summary counters */}
      <div className="stagger-children grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-muted">
              {lang === 'hi' ? 'मज़बूत अध्याय' : 'Strong chapters'}
            </span>
            <CheckCircle2 size={15} className="text-positive" />
          </div>
          <p className="num mt-2 font-display text-[26px] font-semibold leading-none text-positive">
            {strongRows.length}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {lang === 'hi' ? '70% या अधिक सटीकता' : '70%+ accuracy'}
          </p>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-muted">
              {lang === 'hi' ? 'ध्यान देने योग्य' : 'Needs focus'}
            </span>
            <AlertTriangle size={15} className="text-negative" />
          </div>
          <p className="num mt-2 font-display text-[26px] font-semibold leading-none text-negative">
            {weakRows.length}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {lang === 'hi' ? '70% से कम सटीकता' : 'Below 70% accuracy'}
          </p>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-muted">
              {lang === 'hi' ? 'अभी नहीं जाँचे गए' : 'Not tested yet'}
            </span>
            <Compass size={15} className="text-muted" />
          </div>
          <p className="num mt-2 font-display text-[26px] font-semibold leading-none text-ink">
            {untestedRows.length}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {lang === 'hi' ? 'अभ्यास के लिए तैयार' : 'Ready to explore'}
          </p>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-muted">
              {lang === 'hi' ? 'कुल सटीकता' : 'Overall accuracy'}
            </span>
            <TrendingUp size={15} className="text-brand" />
          </div>
          <p className="num mt-2 font-display text-[26px] font-semibold leading-none text-brand">
            {activity.totalCheckedAnswers > 0 ? `${activity.overallAccuracy}%` : '—'}
          </p>
          <p className="mt-1 text-[11.5px] text-muted">
            {activity.totalCheckedAnswers > 0
              ? `${activity.totalCheckedAnswers} ${lang === 'hi' ? 'प्रश्न हल' : 'questions checked'}`
              : lang === 'hi'
                ? 'पहला टेस्ट दें'
                : 'Take your first test'}
          </p>
        </div>
      </div>

      {/* Subject-wise mastery strip */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <SectionLabel>{lang === 'hi' ? 'विषय-वार स्थिति' : 'Subject breakdown'}</SectionLabel>
            <h2 className="mt-1 text-[17px] font-semibold text-ink">
              {lang === 'hi' ? 'हर विषय में आपकी पकड़' : 'Mastery across subjects'}
            </h2>
          </div>
          <span className="text-[12px] text-muted">{preferredExam}</span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {subjectCards.map(({ subject, totalChapters, testedChapters, accuracy, tier }) => (
            <div
              key={subject.id}
              className="rounded-xl border border-line bg-surface-2/40 p-3.5 transition hover:border-line-strong"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-lg border text-[12px] font-bold',
                      getTintTile(subject.tint, subject.id),
                    )}
                  >
                    {(lang === 'hi' ? subjectShortHindi(subject.id) : subject.short).slice(0, 3)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold text-ink">
                      {subject.name[lang]}
                    </p>
                    <p className="text-[12px] text-muted">
                      {testedChapters}/{totalChapters}{' '}
                      {lang === 'hi' ? 'अध्याय जाँचे गए' : 'chapters tested'}
                    </p>
                  </div>
                </div>

                <Badge
                  tone={
                    tier === 'strong'
                      ? 'positive'
                      : tier === 'developing'
                        ? 'warning'
                        : tier === 'weak'
                          ? 'negative'
                          : 'neutral'
                  }
                >
                  {tier === 'strong'
                    ? lang === 'hi'
                      ? 'मज़बूत'
                      : 'Strong'
                    : tier === 'developing'
                      ? lang === 'hi'
                        ? 'सुधार पर'
                        : 'Developing'
                      : tier === 'weak'
                        ? lang === 'hi'
                          ? 'कमज़ोर'
                          : 'Needs work'
                        : lang === 'hi'
                          ? 'नया'
                          : 'Untested'}
                </Badge>
              </div>

              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="text-muted">{lang === 'hi' ? 'सटीकता' : 'Accuracy'}</span>
                  <span className="num font-semibold text-ink">
                    {accuracy !== null ? `${accuracy}%` : '—'}
                  </span>
                </div>
                <ProgressBar
                  value={accuracy ?? 0}
                  tone={
                    tier === 'strong'
                      ? 'positive'
                      : tier === 'weak'
                        ? 'gold'
                        : 'brand'
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Strengths vs Weaknesses 2-column comparison */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Weaknesses / Focus Next */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-negative-soft/35 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-negative" />
              <h2 className="text-[15.5px] font-semibold text-ink">
                {lang === 'hi' ? 'सुधार की ज़रूरत (कमज़ोरियाँ)' : 'Areas to improve (Weaknesses)'}
              </h2>
            </div>
            <Badge tone="negative">{weakRows.length}</Badge>
          </div>

          {weakRows.length > 0 ? (
            <ul className="divide-y divide-line">
              {weakRows.map((row) => (
                <li
                  key={row.chapter.id}
                  className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'h-2 w-2 shrink-0 rounded-full',
                          getTintDot(row.subject.tint, row.subject.id),
                        )}
                      />
                      <p className="truncate text-[14.5px] font-semibold text-ink">
                        {row.chapter.title[lang]}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {lang === 'hi' ? subjectShortHindi(row.subject.id) : row.subject.short} ·{' '}
                      {row.attempts} {lang === 'hi' ? 'प्रयास' : row.attempts === 1 ? 'attempt' : 'attempts'} ·{' '}
                      <span className="num font-semibold text-negative">{row.accuracy}%</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {row.hasNotes ? (
                      <Link
                        to={`/app/notes?chapter=${row.chapter.id}`}
                        className="btn btn-secondary btn-sm"
                      >
                        <BookOpenText size={13} />
                        {lang === 'hi' ? 'नोट्स' : 'Notes'}
                      </Link>
                    ) : null}
                    {row.questionCount > 0 ? (
                      <Link
                        to={`/app/practice/${row.chapter.slug}`}
                        className="btn btn-primary btn-sm"
                      >
                        <PenLine size={13} />
                        {lang === 'hi' ? 'अभ्यास' : 'Fix now'}
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6 text-center">
              <Sparkles size={20} className="mx-auto text-brand" />
              <p className="mt-2 text-[14px] font-medium text-ink">
                {activity.totalCheckedAnswers > 0
                  ? lang === 'hi'
                    ? 'कोई कमज़ोर अध्याय नहीं मिला — बढ़िया गति!'
                    : 'No weak chapters flagged right now — great consistency!'
                  : lang === 'hi'
                    ? 'अभी डेटा एकत्र नहीं हुआ है'
                    : 'No weakness data yet'}
              </p>
              <p className="mt-1 text-[12.5px] text-muted">
                {lang === 'hi'
                  ? 'जैसे ही आप टेस्ट देंगे, कम सटीकता वाले अध्याय यहाँ स्वतः दिखेंगे।'
                  : 'Complete a mock or topic test and chapters below 70% accuracy will automatically appear here.'}
              </p>
            </div>
          )}
        </section>

        {/* Strengths */}
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-positive-soft/40 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-positive" />
              <h2 className="text-[15.5px] font-semibold text-ink">
                {lang === 'hi' ? 'आपकी मज़बूती (Strengths)' : 'Your strengths'}
              </h2>
            </div>
            <Badge tone="positive">{strongRows.length}</Badge>
          </div>

          {strongRows.length > 0 ? (
            <ul className="divide-y divide-line">
              {strongRows.map((row) => (
                <li
                  key={row.chapter.id}
                  className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'h-2 w-2 shrink-0 rounded-full',
                          getTintDot(row.subject.tint, row.subject.id),
                        )}
                      />
                      <p className="truncate text-[14.5px] font-semibold text-ink">
                        {row.chapter.title[lang]}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {lang === 'hi' ? subjectShortHindi(row.subject.id) : row.subject.short} ·{' '}
                      {row.attempts} {lang === 'hi' ? 'प्रयास' : row.attempts === 1 ? 'attempt' : 'attempts'} ·{' '}
                      <span className="num font-semibold text-positive">{row.accuracy}%</span>
                    </p>
                  </div>

                  {row.questionCount > 0 ? (
                    <Link
                      to={`/app/practice/${row.chapter.slug}`}
                      className="btn btn-secondary btn-sm shrink-0"
                    >
                      {lang === 'hi' ? 'दोहराएँ' : 'Keep sharp'}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6 text-center">
              <TrendingUp size={20} className="mx-auto text-muted" />
              <p className="mt-2 text-[14px] font-medium text-ink">
                {lang === 'hi'
                  ? 'अभी कोई मज़बूत अध्याय दर्ज नहीं हुआ'
                  : 'Build your first strength'}
              </p>
              <p className="mt-1 text-[12.5px] text-muted">
                {lang === 'hi'
                  ? 'किसी अध्याय में 70% से अधिक सटीकता प्राप्त करने पर वह आपकी मज़बूती सूची में जुड़ जाएगा।'
                  : 'Score 70%+ accuracy in any chapter test or mock to unlock it as a strength.'}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Full filterable chapter matrix */}
      <section className="card overflow-hidden">
        <div className="space-y-3 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[16px] font-semibold text-ink">
              {lang === 'hi' ? 'सभी अध्यायों का विस्तृत मैट्रिक्स' : 'All chapters breakdown'}
            </h2>
            <span className="num text-[12px] text-muted">
              {filteredRows.length} {lang === 'hi' ? 'अध्याय' : 'chapters'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Subject pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                type="button"
                onClick={() => setSubjectFilter('all')}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-[12px] font-medium transition',
                  subjectFilter === 'all'
                    ? 'border-brand bg-brand text-white'
                    : 'border-line bg-surface-2/60 text-ink-soft hover:text-ink',
                )}
              >
                {lang === 'hi' ? 'सभी विषय' : 'All subjects'}
              </button>
              {subjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSubjectFilter(sub.id)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-[12px] font-medium transition',
                    subjectFilter === sub.id
                      ? 'border-brand bg-brand text-white'
                      : 'border-line bg-surface-2/60 text-ink-soft hover:text-ink',
                  )}
                >
                  {lang === 'hi' ? subjectShortHindi(sub.id) : sub.short}
                </button>
              ))}
            </div>

            {/* Focus status pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar sm:ml-auto">
              {(
                [
                  ['all', lang === 'hi' ? 'सभी' : 'All'],
                  ['weak', lang === 'hi' ? 'कमज़ोर' : 'Weak'],
                  ['strong', lang === 'hi' ? 'मज़बूत' : 'Strong'],
                  ['untested', lang === 'hi' ? 'नया' : 'Untested'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFocusFilter(key)}
                  className={cn(
                    'shrink-0 rounded-full border px-2.5 py-1 text-[12px] font-medium transition',
                    focusFilter === key
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-surface text-muted hover:text-ink',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <ul className="divide-y divide-line">
          {filteredRows.map((row) => (
            <li
              key={row.chapter.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'h-2 w-2 shrink-0 rounded-full',
                      getTintDot(row.subject.tint, row.subject.id),
                    )}
                  />
                  <p className="truncate text-[14px] font-medium text-ink">
                    {row.chapter.title[lang]}
                  </p>
                  <Badge
                    tone={
                      row.status === 'strong'
                        ? 'positive'
                        : row.status === 'weak'
                          ? 'negative'
                          : 'neutral'
                    }
                  >
                    {row.status === 'strong'
                      ? `${row.accuracy}%`
                      : row.status === 'weak'
                        ? `${row.accuracy}%`
                        : lang === 'hi'
                          ? 'अभी नहीं जाँचा गया'
                          : 'Untested'}
                  </Badge>
                </div>
                <p className="mt-0.5 text-[12px] text-muted">
                  {row.subject.name[lang]} · {row.questionCount}{' '}
                  {lang === 'hi' ? 'प्रश्न उपलब्ध' : 'questions available'}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {row.questionCount > 0 ? (
                  <Link
                    to={`/app/practice/${row.chapter.slug}`}
                    className="btn btn-secondary btn-sm"
                  >
                    {lang === 'hi' ? 'टेस्ट दें' : 'Take test'}
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
