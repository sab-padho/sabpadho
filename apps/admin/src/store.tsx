import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { isSupabaseConfigured, supabase } from '../../web/src/lib/supabase'
import { SHARED_NOTES_KEY, SHARED_QUESTIONS_KEY } from '../../web/src/lib/catalog'
import { SHARED_EXAMS_KEY } from '../../web/src/data/exams'
import {
  buildCanonicalSeed,
  type AdminData,
  type Announcement,
  type Chapter,
  type ChapterNoteRecord,
  type Coupon,
  type CouponStatus,
  type Difficulty,
  type ExamRecord,
  type LearnerStatus,
  type MockTest,
  type Plan,
  type PublishStatus,
  type Question,
  type RazorpayAdminConfig,
  type Subject,
} from './data'
import type { StaffAccount } from './rbac'

const KEY = 'sabpadho-admin-state-v2'

export function toLearnerChapterId(chapterId: string): string {
  return chapterId
}

export type NewQuestionInput = {
  id?: string
  subjectId: string
  subjectName: string
  chapterId: string
  chapterTitle: string
  promptEn: string
  promptHi: string
  optionsEn: [string, string, string, string]
  optionsHi: [string, string, string, string]
  correct: 0 | 1 | 2 | 3
  explanationEn: string
  explanationHi: string
  difficulty: Difficulty
  exams: string[]
  type?: 'MCQ' | 'Numeric'
  status?: PublishStatus
  sourceFilename?: string
}

export type NewNoteInput = {
  id?: string
  subjectId: string
  chapterId: string
  titleEn: string
  titleHi: string
  contentEn: string
  contentHi: string
  keyPointsEn: string[]
  keyPointsHi: string[]
  formulas: Array<{ label: string; expr: string }>
  isFree: boolean
  exams: string[]
  status?: PublishStatus
  sourceFilename?: string
}

export type RazorpayUpdateInput = {
  enabled: boolean
  mode: 'test' | 'live'
  keyId: string
  keySecret?: string
  webhookSecret?: string
  autoCapture: boolean
  brandName: string
  checkoutDescription: string
  themeColor: string
  supportEmail: string
  supportPhone: string
  allowedMethods: {
    upi: boolean
    card: boolean
    netbanking: boolean
    wallet: boolean
  }
  webhookEvents: string[]
}

const DEFAULT_RAZORPAY: RazorpayAdminConfig = {
  enabled: false,
  mode: 'test',
  keyId: '',
  hasKeySecret: false,
  maskedKeySecret: '',
  hasWebhookSecret: false,
  maskedWebhookSecret: '',
  currency: 'INR',
  autoCapture: true,
  brandName: 'SabPadho',
  checkoutDescription: 'SabPadho Pro Exam Preparation Pass',
  themeColor: '#5b4585',
  supportEmail: 'support@sabpadho.in',
  supportPhone: '+91 98765 43210',
  allowedMethods: { upi: true, card: true, netbanking: true, wallet: true },
  webhookEvents: [
    'payment.captured',
    'order.paid',
    'subscription.activated',
    'subscription.charged',
    'subscription.cancelled',
    'refund.processed',
  ],
  lastVerifiedAt: null,
  updatedBy: 'superadmin',
  updatedAt: null,
}

type AdminStore = {
  data: AdminData
  razorpay: RazorpayAdminConfig
  admin: StaffAccount
  token: string
  source: 'supabase' | 'api' | 'local'
  syncing: boolean
  lastSyncedAt: string | null
  refreshState: () => Promise<void>
  // Exams
  upsertExam: (exam: ExamRecord) => Promise<void>
  setExamStatus: (examId: string, status: PublishStatus) => Promise<void>
  deleteExam: (examId: string) => Promise<void>
  // Subjects & Chapters
  upsertSubject: (subject: Subject) => Promise<void>
  setSubjectStatus: (id: string, status: PublishStatus) => void
  setSubjectExams: (id: string, exams: string[]) => void
  upsertChapter: (subjectId: string, chapter: Chapter) => Promise<void>
  setChapterStatus: (subjectId: string, chapterId: string, status: PublishStatus) => void
  setChapterFree: (subjectId: string, chapterId: string, isFree: boolean) => void
  deleteChapter: (subjectId: string, chapterId: string) => Promise<void>
  // Study Notes
  upsertNote: (note: NewNoteInput) => Promise<void>
  importChapterNote: (note: NewNoteInput) => Promise<void>
  setNoteStatus: (noteId: string, status: PublishStatus) => Promise<void>
  deleteNote: (noteId: string) => Promise<void>
  // Questions
  upsertQuestion: (question: NewQuestionInput) => Promise<void>
  importQuestions: (items: NewQuestionInput[]) => Promise<number>
  setQuestionStatus: (ids: string[], status: PublishStatus) => void
  deleteQuestions: (ids: string[]) => Promise<void>
  // Mocks
  upsertMock: (mock: MockTest) => Promise<void>
  setMockStatus: (id: string, status: PublishStatus) => void
  duplicateMock: (id: string) => void
  deleteMock: (id: string) => Promise<void>
  // Learners
  setLearnerStatus: (id: string, status: LearnerStatus) => void
  // Subscriptions, Coupons & Razorpay
  upsertPlan: (plan: Plan) => Promise<void>
  setPlanStatus: (id: string, status: PublishStatus) => void
  deletePlan: (id: string) => Promise<void>
  addCoupon: (draft: Pick<Coupon, 'code' | 'discount' | 'kind' | 'plan' | 'limit' | 'expires'>) => void
  setCouponStatus: (id: string, status: CouponStatus) => void
  saveRazorpayConfig: (input: RazorpayUpdateInput) => Promise<{ ok: boolean; error?: string }>
  testRazorpayConnection: () => Promise<{ ok: boolean; message: string }>
  // Announcements
  addAnnouncement: (draft: Pick<Announcement, 'title' | 'body' | 'audience'>) => void
  deleteAnnouncement: (id: string) => void
}

const AdminContext = createContext<AdminStore | null>(null)

function loadLocalFallback(): AdminData {
  const base = buildCanonicalSeed()
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdminData>
      if (parsed && Array.isArray(parsed.subjects) && Array.isArray(parsed.exams)) {
        return {
          ...base,
          ...parsed,
          exams: parsed.exams.length ? parsed.exams : base.exams,
          notes: Array.isArray(parsed.notes) ? parsed.notes : base.notes,
        }
      }
    }
  } catch {
    /* ignore */
  }
  return base
}

function mirrorBrowserSharedKeys(data: AdminData) {
  try {
    const publishedExams = data.exams.filter((e) => e.status === 'Published')
    localStorage.setItem(SHARED_EXAMS_KEY, JSON.stringify(publishedExams))

    const publishedQuestions = data.questions
      .filter((q) => q.status === 'Published' && q.optionsEn && q.chapterId)
      .map((q) => ({
        id: q.id,
        subjectId: q.subjectId,
        chapterId: q.chapterId,
        difficulty: q.difficulty,
        exams: q.exams,
        prompt: { en: q.prompt, hi: q.promptHi || q.prompt },
        options: {
          en: q.optionsEn,
          hi: q.optionsHi ?? q.optionsEn,
        },
        correct: q.correct ?? 0,
        explanation: {
          en: q.explanationEn || 'Verified explanation.',
          hi: q.explanationHi || q.explanationEn || 'सत्यापित व्याख्या।',
        },
      }))
    localStorage.setItem(SHARED_QUESTIONS_KEY, JSON.stringify(publishedQuestions))

    const publishedNotes = data.notes
      .filter((n) => n.status === 'Published')
      .map((n) => ({
        id: n.id,
        subjectId: n.subjectId,
        chapterId: n.chapterId,
        exams: n.exams,
        title: n.titleEn,
        titleHi: n.titleHi || n.titleEn,
        summary: n.contentEn,
        summaryHi: n.contentHi || n.contentEn,
        keyPoints: n.keyPointsEn,
        keyPointsHi: n.keyPointsHi,
        formulas: n.formulas,
        isFree: n.isFree,
        sourceFile: n.sourceFilename,
      }))
    localStorage.setItem(SHARED_NOTES_KEY, JSON.stringify(publishedNotes))
  } catch {
    /* ignore */
  }
}

export function AdminProvider({
  admin,
  token,
  children,
}: {
  admin: StaffAccount
  token: string
  children: ReactNode
}) {
  const [data, setData] = useState<AdminData>(loadLocalFallback)
  const [razorpay, setRazorpay] = useState<RazorpayAdminConfig>(DEFAULT_RAZORPAY)
  const [source, setSource] = useState<'supabase' | 'api' | 'local'>('api')
  const [syncing, setSyncing] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data))
      mirrorBrowserSharedKeys(data)
    } catch {
      /* ignore */
    }
  }, [data])

  const pushSectionToBackend = useCallback(
    async (
      section:
        | 'exams'
        | 'subjects'
        | 'notes'
        | 'questions'
        | 'mocks'
        | 'learners'
        | 'plans'
        | 'coupons'
        | 'announcements',
      value: unknown[],
      auditAction: string,
      auditTarget: string,
    ) => {
      const localEntry = {
        id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        actor: admin.username,
        actorRole: admin.role,
        action: auditAction,
        target: auditTarget,
        at: new Date().toISOString(),
      }
      setData((prev) => ({
        ...prev,
        activity: [localEntry, ...prev.activity].slice(0, 200),
      }))

      try {
        setSyncing(true)
        const res = await fetch('/api/admin/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            section,
            value,
            auditAction,
            auditTarget,
          }),
        })
        if (res.ok) {
          const json = await res.json()
          setLastSyncedAt(json.updatedAt || new Date().toISOString())
          setSource(isSupabaseConfigured ? 'supabase' : 'api')
        }
      } catch {
        setSource('local')
      } finally {
        setSyncing(false)
      }

      if (isSupabaseConfigured && supabase) {
        void supabase.from('activity_logs').insert({
          id: localEntry.id,
          actor: admin.username,
          action: auditAction,
          target: auditTarget,
          created_at: localEntry.at,
        })
      }
    },
    [admin.role, admin.username, token],
  )

  const refreshState = useCallback(async () => {
    setSyncing(true)
    try {
      const res = await fetch('/api/admin/state', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
      if (res.ok) {
        const payload = await res.json()
        if (payload.razorpay) {
          setRazorpay(payload.razorpay)
        }
        if (!payload.hydrated) {
          const initialSeed = buildCanonicalSeed()
          await fetch('/api/admin/hydrate', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ catalog: initialSeed }),
          })
          setData((prev) => ({
            ...initialSeed,
            learners:
              Array.isArray(payload.catalog?.learners) && payload.catalog.learners.length > 0
                ? [
                    ...payload.catalog.learners,
                    ...initialSeed.learners.filter(
                      (sl) =>
                        !payload.catalog.learners.some(
                          (rl: { email?: string }) =>
                            String(rl.email || '').toLowerCase() === sl.email.toLowerCase(),
                        ),
                    ),
                  ]
                : prev.learners,
          }))
        } else if (payload.catalog) {
          const seedBase = buildCanonicalSeed()
          setData({
            exams: payload.catalog.exams?.length ? payload.catalog.exams : seedBase.exams,
            subjects: payload.catalog.subjects?.length
              ? payload.catalog.subjects
              : seedBase.subjects,
            questions: payload.catalog.questions?.length
              ? payload.catalog.questions
              : seedBase.questions,
            notes: Array.isArray(payload.catalog.notes) ? payload.catalog.notes : seedBase.notes,
            mocks: payload.catalog.mocks?.length ? payload.catalog.mocks : seedBase.mocks,
            learners: payload.catalog.learners?.length
              ? payload.catalog.learners
              : seedBase.learners,
            plans: payload.catalog.plans?.length ? payload.catalog.plans : seedBase.plans,
            coupons: Array.isArray(payload.catalog.coupons)
              ? payload.catalog.coupons
              : seedBase.coupons,
            announcements: Array.isArray(payload.catalog.announcements)
              ? payload.catalog.announcements
              : seedBase.announcements,
            activity: payload.catalog.activity?.length
              ? payload.catalog.activity
              : seedBase.activity,
            daily: payload.catalog.daily?.length ? payload.catalog.daily : seedBase.daily,
          })
        }
        setLastSyncedAt(new Date().toISOString())
        setSource(isSupabaseConfigured ? 'supabase' : 'api')
      }
    } catch {
      setSource('local')
    } finally {
      setSyncing(false)
    }
  }, [token])

  useEffect(() => {
    void refreshState()
  }, [refreshState])

  // ==========================================================================
  // EXAMS CRUD
  // ==========================================================================
  const upsertExam = useCallback(
    async (exam: ExamRecord) => {
      const updatedExam: ExamRecord = { ...exam, updated: new Date().toISOString() }
      let nextExams: ExamRecord[] = []
      let isNew = false
      setData((prev) => {
        const exists = prev.exams.some((e) => e.id === updatedExam.id)
        isNew = !exists
        nextExams = exists
          ? prev.exams.map((e) => (e.id === updatedExam.id ? updatedExam : e))
          : [...prev.exams, updatedExam]
        // Also attach this exam ID to the selected subjects so SabPadho immediately shows them under the exam
        const nextSubjects = prev.subjects.map((sub) => {
          const shouldHaveExam = updatedExam.subjects.includes(sub.id)
          const hasExam = sub.exams.includes(updatedExam.id)
          if (shouldHaveExam && !hasExam) {
            return {
              ...sub,
              exams: [...sub.exams, updatedExam.id],
              chapters: sub.chapters.map((ch) =>
                ch.exams.includes(updatedExam.id)
                  ? ch
                  : { ...ch, exams: [...ch.exams, updatedExam.id] },
              ),
            }
          }
          return sub
        })
        if (nextSubjects !== prev.subjects) {
          void pushSectionToBackend(
            'subjects',
            nextSubjects,
            'Synced subject mappings for exam',
            updatedExam.label,
          )
        }
        return { ...prev, exams: nextExams, subjects: nextSubjects }
      })
      await pushSectionToBackend(
        'exams',
        nextExams,
        isNew ? 'Created exam track' : 'Updated exam blueprint',
        `${updatedExam.label} (${updatedExam.id})`,
      )
      if (isSupabaseConfigured && supabase) {
        void supabase.from('exams').upsert({
          id: updatedExam.id,
          label: updatedExam.label,
          short_label: updatedExam.shortLabel,
          tagline_en: updatedExam.tagline,
          tagline_hi: updatedExam.taglineHi,
          target_display: updatedExam.targetDisplay,
          target_date: updatedExam.targetDate,
          days_to_exam: updatedExam.daysToExam,
          subjects: updatedExam.subjects,
          questions_count: updatedExam.questionsCount,
          duration_minutes: updatedExam.durationMinutes,
          sections_count: updatedExam.sectionsCount,
          positive_marks: updatedExam.positiveMarks,
          negative_marks: updatedExam.negativeMarks,
          status: updatedExam.status,
          updated_at: updatedExam.updated,
        })
      }
    },
    [pushSectionToBackend],
  )

  const setExamStatus = useCallback(
    async (examId: string, status: PublishStatus) => {
      let nextExams: ExamRecord[] = []
      setData((prev) => {
        nextExams = prev.exams.map((e) =>
          e.id === examId ? { ...e, status, updated: new Date().toISOString() } : e,
        )
        return { ...prev, exams: nextExams }
      })
      await pushSectionToBackend('exams', nextExams, `Set exam ${status.toLowerCase()}`, examId)
    },
    [pushSectionToBackend],
  )

  const deleteExam = useCallback(
    async (examId: string) => {
      let nextExams: ExamRecord[] = []
      setData((prev) => {
        nextExams = prev.exams.filter((e) => e.id !== examId)
        return { ...prev, exams: nextExams }
      })
      await pushSectionToBackend('exams', nextExams, 'Removed exam track', examId)
    },
    [pushSectionToBackend],
  )

  // ==========================================================================
  // SUBJECTS & CHAPTERS CRUD
  // ==========================================================================
  const upsertSubject = useCallback(
    async (subject: Subject) => {
      let nextSubjects: Subject[] = []
      let isNew = false
      setData((prev) => {
        const exists = prev.subjects.some((s) => s.id === subject.id)
        isNew = !exists
        nextSubjects = exists
          ? prev.subjects.map((s) => (s.id === subject.id ? subject : s))
          : [...prev.subjects, subject]
        return { ...prev, subjects: nextSubjects }
      })
      await pushSectionToBackend(
        'subjects',
        nextSubjects,
        isNew ? 'Created curriculum subject' : 'Updated subject',
        `${subject.name} (${subject.code})`,
      )
      if (isSupabaseConfigured && supabase) {
        void supabase.from('subjects').upsert({
          id: subject.id,
          slug: subject.slug,
          name_en: subject.name,
          name_hi: subject.nameHi,
          short: subject.short,
          code: subject.code,
          tint: subject.tint,
          tagline: subject.tagline,
          description: subject.description,
          paper_section: subject.section,
          exams: subject.exams,
          status: subject.status,
          learners: subject.learners,
          accuracy: subject.accuracy,
          updated_at: new Date().toISOString(),
        })
      }
    },
    [pushSectionToBackend],
  )

  const setSubjectStatus = useCallback(
    (id: string, status: PublishStatus) => {
      let nextSubjects: Subject[] = []
      let subName = id
      setData((prev) => {
        nextSubjects = prev.subjects.map((s) => {
          if (s.id === id) {
            subName = s.name
            return { ...s, status }
          }
          return s
        })
        return { ...prev, subjects: nextSubjects }
      })
      void pushSectionToBackend(
        'subjects',
        nextSubjects,
        `Set subject ${status.toLowerCase()}`,
        subName,
      )
    },
    [pushSectionToBackend],
  )

  const setSubjectExams = useCallback(
    (id: string, exams: string[]) => {
      let nextSubjects: Subject[] = []
      let subName = id
      setData((prev) => {
        nextSubjects = prev.subjects.map((s) => {
          if (s.id === id) {
            subName = s.name
            return { ...s, exams }
          }
          return s
        })
        return { ...prev, subjects: nextSubjects }
      })
      void pushSectionToBackend(
        'subjects',
        nextSubjects,
        `Updated exam mapping (${exams.join(', ')})`,
        subName,
      )
    },
    [pushSectionToBackend],
  )

  const upsertChapter = useCallback(
    async (subjectId: string, chapter: Chapter) => {
      let nextSubjects: Subject[] = []
      setData((prev) => {
        nextSubjects = prev.subjects.map((sub) => {
          if (sub.id !== subjectId) return sub
          const exists = sub.chapters.some((ch) => ch.id === chapter.id)
          return {
            ...sub,
            chapters: exists
              ? sub.chapters.map((ch) => (ch.id === chapter.id ? chapter : ch))
              : [...sub.chapters, chapter],
          }
        })
        return { ...prev, subjects: nextSubjects }
      })
      await pushSectionToBackend(
        'subjects',
        nextSubjects,
        'Saved chapter & primer',
        `${chapter.titleEn} (${subjectId})`,
      )
      if (isSupabaseConfigured && supabase) {
        void supabase.from('chapters').upsert({
          id: chapter.id,
          subject_id: subjectId,
          slug: chapter.slug,
          title_en: chapter.titleEn,
          title_hi: chapter.titleHi,
          blurb: chapter.blurb,
          outline: chapter.outline,
          notes_markdown: chapter.notesMarkdown ?? '',
          difficulty: chapter.difficulty,
          status: chapter.status,
          is_free: chapter.isFree,
          exams: chapter.exams,
          minutes: chapter.minutes,
          updated_at: new Date().toISOString(),
        })
      }
    },
    [pushSectionToBackend],
  )

  const setChapterStatus = useCallback(
    (subjectId: string, chapterId: string, status: PublishStatus) => {
      let nextSubjects: Subject[] = []
      let chTitle = chapterId
      setData((prev) => {
        nextSubjects = prev.subjects.map((sub) => {
          if (sub.id !== subjectId) return sub
          return {
            ...sub,
            chapters: sub.chapters.map((ch) => {
              if (ch.id === chapterId) {
                chTitle = ch.titleEn || ch.title
                return { ...ch, status, updated: new Date().toISOString() }
              }
              return ch
            }),
          }
        })
        return { ...prev, subjects: nextSubjects }
      })
      void pushSectionToBackend(
        'subjects',
        nextSubjects,
        `Set chapter ${status.toLowerCase()}`,
        chTitle,
      )
    },
    [pushSectionToBackend],
  )

  const setChapterFree = useCallback(
    (subjectId: string, chapterId: string, isFree: boolean) => {
      let nextSubjects: Subject[] = []
      let chTitle = chapterId
      setData((prev) => {
        nextSubjects = prev.subjects.map((sub) => {
          if (sub.id !== subjectId) return sub
          return {
            ...sub,
            chapters: sub.chapters.map((ch) => {
              if (ch.id === chapterId) {
                chTitle = ch.titleEn || ch.title
                return { ...ch, isFree, updated: new Date().toISOString() }
              }
              return ch
            }),
          }
        })
        return { ...prev, subjects: nextSubjects }
      })
      void pushSectionToBackend(
        'subjects',
        nextSubjects,
        isFree ? 'Marked chapter free sample' : 'Set chapter Pro-only',
        chTitle,
      )
    },
    [pushSectionToBackend],
  )

  const deleteChapter = useCallback(
    async (subjectId: string, chapterId: string) => {
      let nextSubjects: Subject[] = []
      setData((prev) => {
        nextSubjects = prev.subjects.map((sub) =>
          sub.id === subjectId
            ? { ...sub, chapters: sub.chapters.filter((ch) => ch.id !== chapterId) }
            : sub,
        )
        return { ...prev, subjects: nextSubjects }
      })
      await pushSectionToBackend('subjects', nextSubjects, 'Deleted chapter', chapterId)
    },
    [pushSectionToBackend],
  )

  // ==========================================================================
  // STUDY NOTES CRUD
  // ==========================================================================
  const upsertNote = useCallback(
    async (note: NewNoteInput) => {
      const now = new Date().toISOString()
      const record: ChapterNoteRecord = {
        id: note.id || `NOTE-${Date.now()}`,
        subjectId: note.subjectId,
        chapterId: note.chapterId,
        titleEn: note.titleEn,
        titleHi: note.titleHi || note.titleEn,
        contentEn: note.contentEn,
        contentHi: note.contentHi || note.contentEn,
        keyPointsEn: note.keyPointsEn,
        keyPointsHi: note.keyPointsHi.length ? note.keyPointsHi : note.keyPointsEn,
        formulas: note.formulas,
        isFree: note.isFree,
        exams: note.exams,
        status: note.status ?? 'Published',
        sourceFilename: note.sourceFilename,
        updated: now,
      }
      let nextNotes: ChapterNoteRecord[] = []
      setData((prev) => {
        const exists = prev.notes.some((n) => n.id === record.id)
        nextNotes = exists
          ? prev.notes.map((n) => (n.id === record.id ? record : n))
          : [record, ...prev.notes]
        return { ...prev, notes: nextNotes }
      })
      await pushSectionToBackend(
        'notes',
        nextNotes,
        note.id ? 'Updated study notes' : 'Published study notes',
        record.titleEn,
      )
    },
    [pushSectionToBackend],
  )

  const importChapterNote = useCallback(
    async (note: NewNoteInput) => {
      await upsertNote(note)
    },
    [upsertNote],
  )

  const setNoteStatus = useCallback(
    async (noteId: string, status: PublishStatus) => {
      let nextNotes: ChapterNoteRecord[] = []
      setData((prev) => {
        nextNotes = prev.notes.map((n) =>
          n.id === noteId ? { ...n, status, updated: new Date().toISOString() } : n,
        )
        return { ...prev, notes: nextNotes }
      })
      await pushSectionToBackend('notes', nextNotes, `Set note ${status.toLowerCase()}`, noteId)
    },
    [pushSectionToBackend],
  )

  const deleteNote = useCallback(
    async (noteId: string) => {
      let nextNotes: ChapterNoteRecord[] = []
      setData((prev) => {
        nextNotes = prev.notes.filter((n) => n.id !== noteId)
        return { ...prev, notes: nextNotes }
      })
      await pushSectionToBackend('notes', nextNotes, 'Deleted study note', noteId)
    },
    [pushSectionToBackend],
  )

  // ==========================================================================
  // QUESTIONS CRUD & AI IMPORT
  // ==========================================================================
  const upsertQuestion = useCallback(
    async (input: NewQuestionInput) => {
      const now = new Date().toISOString()
      const q: Question = {
        id: input.id || `Q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        subject: input.subjectName,
        subjectId: input.subjectId,
        chapter: input.chapterTitle,
        chapterId: input.chapterId,
        prompt: input.promptEn,
        promptHi: input.promptHi || input.promptEn,
        optionsEn: input.optionsEn,
        optionsHi: input.optionsHi,
        correct: input.correct,
        explanationEn: input.explanationEn,
        explanationHi: input.explanationHi || input.explanationEn,
        exams: input.exams,
        difficulty: input.difficulty,
        type: input.type ?? 'MCQ',
        language: input.promptHi && input.promptHi !== input.promptEn ? 'EN + HI' : 'EN',
        status: input.status ?? 'Published',
        accuracy: 72,
        sourceFilename: input.sourceFilename,
        updated: now,
      }
      let nextQuestions: Question[] = []
      setData((prev) => {
        const exists = prev.questions.some((item) => item.id === q.id)
        nextQuestions = exists
          ? prev.questions.map((item) => (item.id === q.id ? q : item))
          : [q, ...prev.questions]
        return { ...prev, questions: nextQuestions }
      })
      await pushSectionToBackend(
        'questions',
        nextQuestions,
        input.id ? 'Updated question' : 'Added question to bank',
        `${q.chapter} (${q.id})`,
      )
    },
    [pushSectionToBackend],
  )

  const importQuestions = useCallback(
    async (items: NewQuestionInput[]) => {
      if (!items.length) return 0
      const now = new Date().toISOString()
      const created: Question[] = items.map((input, idx) => ({
        id: `Q-AI-${Date.now()}-${idx + 1}`,
        subject: input.subjectName,
        subjectId: input.subjectId,
        chapter: input.chapterTitle,
        chapterId: input.chapterId,
        prompt: input.promptEn,
        promptHi: input.promptHi || input.promptEn,
        optionsEn: input.optionsEn,
        optionsHi: input.optionsHi,
        correct: input.correct,
        explanationEn: input.explanationEn,
        explanationHi: input.explanationHi || input.explanationEn,
        exams: input.exams,
        difficulty: input.difficulty,
        type: 'MCQ',
        language: input.promptHi ? 'EN + HI' : 'EN',
        status: input.status ?? 'Published',
        accuracy: 70,
        sourceFilename: input.sourceFilename,
        updated: now,
      }))
      let nextQuestions: Question[] = []
      setData((prev) => {
        nextQuestions = [...created, ...prev.questions]
        return { ...prev, questions: nextQuestions }
      })
      await pushSectionToBackend(
        'questions',
        nextQuestions,
        `Imported ${created.length} bilingual questions`,
        items[0].chapterTitle,
      )
      return created.length
    },
    [pushSectionToBackend],
  )

  const setQuestionStatus = useCallback(
    (ids: string[], status: PublishStatus) => {
      const idSet = new Set(ids)
      let nextQuestions: Question[] = []
      setData((prev) => {
        nextQuestions = prev.questions.map((q) =>
          idSet.has(q.id) ? { ...q, status, updated: new Date().toISOString() } : q,
        )
        return { ...prev, questions: nextQuestions }
      })
      void pushSectionToBackend(
        'questions',
        nextQuestions,
        `Marked ${ids.length} question(s) ${status.toLowerCase()}`,
        ids.slice(0, 3).join(', '),
      )
    },
    [pushSectionToBackend],
  )

  const deleteQuestions = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids)
      let nextQuestions: Question[] = []
      setData((prev) => {
        nextQuestions = prev.questions.filter((q) => !idSet.has(q.id))
        return { ...prev, questions: nextQuestions }
      })
      await pushSectionToBackend(
        'questions',
        nextQuestions,
        `Deleted ${ids.length} question(s)`,
        ids.slice(0, 3).join(', '),
      )
    },
    [pushSectionToBackend],
  )

  // ==========================================================================
  // MOCK TESTS CRUD
  // ==========================================================================
  const upsertMock = useCallback(
    async (mock: MockTest) => {
      const stamped = { ...mock, updated: new Date().toISOString() }
      let nextMocks: MockTest[] = []
      let isNew = false
      setData((prev) => {
        const exists = prev.mocks.some((m) => m.id === stamped.id)
        isNew = !exists
        nextMocks = exists
          ? prev.mocks.map((m) => (m.id === stamped.id ? stamped : m))
          : [stamped, ...prev.mocks]
        return { ...prev, mocks: nextMocks }
      })
      await pushSectionToBackend(
        'mocks',
        nextMocks,
        isNew ? 'Created mock paper' : 'Updated mock paper',
        `${stamped.title} (${stamped.exam})`,
      )
    },
    [pushSectionToBackend],
  )

  const setMockStatus = useCallback(
    (id: string, status: PublishStatus) => {
      let nextMocks: MockTest[] = []
      let title = id
      setData((prev) => {
        nextMocks = prev.mocks.map((m) => {
          if (m.id === id) {
            title = m.title
            return { ...m, status, updated: new Date().toISOString() }
          }
          return m
        })
        return { ...prev, mocks: nextMocks }
      })
      void pushSectionToBackend(
        'mocks',
        nextMocks,
        `Set mock paper ${status.toLowerCase()}`,
        title,
      )
    },
    [pushSectionToBackend],
  )

  const duplicateMock = useCallback(
    (id: string) => {
      let nextMocks: MockTest[] = []
      let copyTitle = id
      setData((prev) => {
        const original = prev.mocks.find((m) => m.id === id)
        if (!original) return prev
        copyTitle = `${original.title} (Copy)`
        const clone: MockTest = {
          ...original,
          id: `mock-${Date.now()}`,
          title: copyTitle,
          attempts: 0,
          avgScore: 0,
          status: 'Draft',
          updated: new Date().toISOString(),
        }
        nextMocks = [clone, ...prev.mocks]
        return { ...prev, mocks: nextMocks }
      })
      void pushSectionToBackend('mocks', nextMocks, 'Duplicated mock paper', copyTitle)
    },
    [pushSectionToBackend],
  )

  const deleteMock = useCallback(
    async (id: string) => {
      let nextMocks: MockTest[] = []
      setData((prev) => {
        nextMocks = prev.mocks.filter((m) => m.id !== id)
        return { ...prev, mocks: nextMocks }
      })
      await pushSectionToBackend('mocks', nextMocks, 'Deleted mock paper', id)
    },
    [pushSectionToBackend],
  )

  // ==========================================================================
  // LEARNERS
  // ==========================================================================
  const setLearnerStatus = useCallback(
    (id: string, status: LearnerStatus) => {
      let nextLearners = data.learners
      let targetLabel = id
      setData((prev) => {
        nextLearners = prev.learners.map((l) => {
          if (l.id === id) {
            targetLabel = `${l.name} (${l.email})`
            return { ...l, status }
          }
          return l
        })
        return { ...prev, learners: nextLearners }
      })
      void pushSectionToBackend(
        'learners',
        nextLearners,
        `Set learner ${status.toLowerCase()}`,
        targetLabel,
      )
    },
    [data.learners, pushSectionToBackend],
  )

  // ==========================================================================
  // SUBSCRIPTIONS, COUPONS & RAZORPAY
  // ==========================================================================
  const upsertPlan = useCallback(
    async (plan: Plan) => {
      let nextPlans: Plan[] = []
      setData((prev) => {
        const exists = prev.plans.some((p) => p.id === plan.id)
        nextPlans = exists
          ? prev.plans.map((p) => (p.id === plan.id ? plan : p))
          : [...prev.plans, plan]
        return { ...prev, plans: nextPlans }
      })
      await pushSectionToBackend(
        'plans',
        nextPlans,
        'Saved subscription plan',
        `${plan.name} (₹${plan.price})`,
      )
    },
    [pushSectionToBackend],
  )

  const setPlanStatus = useCallback(
    (id: string, status: PublishStatus) => {
      let nextPlans: Plan[] = []
      setData((prev) => {
        nextPlans = prev.plans.map((p) => (p.id === id ? { ...p, status } : p))
        return { ...prev, plans: nextPlans }
      })
      void pushSectionToBackend('plans', nextPlans, `Set plan ${status.toLowerCase()}`, id)
    },
    [pushSectionToBackend],
  )

  const deletePlan = useCallback(
    async (id: string) => {
      let nextPlans: Plan[] = []
      setData((prev) => {
        nextPlans = prev.plans.filter((p) => p.id !== id)
        return { ...prev, plans: nextPlans }
      })
      await pushSectionToBackend('plans', nextPlans, 'Removed subscription plan', id)
    },
    [pushSectionToBackend],
  )

  const addCoupon = useCallback(
    (draft: Pick<Coupon, 'code' | 'discount' | 'kind' | 'plan' | 'limit' | 'expires'>) => {
      const coupon: Coupon = {
        id: `CPN-${Date.now()}`,
        code: draft.code.trim().toUpperCase(),
        discount: draft.discount,
        kind: draft.kind,
        plan: draft.plan,
        redemptions: 0,
        limit: draft.limit,
        expires: draft.expires,
        status: 'Active',
      }
      let nextCoupons: Coupon[] = []
      setData((prev) => {
        nextCoupons = [coupon, ...prev.coupons]
        return { ...prev, coupons: nextCoupons }
      })
      void pushSectionToBackend('coupons', nextCoupons, 'Created promo coupon', coupon.code)
    },
    [pushSectionToBackend],
  )

  const setCouponStatus = useCallback(
    (id: string, status: CouponStatus) => {
      let nextCoupons: Coupon[] = []
      let code = id
      setData((prev) => {
        nextCoupons = prev.coupons.map((c) => {
          if (c.id === id) {
            code = c.code
            return { ...c, status }
          }
          return c
        })
        return { ...prev, coupons: nextCoupons }
      })
      void pushSectionToBackend('coupons', nextCoupons, `Set coupon ${status.toLowerCase()}`, code)
    },
    [pushSectionToBackend],
  )

  const saveRazorpayConfig = useCallback(
    async (input: RazorpayUpdateInput) => {
      try {
        const res = await fetch('/api/admin/razorpay/config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(input),
        })
        const json = await res.json()
        if (!res.ok) {
          return { ok: false, error: json.error || 'Could not save Razorpay settings.' }
        }
        setRazorpay(json.razorpay)
        await refreshState()
        return { ok: true }
      } catch {
        return { ok: false, error: 'Network error while saving Razorpay configuration.' }
      }
    },
    [refreshState, token],
  )

  const testRazorpayConnection = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/razorpay/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })
      const json = await res.json()
      if (!res.ok || !json.ok) {
        return {
          ok: false,
          message: json.error || 'Verification failed. Check Key ID & Key Secret.',
        }
      }
      await refreshState()
      return {
        ok: true,
        message: `${json.signatureCheck} (${json.mode.toUpperCase()} · ${json.sampleOrderId})`,
      }
    } catch {
      return { ok: false, message: 'Could not reach verification endpoint.' }
    }
  }, [refreshState, token])

  // ==========================================================================
  // ANNOUNCEMENTS
  // ==========================================================================
  const addAnnouncement = useCallback(
    (draft: Pick<Announcement, 'title' | 'body' | 'audience'>) => {
      const item: Announcement = {
        id: `ANN-${Date.now()}`,
        title: draft.title.trim(),
        body: draft.body.trim(),
        audience: draft.audience,
        status: 'Sent',
        sentAt: new Date().toISOString(),
      }
      let nextAnn: Announcement[] = []
      setData((prev) => {
        nextAnn = [item, ...prev.announcements]
        return { ...prev, announcements: nextAnn }
      })
      void pushSectionToBackend(
        'announcements',
        nextAnn,
        `Broadcast announcement (${item.audience})`,
        item.title,
      )
    },
    [pushSectionToBackend],
  )

  const deleteAnnouncement = useCallback(
    (id: string) => {
      let nextAnn: Announcement[] = []
      setData((prev) => {
        nextAnn = prev.announcements.filter((a) => a.id !== id)
        return { ...prev, announcements: nextAnn }
      })
      void pushSectionToBackend('announcements', nextAnn, 'Deleted announcement', id)
    },
    [pushSectionToBackend],
  )

  const value = useMemo<AdminStore>(
    () => ({
      data,
      razorpay,
      admin,
      token,
      source,
      syncing,
      lastSyncedAt,
      refreshState,
      upsertExam,
      setExamStatus,
      deleteExam,
      upsertSubject,
      setSubjectStatus,
      setSubjectExams,
      upsertChapter,
      setChapterStatus,
      setChapterFree,
      deleteChapter,
      upsertNote,
      importChapterNote,
      setNoteStatus,
      deleteNote,
      upsertQuestion,
      importQuestions,
      setQuestionStatus,
      deleteQuestions,
      upsertMock,
      setMockStatus,
      duplicateMock,
      deleteMock,
      setLearnerStatus,
      upsertPlan,
      setPlanStatus,
      deletePlan,
      addCoupon,
      setCouponStatus,
      saveRazorpayConfig,
      testRazorpayConnection,
      addAnnouncement,
      deleteAnnouncement,
    }),
    [
      data,
      razorpay,
      admin,
      token,
      source,
      syncing,
      lastSyncedAt,
      refreshState,
      upsertExam,
      setExamStatus,
      deleteExam,
      upsertSubject,
      setSubjectStatus,
      setSubjectExams,
      upsertChapter,
      setChapterStatus,
      setChapterFree,
      deleteChapter,
      upsertNote,
      importChapterNote,
      setNoteStatus,
      deleteNote,
      upsertQuestion,
      importQuestions,
      setQuestionStatus,
      deleteQuestions,
      upsertMock,
      setMockStatus,
      duplicateMock,
      deleteMock,
      setLearnerStatus,
      upsertPlan,
      setPlanStatus,
      deletePlan,
      addCoupon,
      setCouponStatus,
      saveRazorpayConfig,
      testRazorpayConnection,
      addAnnouncement,
      deleteAnnouncement,
    ],
  )

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
}

export function useAdmin() {
  const ctx = useContext(AdminContext)
  if (!ctx) throw new Error('useAdmin must be used inside AdminProvider')
  return ctx
}
