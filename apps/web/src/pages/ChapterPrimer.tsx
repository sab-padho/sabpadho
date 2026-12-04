import { Link, useParams } from 'react-router-dom'
import { ArrowRight, BookOpen, Check, ChevronRight, Clock, FileText, Languages, ListChecks, Lock, Sparkles } from 'lucide-react'
import { Badge, ButtonLink, SectionLabel } from '../components/ui'
import { NoteShortcut } from '../components/note-shortcut'
import { useCatalog } from '../lib/catalog'
import { useAuth } from '../lib/auth'
import { getTintTile } from '../components/subject-tint'
import { cn } from '../lib/utils'
import { useSeo } from '../lib/seo'
import { useLang } from '../lib/lang'
import { NotFound } from './NotFound'
import { subjectShortByLabel, useCopy } from '../lib/ui-copy'

export function ChapterPrimer() {
  const copy = useCopy()
  const { subjectSlug = '', chapterSlug = '' } = useParams()
  const { findChapter, questionsForChapter, notesForChapter, subjects, isChapterFree } = useCatalog()
  const { email } = useAuth()
  const isSignedIn = Boolean(email)
  const found = findChapter(subjectSlug, chapterSlug)
  const { lang } = useLang()

  useSeo({
    title: found ? (lang === 'hi' ? found.chapter.title.hi : found.chapter.title.en) : copy.primerPage.fallback,
    description: found
      ? `${found.chapter.title.en} (${found.chapter.title.hi}) in ${found.subject.name.en}: ${found.chapter.blurb}`
      : undefined,
    canonicalPath: found ? `/subjects/${found.subject.slug}/${found.chapter.slug}` : undefined,
    ogType: 'article',
    noIndex: !found,
    jsonLd: found
      ? {
          '@context': 'https://schema.org',
          '@type': 'LearningResource',
          name: `${found.chapter.title.en} · ${found.subject.name.en}`,
          description: found.chapter.blurb,
          educationalLevel: 'Competitive Examination Preparation',
          inLanguage: ['en', 'hi'],
          isPartOf: {
            '@type': 'Course',
            name: found.subject.name.en,
          },
        }
      : undefined,
  })

  if (!found) return <NotFound />
  const { subject, chapter } = found
  const unlocked = isSignedIn || isChapterFree(chapter)
  const bank = questionsForChapter(chapter.id)
  const notes = notesForChapter(chapter.id)
  const example = bank[0]
  const others = subject.chapters.filter((item) => item.id !== chapter.id)
  const freeTwin = subject.chapters.find((item) => isChapterFree(item))

  if (!unlocked) {
    return (
      <div className="container-page pb-16 pt-8 md:pt-12">
        <nav className="flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted" aria-label={copy.a11y.breadcrumb}>
          <Link to="/" className="hover:text-ink">
            {copy.primerPage.home}
          </Link>
          <ChevronRight size={12} />
          <Link to="/subjects" className="hover:text-ink">
            {copy.primerPage.crumbSubjects}
          </Link>
          <ChevronRight size={12} />
          <Link to={`/subjects/${subject.slug}`} className="hover:text-ink">
            {subjectShortByLabel(lang, subject.short)}
          </Link>
          <ChevronRight size={12} />
          <span className="text-ink-soft">{lang === 'hi' ? chapter.title.hi : chapter.title.en}</span>
        </nav>

        <div className="mx-auto mt-10 max-w-2xl">
          <div className="card border-brand/25 p-6 sm:p-8">
            <div className="flex items-center gap-2">
              <Badge tone="brand">
                <Lock size={11} /> {lang === 'hi' ? 'साइन अप आवश्यक' : 'Members-only chapter'}
              </Badge>
              <span className="text-[13px] text-muted">{subject.name[lang]}</span>
            </div>

            <h1 className="mt-4 text-[30px] font-semibold leading-tight sm:text-[34px]">
              {chapter.title[lang]}
            </h1>
            <p className="mt-2 text-[15.5px] leading-relaxed text-muted">{chapter.blurb}</p>

            <div className="mt-5 rounded-xl border border-line bg-surface-2/60 p-4">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                <Sparkles size={14} className="text-brand" />
                {lang === 'hi'
                  ? 'Google से साइन अप करें और अपनी परीक्षा चुनें'
                  : 'Sign up with Google to unlock this chapter & full practice'}
              </p>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                {lang === 'hi'
                  ? 'साइन अप के दौरान अपनी परीक्षा (SSC CGL, CHSL, GD, Railways या Banking) चुनें और सभी अध्याय, टेस्ट व मॉक टेस्ट अनलॉक करें।'
                  : 'Sign up with Google, select which exam you are preparing for, and unlock every chapter primer, topic test, and mock test tailored to your exam.'}
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <ButtonLink
                to="/signup"
                state={{
                  from: `/subjects/${subject.slug}/${chapter.slug}`,
                  reason: `Sign up to unlock "${chapter.title.en}" and customize SabPadho for your exam.`,
                }}
                size="lg"
              >
                {lang === 'hi' ? 'साइन अप करें' : 'Sign up & unlock'} <ArrowRight size={16} />
              </ButtonLink>
              <ButtonLink
                to="/signin"
                state={{ from: `/subjects/${subject.slug}/${chapter.slug}` }}
                variant="secondary"
                size="lg"
              >
                {lang === 'hi' ? 'साइन इन' : 'Sign in'}
              </ButtonLink>
            </div>

            {freeTwin ? (
              <p className="mt-5 border-t border-line pt-4 text-[13.5px] text-muted">
                {lang === 'hi' ? 'पहले सैंपल देखना चाहते हैं?' : 'Want to read the free sample chapter in this subject first?'}{' '}
                <Link
                  to={`/subjects/${subject.slug}/${freeTwin.slug}`}
                  className="font-medium text-brand-ink hover:underline"
                >
                  {freeTwin.title[lang]} →
                </Link>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="container-page pb-16 pt-8 md:pt-12">
      <nav className="flex flex-wrap items-center gap-1.5 text-[13.5px] text-muted" aria-label={copy.a11y.breadcrumb}>
        <Link to="/" className="hover:text-ink">
          {copy.primerPage.home}
        </Link>
        <ChevronRight size={12} />
        <Link to="/subjects" className="hover:text-ink">
          {copy.primerPage.crumbSubjects}
        </Link>
        <ChevronRight size={12} />
        <Link to={`/subjects/${subject.slug}`} className="hover:text-ink">
          {subjectShortByLabel(lang, subject.short)}
        </Link>
        <ChevronRight size={12} />
        <span className="text-ink-soft">{lang === 'hi' ? chapter.title.hi : chapter.title.en}</span>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-[1.55fr_0.85fr] lg:gap-14">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">
              <BookOpen size={11} />{' '}
              {!isSignedIn
                ? lang === 'hi'
                  ? 'निःशुल्क सैंपल अध्याय'
                  : 'Free starter primer'
                : copy.primerPage.badge}
            </Badge>
            <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
              <Clock size={12} /> {copy.primerPage.minRead(chapter.minutes)}
            </span>
          </div>

          <h1 className="mt-4 text-[34px] font-semibold leading-[1.08] sm:text-[42px]">
            {lang === 'hi' ? chapter.title.hi : chapter.title.en}
          </h1>
          <p className="mt-1.5 text-[15.5px] text-muted">
            {lang === 'hi' ? chapter.title.en : chapter.title.hi} ·{' '}
            {lang === 'hi' ? subject.name.hi : subject.name.en}
          </p>
          <p className="mt-4 max-w-[600px] text-[16px] leading-relaxed text-muted">
            {chapter.blurb} {copy.primerPage.blurbLead}
          </p>

          <div className="mt-6 flex flex-wrap gap-2 text-[13px]">
            <span className="chip">{copy.primerPage.questionsIn(bank.length)}</span>
            <span className="chip">
              <Languages size={11} /> English &amp; हिंदी
            </span>
            <span className="chip">{copy.primerPage.marking}</span>
          </div>

          <section className="mt-10">
            <SectionLabel>{copy.primerPage.covers}</SectionLabel>
            <ol className="mt-4 space-y-3">
              {chapter.outline.map((item, index) => (
                <li key={item} className="flex gap-3.5">
                  <span className="num mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line bg-surface text-[12.5px] font-semibold text-muted">
                    {index + 1}
                  </span>
                  <p className="text-[15px] leading-relaxed text-ink-soft">{item}</p>
                </li>
              ))}
            </ol>
          </section>

          {chapter.notesMarkdown || notes.length > 0 ? (
            <section className="mt-10 space-y-3">
              <SectionLabel>
                {lang === 'hi' ? 'अध्याय नोट्स (Study Notes)' : 'Study notes & quick revision'}
              </SectionLabel>
              {chapter.notesMarkdown ? (
                <div className="card p-4 sm:p-5">
                  <p className="whitespace-pre-line text-[14.5px] leading-relaxed text-ink-soft">
                    {chapter.notesMarkdown}
                  </p>
                </div>
              ) : null}
              {notes.map((note) => {
                const noteTitle = lang === 'hi' && note.titleHi ? note.titleHi : note.title
                const noteSummary = lang === 'hi' && note.summaryHi ? note.summaryHi : note.summary
                const notePoints =
                  lang === 'hi' && note.keyPointsHi && note.keyPointsHi.length > 0
                    ? note.keyPointsHi
                    : note.keyPoints
                const topicSections = note.sections ?? []
                return (
                  <div key={note.id} className="card p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <FileText size={14} className="text-brand" />
                      <h3 className="text-[16px] font-semibold text-ink">{noteTitle}</h3>
                    </div>
                    {noteSummary ? (
                      <p className="mt-2 whitespace-pre-line text-[14.5px] leading-relaxed text-muted">
                        {noteSummary}
                      </p>
                    ) : null}
                    {topicSections.length > 0 ? (
                      <div className="mt-4 space-y-3">
                        {topicSections.map((section, index) => {
                          const heading = lang === 'hi' ? section.headingHi || section.headingEn : section.headingEn
                          const content = lang === 'hi' ? section.contentHi || section.contentEn : section.contentEn
                          const bullets = lang === 'hi' && section.bulletsHi?.length ? section.bulletsHi : section.bulletsEn ?? []
                          return (
                            <section key={`${note.id}-section-${index}`} className={cn('rounded-xl border p-3.5', ['border-sky-200 bg-sky-50/70 dark:border-sky-400/35 dark:bg-sky-950/35', 'border-violet-200 bg-violet-50/70 dark:border-violet-400/35 dark:bg-violet-950/35', 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/35 dark:bg-emerald-950/35', 'border-rose-200 bg-rose-50/70 dark:border-rose-400/35 dark:bg-rose-950/35'][index % 4])}>
                              <div className="flex items-start gap-3">
                                <span className="num mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{index + 1}</span>
                                <div className="min-w-0 flex-1">
                                  {heading ? <h4 className="text-[14px] font-semibold text-ink">{heading}</h4> : null}
                                  {content ? <p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed text-ink-soft">{content}</p> : null}
                                  {bullets.length ? <ul className="mt-2 space-y-1.5">{bullets.map((bullet, bulletIndex) => <li key={bulletIndex} className="flex gap-2 text-[13.5px] leading-relaxed text-ink-soft"><Check size={13} className="mt-1 shrink-0 text-positive" /><span>{bullet}</span></li>)}</ul> : null}
                                </div>
                              </div>
                            </section>
                          )
                        })}
                      </div>
                    ) : null}
                    {note.shortcuts?.length ? (
                      <div className="mt-4 grid gap-2 sm:grid-cols-2">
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
                    {notePoints.length > 0 ? (
                      <ul className="mt-3 space-y-1.5">
                        {notePoints.map((pt) => (
                          <li key={pt} className="flex gap-2 text-[14px] leading-relaxed text-ink-soft">
                            <Check size={13} className="mt-0.5 shrink-0 text-positive" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {note.formulas && note.formulas.length > 0 ? (
                      <div className="mt-4 grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
                        {note.formulas.map((f, idx) => (
                          <div
                            key={`${f.label}-${idx}`}
                            className="rounded-lg border border-line bg-surface-2 px-3 py-2"
                          >
                            <p className="text-[12px] font-semibold text-muted">{f.label}</p>
                            <p className="mt-0.5 font-mono text-[13.5px] text-ink">{f.expr}</p>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </section>
          ) : null}

          {example ? (
            <section className="mt-10">
              <div className="flex items-center justify-between gap-3">
                <SectionLabel>{copy.primerPage.workedExample}</SectionLabel>
                <span className="text-[12.5px] text-muted">
                  {copy.primerPage.difficulty(example.difficulty ?? 'Medium')} ·{' '}
                  {copy.primerPage.optionsN(example.options.en.length)}
                </span>
              </div>
              <div className="card mt-4 overflow-hidden">
                <div className="border-b border-line px-4 py-3 sm:px-5">
                  <p className="text-[15.5px] leading-relaxed text-ink">{example.prompt[lang]}</p>
                </div>
                <div className="grid gap-1.5 px-4 py-4 sm:grid-cols-2 sm:px-5">
                  {example.options[lang].map((option, index) => (
                    <div
                      key={option}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[14.5px]',
                        index === example.correct
                          ? 'border-positive/25 bg-positive-soft text-ink'
                          : 'border-line bg-surface text-muted',
                      )}
                    >
                      <span
                        className={cn(
                          'grid h-5 w-5 place-items-center rounded-full border text-[11.5px] font-semibold',
                          index === example.correct
                            ? 'border-positive bg-positive text-white'
                            : 'border-line text-muted',
                        )}
                      >
                        {'ABCD'[index]}
                      </span>
                      {option}
                      {index === example.correct ? (
                        <Check size={13} className="ml-auto text-positive" />
                      ) : null}
                    </div>
                  ))}
                </div>
                <div className="border-t border-line bg-surface-2/60 px-4 py-4 sm:px-5">
                  <p className="label">{copy.primerPage.reasoning}</p>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-ink-soft">
                    {example.explanation[lang]}
                  </p>
                </div>
              </div>
            </section>
          ) : null}

          <section className="mt-10">
            <SectionLabel>{copy.primerPage.beforeBegin}</SectionLabel>
            <ul className="mt-3 space-y-2 text-[14.5px] text-ink-soft">
              {copy.primerPage.beforeLines.map((line) => (
                <li key={line} className="flex gap-2.5">
                  <Check size={14} className="mt-0.5 shrink-0 text-brand" />
                  {line}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-5">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  'grid h-9 w-9 shrink-0 place-items-center rounded-lg font-display text-[12.5px] font-bold',
                  getTintTile(subject.tint, subject.id),
                )}
              >
                {subject.code}
              </span>
              <div>
                <p className="text-[13.5px] font-medium">{lang === 'hi' ? subject.name.hi : subject.name.en}</p>
                <p className="text-[12.5px] text-muted">{lang === 'hi' ? chapter.title.hi : chapter.title.en} · {copy.primerPage.practiceSet}</p>
              </div>
            </div>

            <h2 className="mt-4 font-display text-[21px] font-semibold leading-snug">
              {isSignedIn
                ? copy.primerPage.readyTitle
                : lang === 'hi'
                  ? 'प्रैक्टिस टेस्ट अनलॉक करें'
                  : 'Sign up to start this test'}
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
              {isSignedIn
                ? copy.primerPage.readyBody
                : lang === 'hi'
                  ? 'अभ्यास प्रश्न, टाइम्ड मॉक टेस्ट और अपनी पसंदीदा परीक्षा के सभी अध्यायों के लिए निःशुल्क साइन अप करें।'
                  : 'Practice tests, mocks, and other chapters require a free account. Choose your target exam at signup!'}
            </p>

            <div className="mt-3 space-y-1.5 text-[13.5px] text-ink-soft">
              <p className="flex items-center justify-between gap-2">
                <span className="text-muted">{copy.primerPage.questions}</span>
                <span>{copy.primerPage.of5(bank.length)}</span>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="text-muted">{copy.primerPage.estTime}</span>
                <span>{copy.primerPage.minutesN(chapter.minutes)}</span>
              </p>
              <p className="flex items-center justify-between gap-2">
                <span className="text-muted">{copy.primerPage.explanation}</span>
                <span>{copy.primerPage.afterCheck}</span>
              </p>
            </div>

            {isSignedIn ? (
              <ButtonLink to={`/app/practice/${chapter.slug}`} className="mt-4 w-full">
                {copy.primerPage.startSprint} <ArrowRight size={15} />
              </ButtonLink>
            ) : (
              <>
                <ButtonLink
                  to="/signup"
                  state={{
                    from: `/app/practice/${chapter.slug}`,
                    reason: `Sign up for free and select your exam to practise "${chapter.title.en}".`,
                  }}
                  className="mt-4 w-full"
                >
                  {lang === 'hi' ? 'साइन अप करें और अभ्यास शुरू करें' : 'Sign up to start test'}{' '}
                  <ArrowRight size={15} />
                </ButtonLink>
                <Link
                  to="/signin"
                  state={{ from: `/app/practice/${chapter.slug}` }}
                  className="mt-2 block text-center text-[13px] text-muted hover:text-ink"
                >
                  {copy.primerPage.signinKeep}
                </Link>
              </>
            )}

            <p className="mt-4 border-t border-line pt-3 text-[12px] leading-relaxed text-muted">
              {isSignedIn
                ? copy.primerPage.primersNote
                : lang === 'hi'
                  ? 'केवल पहला सैंपल अध्याय मेहमानों के लिए खुला है। साइन अप निःशुल्क है।'
                  : 'Starter chapter primers are free for visitors. Full syllabus & tests unlock on free signup.'}
            </p>
          </div>

          <div className="card mt-3 p-4">
            <p className="label">{copy.primerPage.moreIn(subjectShortByLabel(lang, subject.short))}</p>
            <ul className="mt-2.5 space-y-1">
              {others.slice(0, 4).map((item) => {
                const itemUnlocked = isSignedIn || isChapterFree(item)
                return (
                  <li key={item.id}>
                    <Link
                      to={itemUnlocked ? `/subjects/${subject.slug}/${item.slug}` : '/signup'}
                      state={
                        itemUnlocked
                          ? undefined
                          : {
                              from: `/subjects/${subject.slug}/${item.slug}`,
                              reason: `Sign up for free to unlock "${item.title.en}" and all chapters for your target exam.`,
                            }
                      }
                      className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[14px] text-ink-soft transition hover:bg-surface-2"
                    >
                      <span className="truncate">{lang === 'hi' ? item.title.hi : item.title.en}</span>
                      {itemUnlocked ? (
                        <ChevronRight size={13} className="shrink-0 text-muted group-hover:text-ink" />
                      ) : (
                        <Lock size={12} className="shrink-0 text-muted group-hover:text-brand" />
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="mt-3 rounded-xl border border-line bg-surface-2/50 p-4">
            <p className="flex items-center gap-2 text-[13px] font-medium text-ink-soft">
              <ListChecks size={13} className="text-brand" /> {copy.primerPage.otherSubjects}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {subjects
                .filter((item) => item.id !== subject.id)
                .map((item) => (
                  <Link
                    key={item.id}
                    to={`/subjects/${item.slug}`}
                    className="rounded-md border border-line bg-surface px-2 py-1 text-[12.5px] text-muted transition hover:text-ink"
                  >
                    {subjectShortByLabel(lang, item.short)}
                  </Link>
                ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
