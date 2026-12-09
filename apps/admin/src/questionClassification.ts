import type { ExtractedQuestion } from './aiImport'
import type { Subject } from './data'

export function curriculumForExam(subjects: Subject[], examId: string): Subject[] {
  if (!examId) return []
  return subjects
    .filter((subject) => subject.status !== 'Archived' && subject.exams.includes(examId))
    .map((subject) => ({ ...subject, chapters: subject.chapters.filter((chapter) => chapter.status !== 'Archived' && chapter.exams.includes(examId)) }))
    .filter((subject) => subject.chapters.length > 0)
}

export function questionAssignmentError(question: ExtractedQuestion, subjects: Subject[]): string | null {
  const subject = subjects.find((item) => item.id === question.subjectId)
  if (!subject) return 'Select a subject from this exam’s curriculum.'
  if (!subject.chapters.some((chapter) => chapter.id === question.chapterId)) return 'Select a chapter belonging to this subject and exam.'
  return null
}

// Resolve supplied IDs/names locally before spending any AI tokens. Explicit invalid
// values are left for human review, never replaced with a model guess.
export function resolveQuestionAssignments(questions: ExtractedQuestion[], subjects: Subject[]) {
  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
  const pendingIndices: number[] = []
  const issues: string[] = []
  const resolved = questions.map((question, index) => {
    const q = { ...question }
    const subjectValue = q.subjectId?.trim() || q.subjectName?.trim() || ''
    const chapterValue = q.chapterId?.trim() || q.chapterTitle?.trim() || ''
    const matches = subjectValue ? subjects.filter((subject) => q.subjectId?.trim()
      ? subject.id === q.subjectId.trim()
      : [subject.name, subject.nameHi].some((name) => name && normalize(name) === normalize(subjectValue))) : []
    const subject = matches.length === 1 ? matches[0] : undefined
    q.subjectId = subject?.id || q.subjectId?.trim() || ''
    q.chapterId = q.chapterId?.trim() || ''
    if (subjectValue && !subject) {
      issues.push(`Question ${index + 1}: supplied subject “${subjectValue}” is not unique or not in this exam. Review it manually.`)
      return q
    }
    if (chapterValue) {
      const candidates = (subject ? [subject] : subjects).flatMap((item) => item.chapters
        .filter((chapter) => q.chapterId ? chapter.id === q.chapterId : [chapter.title, chapter.titleEn, chapter.titleHi].some((title) => title && normalize(title) === normalize(chapterValue)))
        .map((chapter) => ({ subjectId: item.id, chapterId: chapter.id })))
      if (candidates.length === 1) {
        q.subjectId = candidates[0].subjectId
        q.chapterId = candidates[0].chapterId
      } else {
        issues.push(`Question ${index + 1}: supplied chapter “${chapterValue}” is ambiguous or does not belong to this subject/exam. Review it manually.`)
      }
    } else {
      pendingIndices.push(index)
    }
    return q
  })
  return { questions: resolved, pendingIndices, warning: issues.slice(0, 10).join('\n') + (issues.length > 10 ? `\n… and ${issues.length - 10} more category errors. Review the assignments below.` : '') }
}

// Classification never alters question content, options, answers or ordering.
// Only missing assignments are sent; supplied categories are locked and preserved.
export async function classifyQuestionsForExam({ questions, subjects, examId, token, allowAI = true, onProgress, onUsage }: {
  questions: ExtractedQuestion[]
  subjects: Subject[]
  examId: string
  token: string
  allowAI?: boolean
  onProgress?: (completed: number, total: number) => void
  onUsage?: (usage: { model: string; promptTokens: number; completionTokens: number; totalTokens: number }) => Promise<void>
}): Promise<{ questions: ExtractedQuestion[]; warning: string }> {
  const resolved = resolveQuestionAssignments(questions, subjects)
  const classified = resolved.questions
  const pending = resolved.pendingIndices
  const warnings: string[] = resolved.warning ? [resolved.warning] : []
  if (pending.length && !allowAI) {
    warnings.push(`${pending.length} questions have missing assignments. Configure the server AI key to auto-classify them, or assign them manually below. Supplied categories have been preserved.`)
    return { questions: classified, warning: warnings.join('\n') }
  }
  for (let start = 0; start < pending.length; start += 50) {
    const batch = pending.slice(start, start + 50)
    try {
      const response = await fetch('/api/admin/questions/classify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ examId, questions: batch.map((index) => ({ prompt: classified[index].promptEn, options: classified[index].optionsEn, subjectId: classified[index].subjectId || undefined })) }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'AI classification failed.')
      const seen = new Set<number>()
      for (const assignment of Array.isArray(payload.assignments) ? payload.assignments : []) {
        if (!Number.isInteger(assignment.index) || assignment.index < 0 || assignment.index >= batch.length || seen.has(assignment.index)) continue
        seen.add(assignment.index)
        const current = classified[batch[assignment.index]]
        if (current.subjectId && current.subjectId !== assignment.subjectId) continue
        const proposed = { ...current, subjectId: current.subjectId || assignment.subjectId, chapterId: current.chapterId || assignment.chapterId }
        if (!questionAssignmentError(proposed, subjects)) classified[batch[assignment.index]] = proposed
      }
      if (onUsage && payload.usage) {
        try { await onUsage({ model: payload.model, ...payload.usage }) } catch { warnings.push('Classification token usage could not be recorded.') }
      }
    } catch (error) {
      warnings.push(`AI batch starting at question ${batch[0] + 1}: ${error instanceof Error ? error.message : 'Classification failed.'} Assign missing categories manually in the preview.`)
      // Avoid repeating a failing paid request for the remainder of a large workbook.
      break
    }
    onProgress?.(Math.min(start + 50, pending.length), pending.length)
  }
  return { questions: classified, warning: warnings.join('\n') }
}
