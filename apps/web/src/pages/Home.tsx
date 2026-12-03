import { Link } from 'react-router-dom'
import { ArrowRight, ClipboardList, PenLine, RotateCcw } from 'lucide-react'
import { Badge, ButtonLink, SectionLabel } from '../components/ui'
import { getTintTile } from '../components/subject-tint'
import { useAuth } from '../lib/auth'
import { useCatalog } from '../lib/catalog'
import { useSeo } from '../lib/seo'
import { useLang } from '../lib/lang'
import { subjectTagline, useCopy } from '../lib/ui-copy'
import { cn } from '../lib/utils'

export function Home() {
  useSeo({
    canonicalPath: '/',
    description:
      'Focused bilingual exam preparation for SSC CGL, CHSL, GD, Railways, and Banking: chapter primers, short topic tests with worked solutions, timed mock tests, and spaced revision in English & हिंदी.',
  })
  const copy = useCopy()
  const { lang } = useLang()
  const { email, preferredExam } = useAuth()
  const { exams, subjects, questionsForSubject } = useCatalog()

  const pillars = [
    {
      icon: PenLine,
      title: lang === 'hi' ? 'टॉपिक टेस्ट' : 'Topic tests',
      body:
        lang === 'hi'
          ? '5 से 15 प्रश्नों के छोटे अध्यायवार टेस्ट, पूरा होने के बाद विस्तृत व्याख्या के साथ।'
          : 'Short 5–15 question chapter tests with step-by-step solutions shown after completion.',
    },
    {
      icon: ClipboardList,
      title: lang === 'hi' ? 'टाइम्ड मॉक टेस्ट' : 'Timed mock papers',
      body:
        lang === 'hi'
          ? 'असली परीक्षा पैटर्न और +2 / −0.5 अंकन योजना के साथ फुल और मिनी मॉक पेपर।'
          : 'Full-length and mini mocks matching exam timing, sections, and +2 / −0.5 marking.',
    },
    {
      icon: RotateCcw,
      title: lang === 'hi' ? 'रिवीज़न कतार' : 'Revision queue',
      body:
        lang === 'hi'
          ? 'जो प्रश्न गलत या छूटे हैं, वे तय तारीख पर स्वतः दोहराव के लिए वापस आते हैं।'
          : 'Missed questions automatically return on schedule so weak spots get fixed systematically.',
    },
  ]

  return (
    <div className="pb-16">
      {/* Simple, uncluttered Hero */}
      <section className="border-b border-line bg-surface/40">
        <div className="container-page py-14 md:py-22">
          <div className="max-w-2xl">
            <Badge tone="brand">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              {email ? `${preferredExam} · Active` : 'SSC CGL · CHSL · GD · Railways · Banking'}
            </Badge>

            <h1 className="mt-5 text-[36px] font-semibold leading-[1.07] tracking-[-0.03em] text-ink sm:text-[46px] lg:text-[52px]">
              {copy.home.headlineBefore}
              <span className="text-brand">{copy.home.headlineAccent}</span>
              {copy.home.headlineAfter}
            </h1>

            <p className="mt-4 max-w-xl text-[16.5px] leading-relaxed text-muted sm:text-[17.5px]">
              {lang === 'hi'
                ? 'अंग्रेज़ी और हिंदी में अध्यायवार अभ्यास, टाइम्ड मॉक टेस्ट और गलतियों का व्यवस्थित दोहराव — आपकी चुनी हुई परीक्षा के लिए।'
                : 'Focused chapter practice, timed mocks, and spaced revision in English and हिंदी — organized around your target exam.'}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {email ? (
                <>
                  <ButtonLink to="/app" size="lg">
                    {copy.marketing.openDesk}
                    <ArrowRight size={16} />
                  </ButtonLink>
                  <ButtonLink to="/subjects" size="lg" variant="secondary">
                    {copy.marketing.subjects}
                  </ButtonLink>
                </>
              ) : (
                <>
                  <ButtonLink to="/signup" size="lg">
                    {lang === 'hi' ? 'शुरू करें' : 'Get started'}
                    <ArrowRight size={16} />
                  </ButtonLink>
                  <ButtonLink to="/signin" size="lg" variant="secondary">
                    {copy.marketing.signIn}
                  </ButtonLink>
                  <Link
                    to="/subjects"
                    className="px-2 text-[15px] font-medium text-muted transition hover:text-ink"
                  >
                    {lang === 'hi' ? 'विषय देखें →' : 'Browse subjects →'}
                  </Link>
                </>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-1.5">
              {exams.map((exam) => (
                <Link
                  key={exam.id}
                  to={email ? '/app' : `/signup?exam=${encodeURIComponent(exam.id)}`}
                  className="rounded-md border border-line bg-surface px-2.5 py-1 text-[13px] font-medium text-muted transition hover:border-brand/40 hover:text-brand-ink"
                >
                  {exam.shortLabel}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Core pillars */}
      <section className="container-page py-12 md:py-16">
        <SectionLabel>{lang === 'hi' ? 'अध्ययन कार्यक्षेत्र' : 'What is inside'}</SectionLabel>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {pillars.map((item) => (
            <div key={item.title} className="card p-5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-soft text-brand-ink">
                <item.icon size={17} strokeWidth={1.9} />
              </span>
              <h2 className="mt-4 text-[17.5px] font-semibold">{item.title}</h2>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Compact subjects overview */}
      <section className="container-page pt-2">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <SectionLabel>{copy.home.subjectsEyebrow}</SectionLabel>
            <h2 className="mt-2 text-[24px] font-semibold leading-tight sm:text-[28px]">
              {copy.home.subjectsTitle}
            </h2>
          </div>
          <Link
            to="/subjects"
            className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-brand-ink hover:underline"
          >
            {copy.home.allChapters} <ArrowRight size={14} />
          </Link>
        </div>

        {subjects.length > 0 ? (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((subject) => {
              const count = questionsForSubject(subject.id).length
              return (
                <Link
                  key={subject.id}
                  to={`/subjects/${subject.slug}`}
                  className="group card flex flex-col gap-3 p-4 transition hover:border-line-strong"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        'grid h-9 w-9 shrink-0 place-items-center rounded-lg font-display text-[13.5px] font-bold',
                        getTintTile(subject.tint, subject.id),
                      )}
                    >
                      {subject.code}
                    </span>
                    <ArrowRight
                      size={15}
                      className="mt-1 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink"
                    />
                  </div>
                  <div>
                    <h3 className="text-[16px] font-semibold leading-snug">
                      {lang === 'hi'
                        ? subject.name.hi
                        : subject.short === 'Maths'
                          ? 'Maths'
                          : subject.name.en}
                    </h3>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
                      {subjectTagline(lang, subject.id, subject.tagline)}
                    </p>
                  </div>
                  <div className="mt-auto flex items-center gap-3 border-t border-line pt-3 text-[12.5px] text-muted">
                    <span>{copy.home.chaptersN(subject.chapters.length)}</span>
                    <span className="h-1 w-1 rounded-full bg-line-strong" />
                    <span>{copy.home.questionsN(count)}</span>
                  </div>
                </Link>
              )
            })}
          </div>
        ) : (
          <div className="card mt-5 p-6 text-center">
            <p className="text-[15px] font-medium text-ink">
              {lang === 'hi' ? 'विषय और अध्याय जल्द प्रकाशित होंगे' : 'Subjects and chapters will appear once published'}
            </p>
            <p className="mt-1 text-[13.5px] text-muted">
              {lang === 'hi'
                ? 'एडमिन पोर्टल से प्रकाशित सभी विषय और अध्याय यहाँ स्वतः दिखाई देते हैं।'
                : 'Published curriculum from the Admin Portal automatically populates here.'}
            </p>
          </div>
        )}
      </section>
    </div>
  )
}
