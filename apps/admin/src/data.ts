import { EXAM_OPTIONS } from '../../web/src/data/exams'
import { subjects as learnerSeedSubjects } from '../../web/src/data/subjects'
import { questionBank as learnerSeedQuestions } from '../../web/src/data/questions'
import { mockPapers as learnerSeedMocks, type MockKind, type MockSection, type MockStatus } from '../../web/src/data/mocks'

export type PublishStatus = 'Published' | 'Draft' | 'Archived'
export type LearnerStatus = 'Active' | 'Invited' | 'Suspended'
export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type ExamTarget = string

export const DEFAULT_EXAM_TARGETS: string[] = EXAM_OPTIONS.map((e) => e.id)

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

export type ChapterNoteRecord = {
  id: string
  subjectId: string
  chapterId: string
  titleEn: string
  titleHi: string
  contentEn: string
  contentHi: string
  keyPointsEn: string[]
  keyPointsHi: string[]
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

export const TOTAL_LEARNERS = 248

export type AdminData = {
  exams: ExamRecord[]
  learners: Learner[]
  subjects: Subject[]
  mocks: MockTest[]
  questions: Question[]
  notes: ChapterNoteRecord[]
  announcements: Announcement[]
  activity: ActivityEntry[]
  daily: DayPoint[]
  plans: Plan[]
  coupons: Coupon[]
}

const iso = (daysAgo: number, hour = 9) => {
  const date = new Date('2026-11-29T00:00:00Z')
  date.setUTCDate(date.getUTCDate() - daysAgo)
  date.setUTCHours(hour, 0, 0, 0)
  return date.toISOString()
}

export function buildCanonicalSeed(): AdminData {
  const daily: DayPoint[] = Array.from({ length: 30 }, (_, index) => {
    const daysAgo = 29 - index
    const wave = Math.sin(index / 2.2) * 85 + Math.cos(index / 1.5) * 35
    const attempts = Math.max(180, Math.round(390 + wave + index * 7))
    return {
      date: iso(daysAgo),
      attempts,
      learners: Math.max(12, Math.round(attempts / 16)),
      mockCompletions: Math.max(8, Math.round(attempts / 28)),
      revenueInr: index % 3 === 0 ? 597 : index % 2 === 0 ? 199 : 398,
    }
  })

  const exams: ExamRecord[] = EXAM_OPTIONS.map((e) => ({
    id: e.id,
    label: e.label,
    shortLabel: e.shortLabel,
    tagline: e.tagline,
    taglineHi: e.taglineHi,
    targetDisplay: e.targetDisplay,
    targetDate: e.targetDate,
    daysToExam: e.daysToExam,
    subjects: [...e.subjects],
    questionsCount: e.questionsCount,
    durationMinutes: e.durationMinutes,
    sectionsCount: e.sectionsCount,
    positiveMarks: e.positiveMarks ?? 2,
    negativeMarks: e.negativeMarks ?? 0.5,
    status: 'Published',
    updated: iso(2),
  }))

  const chapterTitleMap = new Map<string, { title: string; subjectName: string; subjectId: string }>()

  const subjects: Subject[] = learnerSeedSubjects.map((s, sIdx) => {
    const chapters: Chapter[] = s.chapters.map((c, cIdx) => {
      chapterTitleMap.set(c.id, {
        title: c.title.en,
        subjectName: s.name.en,
        subjectId: s.id,
      })
      const qCount = learnerSeedQuestions.filter((q) => q.chapterId === c.id).length
      return {
        id: c.id,
        slug: c.slug,
        title: c.title.en,
        titleEn: c.title.en,
        titleHi: c.title.hi,
        blurb: c.blurb,
        outline: [...c.outline],
        notesMarkdown: c.notesMarkdown ?? '',
        minutes: c.minutes,
        questions: qCount,
        status: 'Published',
        difficulty: cIdx % 3 === 2 ? 'Hard' : cIdx % 2 === 1 ? 'Medium' : 'Easy',
        updated: iso(cIdx + 1),
        isFree: Boolean(c.isFree),
        exams: c.exams ? [...c.exams] : [...(s.exams ?? DEFAULT_EXAM_TARGETS)],
        attempts: c.attempts,
        accuracy: c.accuracy,
      }
    })

    return {
      id: s.id,
      slug: s.slug,
      name: s.name.en,
      nameHi: s.name.hi,
      short: s.short,
      code: s.code,
      tint: s.tint,
      tagline: s.tagline,
      description: s.description,
      section: s.paperSection,
      learners: 196 - sIdx * 24,
      accuracy: s.accuracy,
      status: 'Published',
      exams: s.exams ? [...s.exams] : [...DEFAULT_EXAM_TARGETS],
      chapters,
    }
  })

  const padOptions = (arr: string[]): [string, string, string, string] => [
    arr[0] ?? 'Option A',
    arr[1] ?? 'Option B',
    arr[2] ?? 'Option C',
    arr[3] ?? 'Option D',
  ]

  const questions: Question[] = learnerSeedQuestions.map((q, idx) => {
    const meta = chapterTitleMap.get(q.chapterId) ?? {
      title: q.chapterId,
      subjectName: q.subjectId,
      subjectId: q.subjectId,
    }
    const subExams =
      subjects.find((s) => s.id === q.subjectId)?.exams ?? DEFAULT_EXAM_TARGETS
    return {
      id: q.id,
      subject: meta.subjectName,
      subjectId: q.subjectId,
      chapter: meta.title,
      chapterId: q.chapterId,
      prompt: q.prompt.en,
      promptHi: q.prompt.hi,
      optionsEn: padOptions(q.options.en),
      optionsHi: padOptions(q.options.hi),
      correct: (q.correct >= 0 && q.correct <= 3 ? q.correct : 0) as 0 | 1 | 2 | 3,
      explanationEn: q.explanation.en,
      explanationHi: q.explanation.hi,
      exams: q.exams ? [...q.exams] : [...subExams],
      difficulty: q.difficulty,
      type: 'MCQ',
      language: q.prompt.hi && q.prompt.hi !== q.prompt.en ? 'EN + HI' : 'EN',
      status: 'Published',
      accuracy: 58 + ((idx * 7) % 31),
      updated: iso((idx % 14) + 1),
    }
  })

  const notes: ChapterNoteRecord[] = [
    {
      id: 'NOTE-1001',
      subjectId: 'maths',
      chapterId: 'maths-percentages',
      titleEn: 'Percentages — Fraction Equivalents & Successive Change Sheet',
      titleHi: 'प्रतिशत — भिन्न समतुल्य और क्रमिक परिवर्तन सूत्र',
      contentEn:
        'Convert standard percentages directly into base fractions to eliminate decimal multiplication under exam timers.',
      contentHi:
        'परीक्षा में समय बचाने के लिए मानक प्रतिशतों को सीधे भिन्न रूप में बदलें।',
      keyPointsEn: [
        '12.5% = 1/8, 16.67% = 1/6, 37.5% = 3/8, 62.5% = 5/8',
        'If A is r% more than B, then B is [r / (100 + r)] × 100% less than A',
        'Net successive change of a% and b% = a + b + (ab / 100)%',
      ],
      keyPointsHi: [
        '12.5% = 1/8, 16.67% = 1/6, 37.5% = 3/8, 62.5% = 5/8',
        'यदि A, B से r% अधिक है, तो B, A से [r / (100 + r)] × 100% कम होगा',
        'a% और b% का कुल क्रमिक परिवर्तन = a + b + (ab / 100)%',
      ],
      formulas: [
        { label: 'Net Change', expr: 'a + b + (ab / 100)%' },
        { label: 'Expenditure Constant', expr: 'Price × Consumption = Constant' },
      ],
      isFree: true,
      exams: ['SSC CGL', 'SSC CHSL', 'SSC GD', 'Railways', 'Banking'],
      status: 'Published',
      updated: iso(2),
    },
    {
      id: 'NOTE-1002',
      subjectId: 'gk',
      chapterId: 'gk-indian-polity',
      titleEn: 'Indian Polity — Fundamental Rights & Constitutional Writs',
      titleHi: 'भारतीय राजव्यवस्था — मौलिक अधिकार और संवैधानिक रिट',
      contentEn:
        'Part III (Articles 12–35) of the Constitution guarantees Fundamental Rights enforceable via Supreme Court (Art. 32) and High Courts (Art. 226).',
      contentHi:
        'संविधान का भाग III (अनुच्छेद 12–35) मौलिक अधिकारों की गारंटी देता है जिन्हें अनुच्छेद 32 व 226 के तहत लागू किया जा सकता है।',
      keyPointsEn: [
        'Right to Equality: Articles 14 to 18 (Abolition of Untouchability: Art. 17)',
        'Right to Constitutional Remedies: Article 32 (Heart & Soul of Constitution)',
        'Five Writs: Habeas Corpus, Mandamus, Prohibition, Certiorari, Quo Warranto',
      ],
      keyPointsHi: [
        'समानता का अधिकार: अनुच्छेद 14 से 18 (अस्पृश्यता का अंत: अनुच्छेद 17)',
        'संवैधानिक उपचारों का अधिकार: अनुच्छेद 32',
        'पाँच रिट: बंदी प्रत्यक्षीकरण, परमादेश, प्रतिषेध, उत्प्रेषण, अधिकार-पृच्छा',
      ],
      formulas: [
        { label: 'SC Writ Jurisdiction', expr: 'Article 32' },
        { label: 'HC Writ Jurisdiction', expr: 'Article 226' },
      ],
      isFree: true,
      exams: ['SSC CGL', 'SSC CHSL', 'SSC GD', 'Railways'],
      status: 'Published',
      updated: iso(3),
    },
  ]

  const mocks: MockTest[] = learnerSeedMocks.map((m, idx) => {
    const totalQ =
      m.pattern?.questions ??
      m.sections.reduce(
        (sum, sec) => sum + (sec.questionIds.length || sec.patternQuestions || 0),
        0,
      )
    const totalMarks = m.pattern?.marks ?? totalQ * 2
    return {
      id: m.id,
      title: m.title,
      exam: m.exam,
      kind: m.kind,
      learnerStatus: m.status,
      sections: m.sections.length,
      sectionDetails: m.sections,
      questions: totalQ,
      totalMarks,
      minutes: m.durationMinutes,
      descriptionEn: m.description,
      descriptionHi: m.descriptionHi,
      opensOn: m.opensOn,
      attempts: 185 - idx * 19,
      avgScore: 118.5 + idx * 4.2,
      status: 'Published',
      updated: iso(idx + 1),
    }
  })

  const learners: Learner[] = [
    { id: 'L-1041', username: 'aarav.sharma', name: 'Aarav Sharma', email: 'aarav.sharma@gmail.com', status: 'Active', target: 'SSC CGL', plan: 'SabPadho Pro Annual', joined: iso(96), lastActive: iso(0, 7), attempts: 1842, accuracy: 78, streak: 12, saved: 34 },
    { id: 'L-1042', username: 'meera.patil', name: 'Meera Patil', email: 'meera.patil@gmail.com', status: 'Active', target: 'SSC CHSL', plan: 'SabPadho Pro Annual', joined: iso(74), lastActive: iso(0, 11), attempts: 1210, accuracy: 71, streak: 6, saved: 21 },
    { id: 'L-1043', username: 'kabir.nair', name: 'Kabir Nair', email: 'kabir.nair@gmail.com', status: 'Active', target: 'Banking', plan: 'Free Starter', joined: iso(58), lastActive: iso(1), attempts: 964, accuracy: 74, streak: 5, saved: 19 },
    { id: 'L-1044', username: 'ananya.verma', name: 'Ananya Verma', email: 'ananya.verma@gmail.com', status: 'Active', target: 'Railways', plan: 'SabPadho Pro Monthly', joined: iso(42), lastActive: iso(0, 14), attempts: 780, accuracy: 69, streak: 8, saved: 15 },
    { id: 'L-1045', username: 'dev.kulkarni', name: 'Dev Kulkarni', email: 'dev.kulkarni@gmail.com', status: 'Active', target: 'SSC GD', plan: 'Free Starter', joined: iso(31), lastActive: iso(2), attempts: 512, accuracy: 66, streak: 4, saved: 11 },
    { id: 'L-1046', username: 'priya.iyer', name: 'Priya Iyer', email: 'priya.iyer@gmail.com', status: 'Active', target: 'SSC CGL', plan: 'SabPadho Pro Annual', joined: iso(24), lastActive: iso(0, 9), attempts: 1120, accuracy: 82, streak: 16, saved: 29 },
    { id: 'L-1047', username: 'vikram.singh', name: 'Vikram Singh', email: 'vikram.singh@gmail.com', status: 'Suspended', target: 'SSC CHSL', plan: 'Free Starter', joined: iso(19), lastActive: iso(9), attempts: 95, accuracy: 51, streak: 0, saved: 2 },
  ]

  const plans: Plan[] = [
    {
      id: 'free',
      name: 'Free Starter',
      price: 0,
      mrpPrice: 0,
      period: 'forever',
      razorpayPlanId: '',
      examScope: 'All Exams',
      gstInclusive: true,
      tagline: 'Foundational chapter primers, starter topic sprints, and sample mocks.',
      learners: 164,
      status: 'Published',
      featured: false,
      features: [
        'Free foundational chapter primers in EN & हिंदी',
        'Starter topic sprints with worked reasoning',
        'Diagnostic mini mock tests',
        'Spaced revision queue preview',
      ],
    },
    {
      id: 'pro-monthly',
      name: 'SabPadho Pro Monthly',
      price: 49,
      mrpPrice: 99,
      period: 'month',
      razorpayPlanId: 'plan_sabpadho_monthly_49',
      examScope: 'All Exams',
      gstInclusive: true,
      tagline: 'Flexible month-to-month full curriculum, unlimited sprints & mock series.',
      learners: 26,
      status: 'Published',
      featured: false,
      features: [
        'All subjects, chapters & bilingual study notes',
        'Unlimited topic sprints & saved revision shelf',
        'All full-length & sectional mock tests',
        'Detailed chapter accuracy & timing analytics',
      ],
    },
    {
      id: 'pro',
      name: 'SabPadho Pro Annual',
      price: 199,
      mrpPrice: 499,
      period: 'year',
      razorpayPlanId: 'plan_sabpadho_annual_199',
      examScope: 'All Exams',
      gstInclusive: true,
      tagline: 'Complete 12-month pass across SSC, Railways & Banking with all mock series.',
      learners: 58,
      status: 'Published',
      featured: true,
      features: [
        'Everything in Pro Monthly across every exam track',
        'Full Tier-I / Prelims mock test series with rank percentiles',
        'Formula sheets & exam-eve quick revision decks',
        'Priority access to newly added exam tracks',
      ],
    },
  ]

  const coupons: Coupon[] = [
    {
      id: 'CPN-01',
      code: 'SABPADHO25',
      discount: 25,
      kind: 'percent',
      plan: 'SabPadho Pro Annual',
      redemptions: 34,
      limit: 200,
      expires: '2027-03-31T23:59:59Z',
      status: 'Active',
    },
    {
      id: 'CPN-02',
      code: 'CGL50',
      discount: 50,
      kind: 'flat',
      plan: 'SabPadho Pro Annual',
      redemptions: 18,
      limit: 100,
      expires: '2027-02-28T23:59:59Z',
      status: 'Active',
    },
  ]

  const announcements: Announcement[] = [
    {
      id: 'ANN-101',
      title: 'SSC CGL & CHSL Tier-I Full-Length Mock 05 Scheduled',
      body: 'Live exam window opens Saturday 9:00 AM IST with bilingual worked explanations unlocked immediately after submission.',
      audience: 'SSC CGL',
      status: 'Sent',
      sentAt: iso(1, 10),
    },
    {
      id: 'ANN-102',
      title: 'Updated Indian Polity & Percentages Revision Notes Live',
      body: 'Quick-revision formula cards and constitutional writ tables are now live in English and हिंदी across all chapter primers.',
      audience: 'All learners',
      status: 'Sent',
      sentAt: iso(4, 15),
    },
  ]

  const activity: ActivityEntry[] = [
    {
      id: 'AUD-1001',
      actor: 'superadmin',
      actorRole: 'super_admin',
      action: 'Synced 5 exam blueprints & 25 curriculum chapters with SabPadho portal',
      target: 'Exams & Curriculum',
      at: iso(0, 8),
    },
    {
      id: 'AUD-1002',
      actor: 'superadmin',
      actorRole: 'super_admin',
      action: 'Published bilingual study notes',
      target: 'Percentages (Maths)',
      at: iso(1, 14),
    },
  ]

  return {
    exams,
    learners,
    subjects,
    mocks,
    questions,
    notes,
    announcements,
    activity,
    daily,
    plans,
    coupons,
  }
}

export const seed = buildCanonicalSeed
