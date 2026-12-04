import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BookOpenText,
  ChevronDown,
  ChevronUp,
  FileText,
  FlaskConical,
  PenLine,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Badge, Button, SectionLabel } from '../../components/ui'
import { NoteShortcut } from '../../components/note-shortcut'
import { getTintDot } from '../../components/subject-tint'
import { useAuth } from '../../lib/auth'
import { useCatalog } from '../../lib/catalog'
import { useLocalStorage, usePageTitle } from '../../lib/hooks'
import { useLang } from '../../lib/lang'
import { subjectShortHindi } from '../../lib/ui-copy'
import { useToast } from '../../lib/toast'
import { cn } from '../../lib/utils'

type PersonalNote = {
  id: string
  title: string
  subject: string
  body: string
  updatedAt: string
}

export function NotesPage() {
  const { lang } = useLang()
  const { notify } = useToast()
  const { user, preferredExam } = useAuth()
  const { subjectsForExam, chapterNotes, chapterById, subjectById, questionsForChapter } =
    useCatalog()
  const [searchParams] = useSearchParams()
  const highlightedChapter = searchParams.get('chapter') || ''

  usePageTitle(lang === 'hi' ? 'अध्ययन नोट्स' : 'Notes')

  const subjects = subjectsForExam(preferredExam)
  const subjectIds = useMemo(() => new Set(subjects.map((s) => s.id)), [subjects])

  const [tab, setTab] = useState<'study' | 'personal'>('study')
  const [subjectFilter, setSubjectFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(highlightedChapter || null)

  // Personal notebook persisted per learner
  const notebookKey = `sabpadho-personal-notes-v1:${user?.id || user?.username || 'guest'}`
  const [personalNotes, setPersonalNotes] = useLocalStorage<PersonalNote[]>(notebookKey, [])
  const [composerOpen, setComposerOpen] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftSubject, setDraftSubject] = useState(subjects[0]?.short || 'General')
  const [draftBody, setDraftBody] = useState('')

  const relevantStudyNotes = useMemo(() => {
    const term = query.trim().toLowerCase()
    const examNotes = chapterNotes.filter(
      (n) =>
        subjectIds.has(n.subjectId) ||
        !n.exams?.length ||
        n.exams.includes(preferredExam),
    )
    return examNotes.filter((note) => {
      if (subjectFilter !== 'all' && note.subjectId !== subjectFilter) return false
      if (!term) return true
      const hay = [
        note.title,
        note.titleHi,
        note.summary,
        note.summaryHi,
        ...(note.sections ?? []).flatMap((section) => [section.headingEn, section.headingHi, section.contentEn, section.contentHi, ...(section.bulletsEn ?? []), ...(section.bulletsHi ?? [])]),
        ...note.keyPoints,
        ...note.formulas.map((f) => `${f.label} ${f.expr}`),
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(term)
    })
  }, [chapterNotes, subjectIds, preferredExam, subjectFilter, query])

  const chapterPrimers = useMemo(() => {
    const term = query.trim().toLowerCase()
    const notedChapterIds = new Set(chapterNotes.map((n) => n.chapterId))
    return subjects
      .filter((s) => subjectFilter === 'all' || s.id === subjectFilter)
      .flatMap((subject) =>
        subject.chapters
          .filter((ch) => !notedChapterIds.has(ch.id))
          .filter((ch) => {
            if (!term) return true
            return `${ch.title.en} ${ch.title.hi} ${subject.name.en} ${subject.name.hi}`
              .toLowerCase()
              .includes(term)
          })
          .map((chapter) => ({ subject, chapter })),
      )
  }, [subjects, subjectFilter, query, chapterNotes])

  const filteredPersonal = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return personalNotes
    return personalNotes.filter((n) =>
      `${n.title} ${n.subject} ${n.body}`.toLowerCase().includes(term),
    )
  }, [personalNotes, query])

  function addPersonalNote(e: React.FormEvent) {
    e.preventDefault()
    if (!draftTitle.trim() || !draftBody.trim()) return
    const next: PersonalNote = {
      id: `note-${Date.now()}`,
      title: draftTitle.trim(),
      subject: draftSubject.trim() || 'General',
      body: draftBody.trim(),
      updatedAt: new Date().toISOString(),
    }
    setPersonalNotes([next, ...personalNotes])
    setDraftTitle('')
    setDraftBody('')
    setComposerOpen(false)
    notify(lang === 'hi' ? 'नोट सहेजा गया' : 'Note saved', 'success')
  }

  function deletePersonalNote(id: string) {
    setPersonalNotes(personalNotes.filter((n) => n.id !== id))
    notify(lang === 'hi' ? 'नोट हटाया गया' : 'Note deleted')
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <SectionLabel>{lang === 'hi' ? 'अध्ययन सामग्री' : 'Study library'}</SectionLabel>
          <h1 className="mt-1.5 text-[26px] font-semibold leading-tight text-ink sm:text-[32px]">
            {lang === 'hi' ? 'नोट्स और फॉर्मूला शीट' : 'Notes & quick revision'}
          </h1>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setTab('personal')
            setComposerOpen(true)
          }}
        >
          <Plus size={14} />
          {lang === 'hi' ? 'नया नोट लिखें' : 'Add personal note'}
        </Button>
      </header>

      {/* Mode tabs + search bar */}
      <div className="card p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-line bg-surface-2/70 p-1">
            <button
              type="button"
              onClick={() => setTab('study')}
              className={cn(
                'inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition sm:flex-none',
                tab === 'study'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-muted hover:text-ink',
              )}
            >
              <BookOpenText size={14} />
              <span>{lang === 'hi' ? 'अध्याय नोट्स' : 'Study notes'}</span>
              <span className="num rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">
                {relevantStudyNotes.length + chapterPrimers.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTab('personal')}
              className={cn(
                'inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition sm:flex-none',
                tab === 'personal'
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-muted hover:text-ink',
              )}
            >
              <FileText size={14} />
              <span>{lang === 'hi' ? 'मेरे नोट्स' : 'My notes'}</span>
              <span className="num rounded-full bg-surface-2 px-1.5 py-0.5 text-[11px] text-muted">
                {personalNotes.length}
              </span>
            </button>
          </div>

          <div className="relative flex-1 sm:max-w-xs">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'अध्याय, सूत्र या विषय खोजें…'
                  : 'Search chapters, formulas, notes…'
              }
              className="field w-full pl-9"
            />
          </div>
        </div>

        {tab === 'study' ? (
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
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
        ) : null}
      </div>

      {tab === 'study' ? (
        <div key="study-tab" className="animate-tab-in space-y-4">
          {/* Structured chapter notes with key points & formulas */}
          {relevantStudyNotes.length > 0 ? (
            <div className="space-y-3">
              {relevantStudyNotes.map((note) => {
                const sub = subjectById[note.subjectId]
                const ch = chapterById(note.chapterId)
                const isOpen =
                  expandedId === note.id ||
                  expandedId === note.chapterId ||
                  relevantStudyNotes.length <= 3
                const title = lang === 'hi' && note.titleHi ? note.titleHi : note.title
                const summary = lang === 'hi' && note.summaryHi ? note.summaryHi : note.summary
                const points =
                  lang === 'hi' && note.keyPointsHi.length ? note.keyPointsHi : note.keyPoints
                const topicSections = note.sections ?? []
                const qCount = ch ? questionsForChapter(ch.id).length : 0

                return (
                  <article key={note.id} className="card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : note.id)}
                      className="flex w-full items-start justify-between gap-3 px-4 py-4 text-left transition hover:bg-surface-2/40 sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {sub ? (
                            <Badge tone="brand">
                              {lang === 'hi' ? subjectShortHindi(sub.id) : sub.short}
                            </Badge>
                          ) : null}
                          {note.formulas.length > 0 ? (
                            <Badge>
                              <FlaskConical size={11} className="mr-1 inline" />
                              {note.formulas.length}{' '}
                              {lang === 'hi' ? 'सूत्र' : 'formulas'}
                            </Badge>
                          ) : null}
                        </div>
                        <h2 className="mt-2 text-[16.5px] font-semibold text-ink sm:text-[18px]">
                          {title}
                        </h2>
                        {summary && !isOpen ? (
                          <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-muted">
                            {summary}
                          </p>
                        ) : null}
                      </div>
                      <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface-2 text-muted">
                        {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </span>
                    </button>

                    {isOpen ? (
                      <div className="space-y-4 border-t border-line bg-surface-2/25 px-4 py-4 sm:px-5">
                        {summary ? (
                          <p className="text-[14px] leading-relaxed text-ink-soft">{summary}</p>
                        ) : null}

                        {topicSections.length > 0 ? (
                          <div className="space-y-3">
                            {topicSections.map((section, index) => {
                              const heading = lang === 'hi' ? section.headingHi || section.headingEn : section.headingEn
                              const content = lang === 'hi' ? section.contentHi || section.contentEn : section.contentEn
                              const bullets = lang === 'hi' && section.bulletsHi?.length ? section.bulletsHi : section.bulletsEn ?? []
                              return (
                                <section key={`${note.id}-topic-${index}`} className={cn('rounded-xl border px-4 py-3.5 transition hover:-translate-y-0.5 hover:shadow-sm', ['border-sky-200 bg-sky-50/70 dark:border-sky-400/35 dark:bg-sky-950/35', 'border-violet-200 bg-violet-50/70 dark:border-violet-400/35 dark:bg-violet-950/35', 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/35 dark:bg-emerald-950/35', 'border-rose-200 bg-rose-50/70 dark:border-rose-400/35 dark:bg-rose-950/35'][index % 4])}>
                                  <div className="flex items-start gap-3">
                                    <span className="num mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{index + 1}</span>
                                    <div className="min-w-0 flex-1">
                                      {heading ? <h3 className="text-[14px] font-semibold text-ink">{heading}</h3> : null}
                                      {content ? <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-soft">{content}</p> : null}
                                      {bullets.length ? <ul className="mt-2 space-y-1.5">{bullets.map((bullet, bulletIndex) => <li key={bulletIndex} className="flex gap-2 text-[13px] leading-relaxed text-ink-soft"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /><span>{bullet}</span></li>)}</ul> : null}
                                    </div>
                                  </div>
                                </section>
                              )
                            })}
                          </div>
                        ) : null}

                        {note.shortcuts?.length ? (
                          <div className="grid gap-2 sm:grid-cols-2">
                            {note.shortcuts.map((shortcut, index) => (
                              <NoteShortcut
                                key={`${note.id}-shortcut-${index}`}
                                title={lang === 'hi' ? shortcut.titleHi || shortcut.titleEn : shortcut.titleEn}
                                tip={lang === 'hi' ? shortcut.tipHi || shortcut.tipEn : shortcut.tipEn}
                                language={lang}
                                index={index}
                              />
                            ))}
                          </div>
                        ) : null}
                        {points.length > 0 ? (
                          <div>
                            <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                              {lang === 'hi' ? 'मुख्य बिंदु' : 'Key revision points'}
                            </p>
                            <ul className="mt-2 space-y-1.5">
                              {points.map((pt, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-start gap-2 text-[13.5px] leading-relaxed text-ink"
                                >
                                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                                  <span>{pt}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {note.formulas.length > 0 ? (
                          <div>
                            <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-muted">
                              {lang === 'hi' ? 'ज़रूरी सूत्र' : 'Quick formulas'}
                            </p>
                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              {note.formulas.map((f, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-xl border border-line bg-surface px-3.5 py-2.5"
                                >
                                  <p className="text-[11.5px] font-medium text-muted">{f.label}</p>
                                  <p className="mt-1 font-mono text-[13px] font-semibold text-ink">
                                    {f.expr}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {ch && sub ? (
                          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                            <Link
                              to={`/subjects/${sub.slug}/${ch.slug}`}
                              className="btn btn-secondary btn-sm"
                            >
                              <BookOpenText size={13} />
                              {lang === 'hi' ? 'पूरा अध्याय प्राइमर' : 'Full chapter primer'}
                            </Link>
                            {qCount > 0 ? (
                              <Link
                                to={`/app/practice/${ch.slug}`}
                                className="btn btn-primary btn-sm"
                              >
                                <PenLine size={13} />
                                {lang === 'hi' ? 'इस अध्याय का टेस्ट दें' : 'Test this chapter'}
                              </Link>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                )
              })}
            </div>
          ) : null}

          {/* Chapter primers directory */}
          {chapterPrimers.length > 0 ? (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
                <p className="min-w-0 truncate text-[15px] font-semibold text-ink">
                  {lang === 'hi' ? 'अध्याय प्राइमर और गाइड' : 'Chapter primers & study guides'}
                </p>
                <span className="num shrink-0 text-[12px] text-muted">{chapterPrimers.length}</span>
              </div>

              <ul className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
                {chapterPrimers.map(({ subject, chapter }) => (
                  <li
                    key={chapter.id}
                    className="flex min-w-0 items-center justify-between gap-3 border-b border-line px-4 py-3.5 transition hover:bg-surface-2/40 sm:odd:border-r"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            'h-2 w-2 shrink-0 rounded-full',
                            getTintDot(subject.tint, subject.id),
                          )}
                        />
                        <p className="truncate text-[14px] font-medium text-ink">
                          {chapter.title[lang]}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-muted">{subject.name[lang]}</p>
                    </div>
                    <Link
                      to={`/subjects/${subject.slug}/${chapter.slug}`}
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[12.5px] font-semibold text-brand-ink hover:bg-brand-soft/60"
                    >
                      {lang === 'hi' ? 'पढ़ें' : 'Read'} <ArrowRight size={12} />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {relevantStudyNotes.length === 0 && chapterPrimers.length === 0 ? (
            <div className="card p-8 text-center">
              <BookOpenText size={22} className="mx-auto text-muted" />
              <p className="mt-2 text-[15px] font-semibold text-ink">
                {lang === 'hi' ? 'कोई मिलता-जुलता नोट नहीं मिला' : 'No matching notes found'}
              </p>
              <p className="mt-1 text-[13px] text-muted">
                {lang === 'hi'
                  ? 'खोज शब्द बदलकर देखें या "सभी विषय" चुनें।'
                  : 'Try another search term or switch back to "All subjects".'}
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <div key="personal-tab" className="animate-tab-in space-y-4">
          {composerOpen ? (
            <form onSubmit={addPersonalNote} className="card space-y-3.5 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15.5px] font-semibold text-ink">
                  {lang === 'hi' ? 'नया व्यक्तिगत नोट' : 'New personal note'}
                </h2>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="text-[12.5px] text-muted hover:text-ink"
                >
                  {lang === 'hi' ? 'बंद करें' : 'Cancel'}
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-muted">
                    {lang === 'hi' ? 'शीर्षक' : 'Title'}
                  </label>
                  <input
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'जैसे: प्रतिशत के तेज़ शॉर्टकट'
                        : 'e.g. Percentage fraction shortcuts'
                    }
                    className="field w-full"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-muted">
                    {lang === 'hi' ? 'विषय टैग' : 'Subject tag'}
                  </label>
                  <select
                    value={draftSubject}
                    onChange={(e) => setDraftSubject(e.target.value)}
                    className="field w-full"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.short}>
                        {s.name[lang]}
                      </option>
                    ))}
                    <option value="General">{lang === 'hi' ? 'सामान्य' : 'General'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-muted">
                  {lang === 'hi' ? 'नोट्स / सूत्र / गलतियाँ' : 'Notes, formulas, or mistakes to remember'}
                </label>
                <textarea
                  rows={4}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder={
                    lang === 'hi'
                      ? 'अपने मुख्य बिंदु या फॉर्मूला यहाँ लिखें…'
                      : 'Write your quick formula, trick, or key takeaway…'
                  }
                  className="field w-full py-2.5"
                  required
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setComposerOpen(false)}
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </Button>
                <Button type="submit" size="sm">
                  {lang === 'hi' ? 'नोट सहेजें' : 'Save note'}
                </Button>
              </div>
            </form>
          ) : null}

          {filteredPersonal.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredPersonal.map((note) => (
                <article key={note.id} className="card flex flex-col justify-between p-4 sm:p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Badge tone="brand">{note.subject}</Badge>
                      <button
                        type="button"
                        onClick={() => deletePersonalNote(note.id)}
                        className="rounded-md p-1 text-muted transition hover:bg-negative-soft hover:text-negative"
                        aria-label={lang === 'hi' ? 'नोट हटाएँ' : 'Delete note'}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <h3 className="mt-2.5 text-[15.5px] font-semibold text-ink">{note.title}</h3>
                    <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-soft">
                      {note.body}
                    </p>
                  </div>
                  <p className="mt-3 border-t border-line pt-2 text-[11.5px] text-muted">
                    {new Date(note.updatedAt).toLocaleDateString(
                      lang === 'hi' ? 'hi-IN' : 'en-GB',
                      { day: 'numeric', month: 'short', year: 'numeric' },
                    )}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="card p-8 text-center">
              <Sparkles size={22} className="mx-auto text-brand" />
              <p className="mt-2 text-[15px] font-semibold text-ink">
                {lang === 'hi' ? 'आपकी व्यक्तिगत नोटबुक खाली है' : 'Your personal notebook is empty'}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-muted">
                {lang === 'hi'
                  ? 'टेस्ट के बाद कठिन सूत्र, शॉर्टकट या याद रखने योग्य बिंदु यहाँ लिखकर सहेजें।'
                  : 'Save tricky formulas, mistake takeaways, and quick revision pointers here so you can skim them before exams.'}
              </p>
              <Button size="sm" className="mt-4" onClick={() => setComposerOpen(true)}>
                <Plus size={14} />
                {lang === 'hi' ? 'पहला नोट जोड़ें' : 'Add your first note'}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
