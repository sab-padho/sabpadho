import type { SubjectId } from './subjects'
import type { Difficulty, Question } from './question-types'

export type { Difficulty, Question }

export const questionBank: Question[] = []

export function questionsForChapter(chapterId: string): Question[] {
  return questionBank.filter((item) => item.chapterId === chapterId)
}

export function questionsForSubject(subjectId: SubjectId): Question[] {
  return questionBank.filter((item) => item.subjectId === subjectId)
}

export function questionById(id: string): Question | undefined {
  return questionBank.find((item) => item.id === id)
}
