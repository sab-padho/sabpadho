import type { SubjectId } from './subjects'
import type { ExamId } from './exams'

export type MockKind = 'Full length' | 'Mini' | 'Sectional'
export type MockStatus = 'available' | 'completed' | 'scheduled'

export type MockSection = {
  id: string
  name: string
  subjectIds: SubjectId[]
  questionIds: string[]
  patternQuestions?: number
  /** Per-section configured limits, used by admin-created mock papers. */
  minutes?: number
  marksPerQuestion?: number
  negativeMarksPerQuestion?: number
  selectionMode?: 'random' | 'manual'
  /** Per-chapter quotas for random selection; keys are chapter IDs. */
  chapterQuestionCounts?: Record<string, number>
}

export type MockPaper = {
  id: string
  title: string
  exam: ExamId
  kind: MockKind
  durationMinutes: number
  status: MockStatus
  opensOn?: string
  submittedOn?: string
  scoreLabel?: string
  description: string
  descriptionHi: string
  sections: MockSection[]
}

export function sectionQuestionCount(section: MockSection) {
  return section.patternQuestions ?? (section.questionIds?.length ?? 0)
}

export function paperQuestionCount(paper: MockPaper) {
  return paper.sections.reduce((sum, item) => sum + sectionQuestionCount(item), 0)
}

export function paperMarks(paper: MockPaper) {
  return paperQuestionCount(paper) * 2
}

export const mockPapers: MockPaper[] = []

export function getMock(id: string) {
  return mockPapers.find((item) => item.id === id)
}

export type AttemptSnapshot = {
  paperId: string
  answers: Record<string, number>
  marked: string[]
  timeUsedSeconds: number
  submittedAt: string
}
