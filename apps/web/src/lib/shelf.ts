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

export function formatSavedOn(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`
}

export function useShelf() {
  const { user } = useAuth()
  const learnerScope = user?.id || user?.username || 'guest'
  const [entries, setEntries] = useLocalStorage<ShelfEntry[]>(`${SHELF_KEY}:${learnerScope}`, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user?.id) return
    let active = true
    supabase
      .from('saved_questions')
      .select('question_id, note, saved_on')
      .eq('learner_id', user.id)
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
  }, [user?.id, setEntries])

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
    if (isSupabaseConfigured && supabase && user?.id) {
      if (exists) {
        void supabase
          .from('saved_questions')
          .delete()
          .eq('learner_id', user.id)
          .eq('question_id', questionId)
      } else {
        void supabase.from('saved_questions').upsert({
          learner_id: user.id,
          question_id: questionId,
          saved_on: savedOn,
        })
      }
    }
    return !exists
  }

  function remove(questionId: string) {
    setEntries((current) => current.filter((entry) => entry.questionId !== questionId))
    if (isSupabaseConfigured && supabase && user?.id) {
      void supabase
        .from('saved_questions')
        .delete()
        .eq('learner_id', user.id)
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
    if (isSupabaseConfigured && supabase && user?.id) {
      void supabase
        .from('saved_questions')
        .update({ note: trimmed || null })
        .eq('learner_id', user.id)
        .eq('question_id', questionId)
    }
  }

  return { entries, has: isSaved, isSaved, toggle, remove, updateNote }
}

export function useRevisionDone() {
  const { user } = useAuth()
  const learnerScope = user?.id || user?.username || 'guest'
  const [doneIds, setDoneIds] = useLocalStorage<string[]>(`${REVISION_DONE_KEY}:${learnerScope}`, [])

  function isDone(questionId: string) {
    return doneIds.includes(questionId)
  }

  function markDone(questionId: string, done = true) {
    setDoneIds((current) => {
      if (done) return current.includes(questionId) ? current : [...current, questionId]
      return current.filter((id) => id !== questionId)
    })
    if (isSupabaseConfigured && supabase && user?.id) {
      void supabase
        .from('revision_queue')
        .update({ is_done: done })
        .eq('learner_id', user.id)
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
  const learnerScope = user?.id || user?.username || 'guest'
  const [extraIds, setExtraIds] = useLocalStorage<string[]>(
    `${REVISION_EXTRA_KEY}:${learnerScope}`,
    [],
  )

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !user?.id) return
    let active = true
    supabase
      .from('revision_queue')
      .select('question_id')
      .eq('learner_id', user.id)
      .eq('is_done', false)
      .then(({ data, error }) => {
        if (!active || error || !Array.isArray(data)) return
        setExtraIds(data.map((row) => row.question_id))
      })
    return () => {
      active = false
    }
  }, [user?.id, setExtraIds])

  function addMany(questionIds: string[]) {
    if (!questionIds.length) return
    setExtraIds((current) => {
      const next = new Set(current)
      questionIds.forEach((id) => next.add(id))
      return Array.from(next)
    })
    if (isSupabaseConfigured && supabase && user?.id) {
      const rows = questionIds.map((qid) => ({
        learner_id: user.id,
        question_id: qid,
        due_bucket: 'Today',
        is_done: false,
      }))
      void supabase.from('revision_queue').upsert(rows, { onConflict: 'learner_id,question_id' })
    }
  }

  function clear() {
    setExtraIds([])
  }

  return { extraIds, addMany, clear }
}
