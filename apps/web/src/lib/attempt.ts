import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { AttemptSnapshot, MockPaper } from '../data/mocks'
import type { Question } from '../data/question-types'
import {
  buildEmptyAccuracyTrend,
  buildEmptyWeeklyActivity,
  type AccuracyTrendPoint,
  type AttemptRow,
  type ChapterPulseRow,
  type DailyActivityPoint,
} from '../data/learner'
import { useAuth } from './auth'
import { useCatalog } from './catalog'
import { isSupabaseConfigured, supabase } from './supabase'

export type InProgressAttempt = {
  paperId: string
  answers: Record<string, number>
  marked: string[]
  startedAt: number
  durationSeconds: number
  sectionIndex: number
  index: number
}

export type PracticeSprintRecord = {
  id: string
  learnerId: string
  subjectId: string
  subjectShort: string
  chapterId: string
  chapterSlug: string
  chapterTitle: string
  totalQuestions: number
  correctCount: number
  accuracy: number
  durationMinutes: number
  durationSeconds?: number
  createdAt: string
}

export type TestPerformancePoint = {
  id: string
  title: string
  shortLabel: string
  kind: 'mock' | 'topic'
  date: string
  ts: number
  accuracy: number
  speedQpm: number
  secPerQuestion: number
  attempted: number
  total: number
  to: string
}

const ATTEMPT_PREFIX = 'sabpadho-attempt-'
const RESULT_PREFIX = 'sabpadho-result-'
const PRACTICE_HISTORY_KEY = 'sabpadho-practice-history-v1'
const ACTIVITY_EVENT = 'sabpadho-learner-activity-updated'

function emitActivityEvent() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(ACTIVITY_EVENT))
  }
}

function getActiveLearnerId(): string {
  try {
    const raw = localStorage.getItem('sabpadho-auth-v2')
    if (!raw) return 'guest'
    const parsed = JSON.parse(raw) as { id?: string; username?: string }
    return parsed?.id || parsed?.username || 'guest'
  } catch {
    return 'guest'
  }
}

/**
 * Attempt rows live in practice_attempts / mock_attempts, both keyed by
 * `learner_email` (see database/migrations/20261124_005_learner_activity_tables.sql).
 */
function getActiveLearnerEmail(): string | null {
  try {
    const raw = localStorage.getItem('sabpadho-auth-v2')
    if (!raw) return null
    const parsed = JSON.parse(raw) as { email?: string; username?: string }
    const email = String(parsed?.email || '').trim().toLowerCase()
    if (email.includes('@')) return email
    const username = String(parsed?.username || '').trim().toLowerCase()
    return username.includes('@') ? username : null
  } catch {
    return null
  }
}

function learnerEmailFor(user: { email?: string; username?: string } | null | undefined) {
  const email = String(user?.email || '').trim().toLowerCase()
  if (email.includes('@')) return email
  const username = String(user?.username || '').trim().toLowerCase()
  return username.includes('@') ? username : null
}

export function loadAttempt(paperId: string): InProgressAttempt | null {
  try {
    const raw = localStorage.getItem(ATTEMPT_PREFIX + paperId)
    return raw ? (JSON.parse(raw) as InProgressAttempt) : null
  } catch {
    return null
  }
}

export function saveAttempt(snapshot: InProgressAttempt) {
  try {
    localStorage.setItem(ATTEMPT_PREFIX + snapshot.paperId, JSON.stringify(snapshot))
    emitActivityEvent()
  } catch {
    // ignore
  }
}

export function clearAttempt(paperId: string) {
  try {
    localStorage.removeItem(ATTEMPT_PREFIX + paperId)
    emitActivityEvent()
  } catch {
    // ignore
  }
}

export function loadResult(paperId: string): AttemptSnapshot | null {
  try {
    const scope = getActiveLearnerId()
    const scopedRaw = localStorage.getItem(`${RESULT_PREFIX}${scope}:${paperId}`)
    if (scopedRaw) return JSON.parse(scopedRaw) as AttemptSnapshot
    const legacyRaw = localStorage.getItem(RESULT_PREFIX + paperId)
    return legacyRaw ? (JSON.parse(legacyRaw) as AttemptSnapshot) : null
  } catch {
    return null
  }
}

export function saveResult(snapshot: AttemptSnapshot) {
  const learnerId = getActiveLearnerId()
  try {
    localStorage.setItem(`${RESULT_PREFIX}${learnerId}:${snapshot.paperId}`, JSON.stringify(snapshot))
    emitActivityEvent()
  } catch {
    // ignore
  }

  const owner = getActiveLearnerEmail()
  if (isSupabaseConfigured && supabase && owner) {
    const submittedAt = Date.parse(snapshot.submittedAt)
    void supabase
      .from('mock_attempts')
      .upsert(
        {
          learner_email: owner,
          paper_id: snapshot.paperId,
          answers: snapshot.answers,
          marked: snapshot.marked,
          time_used_seconds: snapshot.timeUsedSeconds,
          submitted_at: Number.isFinite(submittedAt) ? submittedAt : Date.now(),
        },
        { onConflict: 'learner_email,paper_id' },
      )
  }
}

function readLocalPracticeHistory(learnerId: string): PracticeSprintRecord[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(`${PRACTICE_HISTORY_KEY}:${learnerId}`)
    if (!raw) return []
    const parsed = JSON.parse(raw) as PracticeSprintRecord[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/** Merge device history with database history without counting the same sprint twice. */
function mergePracticeHistory(
  databaseRows: PracticeSprintRecord[],
  localRows: PracticeSprintRecord[],
): PracticeSprintRecord[] {
  const matchedDatabaseRows = new Set<number>()
  const unmatchedLocal: PracticeSprintRecord[] = []
  for (const local of localRows) {
    const localTime = Date.parse(local.createdAt)
    const matchIndex = databaseRows.findIndex((database, index) => {
      if (matchedDatabaseRows.has(index)) return false
      if (
        database.chapterId !== local.chapterId ||
        database.totalQuestions !== local.totalQuestions ||
        database.correctCount !== local.correctCount
      ) return false
      const databaseTime = Date.parse(database.createdAt)
      return Number.isFinite(localTime) && Number.isFinite(databaseTime) &&
        Math.abs(databaseTime - localTime) < 10 * 60 * 1000
    })
    if (matchIndex >= 0) matchedDatabaseRows.add(matchIndex)
    else unmatchedLocal.push(local)
  }
  return [...databaseRows, ...unmatchedLocal].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  )
}

export function recordPracticeSprint(input: Omit<PracticeSprintRecord, 'id' | 'learnerId' | 'createdAt'>) {
  const learnerId = getActiveLearnerId()
  const record: PracticeSprintRecord = {
    ...input,
    id: `sprint-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    learnerId,
    createdAt: new Date().toISOString(),
  }
  try {
    const current = readLocalPracticeHistory(learnerId)
    const next = [record, ...current].slice(0, 100)
    localStorage.setItem(`${PRACTICE_HISTORY_KEY}:${learnerId}`, JSON.stringify(next))
    emitActivityEvent()
  } catch {
    // ignore
  }

  const owner = getActiveLearnerEmail()
  if (isSupabaseConfigured && supabase && owner) {
    void supabase.from('practice_attempts').insert({
      learner_email: owner,
      chapter_id: input.chapterId,
      correct_count: input.correctCount,
      total_count: input.totalQuestions,
      duration_seconds: Math.max(
        1,
        Math.round(input.durationSeconds ?? input.durationMinutes * 60),
      ),
    })
  }
}

export function scoreSnapshot(
  paper: MockPaper,
  snapshot: AttemptSnapshot,
  resolveQuestion?: (id: string) => Question | undefined,
) {
  let correct = 0
  let wrong = 0
  let unattempted = 0
  const sections = paper.sections.map((section) => {
    const qids = section.questionIds ?? []
    let secCorrect = 0
    let secWrong = 0
    qids.forEach((qid) => {
      const pick = snapshot.answers[qid]
      const question = resolveQuestion ? resolveQuestion(qid) : undefined
      if (pick === undefined) {
        unattempted += 1
      } else if (question && pick === question.correct) {
        correct += 1
        secCorrect += 1
      } else {
        wrong += 1
        secWrong += 1
      }
    })
    const positiveMarks = section.marksPerQuestion ?? 2
    const negativeMarks = section.negativeMarksPerQuestion ?? 0.5
    const score = secCorrect * positiveMarks - secWrong * negativeMarks
    const max = qids.length * positiveMarks
    const attempted = secCorrect + secWrong
    const accuracy = attempted ? Math.round((secCorrect / attempted) * 100) : 0
    return {
      name: section.name,
      score,
      max,
      total: qids.length,
      correct: secCorrect,
      wrong: secWrong,
      accuracy,
    }
  })
  const score = sections.reduce((sum, section) => sum + section.score, 0)
  const maxScore = sections.reduce((sum, section) => sum + section.max, 0)
  const attempted = correct + wrong
  const accuracy = attempted ? Math.round((correct / attempted) * 100) : 0
  return {
    score,
    maxScore,
    correct,
    wrong,
    unattempted,
    accuracy,
    sections,
  }
}

function formatShortDate(iso: string): string {
  try {
    const dt = new Date(iso)
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    return `${dt.getDate()} ${months[dt.getMonth()]}`
  } catch {
    return ''
  }
}

type RawDbSprintRow = {
  id: string
  chapter_id: string
  total_count: number
  correct_count: number
  duration_seconds: number
  created_at: string
}

export type LearnerActivityValue = ReturnType<typeof useComputeLearnerActivity>

export const LearnerActivityContext = createContext<LearnerActivityValue | null>(null)

export function useComputeLearnerActivity() {
  const { user } = useAuth()
  const { mockPapers, questionById, subjectById, allChapters, loading: catalogLoading } = useCatalog()
  const learnerId = user?.id || user?.username || 'guest'
  const owner = learnerEmailFor(user)
  const hasRemote = Boolean(isSupabaseConfigured && supabase && owner)
  const [tick, setTick] = useState(0)
  const [rawDbSprints, setRawDbSprints] = useState<RawDbSprintRow[] | null>(null)
  const [dbMocks, setDbMocks] = useState<AttemptSnapshot[] | null>(null)
  const [remoteLoading, setRemoteLoading] = useState<boolean>(hasRemote)
  const loadedOwnerRef = useRef<string | null>(null)

  const reload = useCallback(() => setTick((v) => v + 1), [])

  useEffect(() => {
    window.addEventListener(ACTIVITY_EVENT, reload)
    window.addEventListener('storage', reload)
    return () => {
      window.removeEventListener(ACTIVITY_EVENT, reload)
      window.removeEventListener('storage', reload)
    }
  }, [reload])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !owner) {
      loadedOwnerRef.current = null
      setRawDbSprints(null)
      setDbMocks(null)
      setRemoteLoading(false)
      return
    }
    let active = true
    const isInitialForOwner = loadedOwnerRef.current !== owner
    if (isInitialForOwner) {
      setRemoteLoading(true)
    }
    Promise.all([
      supabase
        .from('practice_attempts')
        .select('*')
        .eq('learner_email', owner)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('mock_attempts')
        .select('*')
        .eq('learner_email', owner)
        .order('submitted_at', { ascending: false })
        .limit(50),
    ])
      .then(([sprintRes, mockRes]) => {
        if (!active) return
        if (!sprintRes.error && Array.isArray(sprintRes.data)) {
          setRawDbSprints(
            sprintRes.data.map((row) => ({
              id: String(row.id),
              chapter_id: String(row.chapter_id ?? ''),
              total_count: Number(row.total_count ?? 0),
              correct_count: Number(row.correct_count ?? 0),
              duration_seconds: Number(row.duration_seconds ?? 0),
              created_at: String(row.created_at ?? ''),
            })),
          )
        }
        if (!mockRes.error && Array.isArray(mockRes.data)) {
          setDbMocks(
            mockRes.data.map((row) => ({
              paperId: String(row.paper_id),
              answers: (row.answers as Record<string, number>) ?? {},
              marked: Array.isArray(row.marked) ? (row.marked as string[]) : [],
              timeUsedSeconds: Number(row.time_used_seconds ?? 0),
              // mock_attempts.submitted_at is a bigint epoch in the schema.
              submittedAt: new Date(
                Number(row.submitted_at) || Date.parse(String(row.submitted_at)) || Date.now(),
              ).toISOString(),
            })),
          )
        }
      })
      .catch(() => {
        /* ignore network errors and fall back to local activity */
      })
      .finally(() => {
        if (!active) return
        loadedOwnerRef.current = owner
        setRemoteLoading(false)
      })
    return () => {
      active = false
    }
  }, [owner, tick])

  const dbSprints = useMemo<PracticeSprintRecord[] | null>(() => {
    if (!rawDbSprints || !owner) return null
    return rawDbSprints.map((row) => {
      const chapter = allChapters.find((c) => c.id === row.chapter_id)
      const subjectId = chapter?.subjectId || ''
      const subject = subjectById[subjectId]
      const totalCount = row.total_count
      const correctCount = row.correct_count
      return {
        id: row.id,
        learnerId: owner,
        subjectId,
        subjectShort: subject?.short || subjectId,
        chapterId: row.chapter_id,
        chapterSlug: chapter?.slug || row.chapter_id,
        chapterTitle: chapter?.title.en || row.chapter_id,
        totalQuestions: totalCount,
        correctCount,
        accuracy: totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0,
        durationMinutes: Math.max(1, Math.round(row.duration_seconds / 60)),
        durationSeconds: Math.max(1, row.duration_seconds || 60),
        createdAt: row.created_at,
      }
    })
  }, [rawDbSprints, owner, allChapters, subjectById])

  const loading = catalogLoading || (hasRemote && (remoteLoading || loadedOwnerRef.current !== owner))

  return useMemo(() => {
    void tick
    const localSprints = readLocalPracticeHistory(learnerId)
    const sprints = mergePracticeHistory(dbSprints ?? [], localSprints)
    const mockResults: Array<{ paper: MockPaper; snapshot: AttemptSnapshot }> = []

    if (dbMocks) {
      for (const snap of dbMocks) {
        const paper = mockPapers.find((p) => p.id === snap.paperId)
        if (paper) mockResults.push({ paper, snapshot: snap })
      }
    } else {
      for (const paper of mockPapers) {
        const snap = loadResult(paper.id)
        if (snap) mockResults.push({ paper, snapshot: snap })
      }
    }

    const weekly = buildEmptyWeeklyActivity()
    const byDateKey = new Map<string, DailyActivityPoint>()
    for (const day of weekly) byDateKey.set(day.dateKey, day)

    const activeDateKeys = new Set<string>()
    let totalQuestionsAllTime = 0
    let totalCorrectAllTime = 0

    const chapterAgg = new Map<
      string,
      { chapter: string; subject: string; attempts: number; correct: number; total: number }
    >()
    const subjectAgg = new Map<string, { attempts: number; correct: number; total: number }>()

    for (const sp of sprints) {
      const dateKey = sp.createdAt.slice(0, 10)
      activeDateKeys.add(dateKey)
      const slot = byDateKey.get(dateKey)
      if (slot) {
        slot.questions += sp.totalQuestions
        slot.minutes += sp.durationMinutes
      }
      totalQuestionsAllTime += sp.totalQuestions
      totalCorrectAllTime += sp.correctCount

      const chPrev = chapterAgg.get(sp.chapterId) ?? {
        chapter: sp.chapterTitle,
        subject: sp.subjectShort,
        attempts: 0,
        correct: 0,
        total: 0,
      }
      chPrev.attempts += 1
      chPrev.correct += sp.correctCount
      chPrev.total += sp.totalQuestions
      chapterAgg.set(sp.chapterId, chPrev)

      const subPrev = subjectAgg.get(sp.subjectId) ?? { attempts: 0, correct: 0, total: 0 }
      subPrev.attempts += 1
      subPrev.correct += sp.correctCount
      subPrev.total += sp.totalQuestions
      subjectAgg.set(sp.subjectId, subPrev)
    }

    for (const { paper, snapshot } of mockResults) {
      const dateKey = snapshot.submittedAt.slice(0, 10)
      activeDateKeys.add(dateKey)
      const scored = scoreSnapshot(paper, snapshot, questionById)
      const answered = scored.correct + scored.wrong
      const mins = Math.max(1, Math.round(snapshot.timeUsedSeconds / 60))
      const slot = byDateKey.get(dateKey)
      if (slot) {
        slot.questions += answered
        slot.minutes += mins
      }
      totalQuestionsAllTime += answered
      totalCorrectAllTime += scored.correct

      // Feed mock question answers into subject & chapter stats for strengths/weaknesses
      for (const sec of paper.sections) {
        for (const qid of sec.questionIds ?? []) {
          const pick = snapshot.answers[qid]
          if (pick === undefined) continue
          const q = questionById(qid)
          if (!q) continue
          const isRight = pick === q.correct
          const sub = subjectById[q.subjectId]
          if (q.subjectId) {
            const subPrev = subjectAgg.get(q.subjectId) ?? { attempts: 0, correct: 0, total: 0 }
            subPrev.attempts += 1
            subPrev.total += 1
            if (isRight) subPrev.correct += 1
            subjectAgg.set(q.subjectId, subPrev)
          }
          if (q.chapterId) {
            const ch = allChapters.find((c) => c.id === q.chapterId)
            const chPrev = chapterAgg.get(q.chapterId) ?? {
              chapter: ch?.title.en || q.chapterId,
              subject: sub?.short || q.subjectId || 'General',
              attempts: 0,
              correct: 0,
              total: 0,
            }
            chPrev.attempts += 1
            chPrev.total += 1
            if (isRight) chPrev.correct += 1
            chapterAgg.set(q.chapterId, chPrev)
          }
        }
      }
    }

    const questionsThisWeek = weekly.reduce((sum, d) => sum + d.questions, 0)
    const minutesThisWeek = weekly.reduce((sum, d) => sum + d.minutes, 0)
    const overallAccuracy =
      totalQuestionsAllTime > 0 ? Math.round((totalCorrectAllTime / totalQuestionsAllTime) * 100) : 0

    // Compute consecutive-day streak up to today
    let streak = 0
    const cursor = new Date()
    for (let i = 0; i < 365; i += 1) {
      const key = cursor.toISOString().slice(0, 10)
      if (activeDateKeys.has(key)) {
        streak += 1
        cursor.setDate(cursor.getDate() - 1)
      } else if (i === 0) {
        // Allow today not yet completed if yesterday was active
        cursor.setDate(cursor.getDate() - 1)
      } else {
        break
      }
    }

    const trend: AccuracyTrendPoint[] =
      totalQuestionsAllTime > 0
        ? buildEmptyAccuracyTrend().map((item, idx, arr) =>
            idx === arr.length - 1 ? { ...item, accuracy: overallAccuracy } : item,
          )
        : buildEmptyAccuracyTrend()

    const combinedAttempts: Array<{ ts: number; row: AttemptRow }> = [
      ...sprints.map((sp) => ({
        ts: Date.parse(sp.createdAt) || 0,
        row: {
          id: sp.id,
          title: sp.chapterTitle,
          kind: 'Test' as const,
          subject: sp.subjectShort,
          date: formatShortDate(sp.createdAt),
          score: `${sp.correctCount} / ${sp.totalQuestions}`,
          accuracy: sp.accuracy,
          to: `/app/practice/${sp.chapterSlug}`,
        },
      })),
      ...mockResults.map(({ paper, snapshot }) => {
        const scored = scoreSnapshot(paper, snapshot, questionById)
        return {
          ts: Date.parse(snapshot.submittedAt) || 0,
          row: {
            id: `${paper.id}-${snapshot.submittedAt}`,
            title: paper.title,
            kind: 'Mock' as const,
            subject: paper.exam || 'Mock',
            date: formatShortDate(snapshot.submittedAt),
            score: `${scored.score} / ${scored.maxScore}`,
            accuracy: scored.accuracy,
            to: `/app/mocks/${paper.id}/result`,
          },
        }
      }),
    ]
    combinedAttempts.sort((a, b) => b.ts - a.ts)
    const recentAttempts = combinedAttempts.slice(0, 8).map((x) => x.row)

    // Chronological (oldest -> newest) accuracy & speed points across all completed tests
    const testPerformanceHistory: TestPerformancePoint[] = [
      ...sprints.map((sp) => {
        const secs = Math.max(
          15,
          sp.durationSeconds && sp.durationSeconds > 0
            ? sp.durationSeconds
            : Math.max(1, sp.durationMinutes) * 60,
        )
        const attempted = Math.max(1, sp.totalQuestions)
        const speedQpm = Number(((attempted / secs) * 60).toFixed(1))
        const secPerQuestion = Math.round(secs / attempted)
        return {
          id: sp.id,
          title: sp.chapterTitle,
          shortLabel:
            sp.chapterTitle.length > 10 ? `${sp.chapterTitle.slice(0, 9)}…` : sp.chapterTitle,
          kind: 'topic' as const,
          date: formatShortDate(sp.createdAt),
          ts: Date.parse(sp.createdAt) || 0,
          accuracy: sp.accuracy,
          speedQpm,
          secPerQuestion,
          attempted: sp.totalQuestions,
          total: sp.totalQuestions,
          to: `/app/practice/${sp.chapterSlug}`,
        }
      }),
      ...mockResults.map(({ paper, snapshot }) => {
        const scored = scoreSnapshot(paper, snapshot, questionById)
        const attempted = scored.correct + scored.wrong
        const total = scored.correct + scored.wrong + scored.unattempted
        const secs = Math.max(30, snapshot.timeUsedSeconds || 60)
        const speedQpm = attempted > 0 ? Number(((attempted / secs) * 60).toFixed(1)) : 0
        const secPerQuestion = attempted > 0 ? Math.round(secs / attempted) : 0
        return {
          id: `${paper.id}-${snapshot.submittedAt}`,
          title: paper.title,
          shortLabel: paper.title.length > 10 ? `${paper.title.slice(0, 9)}…` : paper.title,
          kind: 'mock' as const,
          date: formatShortDate(snapshot.submittedAt),
          ts: Date.parse(snapshot.submittedAt) || 0,
          accuracy: scored.accuracy,
          speedQpm,
          secPerQuestion,
          attempted,
          total,
          to: `/app/mocks/${paper.id}/result`,
        }
      }),
    ]
      .sort((a, b) => a.ts - b.ts)
      .slice(-12)

    const chapterPulse: ChapterPulseRow[] = Array.from(chapterAgg.values()).map((c) => ({
      chapter: c.chapter,
      subject: c.subject,
      attempts: c.attempts,
      accuracy: c.total > 0 ? Math.round((c.correct / c.total) * 100) : 0,
    }))

    const subjectAccuracyById: Record<string, number> = {}
    for (const [sid, val] of subjectAgg.entries()) {
      subjectAccuracyById[sid] = val.total > 0 ? Math.round((val.correct / val.total) * 100) : 0
    }

    const chapterStatsById: Record<string, { attempts: number; accuracy?: number }> = {}
    for (const [cid, val] of chapterAgg.entries()) {
      chapterStatsById[cid] = {
        attempts: val.attempts,
        accuracy: val.total > 0 ? Math.round((val.correct / val.total) * 100) : undefined,
      }
    }

    // Check if any playable mock paper has an active in-progress attempt
    const inProgressMock = mockPapers
      .filter(
        (p) =>
          p.status !== 'scheduled' &&
          p.sections.some((sec) => (sec.questionIds ?? []).length > 0),
      )
      .map((p) => ({ paper: p, attempt: loadAttempt(p.id) }))
      .find((x) => x.attempt !== null)

    return {
      loading,
      weeklyActivity: weekly,
      accuracyTrend: trend,
      recentAttempts,
      testPerformanceHistory,
      chapterPulse,
      subjectAccuracyById,
      chapterStatsById,
      questionsThisWeek,
      minutesThisWeek,
      overallAccuracy,
      totalCheckedAnswers: totalQuestionsAllTime,
      streak,
      mockResults,
      inProgressMock: inProgressMock ?? null,
    }
  }, [loading, tick, dbSprints, dbMocks, learnerId, mockPapers, questionById, subjectById, allChapters])
}

export function useLearnerActivity(): LearnerActivityValue {
  const ctx = useContext(LearnerActivityContext)
  if (!ctx) {
    throw new Error('useLearnerActivity must be used inside LearnerActivityProvider')
  }
  return ctx
}
