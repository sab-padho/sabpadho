import type { MockKind, MockSection, MockStatus } from '../../web/src/data/mocks'

export type { MockKind, MockSection, MockStatus }

export type PublishStatus = 'Published' | 'Draft' | 'Archived'
export type LearnerStatus = 'Active' | 'Invited' | 'Suspended'
export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type ExamTarget = string

export type ExamRecord = {
  id: string
  label: string
  shortLabel: string
  tagline: string
  taglineHi: string
  targetDisplay: string
  targetDate: string
  daysToExam: number
  subjects: string[]
  questionsCount: number
  durationMinutes: number
  sectionsCount: number
  positiveMarks: number
  negativeMarks: number
  status: PublishStatus
  updated: string
}

export type Learner = {
  id: string
  username?: string
  name: string
  email: string
  status: LearnerStatus
  target: string
  plan?: string
  passwordSet?: boolean
  activeDevice?: string | null
  joined: string
  lastActive: string
  attempts: number
  accuracy: number
  streak: number
  saved: number
}

export type Chapter = {
  id: string
  slug: string
  title: string
  titleEn: string
  titleHi: string
  blurb: string
  outline: string[]
  notesMarkdown?: string
  minutes: number
  questions: number
  status: PublishStatus
  difficulty: Difficulty
  updated: string
  isFree: boolean
  exams: string[]
  attempts?: number | null
  accuracy?: number | null
}

export type Subject = {
  id: string
  slug: string
  name: string
  nameHi: string
  short: string
  code: string
  tint: 'violet' | 'plum' | 'teal' | 'amber' | 'rose'
  tagline: string
  description: string
  section: string
  learners: number
  accuracy: number
  status: PublishStatus
  exams: string[]
  chapters: Chapter[]
}

export type MockTest = {
  id: string
  title: string
  exam: string
  kind: MockKind
  learnerStatus: MockStatus
  sections: number
  sectionDetails?: MockSection[]
  questions: number
  totalMarks: number
  minutes: number
  descriptionEn: string
  descriptionHi: string
  opensOn?: string
  attempts: number
  avgScore: number
  status: PublishStatus
  updated: string
}

export type Question = {
  id: string
  subject: string
  subjectId: string
  chapter: string
  chapterId: string
  prompt: string
  promptHi: string
  optionsEn: [string, string, string, string]
  optionsHi: [string, string, string, string]
  correct: 0 | 1 | 2 | 3
  explanationEn: string
  explanationHi: string
  exams: string[]
  difficulty: Difficulty
  type: 'MCQ' | 'Numeric'
  language: 'EN' | 'EN + HI'
  status: PublishStatus
  accuracy: number
  sourceFilename?: string
  updated: string
}

export type NoteSection = {
  headingEn: string
  headingHi: string
  contentEn: string
  contentHi: string
  bulletsEn: string[]
  bulletsHi: string[]
}

export type ChapterNoteShortcut = {
  titleEn: string
  titleHi: string
  tipEn: string
  tipHi: string
}

export type ChapterNoteRecord = {
  id: string
  subjectId: string
  chapterId: string
  titleEn: string
  titleHi: string
  contentEn: string
  contentHi: string
  sections: NoteSection[]
  keyPointsEn: string[]
  keyPointsHi: string[]
  shortcuts: ChapterNoteShortcut[]
  formulas: Array<{ label: string; expr: string }>
  isFree: boolean
  exams: string[]
  status: PublishStatus
  sourceFilename?: string
  updated: string
}

export type Announcement = {
  id: string
  title: string
  body: string
  audience: string
  status: 'Sent' | 'Draft'
  sentAt: string
}

export type ActivityEntry = {
  id: string
  actor: string
  actorRole?: string
  action: string
  target: string
  at: string
}

export type DayPoint = {
  date: string
  attempts: number
  learners: number
  mockCompletions?: number
  revenueInr?: number
}

export type PlanPeriod = 'forever' | 'month' | 'quarter' | 'year' | 'lifetime'

export type Plan = {
  id: string
  name: string
  price: number
  mrpPrice: number
  period: PlanPeriod
  razorpayPlanId: string
  examScope: string
  gstInclusive: boolean
  tagline: string
  learners: number
  status: PublishStatus
  featured: boolean
  features: string[]
}

export type CouponStatus = 'Active' | 'Paused' | 'Expired'

export type Coupon = {
  id: string
  code: string
  discount: number
  kind: 'percent' | 'flat'
  plan: string
  redemptions: number
  limit: number
  expires: string
  status: CouponStatus
}

export type RazorpayAdminConfig = {
  enabled: boolean
  mode: 'test' | 'live'
  keyId: string
  hasKeySecret: boolean
  maskedKeySecret: string
  hasWebhookSecret: boolean
  maskedWebhookSecret: string
  currency: string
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
  lastVerifiedAt: string | null
  updatedBy: string
  updatedAt: string | null
}

export type AdminAiUploadUsage = {
  id: string
  adminUsername: string
  adminName: string
  adminRole: string
  sourceFilename: string
  model: string
  extractionMode: 'questions' | 'notes' | 'both'
  promptTokens: number
  completionTokens: number
  totalTokens: number
  pageCount: number
  pagesProcessed: number
  createdAt: string
}

export type AdminData = {
  aiUsage: AdminAiUploadUsage[]
  exams: ExamRecord[]
  learners: Learner[]
  subjects: Subject[]
  mocks: MockTest[]
  questions: Question[]
  questionsTotal: number
  publishedQuestions: number
  notes: ChapterNoteRecord[]
  announcements: Announcement[]
  activity: ActivityEntry[]
  daily: DayPoint[]
  plans: Plan[]
  coupons: Coupon[]
}

export function emptyAdminData(): AdminData {
  return {
    aiUsage: [],
    exams: [],
    learners: [],
    subjects: [],
    mocks: [],
    questions: [],
    questionsTotal: 0,
    publishedQuestions: 0,
    notes: [],
    announcements: [],
    activity: [],
    daily: [],
    plans: [],
    coupons: [],
  }
}
