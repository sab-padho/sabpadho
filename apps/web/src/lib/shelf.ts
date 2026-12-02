import { useEffect } from 'react'
import { useLocalStorage } from './hooks'
import { useAuth } from './auth'
import { isSupabaseConfigured, supabase } from './supabase'

export type ShelfEntry = {
  questionId: string
  savedOn: string
  note?: string
}

const SHELF_KEY = 'sabpadho-shelf-v2'
const REVISION_DONE_KEY = 'sabpadho-revision-done-v2'
const REVISION_EXTRA_KEY = 'sabpadho-revision-extra-v2'

/**
 * Rows in saved_questions / revision_queue are keyed by `learner_email`
 * (see database/migrations/20261124_005_learner_activity_tables.sql), so the
 * database identity is the signed-in learner's address. Local storage keeps
 * using the learner id, which lets a guest use the app before signing in.
 */
function learnerEmail(learner: { email?: string; username?: string } | null | undefined) {
  const email = String(learner?.email || '').trim().toLowerCase()
  if (email.includes('@')) return email
  const username = String(learner?.username || '').trim().toLowerCase()
  if (username.includes('@')) return username
  return null
}

export function formatSavedOn(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`
}

export function useShelf() {
  const { user } = useAuth()
  const scope = user?.id || user?.username || 'guest'
  const owner = learnerEmail(user)
  const [entries, setEntries] = useLocalStorage<ShelfEntry[]>(`${SHELF_KEY}:${scope}`, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !owner) return
    let active = true
    supabase
      .from('saved_questions')
      .select('question_id, note, saved_on')
      .eq('learner_email', owner)
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return
        setEntries(
          data.map((row) => ({
            questionId: row.question_id,
            savedOn: row.saved_on,
            note: row.note || undefined,
          })),
        )
      })
    return () => {
      active = false
    }
  }, [owner, setEntries])

  function isSaved(questionId: string) {
    return entries.some((entry) => entry.questionId === questionId)
  }

  function toggle(questionId: string) {
    const exists = isSaved(questionId)
    const savedOn = formatSavedOn()
    setEntries((current) =>
      exists
        ? current.filter((entry) => entry.questionId !== questionId)
        : [{ questionId, savedOn }, ...current],
    )
    if (isSupabaseConfigured && supabase && owner) {
      if (exists) {
        void supabase
          .from('saved_questions')
          .delete()
          .eq('learner_email', owner)
          .eq('question_id', questionId)
      } else {
        void supabase
          .from('saved_questions')
          .upsert(
            { learner_email: owner, question_id: questionId, saved_on: savedOn },
            { onConflict: 'learner_email,question_id' },
          )
      }
    }
    return !exists
  }

  function remove(questionId: string) {
    setEntries((current) => current.filter((entry) => entry.questionId !== questionId))
    if (isSupabaseConfigured && supabase && owner) {
      void supabase
        .from('saved_questions')
        .delete()
        .eq('learner_email', owner)
        .eq('question_id', questionId)
    }
  }

  function updateNote(questionId: string, note: string) {
    const trimmed = note.trim()
    setEntries((current) =>
      current.map((entry) =>
        entry.questionId === questionId
          ? { ...entry, note: trimmed || undefined }
          : entry,
      ),
    )
    if (isSupabaseConfigured && supabase && owner) {
      void supabase
        .from('saved_questions')
        .update({ note: trimmed || null })
        .eq('learner_email', owner)
        .eq('question_id', questionId)
    }
  }

  return { entries, has: isSaved, isSaved, toggle, remove, updateNote }
}

export function useRevisionDone() {
  const { user } = useAuth()
  const scope = user?.id || user?.username || 'guest'
  const owner = learnerEmail(user)
  const [doneIds, setDoneIds] = useLocalStorage<string[]>(`${REVISION_DONE_KEY}:${scope}`, [])

  function isDone(questionId: string) {
    return doneIds.includes(questionId)
  }

  function markDone(questionId: string, done = true) {
    setDoneIds((current) => {
      if (done) return current.includes(questionId) ? current : [...current, questionId]
      return current.filter((id) => id !== questionId)
    })
    if (isSupabaseConfigured && supabase && owner) {
      void supabase
        .from('revision_queue')
        .update({ status: done ? 'done' : 'due', updated_at: new Date().toISOString() })
        .eq('learner_email', owner)
        .eq('question_id', questionId)
    }
  }

  function reset() {
    setDoneIds([])
  }

  return { doneIds, isDone, markDone, reset }
}

export function useExtraRevision() {
  const { user } = useAuth()
  const scope = user?.id || user?.username || 'guest'
  const owner = learnerEmail(user)
  const [extraIds, setExtraIds] = useLocalStorage<string[]>(
    `${REVISION_EXTRA_KEY}:${scope}`,
    [],
  )

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !owner) return
    let active = true
    supabase
      .from('revision_queue')
      .select('question_id')
      .eq('learner_email', owner)
      .eq('status', 'due')
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return
        // Merge instead of replacing: a sprint can finish while this initial read
        // is in flight, and replacing with its stale result would erase new misses.
        setExtraIds((current) => Array.from(new Set([
          ...current,
          ...data.map((row) => String(row.question_id)),
        ])))
      })
    return () => {
      active = false
    }
  }, [owner, setExtraIds])

  function addMany(questionIds: string[]) {
    if (!questionIds.length) return
    setExtraIds((current) => {
      const next = new Set(current)
      questionIds.forEach((id) => next.add(id))
      return Array.from(next)
    })
    if (isSupabaseConfigured && supabase && owner) {
      const rows = questionIds.map((qid) => ({
        learner_email: owner,
        question_id: qid,
        status: 'due',
        source: 'Revision',
      }))
      void supabase
        .from('revision_queue')
        .upsert(rows, { onConflict: 'learner_email,question_id' })
    }
  }

  function clear() {
    setExtraIds([])
  }

  return { extraIds, addMany, clear }
}
