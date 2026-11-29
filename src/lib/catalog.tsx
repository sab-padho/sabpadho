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
import {
  subjects as seedSubjects,
  type Chapter,
  type Subject,
  type SubjectId,
} from '../data/subjects'
import { questionBank as seedQuestions } from '../data/questions'
import type { Question, Difficulty } from '../data/question-types'
import { mockPapers as seedMocks, type MockPaper, type MockKind, type MockStatus } from '../data/mocks'
import {
  EXAM_OPTIONS,
  SHARED_EXAMS_KEY,
  getExamConfig,
  isValidExam,
  readRuntimeExams,
  type ExamConfig,
  type ExamId,
} from '../data/exams'

export type ChapterNote = {
  id: string
  subjectId: SubjectId
  chapterId: string
  exams: ExamId[]
  title: string
  titleHi?: string
  summary: string
  summaryHi?: string
  keyPoints: string[]
  keyPointsHi?: string[]
  formulas?: Array<{ label: string; expr: string }>
  isFree?: boolean
  sourceFile?: string
}

export const SHARED_QUESTIONS_KEY = 'sabpadho-shared-questions-v1'
export const SHARED_NOTES_KEY = 'sabpadho-shared-notes-v1'

type CatalogValue = {
  exams: ExamConfig[]
  getExam: (examId?: string | null) => ExamConfig
  subjects: Subject[]
  allChapters: Chapter[]
  questions: Question[]
  mockPapers: MockPaper[]
  chapterNotes: ChapterNote[]
  loading: boolean
  liveFromSupabase: boolean
  refresh: () => Promise<void>
  findSubject: (slug: string) => Subject | undefined
  findChapter: (subjectSlug: string, chapterSlug: string) => { subject: Subject; chapter: Chapter } | undefined
  chapterById: (id: string) => Chapter | undefined
  subjectById: Record<SubjectId, Subject>
  questionsForChapter: (chapterId: string) => Question[]
  questionsForSubject: (subjectId: SubjectId) => Question[]
  questionById: (id: string) => Question | undefined
  notesForChapter: (chapterId: string) => ChapterNote[]
  getMock: (id: string) => MockPaper | undefined
  isPlayableMock: (id: string) => boolean
  isChapterFree: (chapter: Chapter) => boolean
  partitionSubjectsByExam: (exam: ExamId) => { preferred: Subject[]; others: Subject[] }
  partitionMocksByExam: (exam: ExamId) => { preferred: MockPaper[]; others: MockPaper[] }
}

const CatalogContext = createContext<CatalogValue | null>(null)

function readSharedQuestions(): Question[] {
  try {
    const raw = localStorage.getItem(SHARED_QUESTIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Question[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function coerceString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val
  if (val && typeof val === 'object' && 'en' in val && typeof (val as { en: unknown }).en === 'string') {
    return (val as { en: string }).en
  }
  return fallback
}

function coerceStringHi(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val
  if (val && typeof val === 'object' && 'hi' in val && typeof (val as { hi: unknown }).hi === 'string') {
    return (val as { hi: string }).hi
  }
  return fallback
}

function readSharedNotes(): ChapterNote[] {
  try {
    const raw = localStorage.getItem(SHARED_NOTES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>
    if (!Array.isArray(parsed)) return []
    return parsed.map((n, idx) => ({
      id: String(n.id || `note-${idx}`),
      subjectId: String(n.subjectId || 'maths'),
      chapterId: String(n.chapterId || ''),
      exams: Array.isArray(n.exams) ? n.exams.filter(isValidExam) : ['SSC CGL'],
      title: coerceString(n.title ?? n.titleEn, 'Study Notes'),
      titleHi: coerceStringHi(n.title ?? n.titleHi, coerceString(n.titleHi)),
      summary: coerceString(n.summary ?? n.content ?? n.contentEn),
      summaryHi: coerceStringHi(n.content ?? n.summaryHi, coerceString(n.contentHi)),
      keyPoints: Array.isArray(n.keyPoints)
        ? n.keyPoints.map(String)
        : Array.isArray(n.keyPointsEn)
          ? n.keyPointsEn.map(String)
          : [],
      keyPointsHi: Array.isArray(n.keyPointsHi) ? n.keyPointsHi.map(String) : undefined,
      formulas: Array.isArray(n.formulas)
        ? (n.formulas as Array<{ label: string; expr: string }>)
        : undefined,
      isFree: typeof n.isFree === 'boolean' ? n.isFree : true,
      sourceFile: typeof n.sourceFile === 'string' ? n.sourceFile : undefined,
    }))
  } catch {
    return []
  }
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [exams, setExams] = useState<ExamConfig[]>(readRuntimeExams)
  const [subjects, setSubjects] = useState<Subject[]>(seedSubjects)
  const [questions, setQuestions] = useState<Question[]>(() => {
    const shared = readSharedQuestions()
    const existingIds = new Set(shared.map((item) => item.id))
    return [...shared, ...seedQuestions.filter((item) => !existingIds.has(item.id))]
  })
  const [mockPapers, setMockPapers] = useState<MockPaper[]>(seedMocks)
  const [chapterNotes, setChapterNotes] = useState<ChapterNote[]>(readSharedNotes)
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured)
  const [liveFromSupabase, setLiveFromSupabase] = useState<boolean>(false)

  const refresh = useCallback(async () => {
    const sharedQs = readSharedQuestions()
    const sharedNotes = readSharedNotes()
    let platformSynced = false

    // 1. Live sync from Platform Backend API (/api/platform/catalog shared with Admin Portal)
    try {
      const res = await fetch('/api/platform/catalog', { cache: 'no-store' })
      if (res.ok) {
        const payload = await res.json()
        if (payload && payload.hydrated) {
          platformSynced = true

          if (Array.isArray(payload.exams) && payload.exams.length > 0) {
            const mappedExams: ExamConfig[] = payload.exams.map((e: Record<string, unknown>) => ({
              id: String(e.id),
              label: String(e.label || e.id),
              shortLabel: String(e.shortLabel || e.id),
              tagline: String(e.tagline || ''),
              taglineHi: String(e.taglineHi || e.tagline || ''),
              targetDisplay: String(e.targetDisplay || e.id),
              targetDate: String(e.targetDate || '2027'),
              daysToExam: Number(e.daysToExam) || 90,
              subjects: Array.isArray(e.subjects) ? e.subjects.map(String) : ['maths', 'reasoning'],
              questionsCount: Number(e.questionsCount) || 100,
              durationMinutes: Number(e.durationMinutes) || 60,
              sectionsCount: Number(e.sectionsCount) || 4,
              positiveMarks: Number(e.positiveMarks ?? 2),
              negativeMarks: Number(e.negativeMarks ?? 0.5),
              status: 'Published',
            }))
            setExams(mappedExams)
            try {
              localStorage.setItem(SHARED_EXAMS_KEY, JSON.stringify(mappedExams))
            } catch {
              /* ignore */
            }
          }

          if (Array.isArray(payload.subjects) && payload.subjects.length > 0) {
            const mappedSubjects: Subject[] = payload.subjects.map((s: Record<string, unknown>) => {
              const id = String(s.id)
              const fallback = seedSubjects.find((item) => item.id === id)
              const rawChapters = Array.isArray(s.chapters) ? s.chapters : []
              const chapters: Chapter[] = rawChapters.map((c: Record<string, unknown>) => {
                const cid = String(c.id)
                const fallbackCh = fallback?.chapters.find((fc) => fc.id === cid)
                return {
                  id: cid,
                  subjectId: id,
                  slug: String(c.slug || cid.replace(`${id}-`, '')),
                  title: {
                    en: String(c.titleEn || c.title || fallbackCh?.title.en || cid),
                    hi: String(c.titleHi || c.titleEn || c.title || fallbackCh?.title.hi || cid),
                  },
                  blurb: String(c.blurb || fallbackCh?.blurb || 'Structured concepts, shortcuts, and exam-pattern questions.'),
                  outline:
                    Array.isArray(c.outline) && c.outline.length > 0
                      ? c.outline.map(String)
                      : fallbackCh?.outline ?? ['Core fundamentals & definitions', 'Standard exam traps & speed shortcuts', 'Worked previous-year archetypes'],
                  attempts: typeof c.attempts === 'number' ? c.attempts : (fallbackCh?.attempts ?? null),
                  accuracy: typeof c.accuracy === 'number' ? c.accuracy : (fallbackCh?.accuracy ?? null),
                  minutes: Number(c.minutes) || fallbackCh?.minutes || 12,
                  isFree: typeof c.isFree === 'boolean' ? c.isFree : Boolean(fallbackCh?.isFree),
                  exams: Array.isArray(c.exams) ? c.exams.filter(isValidExam) : fallbackCh?.exams,
                  notesMarkdown: typeof c.notesMarkdown === 'string' ? c.notesMarkdown : fallbackCh?.notesMarkdown,
                }
              })
              return {
                id,
                slug: String(s.slug || fallback?.slug || id),
                name: {
                  en: String(s.name || s.nameEn || fallback?.name.en || id),
                  hi: String(s.nameHi || s.name || fallback?.name.hi || id),
                },
                short: String(s.short || fallback?.short || s.name || id),
                code: String(s.code || fallback?.code || id.slice(0, 2).toUpperCase()),
                tint: ((s.tint as Subject['tint']) || fallback?.tint || 'violet'),
                tagline: String(s.tagline || fallback?.tagline || `${s.name} preparation`),
                description: String(s.description || fallback?.description || ''),
                chapters,
                accuracy: Number(s.accuracy) || fallback?.accuracy || 72,
                paperSection: String(s.section || s.paperSection || fallback?.paperSection || s.name),
                exams: Array.isArray(s.exams) ? s.exams.filter(isValidExam) : fallback?.exams,
              }
            })
            setSubjects(mappedSubjects)
          }

          if (Array.isArray(payload.questions)) {
            const apiQuestions: Question[] = payload.questions
              .filter((q: Record<string, unknown>) => Array.isArray(q.optionsEn) && q.optionsEn.length >= 2)
              .map((q: Record<string, unknown>) => {
                const optsEn = (q.optionsEn as unknown[]).map(String)
                const optsHi =
                  Array.isArray(q.optionsHi) && q.optionsHi.length === optsEn.length
                    ? q.optionsHi.map(String)
                    : optsEn
                return {
                  id: String(q.id),
                  subjectId: String(q.subjectId || 'maths'),
                  chapterId: String(q.chapterId || 'maths-percentages'),
                  difficulty: ((q.difficulty as Difficulty) || 'Medium'),
                  prompt: {
                    en: String(q.prompt || q.promptEn || ''),
                    hi: String(q.promptHi || q.prompt || q.promptEn || ''),
                  },
                  options: { en: optsEn, hi: optsHi },
                  correct: Number(q.correct ?? 0),
                  explanation: {
                    en: String(q.explanationEn || 'Verified solution.'),
                    hi: String(q.explanationHi || q.explanationEn || 'सत्यापित समाधान।'),
                  },
                  exams: Array.isArray(q.exams) ? q.exams.filter(isValidExam) : undefined,
                }
              })
            const apiIds = new Set(apiQuestions.map((q) => q.id))
            setQuestions([...apiQuestions, ...seedQuestions.filter((q) => !apiIds.has(q.id))])
          }

          if (Array.isArray(payload.notes)) {
            const apiNotes: ChapterNote[] = payload.notes.map((n: Record<string, unknown>) => ({
              id: String(n.id),
              subjectId: String(n.subjectId || 'maths'),
              chapterId: String(n.chapterId || ''),
              exams: Array.isArray(n.exams) ? n.exams.filter(isValidExam) : ['SSC CGL'],
              title: String(n.titleEn || n.title || 'Chapter Notes'),
              titleHi: String(n.titleHi || n.titleEn || n.title || ''),
              summary: String(n.contentEn || n.summary || ''),
              summaryHi: String(n.contentHi || n.contentEn || n.summary || ''),
              keyPoints: Array.isArray(n.keyPointsEn)
                ? n.keyPointsEn.map(String)
                : Array.isArray(n.keyPoints)
                  ? n.keyPoints.map(String)
                  : [],
              keyPointsHi: Array.isArray(n.keyPointsHi) ? n.keyPointsHi.map(String) : undefined,
              formulas: Array.isArray(n.formulas)
                ? (n.formulas as Array<{ label: string; expr: string }>)
                : undefined,
              isFree: typeof n.isFree === 'boolean' ? n.isFree : true,
              sourceFile: typeof n.sourceFilename === 'string' ? n.sourceFilename : undefined,
            }))
            setChapterNotes(apiNotes)
          }

          if (Array.isArray(payload.mocks) && payload.mocks.length > 0) {
            const apiMocks: MockPaper[] = payload.mocks.map((m: Record<string, unknown>) => {
              const id = String(m.id)
              const fallbackMock = seedMocks.find((sm) => sm.id === id)
              const rawSections = Array.isArray(m.sectionDetails) ? m.sectionDetails : fallbackMock?.sections
              return {
                id,
                title: String(m.title),
                exam: isValidExam(m.exam) ? m.exam : (fallbackMock?.exam ?? 'SSC CGL'),
                kind: ((m.kind as MockKind) || fallbackMock?.kind || 'Full length'),
                status: ((m.learnerStatus as MockStatus) || fallbackMock?.status || 'available'),
                durationMinutes: Number(m.minutes || m.durationMinutes || fallbackMock?.durationMinutes || 60),
                sections:
                  rawSections && rawSections.length > 0
                    ? rawSections
                    : [
                        {
                          id: 'general',
                          name: 'Combined Paper',
                          subjectIds: ['maths', 'reasoning'],
                          questionIds: [],
                          patternQuestions: Number(m.questions || 100),
                        },
                      ],
                description: String(
                  m.descriptionEn ||
                    fallbackMock?.description ||
                    `${m.questions || 100} questions · ${m.minutes || 60} minutes timed paper.`,
                ),
                descriptionHi: String(
                  m.descriptionHi ||
                    fallbackMock?.descriptionHi ||
                    `${m.questions || 100} प्रश्न · ${m.minutes || 60} मिनट समयबद्ध प्रश्नपत्र।`,
                ),
                opensOn: typeof m.opensOn === 'string' && m.opensOn ? m.opensOn : fallbackMock?.opensOn,
                submittedOn: fallbackMock?.submittedOn,
                scoreLabel: fallbackMock?.scoreLabel,
                pattern:
                  fallbackMock?.pattern ?? {
                    questions: Number(m.questions || 100),
                    marks: Number(m.totalMarks || Number(m.questions || 100) * 2),
                  },
              }
            })
            const apiMockIds = new Set(apiMocks.map((m) => m.id))
            setMockPapers([...apiMocks, ...seedMocks.filter((sm) => !apiMockIds.has(sm.id))])
          }
        }
      }
    } catch {
      /* Platform API not reachable (e.g. static hosting) — fall through to Supabase / localStorage */
    }

    if (!supabase) {
      if (!platformSynced) {
        setExams(readRuntimeExams())
        const existingIds = new Set(sharedQs.map((item) => item.id))
        setQuestions([...sharedQs, ...seedQuestions.filter((item) => !existingIds.has(item.id))])
        setChapterNotes(sharedNotes)
      }
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const [examsRes, subRes, chRes, qRes, mockRes, noteRes] = await Promise.all([
        supabase.from('exams').select('*').eq('status', 'Published').order('sort_order', { ascending: true }),
        supabase.from('subjects').select('*').eq('status', 'Published').order('sort_order', { ascending: true }),
        supabase.from('chapters').select('*').eq('status', 'Published').order('sort_order', { ascending: true }),
        supabase.from('questions').select('*').eq('status', 'Published').order('created_at', { ascending: false }),
        supabase.from('mock_tests').select('*').eq('status', 'Published').order('updated_at', { ascending: false }),
        supabase.from('chapter_notes').select('*').eq('status', 'Published').order('created_at', { ascending: false }),
      ])

      if (!examsRes.error && examsRes.data && examsRes.data.length > 0) {
        const dbExams: ExamConfig[] = examsRes.data.map((row) => ({
          id: row.id,
          label: row.label,
          shortLabel: row.short_label || row.id,
          tagline: row.tagline_en || '',
          taglineHi: row.tagline_hi || row.tagline_en || '',
          targetDisplay: row.target_display || row.id,
          targetDate: row.target_date || '2027',
          daysToExam: row.days_to_exam ?? 90,
          subjects: Array.isArray(row.subjects) ? row.subjects.map(String) : ['maths', 'reasoning'],
          questionsCount: row.questions_count ?? 100,
          durationMinutes: row.duration_minutes ?? 60,
          sectionsCount: row.sections_count ?? 4,
          positiveMarks: Number(row.positive_marks ?? 2),
          negativeMarks: Number(row.negative_marks ?? 0.5),
          status: 'Published',
        }))
        setExams(dbExams)
        setLiveFromSupabase(true)
      }

      if (!subRes.error && subRes.data && subRes.data.length > 0 && !chRes.error && chRes.data) {
        const chaptersBySub = new Map<string, Chapter[]>()
        for (const row of chRes.data) {
          const subjectId = String(row.subject_id)
          const ch: Chapter = {
            id: row.id,
            subjectId,
            slug: row.slug,
            title: { en: row.title_en, hi: row.title_hi || row.title_en },
            blurb: row.blurb || '',
            outline: Array.isArray(row.outline) ? row.outline : [],
            attempts: row.attempts ?? null,
            accuracy: row.accuracy ?? null,
            minutes: row.minutes ?? 10,
            isFree: Boolean(row.is_free),
            exams: Array.isArray(row.exams) ? row.exams.filter(isValidExam) : undefined,
            notesMarkdown: row.notes_markdown || undefined,
          }
          const list = chaptersBySub.get(subjectId) ?? []
          list.push(ch)
          chaptersBySub.set(subjectId, list)
        }

        const mappedSubjects: Subject[] = subRes.data.map((row) => {
          const id = String(row.id)
          const fallback = seedSubjects.find((s) => s.id === id)
          return {
            id,
            slug: row.slug,
            name: { en: row.name_en, hi: row.name_hi || row.name_en },
            short: row.short,
            code: row.code,
            tint: (row.tint as Subject['tint']) || fallback?.tint || 'violet',
            tagline: row.tagline || fallback?.tagline || '',
            description: row.description || fallback?.description || '',
            chapters: chaptersBySub.get(id) ?? fallback?.chapters ?? [],
            accuracy: row.accuracy ?? fallback?.accuracy ?? 70,
            paperSection: row.paper_section || fallback?.paperSection || row.name_en,
            exams: Array.isArray(row.exams) ? row.exams.filter(isValidExam) : fallback?.exams,
          }
        })
        setSubjects(mappedSubjects)
        setLiveFromSupabase(true)
      }

      if (!qRes.error && qRes.data && qRes.data.length > 0) {
        const dbQuestions: Question[] = qRes.data.map((row) => {
          const optsEn = Array.isArray(row.options_en) ? row.options_en.map(String) : []
          const optsHi =
            Array.isArray(row.options_hi) && row.options_hi.length === optsEn.length
              ? row.options_hi.map(String)
              : optsEn
          return {
            id: row.id,
            subjectId: String(row.subject_id),
            chapterId: row.chapter_id,
            difficulty: (row.difficulty as Difficulty) || 'Medium',
            prompt: { en: row.prompt_en, hi: row.prompt_hi || row.prompt_en },
            options: { en: optsEn, hi: optsHi },
            correct: Number(row.correct_index) || 0,
            explanation: {
              en: row.explanation_en || '',
              hi: row.explanation_hi || row.explanation_en || '',
            },
            exams: Array.isArray(row.exams) ? row.exams.filter(isValidExam) : undefined,
          }
        })
        const dbIds = new Set(dbQuestions.map((q) => q.id))
        setQuestions([...dbQuestions, ...seedQuestions.filter((q) => !dbIds.has(q.id))])
        setLiveFromSupabase(true)
      } else if (!platformSynced && sharedQs.length > 0) {
        const existingIds = new Set(sharedQs.map((item) => item.id))
        setQuestions([...sharedQs, ...seedQuestions.filter((item) => !existingIds.has(item.id))])
      }

      if (!mockRes.error && mockRes.data && mockRes.data.length > 0) {
        const dbMocks: MockPaper[] = mockRes.data.map((row) => ({
          id: row.id,
          title: row.title,
          exam: isValidExam(row.exam) ? row.exam : 'SSC CGL',
          kind: (row.kind as MockKind) || 'Mini',
          status: (row.learner_status as MockStatus) || 'available',
          durationMinutes: row.duration_minutes ?? 60,
          sections: Array.isArray(row.sections) ? row.sections : [],
          description: row.description_en || '',
          descriptionHi: row.description_hi || row.description_en || '',
          opensOn: row.opens_on ?? undefined,
          submittedOn: row.submitted_on ?? undefined,
          scoreLabel: row.score_label ?? undefined,
          pattern:
            row.total_questions &&
            (!Array.isArray(row.sections) ||
              row.sections.every((s: { questionIds?: string[] }) => !s.questionIds?.length))
              ? {
                  questions: row.total_questions,
                  marks: row.total_marks || row.total_questions * 2,
                }
              : undefined,
        }))
        const dbIds = new Set(dbMocks.map((m) => m.id))
        setMockPapers([...dbMocks, ...seedMocks.filter((m) => !dbIds.has(m.id))])
        setLiveFromSupabase(true)
      }

      if (!noteRes.error && noteRes.data && noteRes.data.length > 0) {
        const dbNotes: ChapterNote[] = noteRes.data.map((row) => ({
          id: row.id,
          subjectId: String(row.subject_id),
          chapterId: row.chapter_id,
          exams: Array.isArray(row.exams) ? row.exams.filter(isValidExam) : ['SSC CGL'],
          title: row.title,
          summary: row.summary || '',
          keyPoints: Array.isArray(row.key_points) ? row.key_points.map(String) : [],
          sourceFile: row.source_file ?? undefined,
        }))
        setChapterNotes([...dbNotes, ...sharedNotes])
      } else if (!platformSynced) {
        setChapterNotes(sharedNotes)
      }
    } catch {
      /* Graceful fallback */
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === SHARED_QUESTIONS_KEY ||
        event.key === SHARED_NOTES_KEY ||
        event.key === SHARED_EXAMS_KEY
      ) {
        void refresh()
      }
    }
    const onFocus = () => {
      void refresh()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', onFocus)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh])

  const getExam = useCallback(
    (examId?: string | null) => getExamConfig(examId, exams.length > 0 ? exams : EXAM_OPTIONS),
    [exams],
  )

  const allChapters = useMemo(() => subjects.flatMap((s) => s.chapters), [subjects])

  const subjectById = useMemo(() => {
    const base = Object.fromEntries(seedSubjects.map((s) => [s.id, s])) as Record<SubjectId, Subject>
    for (const s of subjects) base[s.id] = s
    return base
  }, [subjects])

  const findSubject = useCallback(
    (slug: string) => subjects.find((s) => s.slug === slug),
    [subjects],
  )

  const findChapter = useCallback(
    (subjectSlug: string, chapterSlug: string) => {
      const subject = subjects.find((s) => s.slug === subjectSlug)
      const chapter = subject?.chapters.find((c) => c.slug === chapterSlug)
      return subject && chapter ? { subject, chapter } : undefined
    },
    [subjects],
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

  const questionById = useCallback(
    (id: string) => questions.find((q) => q.id === id),
    [questions],
  )

  const notesForChapter = useCallback(
    (chapterId: string) => chapterNotes.filter((n) => n.chapterId === chapterId),
    [chapterNotes],
  )

  const getMock = useCallback(
    (id: string) => mockPapers.find((m) => m.id === id),
    [mockPapers],
  )

  const isPlayableMock = useCallback(
    (id: string) => {
      const paper = mockPapers.find((m) => m.id === id)
      return Boolean(
        paper &&
          paper.status === 'available' &&
          paper.sections.some((part) => part.questionIds.length > 0),
      )
    },
    [mockPapers],
  )

  const isChapterFree = useCallback(
    (chapter: Chapter) => {
      if (typeof chapter.isFree === 'boolean') return chapter.isFree
      const subj = subjects.find((s) => s.id === chapter.subjectId)
      return subj?.chapters[0]?.id === chapter.id
    },
    [subjects],
  )

  const partitionSubjectsByExam = useCallback(
    (exam: ExamId) => {
      const preferred: Subject[] = []
      const others: Subject[] = []

      for (const subj of subjects) {
        const subjectMatches = !subj.exams || subj.exams.includes(exam)
        if (!subjectMatches) {
          others.push(subj)
          continue
        }

        const prefChapters = subj.chapters.filter((ch) => !ch.exams || ch.exams.includes(exam))
        const otherChapters = subj.chapters.filter((ch) => ch.exams && !ch.exams.includes(exam))

        if (prefChapters.length > 0) {
          preferred.push({ ...subj, chapters: prefChapters })
        }
        if (otherChapters.length > 0) {
          others.push({ ...subj, chapters: otherChapters })
        }
      }

      return { preferred, others }
    },
    [subjects],
  )

  const partitionMocksByExam = useCallback(
    (exam: ExamId) => {
      const preferred = mockPapers.filter((paper) => paper.exam === exam)
      const others = mockPapers.filter((paper) => paper.exam !== exam)
      return { preferred, others }
    },
    [mockPapers],
  )

  const value = useMemo<CatalogValue>(
    () => ({
      exams,
      getExam,
      subjects,
      allChapters,
      questions,
      mockPapers,
      chapterNotes,
      loading,
      liveFromSupabase,
      refresh,
      findSubject,
      findChapter,
      chapterById,
      subjectById,
      questionsForChapter,
      questionsForSubject,
      questionById,
      notesForChapter,
      getMock,
      isPlayableMock,
      isChapterFree,
      partitionSubjectsByExam,
      partitionMocksByExam,
    }),
    [
      exams,
      getExam,
      subjects,
      allChapters,
      questions,
      mockPapers,
      chapterNotes,
      loading,
      liveFromSupabase,
      refresh,
      findSubject,
      findChapter,
      chapterById,
      subjectById,
      questionsForChapter,
      questionsForSubject,
      questionById,
      notesForChapter,
      getMock,
      isPlayableMock,
      isChapterFree,
      partitionSubjectsByExam,
      partitionMocksByExam,
    ],
  )

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export function useCatalog() {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error('useCatalog must be used inside CatalogProvider')
  return ctx
}
