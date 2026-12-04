import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { isSupabaseConfigured, supabase } from './supabase'
import type { Chapter, Subject, SubjectId } from '../data/subjects'
import type { Difficulty, Question } from '../data/question-types'
import type { MockKind, MockPaper, MockSection, MockStatus } from '../data/mocks'
import { resolveSubjectTint } from '../components/subject-tint'
import {
  SHARED_EXAMS_KEY,
  getExamConfig,
  readRuntimeExams,
  type ExamConfig,
  type ExamId,
} from '../data/exams'

export const SHARED_QUESTIONS_KEY = 'sabpadho-platform-questions-v2'
export const SHARED_NOTES_KEY = 'sabpadho-platform-notes-v2'

/**
 * Older builds mirrored the seeded demo catalog into localStorage. Those snapshots would
 * otherwise keep resurrecting mock questions/exams on devices that used the old build, so
 * they are deleted once at start-up. Durable data always comes from the database/API.
 */
const LEGACY_SHARED_KEYS = [
  'sabpadho-platform-questions-v1',
  'sabpadho-platform-notes-v1',
  'sabpadho-platform-exams-v1',
]

export function purgeLegacyCatalogCaches() {
  if (typeof window === 'undefined') return
  for (const key of LEGACY_SHARED_KEYS) {
    try {
      window.localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
  }
}

if (typeof window !== 'undefined') {
  purgeLegacyCatalogCaches()
}

export type ChapterNoteSection = {
  headingEn: string
  headingHi: string
  contentEn: string
  contentHi: string
  bulletsEn: string[]
  bulletsHi: string[]
}

export type ChapterNoteShortcut = {
  titleEn: string
  titleHi: string
  tipEn: string
  tipHi: string
}

export type ChapterNote = {
  id: string
  subjectId: SubjectId
  chapterId: string
  exams?: ExamId[]
  title: string
  titleHi: string
  summary: string
  summaryHi: string
  sections: ChapterNoteSection[]
  keyPoints: string[]
  keyPointsHi: string[]
  shortcuts: ChapterNoteShortcut[]
  formulas: Array<{ label: string; expr: string }>
  isFree?: boolean
  sourceFile?: string
}

export type RazorpayPublicConfig = {
  enabled: boolean
  mode: 'test' | 'live'
  keyId: string
  currency: string
  brandName: string
  checkoutDescription: string
  themeColor: string
  supportEmail: string
}

type CatalogValue = {
  loading: boolean
  isLiveDb: boolean
  exams: ExamConfig[]
  getExam: (examId: ExamId) => ExamConfig
  subjects: Subject[]
  subjectById: Record<SubjectId, Subject>
  allChapters: Chapter[]
  questions: Question[]
  chapterNotes: ChapterNote[]
  notesForChapter: (chapterId: string) => ChapterNote[]
  mockPapers: MockPaper[]
  razorpayConfig: RazorpayPublicConfig | null
  findSubject: (slug: string) => Subject | undefined
  findChapter: (
    subjectSlug: string,
    chapterSlug: string,
  ) => { subject: Subject; chapter: Chapter } | undefined
  chapterById: (id: string) => Chapter | undefined
  questionsForChapter: (chapterId: string) => Question[]
  questionsForSubject: (subjectId: SubjectId) => Question[]
  questionById: (id: string) => Question | undefined
  getMock: (id: string) => MockPaper | undefined
  subjectsForExam: (exam: ExamId) => Subject[]
  mocksForExam: (exam: ExamId) => MockPaper[]
  partitionSubjectsByExam: (exam: ExamId) => { preferred: Subject[]; other: Subject[] }
  partitionMocksByExam: (exam: ExamId) => { preferred: MockPaper[]; other: MockPaper[] }
  isPlayableMock: (id: string) => boolean
  isChapterFree: (chapter: Chapter) => boolean
  refresh: () => Promise<void>
}

const CatalogContext = createContext<CatalogValue | null>(null)

function readSharedQuestions(): Question[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(SHARED_QUESTIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Question[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function readSharedNotes(): ChapterNote[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(SHARED_NOTES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as ChapterNote[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function normalizeMockSections(raw: unknown): MockSection[] {
  let list = raw
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((sec, idx) => ({
      id: String(sec.id ?? `sec-${idx + 1}`),
      name: String(sec.name ?? `Section ${idx + 1}`),
      subjectIds: Array.isArray(sec.subjectIds) ? (sec.subjectIds.map(String) as SubjectId[]) : [],
      questionIds: Array.isArray(sec.questionIds) ? sec.questionIds.map(String).filter(Boolean) : [],
      patternQuestions:
        sec.patternQuestions !== undefined && sec.patternQuestions !== null
          ? Number(sec.patternQuestions)
          : undefined,
      minutes:
        sec.minutes !== undefined && sec.minutes !== null ? Number(sec.minutes) : undefined,
      marksPerQuestion:
        sec.marksPerQuestion !== undefined && sec.marksPerQuestion !== null
          ? Number(sec.marksPerQuestion)
          : undefined,
      negativeMarksPerQuestion:
        sec.negativeMarksPerQuestion !== undefined && sec.negativeMarksPerQuestion !== null
          ? Number(sec.negativeMarksPerQuestion)
          : undefined,
      selectionMode:
        sec.selectionMode === 'manual' || sec.selectionMode === 'random'
          ? sec.selectionMode
          : undefined,
      chapterQuestionCounts:
        sec.chapterQuestionCounts && typeof sec.chapterQuestionCounts === 'object'
          ? (sec.chapterQuestionCounts as Record<string, number>)
          : undefined,
    }))
}

function resolveMockDurationMinutes(rawMinutes: unknown, sections: MockSection[]): number {
  const parsed = Number(rawMinutes)
  if (Number.isFinite(parsed) && parsed > 0) return parsed
  const sectionTotal = sections.reduce((sum, sec) => sum + (Number(sec.minutes) || 0), 0)
  return sectionTotal > 0 ? sectionTotal : 60
}

/**
 * PostgREST applies a 1,000-row per-request cap. Page the published question
 * bank so mock papers referencing questions beyond the first 1,000 rows always
 * resolve cleanly on the learner side.
 */
async function fetchAllPublishedQuestions() {
  if (!supabase) return { data: null, error: null }
  const pageSize = 1000
  const maxRows = 100_000
  const first = await supabase
    .from('questions')
    .select('*', { count: 'exact' })
    .eq('status', 'Published')
    .order('updated_at', { ascending: false })
    .range(0, pageSize - 1)
  if (first.error) return first
  const rows = [...(first.data ?? [])]
  const total = Math.min(first.count ?? rows.length, maxRows)
  const pageCount = Math.ceil(total / pageSize)
  if (pageCount <= 1) return { ...first, data: rows }
  const pages = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) => {
      const from = (index + 1) * pageSize
      return supabase!
        .from('questions')
        .select('*')
        .eq('status', 'Published')
        .order('updated_at', { ascending: false })
        .range(from, Math.min(from + pageSize - 1, total - 1))
    }),
  )
  const failed = pages.find((page) => page.error)
  if (failed) return { data: rows, error: failed.error }
  for (const page of pages) rows.push(...(page.data ?? []))
  return { ...first, data: rows }
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState<boolean>(true)
  const [isLiveDb, setIsLiveDb] = useState(false)
  const [exams, setExams] = useState<ExamConfig[]>(() => readRuntimeExams())
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [questions, setQuestions] = useState<Question[]>(() => readSharedQuestions())
  const [chapterNotes, setChapterNotes] = useState<ChapterNote[]>(() => readSharedNotes())
  const [mockPapers, setMockPapers] = useState<MockPaper[]>([])
  const [razorpayConfig, setRazorpayConfig] = useState<RazorpayPublicConfig | null>(null)

  const refresh = useCallback(async () => {
    // 1. Sync from local/server platform API first when available
    if (!isSupabaseConfigured || !supabase) {
      try {
        const res = await fetch('/api/platform/catalog')
        if (res.ok) {
          const payload = (await res.json()) as {
            hydrated?: boolean
            exams?: Array<Record<string, unknown>>
            subjects?: Array<Record<string, unknown>>
            questions?: Array<Record<string, unknown>>
            notes?: Array<Record<string, unknown>>
            mocks?: Array<Record<string, unknown>>
            razorpay?: RazorpayPublicConfig
          }
          if (payload.razorpay) {
            setRazorpayConfig(payload.razorpay)
          }

          if (Array.isArray(payload.exams)) {
            const mappedExams: ExamConfig[] = payload.exams.map((row) => ({
              id: String(row.id) as ExamId,
              label: String(row.label ?? row.id),
              shortLabel: String(row.shortLabel ?? row.label ?? row.id),
              tagline: String(row.tagline ?? row.taglineEn ?? ''),
              taglineHi: String(row.taglineHi ?? row.tagline ?? ''),
              targetDisplay: String(row.targetDisplay ?? row.label ?? row.id),
              targetDate: String(row.targetDate ?? ''),
              daysToExam: Number(row.daysToExam ?? 0),
              subjects: Array.isArray(row.subjects) ? (row.subjects as SubjectId[]) : [],
              paperPattern: {
                questionsCount: Number(
                  (row.paperPattern as Record<string, unknown> | undefined)?.questionsCount ??
                    row.questionsCount ??
                    0,
                ),
                durationMinutes: Number(
                  (row.paperPattern as Record<string, unknown> | undefined)?.durationMinutes ??
                    row.durationMinutes ??
                    0,
                ),
                sectionsCount: Number(
                  (row.paperPattern as Record<string, unknown> | undefined)?.sectionsCount ??
                    row.sectionsCount ??
                    0,
                ),
                positiveMarks: Number(
                  (row.paperPattern as Record<string, unknown> | undefined)?.positiveMarks ??
                    row.positiveMarks ??
                    2,
                ),
                negativeMarks: Number(
                  (row.paperPattern as Record<string, unknown> | undefined)?.negativeMarks ??
                    row.negativeMarks ??
                    0.5,
                ),
              },
            }))
            setExams(mappedExams)
            try {
              localStorage.setItem(SHARED_EXAMS_KEY, JSON.stringify(mappedExams))
            } catch {
              /* ignore */
            }
          }

          if (Array.isArray(payload.subjects)) {
            const mappedSubjects: Subject[] = payload.subjects.map((sub) => {
              const id = String(sub.id) as SubjectId
              const rawChapters = Array.isArray(sub.chapters)
                ? (sub.chapters as Array<Record<string, unknown>>)
                : []
              return {
                id,
                slug: String(sub.slug ?? id),
                name: {
                  en: String(sub.name ?? id),
                  hi: String(sub.nameHi ?? sub.name ?? id),
                },
                short: String(sub.short ?? sub.name ?? id),
                code: String(sub.code ?? String(id).slice(0, 2).toUpperCase()),
                tint: resolveSubjectTint(typeof sub.tint === 'string' ? sub.tint : null, id),
                tagline: String(sub.tagline ?? ''),
                description: String(sub.description ?? ''),
                paperSection: String(sub.paperSection ?? sub.name ?? id),
                accuracy: 0,
                exams: Array.isArray(sub.exams) ? (sub.exams as ExamId[]) : [],
                chapters: rawChapters.map((ch) => ({
                  id: String(ch.id),
                  subjectId: id,
                  slug: String(ch.slug ?? ch.id),
                  title: {
                    en: String(ch.title ?? ch.id),
                    hi: String(ch.titleHi ?? ch.title ?? ch.id),
                  },
                  blurb: String(ch.blurb ?? ''),
                  outline: Array.isArray(ch.outline) ? (ch.outline as string[]) : [],
                  minutes: Number(ch.minutes ?? 10),
                  attempts: 0,
                  accuracy: undefined,
                  exams: Array.isArray(ch.exams) ? (ch.exams as ExamId[]) : [],
                  isFree: Boolean(ch.isFree),
                })),
              }
            })
            setSubjects(mappedSubjects)
          }

          if (Array.isArray(payload.questions)) {
            const apiQuestions: Question[] = payload.questions
              .filter((q) => q && q.chapterId)
              .map((q) => ({
                id: String(q.id),
                subjectId: String(q.subjectId) as SubjectId,
                chapterId: String(q.chapterId),
                difficulty: (q.difficulty as Difficulty) ?? 'Medium',
                exams: Array.isArray(q.exams) ? (q.exams as ExamId[]) : undefined,
                prompt: {
                  en: String(q.prompt ?? q.promptEn ?? ''),
                  hi: String(q.promptHi ?? q.prompt ?? ''),
                },
                options: {
                  en: Array.isArray(q.optionsEn) ? (q.optionsEn as string[]) : [],
                  hi: Array.isArray(q.optionsHi)
                    ? (q.optionsHi as string[])
                    : Array.isArray(q.optionsEn)
                      ? (q.optionsEn as string[])
                      : [],
                },
                correct: Number(q.correct ?? 0),
                explanation: {
                  en: String(q.explanationEn ?? ''),
                  hi: String(q.explanationHi ?? q.explanationEn ?? ''),
                },
              }))
            setQuestions(apiQuestions)
            try {
              localStorage.setItem(SHARED_QUESTIONS_KEY, JSON.stringify(apiQuestions))
            } catch {
              /* ignore */
            }
          }

          if (Array.isArray(payload.notes)) {
            const apiNotes: ChapterNote[] = payload.notes.map((n) => ({
              id: String(n.id),
              subjectId: String(n.subjectId) as SubjectId,
              chapterId: String(n.chapterId),
              exams: Array.isArray(n.exams) ? (n.exams as ExamId[]) : [],
              title: String(n.titleEn ?? n.title ?? ''),
              titleHi: String(n.titleHi ?? n.titleEn ?? ''),
              summary: String(n.contentEn ?? n.summary ?? ''),
              summaryHi: String(n.contentHi ?? n.contentEn ?? ''),
              sections: Array.isArray(n.sections) ? (n.sections as ChapterNoteSection[]) : [],
              keyPoints: Array.isArray(n.keyPointsEn) ? (n.keyPointsEn as string[]) : [],
              keyPointsHi: Array.isArray(n.keyPointsHi) ? (n.keyPointsHi as string[]) : [],
              shortcuts: Array.isArray(n.shortcuts) ? (n.shortcuts as ChapterNoteShortcut[]) : [],
              formulas: Array.isArray(n.formulas)
                ? (n.formulas as Array<{ label: string; expr: string }>)
                : [],
              isFree: Boolean(n.isFree),
              sourceFile: n.sourceFilename ? String(n.sourceFilename) : undefined,
            }))
            setChapterNotes(apiNotes)
            try {
              localStorage.setItem(SHARED_NOTES_KEY, JSON.stringify(apiNotes))
            } catch {
              /* ignore */
            }
          }

          if (Array.isArray(payload.mocks)) {
            const apiMocks: MockPaper[] = payload.mocks.map((m) => {
              const sections = normalizeMockSections(
                Array.isArray(m.sections) ? m.sections : m.sectionDetails,
              )
              return {
                id: String(m.id),
                title: String(m.title ?? m.id),
                exam: String(m.exam ?? '') as ExamId,
                kind: ((m.kind as MockKind) ?? 'Mini'),
                durationMinutes: resolveMockDurationMinutes(
                  m.durationMinutes ?? m.duration ?? m.minutes,
                  sections,
                ),
                status: ((m.learnerStatus as MockStatus) ?? 'available'),
                opensOn: m.opensOn ? String(m.opensOn) : undefined,
                submittedOn: m.submittedOn ? String(m.submittedOn) : undefined,
                scoreLabel: m.scoreLabel ? String(m.scoreLabel) : undefined,
                description: String(m.descriptionEn ?? ''),
                descriptionHi: String(m.descriptionHi ?? m.descriptionEn ?? ''),
                sections,
              }
            })
            setMockPapers(apiMocks)
          }

          setIsLiveDb(true)
          setLoading(false)
          return
        }
      } catch {
        // Fall back to empty/shared browser state if platform endpoint is unreachable
      }

      setExams(readRuntimeExams())
      setQuestions(readSharedQuestions())
      setChapterNotes(readSharedNotes())
      setLoading(false)
      return
    }

    // 2. Live Supabase synchronization — strictly DB-driven with zero seed fallbacks
    setLoading(true)
    try {
      const [
        subjectsRes,
        chaptersRes,
        questionsRes,
        mocksRes,
        examsRes,
        notesRes,
        razorpayRes,
      ] = await Promise.all([
        supabase
          .from('subjects')
          .select('*')
          .eq('status', 'Published')
          .order('sort_order', { ascending: true }),
        supabase
          .from('chapters')
          .select('*')
          .eq('status', 'Published')
          .order('sort_order', { ascending: true }),
        fetchAllPublishedQuestions(),
        supabase.from('mock_tests').select('*').eq('status', 'Published'),
        supabase
          .from('exams')
          .select('*')
          .eq('status', 'Published')
          .order('sort_order', { ascending: true }),
        supabase.from('chapter_notes').select('*').eq('status', 'Published'),
        supabase.rpc('get_public_razorpay_config'),
      ])

      if (!examsRes.error && Array.isArray(examsRes.data)) {
        const dbExams: ExamConfig[] = examsRes.data.map((row) => ({
          id: row.id as ExamId,
          label: row.label,
          shortLabel: row.short_label,
          tagline: row.tagline_en,
          taglineHi: row.tagline_hi,
          targetDisplay: row.target_display,
          targetDate: row.target_date,
          daysToExam: Number(row.days_to_exam ?? 0),
          subjects: Array.isArray(row.subjects) ? (row.subjects as SubjectId[]) : [],
          paperPattern: {
            questionsCount: Number(row.questions_count ?? 0),
            durationMinutes: Number(row.duration_minutes ?? 0),
            sectionsCount: Number(row.sections_count ?? 0),
            positiveMarks: Number(row.positive_marks ?? 2),
            negativeMarks: Number(row.negative_marks ?? 0.5),
          },
        }))
        setExams(dbExams)
        try {
          localStorage.setItem(SHARED_EXAMS_KEY, JSON.stringify(dbExams))
        } catch {
          /* ignore */
        }
      }

      if (
        !subjectsRes.error &&
        Array.isArray(subjectsRes.data) &&
        !chaptersRes.error &&
        Array.isArray(chaptersRes.data)
      ) {
        const chaptersBySubject = new Map<string, Chapter[]>()
        for (const ch of chaptersRes.data) {
          const list = chaptersBySubject.get(ch.subject_id) ?? []
          list.push({
            id: ch.id,
            subjectId: ch.subject_id as SubjectId,
            slug: ch.slug,
            title: { en: ch.title_en, hi: ch.title_hi },
            blurb: ch.blurb,
            outline: Array.isArray(ch.outline) ? (ch.outline as string[]) : [],
            minutes: ch.minutes ?? 10,
            attempts: 0,
            accuracy: undefined,
            exams: Array.isArray(ch.exams) ? (ch.exams as ExamId[]) : [],
            isFree: Boolean(ch.is_free),
          })
          chaptersBySubject.set(ch.subject_id, list)
        }

        const mappedSubjects: Subject[] = subjectsRes.data.map((sub) => {
          const id = sub.id as SubjectId
          return {
            id,
            slug: sub.slug || id,
            name: { en: sub.name_en, hi: sub.name_hi },
            short: sub.short || sub.name_en,
            code: sub.code || String(id).slice(0, 2).toUpperCase(),
            tint: resolveSubjectTint(typeof sub.tint === 'string' ? sub.tint : null, id),
            tagline: sub.tagline || '',
            description: sub.description || '',
            paperSection: sub.paper_section || sub.name_en,
            accuracy: 0,
            exams: Array.isArray(sub.exams) ? (sub.exams as ExamId[]) : [],
            chapters: chaptersBySubject.get(id) ?? [],
          }
        })
        setSubjects(mappedSubjects)
        setIsLiveDb(true)
      }

      if (!questionsRes.error && Array.isArray(questionsRes.data)) {
        const dbQuestions: Question[] = questionsRes.data.map((q) => ({
          id: q.id,
          subjectId: q.subject_id as SubjectId,
          chapterId: q.chapter_id,
          difficulty: (q.difficulty as Difficulty) ?? 'Medium',
          exams: Array.isArray(q.exams) ? (q.exams as ExamId[]) : undefined,
          prompt: { en: q.prompt_en, hi: q.prompt_hi },
          options: {
            en: Array.isArray(q.options_en) ? (q.options_en as string[]) : [],
            hi: Array.isArray(q.options_hi) ? (q.options_hi as string[]) : [],
          },
          correct: q.correct_index ?? 0,
          explanation: { en: q.explanation_en, hi: q.explanation_hi },
        }))
        setQuestions(dbQuestions)
        try {
          localStorage.setItem(SHARED_QUESTIONS_KEY, JSON.stringify(dbQuestions))
        } catch {
          /* ignore */
        }
      }

      if (!mocksRes.error && Array.isArray(mocksRes.data)) {
        const dbMocks: MockPaper[] = mocksRes.data.map((m) => {
          const sections = normalizeMockSections(m.sections)
          return {
            id: m.id,
            title: m.title,
            exam: m.exam as ExamId,
            kind: (m.kind as MockKind) ?? 'Mini',
            durationMinutes: resolveMockDurationMinutes(m.duration_minutes, sections),
            status: (m.learner_status as MockStatus) ?? 'available',
            opensOn: m.opens_on ?? undefined,
            submittedOn: m.submitted_on ?? undefined,
            scoreLabel: m.score_label ?? undefined,
            description: m.description_en ?? '',
            descriptionHi: m.description_hi ?? '',
            sections,
          }
        })
        setMockPapers(dbMocks)
      }

      if (!notesRes.error && Array.isArray(notesRes.data)) {
        const dbNotes: ChapterNote[] = notesRes.data.map((n) => ({
          id: n.id,
          subjectId: n.subject_id as SubjectId,
          chapterId: n.chapter_id,
          exams: Array.isArray(n.exams) ? (n.exams as ExamId[]) : [],
          title: n.title_en || n.title || '',
          titleHi: n.title_hi || n.title_en || n.title || '',
          summary: n.content_en || n.summary || '',
          summaryHi: n.content_hi || n.summary_hi || '',
          sections: Array.isArray(n.sections) ? (n.sections as ChapterNoteSection[]) : [],
          keyPoints: Array.isArray(n.key_points_en) ? (n.key_points_en as string[]) : Array.isArray(n.key_points) ? (n.key_points as string[]) : [],
          keyPointsHi: Array.isArray(n.key_points_hi) ? (n.key_points_hi as string[]) : [],
          shortcuts: Array.isArray(n.shortcuts) ? (n.shortcuts as ChapterNoteShortcut[]) : [],
          formulas: Array.isArray(n.formulas)
            ? (n.formulas as Array<{ label: string; expr: string }>)
            : [],
          isFree: Boolean(n.is_free),
          sourceFile: n.source_filename ?? n.source_file ?? undefined,
        }))
        setChapterNotes(dbNotes)
        try {
          localStorage.setItem(SHARED_NOTES_KEY, JSON.stringify(dbNotes))
        } catch {
          /* ignore */
        }
      }

      if (!razorpayRes.error && razorpayRes.data) {
        const rp = razorpayRes.data as Record<string, unknown>
        setRazorpayConfig({
          enabled: Boolean(rp.enabled),
          mode: rp.mode === 'live' ? 'live' : 'test',
          keyId: String(rp.keyId ?? ''),
          currency: String(rp.currency ?? 'INR'),
          brandName: String(rp.brandName ?? 'SabPadho'),
          checkoutDescription: String(rp.checkoutDescription ?? ''),
          themeColor: String(rp.themeColor ?? '#5b4585'),
          supportEmail: String(rp.supportEmail ?? ''),
        })
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onStorage = (e: StorageEvent) => {
      if (
        e.key === SHARED_QUESTIONS_KEY ||
        e.key === SHARED_EXAMS_KEY ||
        e.key === SHARED_NOTES_KEY
      ) {
        void refresh()
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [refresh])

  const subjectById = useMemo(() => {
    const map = {} as Record<SubjectId, Subject>
    for (const s of subjects) {
      map[s.id] = s
    }
    return map
  }, [subjects])

  const allChapters = useMemo(() => subjects.flatMap((s) => s.chapters), [subjects])

  const questionMap = useMemo(() => {
    const map = new Map<string, Question>()
    for (const q of questions) map.set(q.id, q)
    return map
  }, [questions])

  const findSubject = useCallback(
    (slug: string) => subjects.find((s) => s.slug === slug),
    [subjects],
  )

  const findChapter = useCallback(
    (subjectSlug: string, chapterSlug: string) => {
      const subject = findSubject(subjectSlug)
      const chapter = subject?.chapters.find((c) => c.slug === chapterSlug)
      if (!subject || !chapter) return undefined
      return { subject, chapter }
    },
    [findSubject],
  )

  const chapterById = useCallback(
    (id: string) => allChapters.find((c) => c.id === id),
    [allChapters],
  )

  const questionsForChapter = useCallback(
    (chapterId: string) => questions.filter((q) => q.chapterId === chapterId),
    [questions],
  )

  const questionsForSubject = useCallback(
    (subjectId: SubjectId) => questions.filter((q) => q.subjectId === subjectId),
    [questions],
  )

  const questionById = useCallback((id: string) => questionMap.get(id), [questionMap])

  const getMock = useCallback(
    (id: string) => mockPapers.find((m) => m.id === id),
    [mockPapers],
  )

  const getExam = useCallback(
    (examId: ExamId) => getExamConfig(examId, exams),
    [exams],
  )

  const notesForChapter = useCallback(
    (chapterId: string) => chapterNotes.filter((n) => n.chapterId === chapterId),
    [chapterNotes],
  )

  const subjectsForExam = useCallback(
    (exam: ExamId) => {
      if (!exam) return subjects
      const matched = subjects.filter((s) => s.exams.length === 0 || s.exams.includes(exam))
      return matched.length > 0 ? matched : subjects
    },
    [subjects],
  )

  const mocksForExam = useCallback(
    (exam: ExamId) => {
      if (!exam) return mockPapers
      return mockPapers.filter((m) => !m.exam || m.exam === exam)
    },
    [mockPapers],
  )

  const partitionSubjectsByExam = useCallback(
    (exam: ExamId) => {
      if (!exam) return { preferred: subjects, other: [] as Subject[] }
      const preferred: Subject[] = []
      const other: Subject[] = []
      for (const s of subjects) {
        if (s.exams.length === 0 || s.exams.includes(exam)) {
          preferred.push(s)
        } else {
          other.push(s)
        }
      }
      return preferred.length > 0 ? { preferred, other } : { preferred: subjects, other: [] }
    },
    [subjects],
  )

  const partitionMocksByExam = useCallback(
    (exam: ExamId) => {
      if (!exam) return { preferred: mockPapers, other: [] as MockPaper[] }
      const preferred: MockPaper[] = []
      const other: MockPaper[] = []
      for (const m of mockPapers) {
        if (!m.exam || m.exam === exam) {
          preferred.push(m)
        } else {
          other.push(m)
        }
      }
      return { preferred, other }
    },
    [mockPapers],
  )

  const isPlayableMock = useCallback(
    (id: string) => {
      const m = mockPapers.find((paper) => paper.id === id)
      return Boolean(
        m &&
          m.status !== 'scheduled' &&
          m.sections.some((sec) =>
            (sec.questionIds ?? []).some((qid) => questionMap.has(qid)),
          ),
      )
    },
    [mockPapers, questionMap],
  )

  const isChapterFree = useCallback((chapter: Chapter) => Boolean(chapter.isFree), [])

  const value = useMemo<CatalogValue>(
    () => ({
      loading,
      isLiveDb,
      exams,
      getExam,
      subjects,
      subjectById,
      allChapters,
      questions,
      chapterNotes,
      notesForChapter,
      mockPapers,
      razorpayConfig,
      findSubject,
      findChapter,
      chapterById,
      questionsForChapter,
      questionsForSubject,
      questionById,
      getMock,
      subjectsForExam,
      mocksForExam,
      partitionSubjectsByExam,
      partitionMocksByExam,
      isPlayableMock,
      isChapterFree,
      refresh,
    }),
    [
      loading,
      isLiveDb,
      exams,
      getExam,
      subjects,
      subjectById,
      allChapters,
      questions,
      chapterNotes,
      notesForChapter,
      mockPapers,
      razorpayConfig,
      findSubject,
      findChapter,
      chapterById,
      questionsForChapter,
      questionsForSubject,
      questionById,
      getMock,
      subjectsForExam,
      mocksForExam,
      partitionSubjectsByExam,
      partitionMocksByExam,
      isPlayableMock,
      isChapterFree,
      refresh,
    ],
  )

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export function useCatalog() {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error('useCatalog must be used inside CatalogProvider')
  return ctx
}
