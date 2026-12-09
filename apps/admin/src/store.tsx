import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { isSupabaseConfigured, supabase } from '../../web/src/lib/supabase'
import {
  SHARED_NOTES_KEY,
  SHARED_QUESTIONS_KEY,
  purgeLegacyCatalogCaches,
} from '../../web/src/lib/catalog'
import { SHARED_EXAMS_KEY } from '../../web/src/data/exams'
import {
  emptyAdminData,
  type AdminData,
  type AdminAiUploadUsage,
  type Announcement,
  type Chapter,
  type ChapterNoteRecord,
  type Coupon,
  type CouponStatus,
  type Difficulty,
  type ExamRecord,
  type Learner,
  type LearnerStatus,
  type MockTest,
  type NoteSection,
  type Plan,
  type PublishStatus,
  type Question,
  type RazorpayAdminConfig,
  type Subject,
} from './data'
import type { StaffAccount } from './rbac'

export function toLearnerChapterId(chapterId: string): string {
  return chapterId
}

/** Lower-cased account handle: the part of a username or email before `@`. */
function learnerKey(username: string | undefined, email: string | undefined): string {
  const source = String(username || email || '')
    .trim()
    .toLowerCase()
  return source
    .split('@')[0]
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[._-]+|[._-]+$/g, '')
}

/**
 * The Supabase `learners` table is the source of truth once it is configured,
 * but accounts created through the platform API — the learner portal's
 * `/api/auth/*` fallback and this console's own "create learner" — live in
 * `platform_state` and only arrive through `/api/admin/state`. Appending those
 * accounts instead of letting the table replace the list keeps both kinds
 * visible; otherwise a portal sign-up shows up nowhere while `learners` is empty.
 */
export function mergeStateOnlyLearners(dbLearners: Learner[], stateLearners: Learner[]): Learner[] {
  const seen = new Set<string>()
  for (const learner of dbLearners) {
    const key = learnerKey(learner.username, learner.email)
    if (key) seen.add(key)
  }
  const extra = stateLearners.filter((learner) => {
    const key = learnerKey(learner.username, learner.email)
    if (!key) return true
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  if (extra.length === 0) return dbLearners
  return [...dbLearners, ...extra].sort((a, b) => String(b.joined).localeCompare(String(a.joined)))
}

/**
 * PostgREST applies a per-request row cap even when `.limit(50000)` is requested.
 * Page the question catalog so older chapters are not silently missing from the
 * admin mock builder's in-memory candidate list.
 */
async function fetchAllQuestionRows() {
  if (!supabase) return { data: null, error: null, count: null }
  const pageSize = 1000
  const maxRows = 100_000
  const first = await supabase
    .from('questions')
    .select('*', { count: 'exact' })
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
        .order('updated_at', { ascending: false })
        .range(from, Math.min(from + pageSize - 1, total - 1))
    }),
  )
  const failed = pages.find((page) => page.error)
  if (failed) return { data: null, error: failed.error, count: first.count }
  for (const page of pages) rows.push(...(page.data ?? []))
  return { ...first, data: rows }
}

type AdminPracticeAttemptRow = {
  learner_email: string
  chapter_id: string
  correct_count: number
  total_count: number
  duration_seconds: number
  created_at: string
}
type AdminMockAttemptRow = {
  learner_email: string
  paper_id: string
  answers: Record<string, number> | null
  submitted_at: number | string
  time_used_seconds: number
}

async function fetchAllPracticeAttempts() {
  if (!supabase) return { data: null, error: null }
  const rows: AdminPracticeAttemptRow[] = []
  const pageSize = 1000
  for (let from = 0; from < 100_000; from += pageSize) {
    const page = await supabase
      .from('practice_attempts')
      .select('learner_email, chapter_id, correct_count, total_count, duration_seconds, created_at')
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1)
    if (page.error) return { data: null, error: page.error }
    const values = (page.data ?? []) as AdminPracticeAttemptRow[]
    rows.push(...values)
    if (values.length < pageSize) break
  }
  return { data: rows, error: null }
}

async function fetchAllMockAttempts() {
  if (!supabase) return { data: null, error: null }
  const rows: AdminMockAttemptRow[] = []
  const pageSize = 1000
  for (let from = 0; from < 100_000; from += pageSize) {
    const page = await supabase
      .from('mock_attempts')
      .select('learner_email, paper_id, answers, submitted_at, time_used_seconds')
      .order('submitted_at', { ascending: false })
      .range(from, from + pageSize - 1)
    if (page.error) return { data: null, error: page.error }
    const values = (page.data ?? []) as AdminMockAttemptRow[]
    rows.push(...values)
    if (values.length < pageSize) break
  }
  return { data: rows, error: null }
}

function overlayLearnerActivity(
  data: AdminData,
  practiceRows: AdminPracticeAttemptRow[],
  mockRows: AdminMockAttemptRow[],
) {
  const perLearner = new Map<string, { attempts: number; correct: number; lastActive: string }>()
  const addLearnerStats = (email: string, total: number, correct: number, at: string) => {
    const key = email.trim().toLowerCase()
    if (!key) return
    const current = perLearner.get(key) ?? { attempts: 0, correct: 0, lastActive: at }
    current.attempts += total
    current.correct += correct
    if (Date.parse(at) > Date.parse(current.lastActive)) current.lastActive = at
    perLearner.set(key, current)
  }
  for (const row of practiceRows) {
    addLearnerStats(String(row.learner_email || ''), Number(row.total_count || 0), Number(row.correct_count || 0), String(row.created_at || ''))
  }

  const questionById = new Map(data.questions.map((question) => [question.id, question]))
  const mockCountsByPaper = new Map<string, number>()
  for (const row of mockRows) {
    const submittedAt = typeof row.submitted_at === 'number' || /^\d+$/.test(String(row.submitted_at))
      ? new Date(Number(row.submitted_at)).toISOString()
      : String(row.submitted_at)
    const answers = row.answers && typeof row.answers === 'object' ? row.answers : {}
    let correct = 0
    for (const [questionId, answer] of Object.entries(answers)) {
      if (questionById.get(questionId)?.correct === Number(answer)) correct += 1
    }
    addLearnerStats(String(row.learner_email || ''), Object.keys(answers).length, correct, submittedAt)
    mockCountsByPaper.set(row.paper_id, (mockCountsByPaper.get(row.paper_id) ?? 0) + 1)
  }

  if (perLearner.size) {
    data.learners = data.learners.map((learner) => {
      const activity = perLearner.get(learner.email.trim().toLowerCase())
      if (!activity) return learner
      return {
        ...learner,
        attempts: activity.attempts,
        accuracy: activity.attempts ? Math.round((activity.correct / activity.attempts) * 100) : 0,
        lastActive: Date.parse(activity.lastActive) > Date.parse(learner.lastActive)
          ? activity.lastActive
          : learner.lastActive,
      }
    })
  }
  if (mockCountsByPaper.size) {
    data.mocks = data.mocks.map((mock) => ({
      ...mock,
      attempts: mockCountsByPaper.get(mock.id) ?? mock.attempts,
    }))
  }

  if (!practiceRows.length && !mockRows.length) return
  const daily = new Map<string, { attempts: number; learners: Set<string>; mockCompletions: number }>()
  const dayFor = (iso: string) => {
    const key = iso.slice(0, 10)
    const current = daily.get(key) ?? { attempts: 0, learners: new Set<string>(), mockCompletions: 0 }
    daily.set(key, current)
    return current
  }
  for (const row of practiceRows) {
    const day = dayFor(String(row.created_at || ''))
    day.attempts += Number(row.total_count || 0)
    day.learners.add(String(row.learner_email || '').toLowerCase())
  }
  for (const row of mockRows) {
    const submittedAt = typeof row.submitted_at === 'number' || /^\d+$/.test(String(row.submitted_at))
      ? new Date(Number(row.submitted_at)).toISOString()
      : String(row.submitted_at)
    const day = dayFor(submittedAt)
    day.attempts += Object.keys(row.answers && typeof row.answers === 'object' ? row.answers : {}).length
    day.learners.add(String(row.learner_email || '').toLowerCase())
    day.mockCompletions += 1
  }
  const today = new Date()
  data.daily = Array.from({ length: 30 }, (_, offset) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (29 - offset))
    const key = date.toISOString().slice(0, 10)
    const actual = daily.get(key)
    return {
      date: key,
      attempts: actual?.attempts ?? 0,
      learners: actual?.learners.size ?? 0,
      mockCompletions: actual?.mockCompletions ?? 0,
    }
  })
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
  sections: NoteSection[]
  keyPointsEn: string[]
  keyPointsHi: string[]
  shortcuts: Array<{ titleEn: string; titleHi: string; tipEn: string; tipHi: string }>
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
  supportEmail: 'support@sabpadho.com',
  supportPhone: '',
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
  updatedBy: '',
  updatedAt: null,
}

export type LearnerCreateInput = {
  name: string
  username?: string
  email: string
  target: string
  plan: string
  password?: string
}

export type LearnerUpdateInput = {
  name?: string
  username?: string
  email?: string
  target?: string
  plan?: string
  status?: LearnerStatus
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
  recordAiUploadUsage: (input: Omit<AdminAiUploadUsage, 'id' | 'adminUsername' | 'adminName' | 'adminRole' | 'createdAt'>) => Promise<AdminAiUploadUsage>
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
  importQuestions: (items: NewQuestionInput[], examId?: string) => Promise<number>
  setQuestionStatus: (ids: string[], status: PublishStatus) => void
  deleteQuestions: (ids: string[]) => Promise<void>
  // Mocks
  upsertMock: (mock: MockTest) => Promise<void>
  setMockStatus: (id: string, status: PublishStatus) => void
  duplicateMock: (id: string) => void
  deleteMock: (id: string) => Promise<void>
  // Learners & User Password Management
  setLearnerStatus: (id: string, status: LearnerStatus) => void
  createLearner: (input: LearnerCreateInput) => Promise<{ ok: boolean; error?: string }>
  updateLearner: (id: string, patch: LearnerUpdateInput) => Promise<{ ok: boolean; error?: string }>
  setLearnerPassword: (
    id: string,
    newPassword: string,
    revokeSessions?: boolean,
  ) => Promise<{ ok: boolean; error?: string }>
  revokeLearnerSession: (id: string) => Promise<{ ok: boolean; error?: string }>
  deleteLearner: (id: string) => Promise<{ ok: boolean; error?: string }>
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
        sections: n.sections ?? [],
        keyPoints: n.keyPointsEn,
        keyPointsHi: n.keyPointsHi,
        shortcuts: n.shortcuts ?? [],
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
  const [data, setDataState] = useState<AdminData>(emptyAdminData)
  const dataRef = useRef<AdminData>(emptyAdminData())

  /**
   * Applies an update immediately (ref + state) so handlers can read the value they just
   * wrote. React runs functional `setState` updaters during the next render, which used to
   * leave code like `setData(...); await pushSectionToBackend('exams', nextExams)` pushing
   * an empty/stale array and silently wiping the row on the server.
   */
  const setData = useCallback((update: AdminData | ((prev: AdminData) => AdminData)) => {
    const next =
      typeof update === 'function' ? (update as (prev: AdminData) => AdminData)(dataRef.current) : update
    dataRef.current = next
    setDataState(next)
  }, [])
  const [razorpay, setRazorpay] = useState<RazorpayAdminConfig>(DEFAULT_RAZORPAY)
  const [source, setSource] = useState<'supabase' | 'api' | 'local'>(
    isSupabaseConfigured ? 'supabase' : 'api',
  )
  const [syncing, setSyncing] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)

  useEffect(() => {
    purgeLegacyCatalogCaches()
  }, [])

  useEffect(() => {
    mirrorBrowserSharedKeys(data)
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
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(String(json.error || `Admin data sync failed (${res.status}).`))
        }
        setLastSyncedAt(json.updatedAt || new Date().toISOString())
        setSource(isSupabaseConfigured ? 'supabase' : 'api')
      } catch (error) {
        setSource('local')
        // Exam tracks must exist in the live catalog table; surface that failure to the editor.
        // Preserve the prior best-effort behavior for unrelated legacy sync calls.
        if (section === 'exams' || section === 'mocks') throw error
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

      let nextData = emptyAdminData()
      if (res.ok) {
        const payload = await res.json()
        if (payload.razorpay) {
          setRazorpay(payload.razorpay)
        }
        if (payload.catalog) {
          const catalogQuestions = Array.isArray(payload.catalog.questions) ? payload.catalog.questions : []
          nextData = {
            aiUsage: [],
            exams: Array.isArray(payload.catalog.exams) ? payload.catalog.exams : [],
            subjects: Array.isArray(payload.catalog.subjects) ? payload.catalog.subjects : [],
            questions: catalogQuestions,
            questionsTotal: catalogQuestions.length,
            publishedQuestions: catalogQuestions.filter((q: { status?: string }) => q.status === 'Published').length,
            notes: Array.isArray(payload.catalog.notes) ? payload.catalog.notes : [],
            mocks: Array.isArray(payload.catalog.mocks) ? payload.catalog.mocks : [],
            learners: Array.isArray(payload.catalog.learners) ? payload.catalog.learners : [],
            plans: Array.isArray(payload.catalog.plans) ? payload.catalog.plans : [],
            coupons: Array.isArray(payload.catalog.coupons) ? payload.catalog.coupons : [],
            announcements: Array.isArray(payload.catalog.announcements)
              ? payload.catalog.announcements
              : [],
            activity: Array.isArray(payload.catalog.activity) ? payload.catalog.activity : [],
            daily: Array.isArray(payload.catalog.daily) ? payload.catalog.daily : [],
          }
        }
      }

      if (isSupabaseConfigured && supabase) {
        const [
          examsRes,
          subjectsRes,
          chaptersRes,
          notesRes,
          questionsRes,
          publishedRes,
          mocksRes,
          learnersRes,
          plansRes,
          couponsRes,
          annRes,
          actRes,
          dailyRes,
          practiceAttemptsRes,
          mockAttemptsRes,
        ] = await Promise.all([
          supabase.from('exams').select('*').order('sort_order', { ascending: true }),
          supabase.from('subjects').select('*').order('sort_order', { ascending: true }),
          supabase.from('chapters').select('*').order('sort_order', { ascending: true }),
          supabase.from('chapter_notes').select('*').order('updated_at', { ascending: false }),
          fetchAllQuestionRows(),
          supabase.from('questions').select('id', { count: 'exact', head: true }).eq('status', 'Published'),
          supabase.from('mock_tests').select('*').order('updated_at', { ascending: false }),
          supabase.from('learners').select('*').order('joined_at', { ascending: false }),
          supabase.from('plans').select('*').order('sort_order', { ascending: true }),
          supabase.from('coupons').select('*').order('created_at', { ascending: false }),
          supabase.from('announcements').select('*').order('sent_at', { ascending: false }),
          supabase.from('activity_logs').select('*').order('created_at', { ascending: false }).limit(200),
          supabase.from('daily_metrics').select('*').order('metric_date', { ascending: true }).limit(30),
          fetchAllPracticeAttempts(),
          fetchAllMockAttempts(),
        ])

        // If the queryable exam table is still empty, retain exam records from the
        // server catalog so older tracks can be reopened and saved through the
        // service-key sync path instead of disappearing from the admin editor.
        if (examsRes.data && (examsRes.data.length > 0 || nextData.exams.length === 0)) {
          nextData.exams = examsRes.data.map((r) => ({
            id: String(r.id),
            label: String(r.label),
            shortLabel: String(r.short_label || r.label),
            tagline: String(r.tagline_en || ''),
            taglineHi: String(r.tagline_hi || ''),
            targetDisplay: String(r.target_display || r.label),
            targetDate: String(r.target_date || ''),
            daysToExam: Number(r.days_to_exam ?? 0),
            subjects: Array.isArray(r.subjects) ? r.subjects.map(String) : [],
            questionsCount: Number(r.questions_count ?? 100),
            durationMinutes: Number(r.duration_minutes ?? 60),
            sectionsCount: Number(r.sections_count ?? 4),
            positiveMarks: Number(r.positive_marks ?? 2),
            negativeMarks: Number(r.negative_marks ?? 0.5),
            status: (r.status as PublishStatus) || 'Published',
            updated: String(r.updated_at || new Date().toISOString()),
          }))
        }

        if (subjectsRes.data) {
          const chRows = chaptersRes.data || []
          const qRows = questionsRes.data || []
          nextData.subjects = subjectsRes.data.map((s) => ({
            id: String(s.id),
            slug: String(s.slug || s.id),
            name: String(s.name_en),
            nameHi: String(s.name_hi || s.name_en),
            short: String(s.short || s.name_en),
            code: String(s.code || 'SB'),
            tint: (s.tint as Subject['tint']) || 'violet',
            tagline: String(s.tagline || ''),
            description: String(s.description || ''),
            section: String(s.paper_section || ''),
            learners: Number(s.learners ?? 0),
            accuracy: Number(s.accuracy ?? 0),
            status: (s.status as PublishStatus) || 'Published',
            exams: Array.isArray(s.exams) ? s.exams.map(String) : [],
            chapters: chRows
              .filter((c) => c.subject_id === s.id)
              .map((c) => ({
                id: String(c.id),
                slug: String(c.slug),
                title: String(c.title_en),
                titleEn: String(c.title_en),
                titleHi: String(c.title_hi || c.title_en),
                blurb: String(c.blurb || ''),
                outline: Array.isArray(c.outline) ? c.outline.map(String) : [],
                notesMarkdown: String(c.notes_markdown || ''),
                minutes: Number(c.minutes ?? 10),
                questions: qRows.filter((q) => q.chapter_id === c.id).length,
                status: (c.status as PublishStatus) || 'Published',
                difficulty: (c.difficulty as Difficulty) || 'Medium',
                updated: String(c.updated_at || new Date().toISOString()),
                isFree: Boolean(c.is_free),
                exams: Array.isArray(c.exams) ? c.exams.map(String) : [],
                attempts: c.attempts ?? 0,
                accuracy: c.accuracy ?? 0,
              })),
          }))
        }

        if (notesRes.data) {
          nextData.notes = notesRes.data.map((n) => ({
            id: String(n.id),
            subjectId: String(n.subject_id),
            chapterId: String(n.chapter_id),
            titleEn: String(n.title_en || n.title || ''),
            titleHi: String(n.title_hi || n.title_en || n.title || ''),
            contentEn: String(n.content_en || n.summary || ''),
            contentHi: String(n.content_hi || n.summary_hi || n.content_en || n.summary || ''),
            sections: Array.isArray(n.sections) ? n.sections as NoteSection[] : [],
            keyPointsEn: Array.isArray(n.key_points_en) ? n.key_points_en.map(String) : Array.isArray(n.key_points) ? n.key_points.map(String) : [],
            keyPointsHi: Array.isArray(n.key_points_hi) ? n.key_points_hi.map(String) : [],
            shortcuts: Array.isArray(n.shortcuts) ? n.shortcuts as ChapterNoteRecord['shortcuts'] : [],
            formulas: Array.isArray(n.formulas)
              ? (n.formulas as Array<{ label: string; expr: string }>)
              : [],
            isFree: typeof n.is_free === 'boolean' ? n.is_free : true,
            exams: Array.isArray(n.exams) ? n.exams.map(String) : [],
            status: (n.status as PublishStatus) || 'Published',
            sourceFilename: n.source_filename || n.source_file ? String(n.source_filename || n.source_file) : undefined,
            updated: String(n.updated_at || new Date().toISOString()),
          }))
        }

        if (questionsRes.data) {
          const subMap = new Map(nextData.subjects.map((s) => [s.id, s]))
          nextData.questions = questionsRes.data.map((q) => {
            const sub = subMap.get(String(q.subject_id))
            const chap = sub?.chapters.find((c) => c.id === String(q.chapter_id))
            const optEn = Array.isArray(q.options_en) ? q.options_en.map(String) : ['', '', '', '']
            const optHi = Array.isArray(q.options_hi) ? q.options_hi.map(String) : optEn
            return {
              id: String(q.id),
              subject: sub?.name || String(q.subject_id),
              subjectId: String(q.subject_id),
              chapter: chap?.title || String(q.chapter_id),
              chapterId: String(q.chapter_id),
              prompt: String(q.prompt_en),
              promptHi: String(q.prompt_hi || q.prompt_en),
              optionsEn: [optEn[0] || '', optEn[1] || '', optEn[2] || '', optEn[3] || ''],
              optionsHi: [optHi[0] || '', optHi[1] || '', optHi[2] || '', optHi[3] || ''],
              correct: (Number(q.correct_index ?? 0) as 0 | 1 | 2 | 3),
              explanationEn: String(q.explanation_en || ''),
              explanationHi: String(q.explanation_hi || q.explanation_en || ''),
              exams: Array.isArray(q.exams) ? q.exams.map(String) : [],
              difficulty: (q.difficulty as Difficulty) || 'Medium',
              type: q.question_type === 'Numeric' ? 'Numeric' : 'MCQ',
              language: q.prompt_hi ? 'EN + HI' : 'EN',
              status: (q.status as PublishStatus) || 'Published',
              accuracy: Number(q.accuracy ?? 0),
              sourceFilename: q.source_file ? String(q.source_file) : undefined,
              updated: String(q.updated_at || new Date().toISOString()),
            }
          })
          nextData.questionsTotal = questionsRes.count ?? 0
          nextData.publishedQuestions = publishedRes.count ?? 0
        }

        if (mocksRes.data) {
          nextData.mocks = mocksRes.data.map((m) => ({
            id: String(m.id),
            title: String(m.title),
            exam: String(m.exam),
            kind: (m.kind as MockTest['kind']) || 'Full length',
            learnerStatus: (m.learner_status as MockTest['learnerStatus']) || 'available',
            sections: Array.isArray(m.sections) ? m.sections.length : 4,
            sectionDetails: Array.isArray(m.sections) ? m.sections : [],
            questions: Number(m.total_questions ?? 100),
            totalMarks: Number(m.total_marks ?? 200),
            minutes: Number(m.duration_minutes ?? 60),
            descriptionEn: String(m.description_en || ''),
            descriptionHi: String(m.description_hi || ''),
            opensOn: m.opens_on ? String(m.opens_on) : undefined,
            attempts: Number(m.attempts ?? 0),
            avgScore: Number(m.avg_score ?? 0),
            status: (m.status as PublishStatus) || 'Published',
            updated: String(m.updated_at || new Date().toISOString()),
          }))
        }

        if (learnersRes.data) {
          const tableLearners = learnersRes.data.map((l) => ({
            id: String(l.id),
            username: l.username
              ? String(l.username)
              : String(l.email || '').split('@')[0],
            name: String(l.name),
            email: String(l.email),
            status: (l.status as LearnerStatus) || 'Active',
            target: String(l.preferred_exam || ''),
            plan: String(l.plan || 'Free plan'),
            passwordSet: Boolean(l.password_hash),
            activeDevice: null,
            joined: String(l.joined_at || new Date().toISOString()),
            lastActive: String(l.last_active_at || l.joined_at || new Date().toISOString()),
            attempts: Number(l.attempts ?? 0),
            accuracy: Number(l.accuracy ?? 0),
            streak: Number(l.streak ?? 0),
            saved: Number(l.saved ?? 0),
          }))
          // `nextData.learners` still holds the /api/admin/state list here; keep the
          // accounts that exist only in platform_state instead of dropping them.
          nextData.learners = mergeStateOnlyLearners(tableLearners, nextData.learners)
        }

        if (plansRes.data) {
          nextData.plans = plansRes.data.map((p) => ({
            id: String(p.id),
            name: String(p.name),
            price: Number(p.price ?? 0),
            mrpPrice: Number(p.mrp_price ?? p.price ?? 0),
            period: (p.period as Plan['period']) || 'year',
            razorpayPlanId: String(p.razorpay_plan_id || ''),
            examScope: String(p.exam_scope || 'All Exams'),
            gstInclusive: typeof p.gst_inclusive === 'boolean' ? p.gst_inclusive : true,
            tagline: String(p.tagline || ''),
            learners: Number(p.learners ?? 0),
            status: (p.status as PublishStatus) || 'Published',
            featured: Boolean(p.featured),
            features: Array.isArray(p.features) ? p.features.map(String) : [],
          }))
        }

        if (couponsRes.data) {
          nextData.coupons = couponsRes.data.map((c) => ({
            id: String(c.id),
            code: String(c.code),
            discount: Number(c.discount ?? 0),
            kind: c.kind === 'flat' ? 'flat' : 'percent',
            plan: String(c.plan || ''),
            redemptions: Number(c.redemptions ?? 0),
            limit: Number(c.redemption_limit ?? 100),
            expires: String(c.expires_at),
            status: (c.status as CouponStatus) || 'Active',
          }))
        }

        if (annRes.data) {
          nextData.announcements = annRes.data.map((a) => ({
            id: String(a.id),
            title: String(a.title),
            body: String(a.body),
            audience: String(a.audience || 'All learners'),
            status: a.status === 'Draft' ? 'Draft' : 'Sent',
            sentAt: String(a.sent_at || new Date().toISOString()),
          }))
        }

        if (actRes.data) {
          nextData.activity = actRes.data.map((e) => ({
            id: String(e.id),
            actor: String(e.actor),
            actorRole: String(e.actor_role || 'staff'),
            action: String(e.action),
            target: String(e.target),
            at: String(e.created_at || new Date().toISOString()),
          }))
        }

        if (dailyRes.data) {
          nextData.daily = dailyRes.data.map((d) => ({
            date: String(d.metric_date),
            attempts: Number(d.attempts ?? 0),
            learners: Number(d.learners ?? 0),
          }))
        }

        // Admin dashboard/analytics derive live progress from learner activity rows,
        // not the seed-only daily_metrics table or stale learners.attempts columns.
        if (Array.isArray(practiceAttemptsRes.data) && Array.isArray(mockAttemptsRes.data)) {
          overlayLearnerActivity(nextData, practiceAttemptsRes.data, mockAttemptsRes.data)
        }
      }

      try {
        const usageRes = await fetch('/api/admin/ai-usage', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        })
        if (usageRes.ok) {
          const usagePayload = await usageRes.json()
          nextData.aiUsage = Array.isArray(usagePayload.events) ? usagePayload.events as AdminAiUploadUsage[] : []
        }
      } catch {
        // Usage analytics should never prevent the rest of the admin state from loading.
      }

      setData(nextData)
      setLastSyncedAt(new Date().toISOString())
      setSource(isSupabaseConfigured ? 'supabase' : 'api')
    } catch {
      setSource('local')
    } finally {
      setSyncing(false)
    }
  }, [token])

  useEffect(() => {
    void refreshState()
  }, [refreshState])

  const recordAiUploadUsage = useCallback(
    async (input: Omit<AdminAiUploadUsage, 'id' | 'adminUsername' | 'adminName' | 'adminRole' | 'createdAt'>) => {
      const response = await fetch('/api/admin/ai-usage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(input),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || !payload.event) {
        throw new Error(String(payload.error || 'AI usage could not be recorded.'))
      }
      const event = payload.event as AdminAiUploadUsage
      setData((prev) => ({ ...prev, aiUsage: [event, ...prev.aiUsage].slice(0, 250) }))
      return event
    },
    [token],
  )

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
        const { error } = await supabase.from('subjects').upsert({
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
        if (error) throw error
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
        sections: note.sections ?? [],
        keyPointsEn: note.keyPointsEn,
        keyPointsHi: note.keyPointsHi.length ? note.keyPointsHi : note.keyPointsEn,
        shortcuts: note.shortcuts ?? [],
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
      if (isSupabaseConfigured && supabase) {
        const legacySummary = record.contentEn
        const { error } = await supabase.from('chapter_notes').upsert({
          id: record.id,
          subject_id: record.subjectId,
          chapter_id: record.chapterId,
          exams: record.exams,
          title: record.titleEn,
          title_en: record.titleEn,
          title_hi: record.titleHi,
          summary: legacySummary,
          summary_hi: record.contentHi,
          content_en: record.contentEn,
          content_hi: record.contentHi,
          key_points: record.keyPointsEn,
          key_points_en: record.keyPointsEn,
          key_points_hi: record.keyPointsHi,
          sections: record.sections,
          shortcuts: record.shortcuts,
          formulas: record.formulas,
          is_free: record.isFree,
          source_file: record.sourceFilename ?? null,
          source_filename: record.sourceFilename ?? null,
          status: record.status,
          updated_at: now,
        })
        if (error) throw error
      }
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
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('chapter_notes').update({ status, updated_at: new Date().toISOString() }).eq('id', noteId)
        if (error) throw error
      }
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
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.from('chapter_notes').delete().eq('id', noteId)
        if (error) throw error
      }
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
    async (items: NewQuestionInput[], examId?: string) => {
      if (!items.length) return 0
      const now = new Date().toISOString()
      const created: Question[] = items.map((input, idx) => ({
        id: `Q-IMPORT-${crypto.randomUUID()}-${idx + 1}`,
        subject: input.subjectName,
        subjectId: input.subjectId,
        chapter: input.chapterTitle,
        chapterId: input.chapterId,
        prompt: input.promptEn,
        promptHi: input.promptHi,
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
      // Only send this batch. The server validates it and inserts public.questions
      // before acknowledging success; existing catalog rows are never replaced.
      setSyncing(true)
      try {
        const response = await fetch('/api/admin/questions/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ questions: created, examId }),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(String(result.error || `Question import failed (${response.status}).`))
        setLastSyncedAt(result.updatedAt || now)
        setSource(isSupabaseConfigured ? 'supabase' : 'api')
      } finally {
        setSyncing(false)
      }
      setData((prev) => ({
        ...prev,
        questions: [...created, ...prev.questions],
        questionsTotal: prev.questionsTotal + created.length,
        publishedQuestions: prev.publishedQuestions + created.filter((q) => q.status === 'Published').length,
      }))
      return created.length
    },
    [token],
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
  // LEARNERS & USER PASSWORD MANAGEMENT
  // ==========================================================================
  const updateLearner = useCallback(
    async (id: string, patch: LearnerUpdateInput) => {
      try {
        const res = await fetch(`/api/admin/learners/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(patch),
        })
        const json = await res.json()
        if (!res.ok) {
          return { ok: false, error: json.error || 'Could not update learner account.' }
        }
        if (Array.isArray(json.learners)) {
          setData((prev) => ({ ...prev, learners: json.learners }))
        }
        if (isSupabaseConfigured && supabase) {
          const current = data.learners.find((l) => l.id === id)
          void supabase.rpc('admin_update_learner_account', {
            p_learner_id: id,
            p_name: patch.name ?? current?.name ?? '',
            p_username: patch.username ?? current?.username ?? '',
            p_email: patch.email ?? current?.email ?? '',
            p_preferred_exam: patch.target ?? current?.target ?? '',
            p_plan: patch.plan ?? current?.plan ?? 'Free plan',
            p_status: patch.status ?? current?.status ?? 'Active',
          })
        }
        await refreshState()
        return { ok: true }
      } catch {
        return { ok: false, error: 'Network error while updating learner account.' }
      }
    },
    [data.learners, refreshState, token],
  )

  const setLearnerStatus = useCallback(
    (id: string, status: LearnerStatus) => {
      void updateLearner(id, { status })
    },
    [updateLearner],
  )

  const createLearner = useCallback(
    async (input: LearnerCreateInput) => {
      try {
        const res = await fetch('/api/admin/learners', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(input),
        })
        const json = await res.json()
        if (!res.ok) {
          return { ok: false, error: json.error || 'Could not create learner account.' }
        }
        if (Array.isArray(json.learners)) {
          setData((prev) => ({ ...prev, learners: json.learners }))
        }
        await refreshState()
        return { ok: true }
      } catch {
        return { ok: false, error: 'Network error while creating learner account.' }
      }
    },
    [refreshState, token],
  )

  const setLearnerPassword = useCallback(
    async (id: string, newPassword: string, revokeSessions = true) => {
      try {
        const res = await fetch(`/api/admin/learners/${encodeURIComponent(id)}/password`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ newPassword, revokeSessions }),
        })
        const json = await res.json()
        if (!res.ok) {
          return { ok: false, error: json.error || 'Could not update learner password.' }
        }
        if (isSupabaseConfigured && supabase) {
          const current = data.learners.find((l) => l.id === id)
          void supabase.rpc('admin_set_learner_password', {
            p_learner_id: id,
            p_username: current?.username ?? '',
            p_new_password: newPassword,
            p_revoke_sessions: revokeSessions,
          })
        }
        await refreshState()
        return { ok: true }
      } catch {
        return { ok: false, error: 'Network error while updating learner password.' }
      }
    },
    [data.learners, refreshState, token],
  )

  const revokeLearnerSession = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/admin/learners/${encodeURIComponent(id)}/revoke-session`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        })
        const json = await res.json()
        if (!res.ok) {
          return { ok: false, error: json.error || 'Could not clear active session.' }
        }
        await refreshState()
        return { ok: true }
      } catch {
        return { ok: false, error: 'Network error while revoking learner session.' }
      }
    },
    [refreshState, token],
  )

  const deleteLearner = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/admin/learners/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        })
        const json = await res.json()
        if (!res.ok) {
          return { ok: false, error: json.error || 'Could not delete learner account.' }
        }
        if (isSupabaseConfigured && supabase) {
          void supabase.from('learners').delete().eq('id', id)
        }
        await refreshState()
        return { ok: true }
      } catch {
        return { ok: false, error: 'Network error while deleting learner account.' }
      }
    },
    [refreshState, token],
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
        message: json.message || `${json.signatureCheck} (${json.mode.toUpperCase()})`,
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
      recordAiUploadUsage,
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
      createLearner,
      updateLearner,
      setLearnerPassword,
      revokeLearnerSession,
      deleteLearner,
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
      recordAiUploadUsage,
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
      createLearner,
      updateLearner,
      setLearnerPassword,
      revokeLearnerSession,
      deleteLearner,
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
