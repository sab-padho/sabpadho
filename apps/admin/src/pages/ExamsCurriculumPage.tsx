import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  BookOpen,
  Check,
  ClipboardList,
  Copy,
  Edit3,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { AiUploadDrawer } from '../AiUploadDrawer'
import type {
  Chapter,
  ChapterNoteRecord,
  ChapterNoteShortcut,
  Difficulty,
  ExamRecord,
  MockTest,
  MockSection,
  NoteSection,
  PublishStatus,
  Question,
  Subject,
} from '../data'
import { canAccessExam, hasAdminPermission } from '../rbac'
import { useAdmin } from '../store'
import {
  Badge,
  Modal,
  PageHeader,
  SearchInput,
  Toggle,
  number,
  statusTone,
  useToast,
} from '../ui'

type SubTab = 'curriculum' | 'notes' | 'questions' | 'mocks' | 'blueprint'

export function ExamsCurriculumPage() {
  const {
    data,
    admin,
    upsertExam,
    setExamStatus,
    deleteExam,
    upsertSubject,
    setSubjectStatus,
    setSubjectExams,
    upsertChapter,
    setChapterStatus,
    setChapterFree,
    deleteChapter,
    upsertNote,
    setNoteStatus,
    deleteNote,
    upsertQuestion,
    setQuestionStatus,
    deleteQuestions,
    upsertMock,
    setMockStatus,
    duplicateMock,
  } = useAdmin()
  const notify = useToast()

  const accessibleExams = useMemo(
    () => data.exams.filter((e) => canAccessExam(admin, e.id)),
    [admin, data.exams],
  )
  const [selectedExamId, setSelectedExamId] = useState<string>(
    () => accessibleExams[0]?.id ?? data.exams[0]?.id ?? '',
  )
  const activeExam =
    accessibleExams.find((e) => e.id === selectedExamId) ??
    accessibleExams[0] ??
    data.exams[0]

  const [tab, setTab] = useState<SubTab>('curriculum')
  const [search, setSearch] = useState('')
  const [subjectScope, setSubjectScope] = useState<string | null>(null)

  // Modals & Drawers state
  const [examModal, setExamModal] = useState<ExamRecord | 'new' | null>(null)
  const [subjectModal, setSubjectModal] = useState<Subject | 'new' | null>(null)
  const [chapterModal, setChapterModal] = useState<{
    subjectId: string
    chapter?: Chapter
  } | null>(null)
  const [noteModal, setNoteModal] = useState<ChapterNoteRecord | 'new' | null>(null)
  const [questionModal, setQuestionModal] = useState<Question | 'new' | null>(null)
  const [mockModal, setMockModal] = useState<MockTest | 'new' | null>(null)
  const [aiDrawer, setAiDrawer] = useState<{
    mode: 'questions' | 'notes' | 'both'
    subjectId?: string
    chapterId?: string
  } | null>(null)

  const canManageExams = hasAdminPermission(admin, 'exams.manage')
  const canManageCurriculum = hasAdminPermission(admin, 'curriculum.manage')
  const canManageQuestions = hasAdminPermission(admin, 'questions.manage')
  const canManageMocks = hasAdminPermission(admin, 'mocks.manage')

  const pipelineSteps = [
    {
      step: '1',
      title: 'Create an exam track',
      body: 'One exam track (CGL, CHSL, MTS, Banking…) that learners pick at signup.',
      cta: 'Add exam',
      onClick: () => setExamModal('new'),
    },
    {
      step: '2',
      title: 'Add subjects under it',
      body: 'Attach the sections this exam actually tests, in the order they appear on the paper.',
      cta: 'Add subject',
      onClick: () => setSubjectModal('new'),
    },
    {
      step: '3',
      title: 'Fill each subject with content',
      body: 'Chapters & primers, study notes, bilingual questions and mock papers for that subject.',
      cta: '',
      onClick: () => undefined,
    },
  ]

  if (!activeExam) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Curriculum"
          title="Curriculum"
          description="Start with one exam track. Subjects come next, then every chapter, note, question and mock inside each subject."
        />
        <div className="card p-8 text-center">
          <GraduationCap size={26} className="mx-auto text-brand" />
          <p className="mt-3 font-display text-[19px] font-semibold text-ink">
            No exam tracks yet
          </p>
          <p className="mx-auto mt-1.5 max-w-lg text-[13.5px] leading-relaxed text-muted">
            Nothing is published to SabPadho until you create the first exam track. After that
            you add subjects beneath it and manage the content of each subject.
          </p>
          {canManageExams ? (
            <button
              type="button"
              onClick={() => setExamModal('new')}
              className="btn btn-primary btn-sm mt-4"
            >
              <Plus size={15} /> Add your first exam track
            </button>
          ) : (
            <p className="mt-4 text-[13px] text-negative">
              Your role cannot create exams. Ask a Super Admin for the exams.manage permission.
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {pipelineSteps.map((step) => (
            <div key={step.step} className="card p-4">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-soft font-display text-[12.5px] font-bold text-brand-ink">
                {step.step}
              </span>
              <p className="mt-2.5 text-[14.5px] font-semibold text-ink">{step.title}</p>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{step.body}</p>
              {step.cta ? (
                <button
                  type="button"
                  onClick={step.onClick}
                  className="btn btn-secondary btn-sm mt-3"
                >
                  {step.cta}
                </button>
              ) : null}
            </div>
          ))}
        </div>

        {examModal ? (
          <ExamEditorModal
            initial={examModal === 'new' ? undefined : examModal}
            subjects={data.subjects}
            onCreateSubject={upsertSubject}
            onClose={() => setExamModal(null)}
            onSave={async (record) => {
              try {
                await upsertExam(record)
                setSelectedExamId(record.id)
                setExamModal(null)
                if (!record.subjects.length) setSubjectModal('new')
                notify(record.subjects.length ? `Created ${record.label} with its included subjects.` : `Created ${record.label}. Now add its subjects.`)
              } catch (error) {
                notify(`Exam was not saved: ${error instanceof Error ? error.message : 'database sync failed'}`)
              }
            }}
          />
        ) : null}
      </div>
    )
  }

  const examSubjects = data.subjects.filter(
    (s) => s.exams.includes(activeExam.id) || activeExam.subjects.includes(s.id),
  )
  const examNotes = data.notes.filter((n) => n.exams.includes(activeExam.id))
  const examQuestions = data.questions.filter((q) => {
    if (!q.exams.includes(activeExam.id)) return false
    if (!search.trim()) return true
    const term = search.toLowerCase()
    return (
      q.prompt.toLowerCase().includes(term) ||
      q.promptHi.toLowerCase().includes(term) ||
      q.chapter.toLowerCase().includes(term) ||
      q.subject.toLowerCase().includes(term)
    )
  })
  const examMocks = data.mocks.filter((m) => m.exam === activeExam.id)
  const scopedSubject = subjectScope ? data.subjects.find((s) => s.id === subjectScope) : undefined
  const visibleSubjects = scopedSubject ? [scopedSubject] : examSubjects
  const visibleNotes = scopedSubject
    ? examNotes.filter((n) => n.subjectId === scopedSubject.id)
    : examNotes
  const visibleQuestions = scopedSubject
    ? examQuestions.filter((q) => q.subjectId === scopedSubject.id)
    : examQuestions
  const totalExamChapters = examSubjects.reduce(
    (sum, s) => sum + s.chapters.filter((c) => c.exams.includes(activeExam.id)).length,
    0,
  )

  function toggleAttachSubjectToExam(subject: Subject) {
    const attached = subject.exams.includes(activeExam.id)
    const nextExams = attached
      ? subject.exams.filter((id) => id !== activeExam.id)
      : [...subject.exams, activeExam.id]
    setSubjectExams(subject.id, nextExams)
    const nextSubIds = attached
      ? activeExam.subjects.filter((id) => id !== subject.id)
      : Array.from(new Set([...activeExam.subjects, subject.id]))
    void upsertExam({ ...activeExam, subjects: nextSubIds })
    notify(
      attached
        ? `Detached ${subject.name} from ${activeExam.shortLabel}`
        : `Attached ${subject.name} to ${activeExam.shortLabel}`,
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Curriculum"
        title="Curriculum"
        description="Exam tracks, their subjects, and the chapters, notes, questions and mocks inside each subject."
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                setAiDrawer({
                  mode: 'both',
                  subjectId: scopedSubject?.id ?? examSubjects[0]?.id,
                })
              }
              className="btn btn-secondary btn-sm"
            >
              <Sparkles size={14} className="text-brand" />
              AI PDF / Image Import
            </button>
            {canManageExams ? (
              <button
                type="button"
                onClick={() => setExamModal('new')}
                className="btn btn-primary btn-sm"
              >
                <Plus size={15} />
                Add Exam Track
              </button>
            ) : null}
          </>
        }
      />

      {/* Exam Track Selector Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {accessibleExams.map((exam) => {
          const selected = exam.id === activeExam.id
          const subCount = data.subjects.filter(
            (s) => s.exams.includes(exam.id) || exam.subjects.includes(s.id),
          ).length
          const qCount = data.questions.filter((q) => q.exams.includes(exam.id)).length
          return (
            <button
              key={exam.id}
              type="button"
              onClick={() => {
                setSelectedExamId(exam.id)
                setSubjectScope(null)
              }}
              className={`card flex flex-col justify-between p-4 text-left transition ${
                selected
                  ? 'border-brand bg-brand-soft/45 ring-1 ring-brand/35'
                  : 'hover:border-line-strong'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-display text-[15.5px] font-bold text-ink">
                  {exam.shortLabel}
                </span>
                <Badge tone={statusTone(exam.status)}>{exam.status}</Badge>
              </div>
              <p className="mt-1.5 line-clamp-1 text-[12.5px] text-muted">{exam.targetDisplay}</p>
              <div className="mt-3 flex items-center justify-between border-t border-line/70 pt-2.5 text-[12px] text-muted">
                <span>{subCount} subjects</span>
                <span className="num font-medium text-ink-soft">{number(qCount)} Qs</span>
              </div>
            </button>
          )
        })}
      </div>

      {/* Selected Exam Banner + Sub-navigation */}
      <div className="card overflow-hidden">
        <div className="flex flex-col justify-between gap-4 border-b border-line bg-surface-2/50 px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <GraduationCap size={19} className="text-brand" />
              <h2 className="font-display text-[20px] font-bold text-ink">{activeExam.label}</h2>
              <Badge tone="brand">{activeExam.targetDisplay}</Badge>
              <Badge tone={statusTone(activeExam.status)}>
                {activeExam.status}
              </Badge>
            </div>
            <p className="mt-1 text-[13.5px] text-muted">
              {activeExam.tagline} · Target Date: <strong className="text-ink-soft">{activeExam.targetDate}</strong> ·{' '}
              {activeExam.questionsCount} Questions / {activeExam.durationMinutes} mins (+{activeExam.positiveMarks} / -{activeExam.negativeMarks})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {canManageExams ? (
              <>
                <span className="text-[13px] text-muted">Published:</span>
                <Toggle
                  checked={activeExam.status === 'Published'}
                  label={`Publish ${activeExam.label}`}
                  onChange={(next) => {
                    void setExamStatus(activeExam.id, next ? 'Published' : 'Draft')
                    notify(
                      next
                        ? `${activeExam.shortLabel} is now live on SabPadho`
                        : `${activeExam.shortLabel} moved to draft`,
                    )
                  }}
                />
                <button
                  type="button"
                  onClick={() => setExamModal(activeExam)}
                  className="btn btn-secondary btn-sm"
                >
                  <Edit3 size={14} /> Edit Exam
                </button>
              </>
            ) : null}
          </div>
        </div>

        {scopedSubject ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-brand-soft/35 px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
              <span className="font-semibold text-ink">{activeExam.shortLabel}</span>
              <span>/</span>
              <span className="font-semibold text-brand-ink">{scopedSubject.name}</span>
              <Badge tone={statusTone(scopedSubject.status)}>{scopedSubject.status}</Badge>
            </div>
            <button
              type="button"
              onClick={() => setSubjectScope(null)}
              className="btn btn-secondary btn-sm"
            >
              <ArrowLeft size={13} /> All subjects
            </button>
          </div>
        ) : null}

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-line px-4 py-2">
          {(
            [
              {
                id: 'curriculum',
                label: `${scopedSubject ? 'Chapters & Primers' : 'Subjects & Chapters'} (${
                  scopedSubject
                    ? scopedSubject.chapters.filter((c) => c.exams.includes(activeExam.id)).length
                    : examSubjects.length
                }${scopedSubject ? '' : ` · ${totalExamChapters}`})`,
                icon: Layers,
              },
              {
                id: 'notes',
                label: `Study Notes & Primers (${visibleNotes.length})`,
                icon: FileText,
              },
              {
                id: 'questions',
                label: `Question Bank (${number(data.questions.filter((q) => q.exams.includes(activeExam.id)).length)})`,
                icon: HelpCircle,
              },
              {
                id: 'mocks',
                label: `Mock Tests (${examMocks.length})`,
                icon: ClipboardList,
              },
              {
                id: 'blueprint',
                label: 'Exam Blueprint & Mapping',
                icon: Settings2,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[13.5px] font-medium transition ${
                  active
                    ? 'bg-brand-soft text-brand-ink'
                    : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`}
              >
                <Icon size={15} />
                {item.label}
              </button>
            )
          })}
        </div>

        {/* TAB 1: SUBJECTS & CHAPTERS */}
        {tab === 'curriculum' ? (
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-ink">
                  {scopedSubject
                    ? `${scopedSubject.name} content under ${activeExam.shortLabel}`
                    : `Subjects & Chapters under ${activeExam.shortLabel}`}
                </h3>
                <p className="text-[13px] text-muted">
                  {scopedSubject
                    ? 'Add chapters & primers, study notes, questions and mock papers for this subject.'
                    : 'Step 2: attach subjects to this exam. Step 3: open a subject to manage all of its content.'}
                </p>
              </div>
              {canManageCurriculum ? (
                <button
                  type="button"
                  onClick={() => setSubjectModal('new')}
                  className="btn btn-primary btn-sm"
                >
                  <Plus size={14} /> {scopedSubject ? 'Add another subject' : 'Add Subject'}
                </button>
              ) : null}
            </div>

            {visibleSubjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong p-8 text-center">
                <Layers size={24} className="mx-auto text-muted" />
                <p className="mt-2 text-[14.5px] font-medium text-ink">
                  No subjects under {activeExam.shortLabel} yet
                </p>
                <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-muted">
                  Add the sections this exam tests (Quantitative Aptitude, Reasoning, English,
                  General Awareness…). You will then manage chapters, notes, questions and mocks
                  inside each subject.
                </p>
                {canManageCurriculum ? (
                  <button
                    type="button"
                    onClick={() => setSubjectModal('new')}
                    className="btn btn-primary btn-sm mt-4"
                  >
                    <Plus size={14} /> Add the first subject
                  </button>
                ) : null}
              </div>
            ) : null}

            {visibleSubjects.map((subject) => {
              const subjectChapters = subject.chapters.filter((ch) =>
                ch.exams.includes(activeExam.id),
              )
              return (
                <div
                  key={subject.id}
                  className="overflow-hidden rounded-xl border border-line bg-surface"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2/60 px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-soft font-display text-[13px] font-bold text-brand-ink">
                        {subject.code}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <strong className="text-[15.5px] font-semibold text-ink">
                            {subject.name}
                          </strong>
                          {subject.nameHi ? (
                            <span className="text-[13px] text-muted">({subject.nameHi})</span>
                          ) : null}
                          <Badge tone={statusTone(subject.status)}>{subject.status}</Badge>
                        </div>
                        <p className="text-[12.5px] text-muted">
                          {subject.section} · {subjectChapters.length} chapters for {activeExam.shortLabel}
                        </p>
                      </div>
                    </div>

                    {canManageCurriculum ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Toggle
                          checked={subject.status === 'Published'}
                          label={`Publish ${subject.name}`}
                          onChange={(next) => {
                            setSubjectStatus(subject.id, next ? 'Published' : 'Draft')
                            notify(
                              next
                                ? `${subject.name} published`
                                : `${subject.name} moved to draft`,
                            )
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setSubjectScope(subject.id)
                            setTab('curriculum')
                          }}
                          className="btn btn-primary btn-sm"
                        >
                          <Layers size={13} /> Manage content
                        </button>
                        <button
                          type="button"
                          onClick={() => setSubjectModal(subject)}
                          className="btn btn-secondary btn-sm"
                        >
                          <Edit3 size={13} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setChapterModal({ subjectId: subject.id })}
                          className="btn btn-primary btn-sm"
                        >
                          <Plus size={14} /> Add Chapter
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {subjectChapters.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Chapter &amp; Primer</th>
                            <th>Difficulty</th>
                            <th>Questions</th>
                            <th>Notes</th>
                            <th>Free Sample</th>
                            <th>Live</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {subjectChapters.map((ch) => {
                            const chQCount = data.questions.filter(
                              (q) => q.chapterId === ch.id && q.exams.includes(activeExam.id),
                            ).length
                            const chNoteCount = data.notes.filter(
                              (n) => n.chapterId === ch.id,
                            ).length + (ch.notesMarkdown ? 1 : 0)
                            return (
                              <tr key={ch.id}>
                                <td>
                                  <div className="font-medium text-ink">{ch.titleEn || ch.title}</div>
                                  <div className="text-[12.5px] text-muted">
                                    {ch.titleHi ? `${ch.titleHi} · ` : ''}
                                    {ch.minutes} min sprint · {ch.outline.length} primer topics
                                  </div>
                                </td>
                                <td>
                                  <Badge
                                    tone={
                                      ch.difficulty === 'Hard'
                                        ? 'negative'
                                        : ch.difficulty === 'Medium'
                                          ? 'warning'
                                          : 'positive'
                                    }
                                  >
                                    {ch.difficulty}
                                  </Badge>
                                </td>
                                <td className="num">{chQCount}</td>
                                <td className="num">{chNoteCount}</td>
                                <td>
                                  <Toggle
                                    disabled={!canManageCurriculum}
                                    checked={Boolean(ch.isFree)}
                                    label={`Mark ${ch.titleEn} free starter`}
                                    onChange={(next) => {
                                      setChapterFree(subject.id, ch.id, next)
                                      notify(
                                        next
                                          ? `${ch.titleEn} unlocked as free starter chapter`
                                          : `${ch.titleEn} set to members-only`,
                                      )
                                    }}
                                  />
                                </td>
                                <td>
                                  <Toggle
                                    disabled={!canManageCurriculum}
                                    checked={ch.status === 'Published'}
                                    label={`Publish ${ch.titleEn}`}
                                    onChange={(next) => {
                                      setChapterStatus(
                                        subject.id,
                                        ch.id,
                                        next ? 'Published' : 'Draft',
                                      )
                                      notify(
                                        next
                                          ? `${ch.titleEn} published`
                                          : `${ch.titleEn} moved to draft`,
                                      )
                                    }}
                                  />
                                </td>
                                <td>
                                  <div className="flex items-center gap-1.5">
                                    {canManageCurriculum ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setChapterModal({ subjectId: subject.id, chapter: ch })
                                        }
                                        className="btn btn-ghost btn-sm"
                                      >
                                        <Edit3 size={13} /> Primer
                                      </button>
                                    ) : null}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAiDrawer({
                                          mode: 'both',
                                          subjectId: subject.id,
                                          chapterId: ch.id,
                                        })
                                      }
                                      className="btn btn-ghost btn-sm"
                                      title="AI Upload PDF / Image"
                                    >
                                      <Sparkles size={13} className="text-brand" />
                                    </button>
                                    {canManageCurriculum ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (
                                            window.confirm(
                                              `Delete chapter "${ch.titleEn}" from ${subject.name}?`,
                                            )
                                          ) {
                                            void deleteChapter(subject.id, ch.id)
                                            notify(`Removed ${ch.titleEn}`)
                                          }
                                        }}
                                        className="btn btn-ghost btn-sm text-negative"
                                        aria-label="Delete chapter"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    ) : null}
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="px-5 py-6 text-center text-[13.5px] text-muted">
                      No chapters tagged for {activeExam.shortLabel} in this subject yet. Click{' '}
                      <strong>Add Chapter</strong> to create one.
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : null}

        {/* TAB 2: STUDY NOTES & PRIMERS */}
        {tab === 'notes' ? (
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-ink">
                  Study Notes &amp; Formula Sheets ({activeExam.shortLabel})
                </h3>
                <p className="text-[13px] text-muted">
                  Rendered directly inside SabPadho Chapter Primers in both English and हिंदी.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAiDrawer({
                      mode: 'notes',
                      subjectId: scopedSubject?.id ?? examSubjects[0]?.id,
                    })
                  }
                  className="btn btn-secondary btn-sm"
                >
                  <Sparkles size={14} className="text-brand" /> Extract Notes from PDF
                </button>
                {canManageCurriculum ? (
                  <button
                    type="button"
                    onClick={() => setNoteModal('new')}
                    className="btn btn-primary btn-sm"
                  >
                    <Plus size={14} /> Write Study Note
                  </button>
                ) : null}
              </div>
            </div>

            {visibleNotes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line-strong p-8 text-center">
                <BookOpen size={24} className="mx-auto text-muted" />
                <p className="mt-2 text-[14.5px] font-medium text-ink">
                  No dedicated study notes for {scopedSubject ? scopedSubject.name : activeExam.shortLabel} yet
                </p>
                <p className="mt-1 text-[13px] text-muted">
                  Create bilingual revision notes &amp; formula sheets or extract them from a PDF.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {visibleNotes.map((note) => {
                  const sub = data.subjects.find((s) => s.id === note.subjectId)
                  const ch = sub?.chapters.find((c) => c.id === note.chapterId)
                  return (
                    <div
                      key={note.id}
                      className="flex flex-col justify-between rounded-xl border border-line bg-surface p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Badge tone="brand">
                              {sub?.short || note.subjectId} · {ch?.titleEn || note.chapterId}
                            </Badge>
                            <h4 className="mt-2 text-[15.5px] font-semibold text-ink">
                              {note.titleEn}
                            </h4>
                            {note.titleHi && note.titleHi !== note.titleEn ? (
                              <p className="text-[13px] text-muted">{note.titleHi}</p>
                            ) : null}
                          </div>
                          <Toggle
                            disabled={!canManageCurriculum}
                            checked={note.status === 'Published'}
                            label="Publish note"
                            onChange={(next) => {
                              void setNoteStatus(note.id, next ? 'Published' : 'Draft')
                              notify(next ? 'Study note published' : 'Study note moved to draft')
                            }}
                          />
                        </div>

                        <p className="mt-2.5 line-clamp-2 text-[13.5px] leading-relaxed text-ink-soft">
                          {note.contentEn}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1.5 text-[12px] text-muted">
                          <span>{note.keyPointsEn.length} key points</span>
                          <span>·</span>
                          <span>{note.formulas.length} formulas</span>
                          <span>·</span>
                          <span>{note.isFree ? 'Free sample' : 'Members'}</span>
                        </div>
                      </div>

                      {canManageCurriculum ? (
                        <div className="mt-4 flex items-center justify-end gap-2 border-t border-line pt-3">
                          <button
                            type="button"
                            onClick={() => setNoteModal(note)}
                            className="btn btn-secondary btn-sm"
                          >
                            <Edit3 size={13} /> Edit Note
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void deleteNote(note.id)
                              notify('Deleted study note')
                            }}
                            className="btn btn-ghost btn-sm text-negative"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* TAB 3: QUESTION BANK FOR THIS EXAM */}
        {tab === 'questions' ? (
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={`Search ${activeExam.shortLabel} questions (EN / हिंदी / chapter)…`}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAiDrawer({
                      mode: 'questions',
                      subjectId: scopedSubject?.id ?? examSubjects[0]?.id,
                    })
                  }
                  className="btn btn-secondary btn-sm"
                >
                  <Sparkles size={14} className="text-brand" /> AI Question Import
                </button>
                {canManageQuestions ? (
                  <button
                    type="button"
                    onClick={() => setQuestionModal('new')}
                    className="btn btn-primary btn-sm"
                  >
                    <Plus size={14} /> Add Question
                  </button>
                ) : null}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Question Stem (EN &amp; हिंदी)</th>
                    <th>Chapter</th>
                    <th>Difficulty</th>
                    <th>Status</th>
                    <th>Live</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleQuestions.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="px-4 py-10 text-center">
                          <p className="text-[14.5px] font-medium text-ink">
                            No questions {scopedSubject ? `in ${scopedSubject.name}` : `for ${activeExam.shortLabel}`} yet
                          </p>
                          <p className="mt-1 text-[13px] text-muted">
                            Add them one by one, or import a PDF/image with AI.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                  {visibleQuestions.slice(0, 40).map((q) => (
                    <tr key={q.id}>
                      <td className="max-w-md">
                        <p className="line-clamp-2 font-medium text-ink">{q.prompt}</p>
                        {q.promptHi && q.promptHi !== q.prompt ? (
                          <p className="mt-0.5 line-clamp-1 text-[12.5px] text-muted">{q.promptHi}</p>
                        ) : null}
                      </td>
                      <td>
                        <div className="text-[13.5px] font-medium text-ink-soft">{q.chapter}</div>
                        <div className="text-[12px] text-muted">{q.subject}</div>
                      </td>
                      <td>
                        <Badge
                          tone={
                            q.difficulty === 'Hard'
                              ? 'negative'
                              : q.difficulty === 'Medium'
                                ? 'warning'
                                : 'positive'
                          }
                        >
                          {q.difficulty}
                        </Badge>
                      </td>
                      <td>
                        <Badge tone={statusTone(q.status)}>{q.status}</Badge>
                      </td>
                      <td>
                        <Toggle
                          disabled={!canManageQuestions}
                          checked={q.status === 'Published'}
                          label="Publish question"
                          onChange={(next) => {
                            setQuestionStatus([q.id], next ? 'Published' : 'Draft')
                            notify(next ? 'Question published' : 'Question moved to draft')
                          }}
                        />
                      </td>
                      <td>
                        {canManageQuestions ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setQuestionModal(q)}
                              className="btn btn-ghost btn-sm"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void deleteQuestions([q.id])
                                notify('Deleted question')
                              }}
                              className="btn btn-ghost btn-sm text-negative"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* TAB 4: MOCK TESTS FOR THIS EXAM */}
        {tab === 'mocks' ? (
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-[16px] font-semibold text-ink">
                  Mock Papers for {activeExam.shortLabel}
                </h3>
                <p className="text-[13px] text-muted">
                  Full-length, sectional and mini papers published to learners.
                  {scopedSubject
                    ? ` Papers are created for ${activeExam.shortLabel} as a whole and can mix questions from ${scopedSubject.name}.`
                    : ''}
                </p>
              </div>
              {canManageMocks ? (
                <button
                  type="button"
                  onClick={() => setMockModal('new')}
                  className="btn btn-primary btn-sm"
                >
                  <Plus size={14} /> Create Mock Paper
                </button>
              ) : null}
            </div>

            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Mock Title</th>
                    <th>Format</th>
                    <th>Pattern</th>
                    <th>Availability</th>
                    <th>Live</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {examMocks.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="px-4 py-10 text-center">
                          <p className="text-[14.5px] font-medium text-ink">
                            No mock papers for {activeExam.shortLabel} yet
                          </p>
                          <p className="mt-1 text-[13px] text-muted">
                            Create a full-length, sectional or mini paper once your question bank
                            has enough questions.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                  {examMocks.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <div className="font-semibold text-ink">{m.title}</div>
                        <div className="line-clamp-1 text-[12.5px] text-muted">{m.descriptionEn}</div>
                      </td>
                      <td>
                        <Badge tone="brand">{m.kind}</Badge>
                      </td>
                      <td className="num text-[13.5px]">
                        {m.questions}Q · {m.totalMarks} marks · {m.minutes}m
                      </td>
                      <td>
                        <Badge tone={statusTone(m.learnerStatus)}>
                          {m.learnerStatus === 'scheduled' && m.opensOn
                            ? `Opens ${m.opensOn}`
                            : m.learnerStatus}
                        </Badge>
                      </td>
                      <td>
                        <Toggle
                          disabled={!canManageMocks}
                          checked={m.status === 'Published'}
                          label="Publish mock"
                          onChange={(next) => {
                            setMockStatus(m.id, next ? 'Published' : 'Draft')
                            notify(next ? `${m.title} published` : `${m.title} moved to draft`)
                          }}
                        />
                      </td>
                      <td>
                        {canManageMocks ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setMockModal(m)}
                              className="btn btn-ghost btn-sm"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                duplicateMock(m.id)
                                notify('Duplicated mock as draft')
                              }}
                              className="btn btn-ghost btn-sm"
                              title="Duplicate"
                            >
                              <Copy size={13} />
                            </button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* TAB 5: EXAM BLUEPRINT & SUBJECT MAPPING */}
        {tab === 'blueprint' ? (
          <div className="space-y-5 p-5">
            <div>
              <h3 className="text-[16px] font-semibold text-ink">
                Subject Inclusion Matrix for {activeExam.label}
              </h3>
              <p className="text-[13px] text-muted">
                Toggle which subjects appear in SabPadho when a learner selects {activeExam.shortLabel}.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.subjects.map((sub) => {
                const included =
                  sub.exams.includes(activeExam.id) || activeExam.subjects.includes(sub.id)
                return (
                  <div
                    key={sub.id}
                    className={`flex items-center justify-between rounded-xl border p-3.5 ${
                      included ? 'border-brand/40 bg-brand-soft/30' : 'border-line bg-surface'
                    }`}
                  >
                    <div>
                      <p className="text-[14.5px] font-semibold text-ink">{sub.name}</p>
                      <p className="text-[12.5px] text-muted">
                        {sub.code} · {sub.chapters.length} total chapters
                      </p>
                    </div>
                    <Toggle
                      disabled={!canManageCurriculum}
                      checked={included}
                      label={`Include ${sub.name} in ${activeExam.shortLabel}`}
                      onChange={() => toggleAttachSubjectToExam(sub)}
                    />
                  </div>
                )
              })}
            </div>

            {canManageExams ? (
              <div className="flex items-center justify-between rounded-xl border border-negative/30 bg-negative-soft/35 p-4">
                <div>
                  <p className="text-[14.5px] font-semibold text-ink">Remove Exam Track</p>
                  <p className="text-[13px] text-muted">
                    Removes {activeExam.label} from SabPadho signup &amp; exam switchers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Remove exam track "${activeExam.label}"?`)) {
                      const fallbackId =
                        accessibleExams.find((e) => e.id !== activeExam.id)?.id ?? ''
                      void deleteExam(activeExam.id)
                      setSelectedExamId(fallbackId)
                      notify(`Removed ${activeExam.label}`)
                    }
                  }}
                  className="btn btn-secondary btn-sm text-negative"
                >
                  <Trash2 size={14} /> Delete Exam
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* MODALS */}
      {examModal ? (
        <ExamEditorModal
          initial={examModal === 'new' ? undefined : examModal}
          subjects={data.subjects}
          onCreateSubject={upsertSubject}
          onClose={() => setExamModal(null)}
          onSave={async (record) => {
            try {
              await upsertExam(record)
              setSelectedExamId(record.id)
              setExamModal(null)
              notify(`Exam track "${record.label}" saved`)
            } catch (error) {
              notify(`Exam was not saved: ${error instanceof Error ? error.message : 'database sync failed'}`)
            }
          }}
        />
      ) : null}

      {subjectModal ? (
        <SubjectEditorModal
          initial={subjectModal === 'new' ? undefined : subjectModal}
          defaultExamId={activeExam.id}
          allExams={data.exams.map((e) => e.id)}
          onClose={() => setSubjectModal(null)}
          onSave={async (subj) => {
            await upsertSubject(subj)
            setSubjectModal(null)
            setSelectedExamId(activeExam.id)
            setSubjectScope(subj.id)
            setTab('curriculum')
            notify(`Added ${subj.name}. Next: add its chapters and content.`)
          }}
        />
      ) : null}

      {chapterModal ? (
        <ChapterEditorModal
          subject={data.subjects.find((s) => s.id === chapterModal.subjectId)!}
          initial={chapterModal.chapter}
          defaultExamId={activeExam.id}
          allExams={data.exams.map((e) => e.id)}
          onClose={() => setChapterModal(null)}
          onSave={async (ch) => {
            await upsertChapter(chapterModal.subjectId, ch)
            setChapterModal(null)
            notify(`Saved chapter "${ch.titleEn}"`)
          }}
        />
      ) : null}

      {noteModal ? (
        <NoteEditorModal
          initial={noteModal === 'new' ? undefined : noteModal}
          subjects={
            scopedSubject ? [scopedSubject] : examSubjects.length ? examSubjects : data.subjects
          }
          defaultExamId={activeExam.id}
          allExams={data.exams.map((e) => e.id)}
          onClose={() => setNoteModal(null)}
          onSave={async (payload) => {
            await upsertNote(payload)
            setNoteModal(null)
            notify('Study note saved')
          }}
        />
      ) : null}

      {questionModal ? (
        <QuestionEditorModal
          initial={questionModal === 'new' ? undefined : questionModal}
          subjects={
            scopedSubject ? [scopedSubject] : examSubjects.length ? examSubjects : data.subjects
          }
          defaultExamId={activeExam.id}
          allExams={data.exams.map((e) => e.id)}
          onClose={() => setQuestionModal(null)}
          onSave={async (payload) => {
            await upsertQuestion(payload)
            setQuestionModal(null)
            notify('Question saved')
          }}
        />
      ) : null}

      {mockModal ? (
        <MockEditorModal
          initial={mockModal === 'new' ? undefined : mockModal}
          defaultExamId={activeExam.id}
          allExams={data.exams.map((e) => e.id)}
          subjects={data.subjects.filter((subject) => subject.exams.includes(activeExam.id) || activeExam.subjects.includes(subject.id))}
          questions={data.questions}
          onClose={() => setMockModal(null)}
          onSave={async (paper) => {
            try {
              await upsertMock(paper)
              setMockModal(null)
              notify(`Saved mock paper "${paper.title}"`)
            } catch (error) {
              notify(`Mock paper was not saved: ${error instanceof Error ? error.message : 'database sync failed'}`)
            }
          }}
        />
      ) : null}

      {aiDrawer ? (
        <AiUploadDrawer
          defaultMode={aiDrawer.mode}
          defaultSubjectId={aiDrawer.subjectId}
          defaultChapterId={aiDrawer.chapterId}
          defaultExamId={activeExam.id}
          onClose={() => setAiDrawer(null)}
        />
      ) : null}
    </div>
  )
}

/* ============================================================================
 * SUB-MODALS FOR EXAMS, SUBJECTS, CHAPTERS, NOTES, QUESTIONS & MOCKS
 * ============================================================================ */

function ExamEditorModal({
  initial,
  subjects,
  onCreateSubject,
  onClose,
  onSave,
}: {
  initial?: ExamRecord
  subjects: Subject[]
  onCreateSubject: (subject: Subject) => Promise<void>
  onClose: () => void
  onSave: (exam: ExamRecord) => Promise<void>
}) {
  const [id, setId] = useState(initial?.id ?? '')
  const [label, setLabel] = useState(initial?.label ?? '')
  const [shortLabel, setShortLabel] = useState(initial?.shortLabel ?? '')
  const [targetDisplay, setTargetDisplay] = useState(initial?.targetDisplay ?? '')
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? '15 June 2027')
  const [tagline, setTagline] = useState(initial?.tagline ?? '')
  const [taglineHi, setTaglineHi] = useState(initial?.taglineHi ?? '')
  const [questionsCount, setQuestionsCount] = useState(initial?.questionsCount ?? 100)
  const [durationMinutes, setDurationMinutes] = useState(initial?.durationMinutes ?? 60)
  const [sectionsCount, setSectionsCount] = useState(initial?.sectionsCount ?? 4)
  const [positiveMarks, setPositiveMarks] = useState(initial?.positiveMarks ?? 2)
  const [negativeMarks, setNegativeMarks] = useState(initial?.negativeMarks ?? 0.5)
  const [status, setStatus] = useState<PublishStatus>(initial?.status ?? 'Published')
  const [selectedSubs, setSelectedSubs] = useState<string[]>(
    initial?.subjects ?? subjects.slice(0, 4).map((s) => s.id),
  )
  const [showNewSubjectForm, setShowNewSubjectForm] = useState(false)
  const [newSubjectName, setNewSubjectName] = useState('')
  const [newSubjectNameHi, setNewSubjectNameHi] = useState('')
  const [newSubjectShort, setNewSubjectShort] = useState('')
  const [newSubjectCode, setNewSubjectCode] = useState('')
  const [newSubjectSection, setNewSubjectSection] = useState('')
  const [newSubjectTint, setNewSubjectTint] = useState<Subject['tint']>('violet')
  const [newSubjectTagline, setNewSubjectTagline] = useState('')
  const [newSubjectDescription, setNewSubjectDescription] = useState('')
  const [newSubjectStatus, setNewSubjectStatus] = useState<PublishStatus>('Published')
  const [subjectError, setSubjectError] = useState('')
  const [savingSubject, setSavingSubject] = useState(false)

  async function createSubjectForExam() {
    const name = newSubjectName.trim()
    const examId = (initial?.id || id.trim() || shortLabel.trim() || label.trim()).slice(0, 36)
    if (!name || !examId) {
      setSubjectError('Enter an exam ID or title and a subject name first.')
      return
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (!slug) {
      setSubjectError('Use a subject name containing letters or numbers.')
      return
    }
    if (subjects.some((subject) => subject.slug === slug || subject.id === slug)) {
      setSubjectError('A subject with this name already exists. Select it from Included Subjects instead.')
      return
    }
    const subject: Subject = {
      id: slug,
      slug,
      name,
      nameHi: newSubjectNameHi.trim() || name,
      short: newSubjectShort.trim() || name.split(' ')[0],
      code: (newSubjectCode.trim() || name.slice(0, 2)).toUpperCase(),
      tint: newSubjectTint,
      tagline: newSubjectTagline.trim() || `${name} concepts & practice`,
      description: newSubjectDescription.trim() || `Structured bilingual chapters and practice for ${name}.`,
      section: newSubjectSection.trim(),
      learners: 0,
      accuracy: 72,
      status: newSubjectStatus,
      exams: [examId],
      chapters: [],
    }
    setSavingSubject(true)
    setSubjectError('')
    try {
      await onCreateSubject(subject)
      setSelectedSubs((current) => current.includes(subject.id) ? current : [...current, subject.id])
      setNewSubjectName('')
      setNewSubjectNameHi('')
      setNewSubjectShort('')
      setNewSubjectCode('')
      setNewSubjectSection('')
      setNewSubjectTagline('')
      setNewSubjectDescription('')
      setShowNewSubjectForm(false)
    } catch (error) {
      setSubjectError(error instanceof Error ? error.message : 'Could not save this subject.')
    } finally {
      setSavingSubject(false)
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const cleanId = (initial?.id || id.trim() || shortLabel.trim() || label.trim()).slice(0, 36)
    if (!cleanId) return
    void onSave({
      id: cleanId,
      label: label.trim() || cleanId,
      shortLabel: shortLabel.trim() || cleanId,
      tagline: tagline.trim() || `${label || cleanId} Exam Preparation`,
      taglineHi: taglineHi.trim() || tagline.trim() || `${label || cleanId} परीक्षा तैयारी`,
      targetDisplay: targetDisplay.trim() || `${cleanId} · CBT`,
      targetDate: targetDate.trim() || '2027',
      daysToExam: initial?.daysToExam ?? 120,
      subjects: selectedSubs,
      questionsCount: Number(questionsCount) || 100,
      durationMinutes: Number(durationMinutes) || 60,
      sectionsCount: Number(sectionsCount) || 4,
      positiveMarks: Number(positiveMarks) || 2,
      negativeMarks: Number(negativeMarks) ?? 0.5,
      status,
      updated: new Date().toISOString(),
    })
  }

  return (
    <Modal
      title={initial ? `Edit Exam · ${initial.label}` : 'Add New Exam Track'}
      subtitle="Learners pick this exam at signup and in settings once it is published."
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Exam ID / Code *</label>
            <input
              required
              disabled={Boolean(initial)}
              value={id}
              onChange={(e) => {
                setId(e.target.value)
                if (!shortLabel) setShortLabel(e.target.value)
              }}
              placeholder="e.g. SSC MTS"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Full Exam Title *</label>
            <input
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. SSC MTS & Havaldar"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Header Pill Label *</label>
            <input
              required
              value={shortLabel}
              onChange={(e) => setShortLabel(e.target.value)}
              placeholder="e.g. SSC MTS"
              className="field"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Stage / Paper Display</label>
            <input
              value={targetDisplay}
              onChange={(e) => setTargetDisplay(e.target.value)}
              placeholder="e.g. SSC MTS · Session I & II"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Target Exam Date</label>
            <input
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              placeholder="e.g. 14 July 2027"
              className="field"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Tagline (English)</label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Numerical Ability, Reasoning, English & GA"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Tagline (हिंदी)</label>
            <input
              value={taglineHi}
              onChange={(e) => setTaglineHi(e.target.value)}
              placeholder="गणित, रीज़निंग, अंग्रेज़ी और सामान्य जागरूकता"
              className="field"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Questions</label>
            <input
              type="number"
              min={10}
              value={questionsCount}
              onChange={(e) => setQuestionsCount(Number(e.target.value))}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Minutes</label>
            <input
              type="number"
              min={10}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Sections</label>
            <input
              type="number"
              min={1}
              value={sectionsCount}
              onChange={(e) => setSectionsCount(Number(e.target.value))}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">+ Marks</label>
            <input
              type="number"
              step="0.25"
              value={positiveMarks}
              onChange={(e) => setPositiveMarks(Number(e.target.value))}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">- Negative</label>
            <input
              type="number"
              step="0.05"
              value={negativeMarks}
              onChange={(e) => setNegativeMarks(Number(e.target.value))}
              className="field"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold">Included Subjects</label>
          <div className="flex flex-wrap gap-2">
            {subjects.map((sub) => {
              const checked = selectedSubs.includes(sub.id)
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() =>
                    setSelectedSubs((prev) =>
                      prev.includes(sub.id)
                        ? prev.filter((item) => item !== sub.id)
                        : [...prev, sub.id],
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition ${
                    checked
                      ? 'border-brand bg-brand-soft text-brand-ink'
                      : 'border-line bg-surface text-muted'
                  }`}
                >
                  {checked ? <Check size={13} /> : null}
                  {sub.name}
                </button>
              )
            })}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setShowNewSubjectForm((show) => !show); setSubjectError('') }}>
              <Plus size={14} /> Add new subject
            </button>
          </div>
          {showNewSubjectForm ? (
            <div className="mt-3 space-y-3 rounded-lg border border-line bg-surface-2/50 p-3">
              <p className="text-[12px] text-muted">Create and save a subject, then it will automatically be included in this exam. Fields marked * are required.</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-[12.5px] font-semibold">Subject Name (EN) *
                  <input required className="field mt-1" value={newSubjectName} onChange={(event) => setNewSubjectName(event.target.value)} placeholder="e.g. Computer Awareness" />
                </label>
                <label className="text-[12.5px] font-semibold">Subject Name (हिंदी)
                  <input className="field mt-1" value={newSubjectNameHi} onChange={(event) => setNewSubjectNameHi(event.target.value)} placeholder="कंप्यूटर जागरूकता" />
                </label>
                <label className="text-[12.5px] font-semibold">Short Label
                  <input className="field mt-1" value={newSubjectShort} onChange={(event) => setNewSubjectShort(event.target.value)} placeholder="Computer" />
                </label>
                <label className="text-[12.5px] font-semibold">Subject Code
                  <input maxLength={3} className="field mt-1" value={newSubjectCode} onChange={(event) => setNewSubjectCode(event.target.value)} placeholder="CA" />
                </label>
                <label className="text-[12.5px] font-semibold">Paper Section
                  <input className="field mt-1" value={newSubjectSection} onChange={(event) => setNewSubjectSection(event.target.value)} placeholder="Tier I · Section II" />
                </label>
                <label className="text-[12.5px] font-semibold">Accent Tint
                  <select className="field mt-1" value={newSubjectTint} onChange={(event) => setNewSubjectTint(event.target.value as Subject['tint'])}>
                    <option value="violet">Violet</option><option value="plum">Plum</option><option value="teal">Teal</option><option value="amber">Amber</option><option value="rose">Rose</option>
                  </select>
                </label>
                <label className="text-[12.5px] font-semibold">Tagline
                  <input className="field mt-1" value={newSubjectTagline} onChange={(event) => setNewSubjectTagline(event.target.value)} placeholder="Topics and practice" />
                </label>
                <label className="text-[12.5px] font-semibold">Publish Status
                  <select className="field mt-1" value={newSubjectStatus} onChange={(event) => setNewSubjectStatus(event.target.value as PublishStatus)}>
                    <option value="Published">Published</option><option value="Draft">Draft</option><option value="Archived">Archived</option>
                  </select>
                </label>
              </div>
              <label className="block text-[12.5px] font-semibold">Subject Description
                <textarea rows={2} className="field mt-1" value={newSubjectDescription} onChange={(event) => setNewSubjectDescription(event.target.value)} placeholder="Structured bilingual chapters and practice for this subject." />
              </label>
              {subjectError ? <p role="alert" className="text-[12px] text-negative">{subjectError}</p> : null}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowNewSubjectForm(false)}>Cancel</button>
                <button type="button" className="btn btn-primary btn-sm" disabled={savingSubject || !newSubjectName.trim()} onClick={() => void createSubjectForExam()}>{savingSubject ? 'Saving…' : 'Save & include subject'}</button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-line pt-4">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as PublishStatus)}
            className="field w-auto"
          >
            <option value="Published">Published (Live on SabPadho)</option>
            <option value="Draft">Draft (Hidden from learners)</option>
          </select>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Exam Track
            </button>
          </div>
        </div>
      </form>
    </Modal>
  )
}

function SubjectEditorModal({
  initial,
  defaultExamId,
  allExams,
  onClose,
  onSave,
}: {
  initial?: Subject
  defaultExamId: string
  allExams: string[]
  onClose: () => void
  onSave: (subject: Subject) => Promise<void>
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [nameHi, setNameHi] = useState(initial?.nameHi ?? '')
  const [short, setShort] = useState(initial?.short ?? '')
  const [code, setCode] = useState(initial?.code ?? '')
  const [section, setSection] = useState(initial?.section ?? 'Paper Section')
  const [tint, setTint] = useState<Subject['tint']>(initial?.tint ?? 'violet')
  const [tagline, setTagline] = useState(initial?.tagline ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [exams, setExams] = useState<string[]>(initial?.exams ?? [defaultExamId])

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const slug =
      initial?.slug ||
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
    const id = initial?.id || slug
    void onSave({
      id,
      slug,
      name: name.trim(),
      nameHi: nameHi.trim() || name.trim(),
      short: short.trim() || name.trim().split(' ')[0],
      code: (code.trim() || name.trim().slice(0, 2)).toUpperCase(),
      tint,
      tagline: tagline.trim() || `${name.trim()} concepts & practice`,
      description: description.trim() || `Structured bilingual chapters and sprints for ${name.trim()}.`,
      section: section.trim(),
      learners: initial?.learners ?? 40,
      accuracy: initial?.accuracy ?? 72,
      status: initial?.status ?? 'Published',
      exams: exams.length ? exams : [defaultExamId],
      chapters: initial?.chapters ?? [],
    })
  }

  return (
    <Modal
      title={initial ? `Edit Subject · ${initial.name}` : 'Create New Subject'}
      subtitle="Add chapters and content after creating the subject."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Subject Name (EN) *</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Computer Awareness"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Subject Name (हिंदी)</label>
            <input
              value={nameHi}
              onChange={(e) => setNameHi(e.target.value)}
              placeholder="कंप्यूटर जागरूकता"
              className="field"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Short Label</label>
            <input
              value={short}
              onChange={(e) => setShort(e.target.value)}
              placeholder="Computer"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">2-Letter Code</label>
            <input
              maxLength={3}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="CA"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Accent Tint</label>
            <select
              value={tint}
              onChange={(e) => setTint(e.target.value as Subject['tint'])}
              className="field"
            >
              <option value="violet">Violet</option>
              <option value="teal">Teal</option>
              <option value="amber">Amber</option>
              <option value="plum">Plum</option>
              <option value="rose">Rose</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Paper Section Label</label>
            <input
              value={section}
              onChange={(e) => setSection(e.target.value)}
              placeholder="Tier II · Module II"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Tagline</label>
            <input
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Architecture, Networking, OS & Shortcuts"
              className="field"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">Subject Description</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Structured bilingual chapters and sprints for this subject."
            className="field"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold">Available in Exams</label>
          <div className="flex flex-wrap gap-1.5">
            {allExams.map((ex) => {
              const active = exams.includes(ex)
              return (
                <button
                  key={ex}
                  type="button"
                  onClick={() =>
                    setExams((prev) =>
                      prev.includes(ex) ? prev.filter((i) => i !== ex) : [...prev, ex],
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1 text-[12.5px] font-medium ${
                    active
                      ? 'border-brand bg-brand-soft text-brand-ink'
                      : 'border-line text-muted'
                  }`}
                >
                  {ex}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save Subject
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ChapterEditorModal({
  subject,
  initial,
  defaultExamId,
  allExams,
  onClose,
  onSave,
}: {
  subject: Subject
  initial?: Chapter
  defaultExamId: string
  allExams: string[]
  onClose: () => void
  onSave: (chapter: Chapter) => Promise<void>
}) {
  const [titleEn, setTitleEn] = useState(initial?.titleEn ?? '')
  const [titleHi, setTitleHi] = useState(initial?.titleHi ?? '')
  const [blurb, setBlurb] = useState(initial?.blurb ?? '')
  const [outlineText, setOutlineText] = useState((initial?.outline ?? []).join('\n'))
  const [notesMarkdown, setNotesMarkdown] = useState(initial?.notesMarkdown ?? '')
  const [minutes, setMinutes] = useState(initial?.minutes ?? 12)
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? 'Medium')
  const [isFree, setIsFree] = useState(initial?.isFree ?? false)
  const [exams, setExams] = useState<string[]>(initial?.exams ?? [defaultExamId])

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!titleEn.trim()) return
    const slug =
      initial?.slug ||
      titleEn
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
    const id = initial?.id || `${subject.id}-${slug}`
    const outline = outlineText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)

    void onSave({
      id,
      slug,
      title: titleEn.trim(),
      titleEn: titleEn.trim(),
      titleHi: titleHi.trim() || titleEn.trim(),
      blurb: blurb.trim() || `Core concepts, traps, and exam questions on ${titleEn.trim()}.`,
      outline: outline.length
        ? outline
        : ['Foundational rules & definitions', 'High-frequency exam archetypes'],
      notesMarkdown: notesMarkdown.trim(),
      minutes: Number(minutes) || 12,
      questions: initial?.questions ?? 0,
      status: initial?.status ?? 'Published',
      difficulty,
      updated: new Date().toISOString(),
      isFree,
      exams: exams.length ? exams : [defaultExamId],
    })
  }

  return (
    <Modal
      title={initial ? `Edit Chapter · ${initial.titleEn}` : `Add Chapter to ${subject.name}`}
      subtitle="Configure the chapter primer, syllabus outline, and inline revision notes shown on SabPadho."
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Chapter Title (EN) *</label>
            <input
              required
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="e.g. Mixture & Alligation"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Chapter Title (हिंदी)</label>
            <input
              value={titleHi}
              onChange={(e) => setTitleHi(e.target.value)}
              placeholder="मिश्रण और पृथक्करण"
              className="field"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">Primer Summary Blurb</label>
          <input
            value={blurb}
            onChange={(e) => setBlurb(e.target.value)}
            placeholder="Weighted averages, replacement formulas, and cross-method shortcuts."
            className="field"
          />
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">
            What This Chapter Covers (One bullet per line)
          </label>
          <textarea
            rows={3}
            value={outlineText}
            onChange={(e) => setOutlineText(e.target.value)}
            placeholder={'Alligation cross-ratio rule\nRepeated dilution & replacement formula\nProfit/loss mixture problems'}
            className="field"
          />
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">
            Primer Study Notes (Displayed directly on Chapter Primer page)
          </label>
          <textarea
            rows={4}
            value={notesMarkdown}
            onChange={(e) => setNotesMarkdown(e.target.value)}
            placeholder="Write concise theory notes, tricks, or key rules for learners…"
            className="field"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              className="field"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Est. Sprint Mins</label>
            <input
              type="number"
              min={5}
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
              className="field"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13.5px] font-medium">
              <input
                type="checkbox"
                checked={isFree}
                onChange={(e) => setIsFree(e.target.checked)}
              />
              Free Starter Sample
            </label>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold">Tagged Exams</label>
          <div className="flex flex-wrap gap-1.5">
            {allExams.map((ex) => {
              const active = exams.includes(ex)
              return (
                <button
                  key={ex}
                  type="button"
                  onClick={() =>
                    setExams((prev) =>
                      prev.includes(ex) ? prev.filter((i) => i !== ex) : [...prev, ex],
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1 text-[12.5px] font-medium ${
                    active
                      ? 'border-brand bg-brand-soft text-brand-ink'
                      : 'border-line text-muted'
                  }`}
                >
                  {ex}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save Chapter &amp; Primer
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function NoteEditorModal({
  initial,
  subjects,
  defaultExamId,
  allExams,
  onClose,
  onSave,
}: {
  initial?: ChapterNoteRecord
  subjects: Subject[]
  defaultExamId: string
  allExams: string[]
  onClose: () => void
  onSave: (note: {
    id?: string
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
  }) => Promise<void>
}) {
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? subjects[0]?.id ?? '')
  const currentSub = subjects.find((s) => s.id === subjectId) ?? subjects[0]
  const [chapterId, setChapterId] = useState(
    initial?.chapterId ?? currentSub?.chapters[0]?.id ?? '',
  )
  const [titleEn, setTitleEn] = useState(initial?.titleEn ?? '')
  const [titleHi, setTitleHi] = useState(initial?.titleHi ?? '')
  const [contentEn, setContentEn] = useState(initial?.contentEn ?? '')
  const [contentHi, setContentHi] = useState(initial?.contentHi ?? '')
  const [noteSections, setNoteSections] = useState<NoteSection[]>(initial?.sections ?? [])
  const [pointsEn, setPointsEn] = useState((initial?.keyPointsEn ?? []).join('\n'))
  const [pointsHi, setPointsHi] = useState((initial?.keyPointsHi ?? []).join('\n'))
  const [noteShortcuts, setNoteShortcuts] = useState<ChapterNoteShortcut[]>(initial?.shortcuts ?? [])
  const [formulasText, setFormulasText] = useState(
    (initial?.formulas ?? []).map((f) => `${f.label}: ${f.expr}`).join('\n'),
  )
  const [isFree, setIsFree] = useState(initial?.isFree ?? true)
  const [exams, setExams] = useState<string[]>(initial?.exams ?? [defaultExamId])

  function updateNoteSection(index: number, patch: Partial<NoteSection>) {
    setNoteSections((current) => current.map((section, itemIndex) => itemIndex === index ? { ...section, ...patch } : section))
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!titleEn.trim() || !chapterId) return
    const formulas = formulasText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [label, ...rest] = line.split(':')
        return { label: label.trim(), expr: rest.join(':').trim() || label.trim() }
      })
    void onSave({
      id: initial?.id,
      subjectId,
      chapterId,
      titleEn: titleEn.trim(),
      titleHi: titleHi.trim() || titleEn.trim(),
      contentEn: contentEn.trim(),
      contentHi: contentHi.trim() || contentEn.trim(),
      sections: noteSections,
      keyPointsEn: pointsEn
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      keyPointsHi: pointsHi
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      shortcuts: noteShortcuts,
      formulas,
      isFree,
      exams: exams.length ? exams : [defaultExamId],
      status: initial?.status ?? 'Published',
      sourceFilename: initial?.sourceFilename,
    })
  }

  return (
    <Modal
      title={initial ? 'Edit Study Note & Formula Sheet' : 'Create Study Note & Formula Sheet'}
      subtitle="Published notes appear immediately inside SabPadho’s Chapter Primer in EN & हिंदी."
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value)
                const nextSub = subjects.find((s) => s.id === e.target.value)
                if (nextSub?.chapters[0]) setChapterId(nextSub.chapters[0].id)
              }}
              className="field"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Chapter</label>
            <select
              value={chapterId}
              onChange={(e) => setChapterId(e.target.value)}
              className="field"
            >
              {(currentSub?.chapters ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleEn || c.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Note Heading (EN) *</label>
            <input
              required
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="e.g. Quick Shortcut Formulas"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Note Heading (हिंदी)</label>
            <input
              value={titleHi}
              onChange={(e) => setTitleHi(e.target.value)}
              placeholder="त्वरित शॉर्टकट सूत्र"
              className="field"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Summary / Concept (EN)</label>
            <textarea
              rows={3}
              value={contentEn}
              onChange={(e) => setContentEn(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Summary / Concept (हिंदी)</label>
            <textarea
              rows={3}
              value={contentHi}
              onChange={(e) => setContentHi(e.target.value)}
              className="field"
            />
          </div>
        </div>

        <section className="space-y-3 rounded-xl border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold">Learner-facing topic sections</h3>
              <p className="text-[11.5px] text-muted">Use short headings, clear explanations and section-level takeaways.</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNoteSections((current) => [...current, { headingEn: '', headingHi: '', contentEn: '', contentHi: '', bulletsEn: [], bulletsHi: [] }])}>Add section</button>
          </div>
          {noteSections.map((section, index) => (
            <article key={index} className="space-y-2 rounded-lg border border-line bg-surface-2/40 p-3">
              <div className="flex items-center justify-between">
                <strong className="text-[12.5px]">Section {index + 1}</strong>
                <button type="button" className="text-[12px] text-negative" onClick={() => setNoteSections((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <input className="field" aria-label={`Section ${index + 1} heading in English`} placeholder="Heading (EN)" value={section.headingEn} onChange={(event) => updateNoteSection(index, { headingEn: event.target.value })} />
                <input className="field" aria-label={`Section ${index + 1} heading in Hindi`} placeholder="शीर्षक (हिंदी)" value={section.headingHi} onChange={(event) => updateNoteSection(index, { headingHi: event.target.value })} />
                <textarea rows={3} className="field" aria-label={`Section ${index + 1} content in English`} placeholder="Explanation (EN)" value={section.contentEn} onChange={(event) => updateNoteSection(index, { contentEn: event.target.value })} />
                <textarea rows={3} className="field" aria-label={`Section ${index + 1} content in Hindi`} placeholder="व्याख्या (हिंदी)" value={section.contentHi} onChange={(event) => updateNoteSection(index, { contentHi: event.target.value })} />
                <textarea rows={2} className="field" aria-label={`Section ${index + 1} takeaways in English`} placeholder="Takeaways, one per line (EN)" value={section.bulletsEn.join('\n')} onChange={(event) => updateNoteSection(index, { bulletsEn: event.target.value.split('\n').map((line) => line.trim()).filter(Boolean) })} />
                <textarea rows={2} className="field" aria-label={`Section ${index + 1} takeaways in Hindi`} placeholder="मुख्य बातें, प्रति पंक्ति एक (हिंदी)" value={section.bulletsHi.join('\n')} onChange={(event) => updateNoteSection(index, { bulletsHi: event.target.value.split('\n').map((line) => line.trim()).filter(Boolean) })} />
              </div>
            </article>
          ))}
          {!noteSections.length ? <p className="text-[12px] text-muted">No topic sections yet. Add sections to make the note easier to read.</p> : null}
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Key Bullet Takeaways (EN, 1 per line)
            </label>
            <textarea
              rows={3}
              value={pointsEn}
              onChange={(e) => setPointsEn(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Key Bullet Takeaways (हिंदी, 1 per line)
            </label>
            <textarea
              rows={3}
              value={pointsHi}
              onChange={(e) => setPointsHi(e.target.value)}
              className="field"
            />
          </div>
        </div>

        <section className="space-y-2 rounded-xl border border-amber-300/60 bg-amber-50/50 p-3">
          <div className="flex items-center justify-between gap-2"><div><h3 className="text-[13px] font-semibold">Memory shortcuts (optional)</h3><p className="text-[11px] text-muted">Add only accurate, useful mnemonics or fast methods.</p></div><button type="button" className="btn btn-secondary btn-sm" onClick={() => setNoteShortcuts((current) => [...current, { titleEn: '', titleHi: '', tipEn: '', tipHi: '' }])}>Add shortcut</button></div>
          {noteShortcuts.map((shortcut, index) => <div key={index} className="grid gap-2 rounded-lg border border-amber-300/50 bg-white/80 p-2 sm:grid-cols-2"><div className="flex items-center justify-between sm:col-span-2"><strong className="text-[12px]">Shortcut {index + 1}</strong><button type="button" className="text-negative" onClick={() => setNoteShortcuts((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></div><input className="field" aria-label={`Shortcut ${index + 1} title English`} placeholder="Name (EN)" value={shortcut.titleEn} onChange={(event) => setNoteShortcuts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, titleEn: event.target.value } : item))} /><input className="field" aria-label={`Shortcut ${index + 1} title Hindi`} placeholder="नाम (हिंदी)" value={shortcut.titleHi} onChange={(event) => setNoteShortcuts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, titleHi: event.target.value } : item))} /><textarea rows={2} className="field" aria-label={`Shortcut ${index + 1} tip English`} placeholder="How it helps (EN)" value={shortcut.tipEn} onChange={(event) => setNoteShortcuts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, tipEn: event.target.value } : item))} /><textarea rows={2} className="field" aria-label={`Shortcut ${index + 1} tip Hindi`} placeholder="कैसे याद रखें / हल करें" value={shortcut.tipHi} onChange={(event) => setNoteShortcuts((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, tipHi: event.target.value } : item))} /></div>)}
        </section>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">
            Formulas / Rules (`Label: Expression`, 1 per line)
          </label>
          <textarea
            rows={2}
            value={formulasText}
            onChange={(e) => setFormulasText(e.target.value)}
            placeholder={'Simple Interest: (P × R × T) / 100\n2-Year CI - SI Difference: P × (R / 100)²'}
            className="field font-mono text-[13px]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {allExams.map((ex) => {
              const active = exams.includes(ex)
              return (
                <button
                  key={ex}
                  type="button"
                  onClick={() =>
                    setExams((prev) =>
                      prev.includes(ex) ? prev.filter((i) => i !== ex) : [...prev, ex],
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium ${
                    active
                      ? 'border-brand bg-brand-soft text-brand-ink'
                      : 'border-line text-muted'
                  }`}
                >
                  {ex}
                </button>
              )
            })}
          </div>
          <label className="inline-flex items-center gap-2 text-[13px] font-medium">
            <input
              type="checkbox"
              checked={isFree}
              onChange={(e) => setIsFree(e.target.checked)}
            />
            Visible on free preview
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Publish Study Note
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function QuestionEditorModal({
  initial,
  subjects,
  defaultExamId,
  allExams,
  onClose,
  onSave,
}: {
  initial?: Question
  subjects: Subject[]
  defaultExamId: string
  allExams: string[]
  onClose: () => void
  onSave: (q: {
    id?: string
    subjectId: string
    subjectName: string
    chapterId: string
    chapterTitle: string
    promptEn: string
    promptHi: string
    optionsEn: [string, string, string, string]
    optionsHi: [string, string, string, string]
    correct: 0 | 1 | 2 | 3
    explanationEn: string
    explanationHi: string
    difficulty: Difficulty
    exams: string[]
    status: PublishStatus
  }) => Promise<void>
}) {
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? subjects[0]?.id ?? '')
  const currentSub = subjects.find((s) => s.id === subjectId) ?? subjects[0]
  const [chapterId, setChapterId] = useState(
    initial?.chapterId ?? currentSub?.chapters[0]?.id ?? '',
  )
  const [promptEn, setPromptEn] = useState(initial?.prompt ?? '')
  const [promptHi, setPromptHi] = useState(initial?.promptHi ?? '')
  const [optionsEn, setOptionsEn] = useState<[string, string, string, string]>(
    initial?.optionsEn ?? ['', '', '', ''],
  )
  const [optionsHi, setOptionsHi] = useState<[string, string, string, string]>(
    initial?.optionsHi ?? ['', '', '', ''],
  )
  const [correct, setCorrect] = useState<0 | 1 | 2 | 3>(initial?.correct ?? 0)
  const [explanationEn, setExplanationEn] = useState(initial?.explanationEn ?? '')
  const [explanationHi, setExplanationHi] = useState(initial?.explanationHi ?? '')
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? 'Medium')
  const [exams, setExams] = useState<string[]>(initial?.exams ?? [defaultExamId])

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!promptEn.trim() || !currentSub) return
    const ch = currentSub.chapters.find((c) => c.id === chapterId) ?? currentSub.chapters[0]
    const cleanOptsEn: [string, string, string, string] = [
      optionsEn[0].trim() || 'Option A',
      optionsEn[1].trim() || 'Option B',
      optionsEn[2].trim() || 'Option C',
      optionsEn[3].trim() || 'Option D',
    ]
    const cleanOptsHi: [string, string, string, string] = [
      optionsHi[0].trim() || cleanOptsEn[0],
      optionsHi[1].trim() || cleanOptsEn[1],
      optionsHi[2].trim() || cleanOptsEn[2],
      optionsHi[3].trim() || cleanOptsEn[3],
    ]
    void onSave({
      id: initial?.id,
      subjectId: currentSub.id,
      subjectName: currentSub.name,
      chapterId: ch?.id ?? chapterId,
      chapterTitle: ch?.titleEn ?? ch?.title ?? chapterId,
      promptEn: promptEn.trim(),
      promptHi: promptHi.trim() || promptEn.trim(),
      optionsEn: cleanOptsEn,
      optionsHi: cleanOptsHi,
      correct,
      explanationEn: explanationEn.trim() || 'Step-by-step verified reasoning.',
      explanationHi: explanationHi.trim() || explanationEn.trim() || 'सत्यापित समाधान।',
      difficulty,
      exams: exams.length ? exams : [defaultExamId],
      status: initial?.status ?? 'Published',
    })
  }

  return (
    <Modal
      title={initial ? 'Edit Bilingual Question' : 'Add Bilingual Question'}
      subtitle="Option order A–D is locked identically in English & हिंदी for SabPadho sprints and mocks."
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value)
                const nextSub = subjects.find((s) => s.id === e.target.value)
                if (nextSub?.chapters[0]) setChapterId(nextSub.chapters[0].id)
              }}
              className="field"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Chapter</label>
            <select
              value={chapterId}
              onChange={(e) => setChapterId(e.target.value)}
              className="field"
            >
              {(currentSub?.chapters ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.titleEn || c.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              className="field"
            >
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Question Stem (EN) *</label>
            <textarea
              required
              rows={2}
              value={promptEn}
              onChange={(e) => setPromptEn(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Question Stem (हिंदी)</label>
            <textarea
              rows={2}
              value={promptHi}
              onChange={(e) => setPromptHi(e.target.value)}
              className="field"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[13px] font-semibold">
            Options (Select radio button for the Correct Answer)
          </label>
          <div className="space-y-2">
            {([0, 1, 2, 3] as const).map((idx) => (
              <div key={idx} className="grid items-center gap-2 sm:grid-cols-[auto_1fr_1fr]">
                <label className="inline-flex items-center gap-1.5 text-[13px] font-bold">
                  <input
                    type="radio"
                    name="correct-opt"
                    checked={correct === idx}
                    onChange={() => setCorrect(idx)}
                  />
                  {'ABCD'[idx]}
                </label>
                <input
                  required
                  value={optionsEn[idx]}
                  onChange={(e) => {
                    const copy = [...optionsEn] as [string, string, string, string]
                    copy[idx] = e.target.value
                    setOptionsEn(copy)
                  }}
                  placeholder={`Option ${'ABCD'[idx]} (EN)`}
                  className="field py-1.5 text-[13.5px]"
                />
                <input
                  value={optionsHi[idx]}
                  onChange={(e) => {
                    const copy = [...optionsHi] as [string, string, string, string]
                    copy[idx] = e.target.value
                    setOptionsHi(copy)
                  }}
                  placeholder={`विकल्प ${'ABCD'[idx]} (हिंदी)`}
                  className="field py-1.5 text-[13.5px]"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Worked Explanation (EN)</label>
            <textarea
              rows={2}
              value={explanationEn}
              onChange={(e) => setExplanationEn(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Worked Explanation (हिंदी)</label>
            <textarea
              rows={2}
              value={explanationHi}
              onChange={(e) => setExplanationHi(e.target.value)}
              className="field"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">Target Exams</label>
          <div className="flex flex-wrap gap-1.5">
            {allExams.map((ex) => {
              const active = exams.includes(ex)
              return (
                <button
                  key={ex}
                  type="button"
                  onClick={() =>
                    setExams((prev) =>
                      prev.includes(ex) ? prev.filter((i) => i !== ex) : [...prev, ex],
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium ${
                    active
                      ? 'border-brand bg-brand-soft text-brand-ink'
                      : 'border-line text-muted'
                  }`}
                >
                  {ex}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save Question
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function MockEditorModal({
  initial,
  defaultExamId,
  allExams,
  subjects,
  questions: questionBank,
  onClose,
  onSave,
}: {
  initial?: MockTest
  defaultExamId: string
  allExams: string[]
  subjects: Subject[]
  questions: Question[]
  onClose: () => void
  onSave: (mock: MockTest) => Promise<void>
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [exam, setExam] = useState(initial?.exam ?? defaultExamId)
  useEffect(() => {
    if (allExams.length && !allExams.includes(exam)) {
      setExam(allExams.includes(defaultExamId) ? defaultExamId : allExams[0])
    }
  }, [allExams, defaultExamId, exam])
  const [kind, setKind] = useState<MockTest['kind']>(initial?.kind ?? 'Full length')
  const [learnerStatus, setLearnerStatus] = useState<MockTest['learnerStatus']>(
    initial?.learnerStatus ?? 'available',
  )
  const [opensOn, setOpensOn] = useState(initial?.opensOn ?? '')
  const [sectionsInput, setSectionsInput] = useState(String(initial?.sections ?? 4))
  const [questionsInput, setQuestionsInput] = useState(String(initial?.questions ?? 100))
  const [totalMarksInput, setTotalMarksInput] = useState(String(initial?.totalMarks ?? 200))
  const [minutesInput, setMinutesInput] = useState(String(initial?.minutes ?? 60))
  const [descriptionEn, setDescriptionEn] = useState(initial?.descriptionEn ?? '')
  const [descriptionHi, setDescriptionHi] = useState(initial?.descriptionHi ?? '')
  const [formError, setFormError] = useState('')
  const [sectionDetails, setSectionDetails] = useState<MockSection[]>(() => {
    if (initial?.sectionDetails?.length) return initial.sectionDetails
    return Array.from({ length: initial?.sections ?? 4 }, (_, index) => {
      const subject = subjects[index % Math.max(subjects.length, 1)]
      return {
        id: `section-${index + 1}`,
        name: subject?.name || `Section ${index + 1}`,
        subjectIds: subject ? [subject.id] : [],
        questionIds: [],
        patternQuestions: Math.max(1, Math.floor((initial?.questions ?? 100) / (initial?.sections ?? 4))),
        minutes: Math.max(1, Math.floor((initial?.minutes ?? 60) / (initial?.sections ?? 4))),
        marksPerQuestion: 2,
        negativeMarksPerQuestion: 0.5,
        selectionMode: 'random',
      }
    })
  })
  // Keep the editable text independent from numeric values so an empty field stays
  // empty while the user is typing instead of coercing it to 0 (which rendered as 04).
  const sections = Math.max(1, Number(sectionsInput) || sectionDetails.length || 1)
  const questions = Number(questionsInput) || 0
  const minutes = Number(minutesInput) || 0

  function updateSection(index: number, patch: Partial<MockSection>) {
    setSectionDetails((current) => current.map((section, i) => i === index ? { ...section, ...patch } : section))
  }

  function randomQuestionIds(section: MockSection, count: number, examId = exam) {
    const pool = questionBank.filter((question) =>
      question.status === 'Published' && question.exams.includes(examId) &&
      section.subjectIds.includes(question.subjectId),
    )
    const shuffle = <T,>(items: T[]) => {
      const shuffled = [...items]
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
      }
      return shuffled
    }
    const quotas = Object.entries(section.chapterQuestionCounts ?? {}).filter(([, amount]) => amount > 0)
    if (quotas.length) {
      return quotas.flatMap(([chapterId, amount]) =>
        shuffle(pool.filter((question) => question.chapterId === chapterId))
          .slice(0, amount)
          .map((question) => question.id),
      )
    }
    return shuffle(pool).slice(0, count).map((question) => question.id)
  }

  function requestedQuestionCount(section: MockSection) {
    const quotaTotal = Object.values(section.chapterQuestionCounts ?? {}).reduce((sum, amount) => sum + Math.max(0, amount), 0)
    return quotaTotal || (section.patternQuestions ?? section.questionIds.length)
  }

  function updateSectionSubjects(index: number, ids: string[]) {
    const section = sectionDetails[index]
    if (!section) return
    const next = { ...section, subjectIds: ids }
    updateSection(index, { subjectIds: ids, questionIds: next.selectionMode === 'random' ? randomQuestionIds(next, next.patternQuestions || 0) : next.questionIds })
  }

  useEffect(() => {
    if (!subjects.length) return
    setSectionDetails((current) => current.map((section, index) => {
      if (section.subjectIds.length) return section
      const subject = subjects[index % subjects.length]
      const next = { ...section, subjectIds: [subject.id], name: section.name.startsWith('Section ') ? subject.name : section.name }
      return next
    }))
  }, [subjects])

  useEffect(() => {
    setSectionDetails((current) => current.map((section) => {
      const count = requestedQuestionCount(section)
      if ((section.selectionMode ?? 'random') !== 'random' || section.questionIds.length >= count || !questionBank.length) return section
      const generated = randomQuestionIds(section, count)
      return generated.length > section.questionIds.length ? { ...section, questionIds: generated } : section
    }))
  }, [questionBank, exam, sectionDetails.length])

  useEffect(() => {
    if (sectionDetails.length !== sections) {
      setSectionDetails((current) => {
        const adjusted = current.slice(0, sections)
        while (adjusted.length < sections) {
          const index = adjusted.length
          const subject = subjects[index % Math.max(subjects.length, 1)]
          adjusted.push({
            id: `section-${index + 1}`, name: subject?.name || `Section ${index + 1}`,
            subjectIds: subject ? [subject.id] : [], questionIds: [],
            patternQuestions: 1, minutes: 15, marksPerQuestion: 2,
            negativeMarksPerQuestion: 0.5, selectionMode: 'random',
          })
        }
        return adjusted
      })
    }
  }, [sections, sectionDetails.length, subjects])

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const incomplete = sectionDetails.find((section) => requestedQuestionCount(section) < 1 || section.questionIds.length !== requestedQuestionCount(section))
    if (incomplete) {
      setFormError(`Section “${incomplete.name}” needs ${requestedQuestionCount(incomplete)} questions, but only ${incomplete.questionIds.length} are selected. Check the question count, question bank or chapter quotas.`)
      return
    }
    setFormError('')
    void onSave({
      id: initial?.id || `mock-${Date.now()}`,
      title: title.trim(),
      exam,
      kind,
      learnerStatus,
      opensOn: learnerStatus === 'scheduled' ? opensOn.trim() || '10 Dec 2026' : undefined,
      sections: sectionDetails.length,
      sectionDetails,
      questions: sectionDetails.reduce((sum, section) => sum + section.questionIds.length, 0),
      totalMarks: sectionDetails.reduce((sum, section) => sum + section.questionIds.length * (section.marksPerQuestion ?? 2), 0),
      minutes: sectionDetails.reduce((sum, section) => sum + (section.minutes ?? 0), 0),
      descriptionEn:
        descriptionEn.trim() ||
        `${questions} questions across ${sections} sections in ${minutes} minutes.`,
      descriptionHi:
        descriptionHi.trim() ||
        descriptionEn.trim() ||
        `${minutes} मिनट में ${sections} सेक्शनों के ${questions} प्रश्न।`,
      attempts: initial?.attempts ?? 0,
      avgScore: initial?.avgScore ?? 0,
      status: initial?.status ?? 'Published',
      updated: new Date().toISOString(),
    })
  }

  return (
    <Modal
      title={initial ? `Edit Mock · ${initial.title}` : 'Create Mock Paper'}
      subtitle="Published mocks appear immediately in SabPadho’s Public Mocks & Learner Mock Hall."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Mock Paper Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. CGL Tier I · Full Mock 07"
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Target Exam</label>
            <select value={exam} onChange={(e) => {
              const nextExam = e.target.value
              setExam(nextExam)
              setSectionDetails((current) => current.map((section) => {
                if ((section.selectionMode ?? 'random') !== 'random') return section
                const next = { ...section, questionIds: [] }
                return { ...next, questionIds: randomQuestionIds(next, requestedQuestionCount(next), nextExam) }
              }))
            }} className="field" required disabled={!allExams.length}>
              {!allExams.length ? <option value="">No exams available — create an exam first</option> : null}
              {allExams.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Paper Format</label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as MockTest['kind'])}
              className="field"
            >
              <option value="Full length">Full length</option>
              <option value="Sectional">Sectional</option>
              <option value="Mini">Mini</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-semibold">Learner Availability</label>
            <select
              value={learnerStatus}
              onChange={(e) => setLearnerStatus(e.target.value as MockTest['learnerStatus'])}
              className="field"
            >
              <option value="available">Available Now</option>
              <option value="scheduled">Scheduled Window</option>
            </select>
          </div>
          {learnerStatus === 'scheduled' ? (
            <div>
              <label className="mb-1 block text-[13px] font-semibold">Opens On</label>
              <input
                value={opensOn}
                onChange={(e) => setOpensOn(e.target.value)}
                placeholder="15 Dec 2026"
                className="field"
              />
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-4 gap-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Sections</label>
            <input
              type="number"
              min={1}
              value={sectionsInput}
              onChange={(e) => setSectionsInput(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Questions</label>
            <input
              type="number"
              min={5}
              value={questionsInput}
              onChange={(e) => setQuestionsInput(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Total Marks</label>
            <input
              type="number"
              min={5}
              value={totalMarksInput}
              onChange={(e) => setTotalMarksInput(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-semibold">Minutes</label>
            <input
              type="number"
              min={10}
              value={minutesInput}
              onChange={(e) => setMinutesInput(e.target.value)}
              className="field"
            />
          </div>
        </div>

        {formError ? <p role="alert" className="rounded-lg border border-negative/30 bg-negative-soft px-3 py-2 text-[13px] text-negative">{formError}</p> : null}
        <div className="space-y-3 rounded-xl border border-line p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[14px] font-semibold">Section setup</h3>
              <p className="text-[12px] text-muted">Choose subjects, section time and marks, then build each section from the question bank.</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSectionsInput(String(sectionDetails.length + 1))}>Add section</button>
          </div>
          {sectionDetails.map((section, index) => {
            const candidates = questionBank.filter((question) => question.status === 'Published' && question.exams.includes(exam) && section.subjectIds.includes(question.subjectId))
            const requestedCount = requestedQuestionCount(section)
            // Show the curriculum chapters even when there are currently no eligible
            // questions; the count below explains whether content or tags are missing.
            const chapterOptions = Array.from(new Map(
              subjects
                .filter((subject) => section.subjectIds.includes(subject.id))
                .flatMap((subject) => subject.chapters.map((chapter) => [chapter.id, chapter.title] as const)),
            ).entries())
            return (
              <article key={section.id} className="space-y-3 rounded-lg border border-line bg-surface-2/50 p-3">
                <div className="grid gap-3 sm:grid-cols-4">
                  <label className="text-[12.5px] font-semibold">Section name
                    <input className="field mt-1" value={section.name} onChange={(event) => updateSection(index, { name: event.target.value })} />
                  </label>
                  <label className="text-[12.5px] font-semibold">Questions
                    <input type="number" min={1} className="field mt-1" value={requestedCount || ''} disabled={Object.values(section.chapterQuestionCounts ?? {}).some((amount) => amount > 0)} onChange={(event) => {
                      const count = event.target.value === '' ? 0 : Math.max(1, Number(event.target.value) || 1)
                      const next = { ...section, patternQuestions: count }
                      updateSection(index, { patternQuestions: count, questionIds: section.selectionMode === 'random' ? randomQuestionIds(next, count) : section.questionIds.slice(0, count) })
                    }} />
                  </label>
                  <label className="text-[12.5px] font-semibold">Time (minutes)
                    <input type="number" min={1} className="field mt-1" value={(section.minutes ?? 15) || ''} onChange={(event) => updateSection(index, { minutes: event.target.value === '' ? 0 : Math.max(1, Number(event.target.value) || 1) })} />
                  </label>
                  <label className="text-[12.5px] font-semibold">Marks per question
                    <input type="number" min={0} step="0.25" className="field mt-1" value={(section.marksPerQuestion ?? 2) || ''} onChange={(event) => updateSection(index, { marksPerQuestion: Number(event.target.value) || 0 })} />
                  </label>
                  <label className="text-[12.5px] font-semibold">Negative marks
                    <input type="number" min={0} step="0.01" className="field mt-1" value={(section.negativeMarksPerQuestion ?? 0.5) || ''} onChange={(event) => updateSection(index, { negativeMarksPerQuestion: Number(event.target.value) || 0 })} />
                  </label>
                </div>
                <div>
                  <p className="mb-1 text-[12.5px] font-semibold">Subjects in this section</p>
                  <div className="flex flex-wrap gap-2">{subjects.map((subject) => <label key={subject.id} className="inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[12px]"><input type="checkbox" checked={section.subjectIds.includes(subject.id)} onChange={(event) => updateSectionSubjects(index, event.target.checked ? [...section.subjectIds, subject.id] : section.subjectIds.filter((id) => id !== subject.id))} />{subject.name}</label>)}</div>
                </div>
                {(section.selectionMode ?? 'random') === 'random' ? (
                  <div className="rounded-lg border border-line p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[12.5px] font-semibold">Random question count by chapter / topic</p>
                        <p className="text-[11.5px] text-muted">Set a quota for each chapter. When any quota is above zero, their sum becomes this section’s question count.</p>
                      </div>
                      <button type="button" className="text-[11.5px] text-brand-ink underline" onClick={() => {
                        const next = { ...section, chapterQuestionCounts: {} }
                        updateSection(index, { chapterQuestionCounts: {}, questionIds: randomQuestionIds(next, next.patternQuestions ?? section.questionIds.length) })
                      }}>Clear chapter quotas</button>
                    </div>
                    {chapterOptions.length ? <div className="grid gap-2 sm:grid-cols-2">
                      {chapterOptions.map(([chapterId, chapterName]) => {
                        const matchingQuestions = candidates.filter((question) => question.chapterId === chapterId).length
                        const totalQuestions = questionBank.filter((question) => question.chapterId === chapterId && section.subjectIds.includes(question.subjectId)).length
                        const quota = section.chapterQuestionCounts?.[chapterId] ?? 0
                        const available = matchingQuestions
                        return <label key={chapterId} className="flex min-w-0 items-center justify-between gap-3 rounded-md bg-surface-2 px-2.5 py-2 text-[12px]"><span className="min-w-0 flex-1 whitespace-normal break-words leading-snug" title={chapterName}><span className="block">{chapterName}</span><span className="mt-0.5 block text-muted">{matchingQuestions} eligible / {totalQuestions} total</span></span><input aria-label={`Questions from ${chapterName}`} type="number" min={0} max={available} value={quota || ''} className="field w-20 shrink-0" onChange={(event) => {
                          const amount = Math.max(0, Math.min(available, Number(event.target.value) || 0))
                          const chapterQuestionCounts = { ...section.chapterQuestionCounts, [chapterId]: amount }
                          const next = { ...section, chapterQuestionCounts }
                          updateSection(index, { chapterQuestionCounts, questionIds: randomQuestionIds(next, requestedQuestionCount(next)) })
                        }} /></label>
                      })}
                    </div> : <p className="text-[12px] text-muted">No chapters are attached to these subjects yet. Add chapters in the curriculum first.</p>}
                    {Object.values(section.chapterQuestionCounts ?? {}).some((amount) => amount > 0) ? <p className="mt-2 text-[11.5px] text-muted">Quota total: {requestedCount} questions</p> : null}
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center gap-4 text-[12.5px]">
                  <span className="font-semibold">Question selection</span>
                  {(['random', 'manual'] as const).map((mode) => <label key={mode} className="inline-flex items-center gap-1.5"><input type="radio" name={`selection-${section.id}`} checked={(section.selectionMode ?? 'random') === mode} onChange={() => updateSection(index, { selectionMode: mode, questionIds: mode === 'random' ? randomQuestionIds(section, requestedCount) : [] })} />{mode === 'random' ? 'Random from database' : 'Choose questions'}</label>)}
                  <span className="text-muted">{candidates.length} published matching questions</span>
                </div>
                {(section.selectionMode ?? 'random') === 'manual' ? (
                  <div className="max-h-48 space-y-1 overflow-y-auto rounded border border-line p-2">
                    {candidates.map((question) => <label key={question.id} className="flex items-start gap-2 py-1 text-[12px]"><input type="checkbox" checked={section.questionIds.includes(question.id)} disabled={!section.questionIds.includes(question.id) && section.questionIds.length >= requestedCount} onChange={(event) => updateSection(index, { questionIds: event.target.checked ? [...section.questionIds, question.id] : section.questionIds.filter((id) => id !== question.id) })} /><span>{question.prompt}</span></label>)}
                    {!candidates.length ? <p className="text-[12px] text-muted">No published questions match the selected exam and subjects.</p> : null}
                  </div>
                ) : section.questionIds.length ? (
                  <div className="space-y-1">
                    <p className="text-[12px] font-semibold">Random picks — replace any question</p>
                    {section.questionIds.map((questionId, questionIndex) => {
                      const currentChapter = questionBank.find((question) => question.id === questionId)?.chapterId
                      const hasChapterQuotas = Object.values(section.chapterQuestionCounts ?? {}).some((amount) => amount > 0)
                      const replacementOptions = hasChapterQuotas ? candidates.filter((question) => question.chapterId === currentChapter) : candidates
                      return <div key={`${section.id}-${questionIndex}`} className="flex items-center gap-2"><span className="w-6 text-[11px] text-muted">{questionIndex + 1}.</span><select className="field min-w-0 flex-1" value={questionId} onChange={(event) => updateSection(index, { questionIds: section.questionIds.map((id, i) => i === questionIndex ? event.target.value : id) })}>{replacementOptions.map((question) => <option key={question.id} value={question.id}>{question.prompt.slice(0, 100)}</option>)}</select></div>
                    })}
                  </div>
                ) : <p className="text-[12px] text-negative">Select at least one subject with published questions to generate random picks.</p>}
                <div className="flex items-center justify-between border-t border-line pt-2 text-[12px] text-muted"><span>{section.questionIds.length} selected · {section.minutes ?? 0} min · {requestedCount * (section.marksPerQuestion ?? 2)} marks</span>{sectionDetails.length > 1 ? <button type="button" className="text-negative" onClick={() => { setSectionDetails((current) => current.filter((_, i) => i !== index)); setSectionsInput(String(Math.max(1, sectionDetails.length - 1))) }}>Remove section</button> : null}</div>
              </article>
            )
          })}
        </div>

        <div>
          <label className="mb-1 block text-[13px] font-semibold">Description (EN)</label>
          <textarea
            rows={2}
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            className="field"
          />
        </div>
        <div>
          <label className="mb-1 block text-[13px] font-semibold">Description (हिंदी)</label>
          <textarea
            rows={2}
            value={descriptionHi}
            onChange={(e) => setDescriptionHi(e.target.value)}
            className="field"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" onClick={onClose} className="btn btn-secondary">
            Cancel
          </button>
          <button type="submit" className="btn btn-primary">
            Save Mock Paper
          </button>
        </div>
      </form>
    </Modal>
  )
}
