import type { SubjectId } from './subjects'

export type BuiltInExamId = 'SSC CGL' | 'SSC CHSL' | 'SSC GD' | 'Railways' | 'Banking'
export type ExamId = BuiltInExamId | (string & {})

export const SHARED_EXAMS_KEY = 'sabpadho-platform-exams-v1'

export type ExamConfig = {
  id: ExamId
  label: string
  shortLabel: string
  tagline: string
  taglineHi: string
  targetDisplay: string
  targetDate: string
  daysToExam: number
  subjects: SubjectId[]
  paperPattern: {
    questionsCount: number
    durationMinutes: number
    sectionsCount: number
    positiveMarks: number
    negativeMarks: number
  }
}

export const EXAM_OPTIONS: ExamConfig[] = []

export const EXAM_IDS: ExamId[] = []

export function readRuntimeExams(): ExamConfig[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(SHARED_EXAMS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Array<Record<string, unknown>>
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.id === 'string' && item.id.trim().length > 0)
      .map((item) => ({
        id: String(item.id) as ExamId,
        label: String(item.label || item.id),
        shortLabel: String(item.shortLabel || item.label || item.id),
        tagline: String(item.tagline || item.taglineEn || ''),
        taglineHi: String(item.taglineHi || item.tagline || ''),
        targetDisplay: String(item.targetDisplay || item.label || item.id),
        targetDate: String(item.targetDate || ''),
        daysToExam: Number(item.daysToExam ?? 0),
        subjects: Array.isArray(item.subjects) ? (item.subjects as SubjectId[]) : [],
        paperPattern: {
          questionsCount: Number(
            (item.paperPattern as Record<string, unknown> | undefined)?.questionsCount ??
              item.questionsCount ??
              0,
          ),
          durationMinutes: Number(
            (item.paperPattern as Record<string, unknown> | undefined)?.durationMinutes ??
              item.durationMinutes ??
              0,
          ),
          sectionsCount: Number(
            (item.paperPattern as Record<string, unknown> | undefined)?.sectionsCount ??
              item.sectionsCount ??
              0,
          ),
          positiveMarks: Number(
            (item.paperPattern as Record<string, unknown> | undefined)?.positiveMarks ??
              item.positiveMarks ??
              2,
          ),
          negativeMarks: Number(
            (item.paperPattern as Record<string, unknown> | undefined)?.negativeMarks ??
              item.negativeMarks ??
              0.5,
          ),
        },
      }))
  } catch {
    return []
  }
}

export function isValidExam(value: unknown): value is ExamId {
  if (typeof value !== 'string' || !value.trim()) return false
  const runtime = readRuntimeExams()
  if (runtime.length === 0) return true
  return runtime.some((item) => item.id === value)
}

export function getExamConfig(examId: ExamId, customList?: ExamConfig[]): ExamConfig {
  const list = customList ?? readRuntimeExams()
  const found = list.find((item) => item.id === examId) ?? list[0]
  if (found) return found
  const cleanLabel = examId?.trim() || ''
  return {
    id: cleanLabel,
    label: cleanLabel,
    shortLabel: cleanLabel,
    tagline: '',
    taglineHi: '',
    targetDisplay: cleanLabel,
    targetDate: '',
    daysToExam: 0,
    subjects: [],
    paperPattern: {
      questionsCount: 0,
      durationMinutes: 0,
      sectionsCount: 0,
      positiveMarks: 2,
      negativeMarks: 0.5,
    },
  }
}
