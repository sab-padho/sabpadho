export type AdminRole =
  | 'super_admin'
  | 'curriculum_lead'
  | 'content_editor'
  | 'operations_analyst'
  | 'billing_manager'
  | 'custom'

export type AdminPermission =
  | 'dashboard.view'
  | 'analytics.view'
  | 'exams.manage'
  | 'curriculum.manage'
  | 'questions.manage'
  | 'mocks.manage'
  | 'learners.manage'
  | 'billing.manage'
  | 'announcements.manage'
  | 'staff.manage'
  | 'audit.view'

export type AdminPage =
  | 'Dashboard'
  | 'Analytics'
  | 'Exams & Curriculum'
  | 'Question Bank'
  | 'Mock Tests'
  | 'Learners'
  | 'Subscriptions & Razorpay'
  | 'Announcements'
  | 'Team & RBAC'
  | 'Audit Log'

export type StaffStatus = 'Active' | 'Invited' | 'Suspended'

export type StaffAccount = {
  id: string
  username: string
  name: string
  email: string
  role: AdminRole
  permissions: string[]
  allowedExams: string[]
  mustChangePassword: boolean
  status: StaffStatus
  invitedBy: string
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
}

export type InviteDispatchRecord = {
  id: string
  username: string
  name: string
  email: string
  role: AdminRole
  channel: string
  status: string
  subject: string
  bodyPreview: string
  invitedBy: string
  createdAt: string
}

export const PERMISSION_CATALOG: Array<{
  id: AdminPermission
  label: string
  description: string
  group: 'Overview' | 'Curriculum' | 'Operations' | 'Governance'
}> = [
  {
    id: 'dashboard.view',
    label: 'View Dashboard',
    description: 'Access executive KPIs, curriculum coverage, and review queues.',
    group: 'Overview',
  },
  {
    id: 'analytics.view',
    label: 'View Analytics & Reports',
    description: 'Access engagement charts, exam demand, accuracy heatmaps, and CSV exports.',
    group: 'Overview',
  },
  {
    id: 'exams.manage',
    label: 'Manage Exam Tracks',
    description: 'Create, edit, publish, or archive exam tracks and marking patterns.',
    group: 'Curriculum',
  },
  {
    id: 'curriculum.manage',
    label: 'Manage Subjects, Chapters & Notes',
    description: 'Create/edit subjects, chapters, bilingual study notes, formulas, and primers.',
    group: 'Curriculum',
  },
  {
    id: 'questions.manage',
    label: 'Manage Question Bank & AI Imports',
    description: 'Create, edit, AI-extract, publish, or archive bilingual questions.',
    group: 'Curriculum',
  },
  {
    id: 'mocks.manage',
    label: 'Manage Mock Tests',
    description: 'Create, schedule, duplicate, and publish full-length or sectional mocks.',
    group: 'Curriculum',
  },
  {
    id: 'learners.manage',
    label: 'Manage Learners',
    description: 'View learner profiles, progress stats, and moderate account status.',
    group: 'Operations',
  },
  {
    id: 'billing.manage',
    label: 'Subscriptions & Razorpay Setup',
    description: 'Configure subscription plans, promo coupons, and Razorpay API credentials.',
    group: 'Operations',
  },
  {
    id: 'announcements.manage',
    label: 'Broadcast Announcements',
    description: 'Send platform-wide or exam-targeted notices to learners.',
    group: 'Operations',
  },
  {
    id: 'staff.manage',
    label: 'Team & RBAC Administration',
    description: 'Invite admin accounts, assign permissions, reset temp passwords, or suspend access.',
    group: 'Governance',
  },
  {
    id: 'audit.view',
    label: 'View Security & Audit Log',
    description: 'Inspect chronological staff actions across curriculum, billing, and RBAC.',
    group: 'Governance',
  },
]

export const ROLE_DEFINITIONS: Record<
  AdminRole,
  {
    label: string
    summary: string
    tone: 'brand' | 'positive' | 'warning' | 'neutral'
    defaultPermissions: AdminPermission[]
  }
> = {
  super_admin: {
    label: 'Super Admin',
    summary: 'Unrestricted control across curriculum, Razorpay billing, analytics, and team RBAC.',
    tone: 'brand',
    defaultPermissions: PERMISSION_CATALOG.map((p) => p.id),
  },
  curriculum_lead: {
    label: 'Curriculum Manager',
    summary: 'Owns exam blueprints, subjects, chapters, notes, questions, and mock papers.',
    tone: 'positive',
    defaultPermissions: [
      'dashboard.view',
      'analytics.view',
      'exams.manage',
      'curriculum.manage',
      'questions.manage',
      'mocks.manage',
    ],
  },
  content_editor: {
    label: 'Content & Notes Editor',
    summary: 'Authors chapters, study notes, bilingual questions, and mock sets for assigned exams.',
    tone: 'positive',
    defaultPermissions: [
      'dashboard.view',
      'curriculum.manage',
      'questions.manage',
      'mocks.manage',
    ],
  },
  operations_analyst: {
    label: 'Operations & Analytics',
    summary: 'Monitors analytics, moderates learner accounts, and publishes announcements.',
    tone: 'warning',
    defaultPermissions: [
      'dashboard.view',
      'analytics.view',
      'learners.manage',
      'announcements.manage',
      'audit.view',
    ],
  },
  billing_manager: {
    label: 'Billing & Subscriptions',
    summary: 'Manages subscription plans, coupons, revenue metrics, and Razorpay API setup.',
    tone: 'warning',
    defaultPermissions: [
      'dashboard.view',
      'analytics.view',
      'billing.manage',
      'audit.view',
    ],
  },
  custom: {
    label: 'Custom Role',
    summary: 'Tailored module-by-module permission set configured per staff member.',
    tone: 'neutral',
    defaultPermissions: ['dashboard.view'],
  },
}

export const PAGE_REQUIRED_PERMISSION: Record<AdminPage, AdminPermission> = {
  Dashboard: 'dashboard.view',
  Analytics: 'analytics.view',
  'Exams & Curriculum': 'curriculum.manage',
  'Question Bank': 'questions.manage',
  'Mock Tests': 'mocks.manage',
  Learners: 'learners.manage',
  'Subscriptions & Razorpay': 'billing.manage',
  Announcements: 'announcements.manage',
  'Team & RBAC': 'staff.manage',
  'Audit Log': 'audit.view',
}

export function hasAdminPermission(
  admin: Pick<StaffAccount, 'role' | 'permissions' | 'status'> | null | undefined,
  permission: AdminPermission,
): boolean {
  if (!admin || admin.status === 'Suspended') return false
  if (admin.role === 'super_admin') return true
  if (admin.permissions.includes('*')) return true
  if (permission === 'curriculum.manage' && admin.permissions.includes('exams.manage')) {
    return true
  }
  return admin.permissions.includes(permission)
}

export function canAccessExam(
  admin: Pick<StaffAccount, 'role' | 'allowedExams'> | null | undefined,
  examId: string,
): boolean {
  if (!admin) return false
  if (admin.role === 'super_admin') return true
  if (!admin.allowedExams || admin.allowedExams.length === 0 || admin.allowedExams.includes('*')) {
    return true
  }
  return admin.allowedExams.includes(examId)
}

export function getAccessiblePages(admin: StaffAccount): AdminPage[] {
  const ordered: AdminPage[] = [
    'Dashboard',
    'Analytics',
    'Exams & Curriculum',
    'Question Bank',
    'Mock Tests',
    'Learners',
    'Subscriptions & Razorpay',
    'Announcements',
    'Team & RBAC',
    'Audit Log',
  ]
  const filtered = ordered.filter((page) =>
    hasAdminPermission(admin, PAGE_REQUIRED_PERMISSION[page]),
  )
  return filtered.length > 0 ? filtered : ['Dashboard']
}
