import type { Bilingual } from '../lib/lang'
import type { ExamId } from './exams'

export type SubjectId = 'maths' | 'reasoning' | 'english' | 'gk' | 'hindi' | (string & {})

export type Chapter = {
  id: string
  subjectId: SubjectId
  slug: string
  title: Bilingual
  blurb: string
  outline: string[]
  notesMarkdown?: string
  minutes: number
  attempts: number
  accuracy?: number
  exams?: ExamId[]
  isFree?: boolean
}

export type Subject = {
  id: SubjectId
  slug: string
  name: Bilingual
  short: string
  code: string
  tint: 'violet' | 'plum' | 'teal' | 'amber' | 'rose'
  tagline: string
  description: string
  paperSection: string
  accuracy: number
  exams: ExamId[]
  chapters: Chapter[]
}

export const subjects: Subject[] = []

export const subjectById: Partial<Record<SubjectId, Subject>> = {}

export const allChapters: Chapter[] = []

export function findSubject(slug: string): Subject | undefined {
  return subjects.find((item) => item.slug === slug)
}

export function findChapter(
  subjectSlug: string,
  chapterSlug: string,
): { subject: Subject; chapter: Chapter } | undefined {
  const subject = findSubject(subjectSlug)
  const chapterItem = subject?.chapters.find((item) => item.slug === chapterSlug)
  if (!subject || !chapterItem) return undefined
  return { subject, chapter: chapterItem }
}
