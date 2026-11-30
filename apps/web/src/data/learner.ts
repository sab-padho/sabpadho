export type LearnerSummary = {
  name: string
  firstName: string
  initials: string
  target: string
  targetDate: string
  daysToExam: number
  streak: number
  questionsThisWeek: number
  minutesThisWeek: number
  plan: string
  joined: string
  email: string
}

export const learner: LearnerSummary = {
  name: '',
  firstName: '',
  initials: 'SP',
  target: '',
  targetDate: '',
  daysToExam: 0,
  streak: 0,
  questionsThisWeek: 0,
  minutesThisWeek: 0,
  plan: 'Free plan',
  joined: '',
  email: '',
}

export type DailyActivityPoint = {
  day: string
  dateKey: string
  questions: number
  minutes: number
}

export type AccuracyTrendPoint = {
  week: string
  accuracy: number
}

export type RevisionItem = {
  questionId: string
  chapter: string
  subject: string
  lastSeen: string
  due: 'Today' | 'Tomorrow' | 'Later'
}

export type RevisionDaySlot = {
  day: string
  date: string
  dateKey: string
  due: number
}

export type AttemptRow = {
  id: string
  title: string
  kind: 'Sprint' | 'Mock'
  subject: string
  date: string
  score: string
  accuracy: number
  to: string
}

export type SavedShelfItem = {
  questionId: string
  savedOn: string
  note?: string
}

export type ChapterPulseRow = {
  chapter: string
  subject: string
  attempts: number
  accuracy: number
}

export function buildEmptyWeeklyActivity(now = new Date()): DailyActivityPoint[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const out: DailyActivityPoint[] = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(now)
    dt.setDate(now.getDate() - offset)
    const dateKey = dt.toISOString().slice(0, 10)
    out.push({
      day: days[dt.getDay()] ?? '',
      dateKey,
      questions: 0,
      minutes: 0,
    })
  }
  return out
}

export function buildEmptyAccuracyTrend(): AccuracyTrendPoint[] {
  return [
    { week: 'W1', accuracy: 0 },
    { week: 'W2', accuracy: 0 },
    { week: 'W3', accuracy: 0 },
    { week: 'W4', accuracy: 0 },
    { week: 'W5', accuracy: 0 },
    { week: 'Now', accuracy: 0 },
  ]
}

export function buildRevisionCalendar(dueTodayCount = 0, now = new Date()): RevisionDaySlot[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const slots: RevisionDaySlot[] = []
  for (let offset = 0; offset < 6; offset += 1) {
    const dt = new Date(now)
    dt.setDate(now.getDate() + offset)
    const dateKey = dt.toISOString().slice(0, 10)
    slots.push({
      day: days[dt.getDay()] ?? '',
      date: String(dt.getDate()),
      dateKey,
      due: offset === 0 ? dueTodayCount : 0,
    })
  }
  return slots
}

export const weeklyActivity: DailyActivityPoint[] = buildEmptyWeeklyActivity()
export const accuracyTrend: AccuracyTrendPoint[] = buildEmptyAccuracyTrend()
export const revisionQueue: RevisionItem[] = []
export const revisionWeek: RevisionDaySlot[] = buildRevisionCalendar(0)
export const recentAttempts: AttemptRow[] = []
export const shelfItems: SavedShelfItem[] = []
export const chapterPulse: ChapterPulseRow[] = []
