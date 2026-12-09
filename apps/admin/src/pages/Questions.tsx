import { useMemo, useState } from 'react'
import { Download, Edit3, Plus, Sparkles, Trash2, Upload } from 'lucide-react'
import { AiUploadDrawer } from '../AiUploadDrawer'
import type { Question } from '../data'
import { useAdmin } from '../store'
import {
  Badge,
  PageHeader,
  SearchInput,
  Select,
  Toggle,
  downloadCsv,
  number,
  useToast,
} from '../ui'
import { QuestionEditorModal } from './ExamsCurriculumPage'

export function Questions() {
  const { data, source, syncing, upsertQuestion, setQuestionStatus, deleteQuestions } = useAdmin()
  const notify = useToast()

  const [query, setQuery] = useState('')
  const [examFilter, setExamFilter] = useState('All Exams')
  const [subjectFilter, setSubjectFilter] = useState('All Subjects')
  const [statusFilter, setStatusFilter] = useState('All Status')
  const [editing, setEditing] = useState<Question | 'new' | null>(null)
  const [importDialog, setImportDialog] = useState<'ai' | 'excel' | 'prompt' | null>(null)

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return data.questions.filter((q) => {
      if (examFilter !== 'All Exams' && !q.exams.includes(examFilter)) return false
      if (subjectFilter !== 'All Subjects' && q.subject !== subjectFilter) return false
      if (statusFilter !== 'All Status' && q.status !== statusFilter) return false
      if (!term) return true
      return (
        q.prompt.toLowerCase().includes(term) ||
        q.promptHi.toLowerCase().includes(term) ||
        q.chapter.toLowerCase().includes(term) ||
        q.id.toLowerCase().includes(term)
      )
    })
  }, [data.questions, examFilter, query, statusFilter, subjectFilter])

  const sourceLabel =
    source === 'supabase'
      ? 'Database connected'
      : source === 'api'
        ? 'Local server store'
        : 'Not connected to a data source'

  function exportCsv() {
    downloadCsv('sabpadho-questions.csv', [
      ['ID', 'Subject', 'Chapter', 'Difficulty', 'Language', 'Exams', 'Status', 'Prompt EN'],
      ...filtered.map((q) => [
        q.id,
        q.subject,
        q.chapter,
        q.difficulty,
        q.language,
        q.exams.join(' | '),
        q.status,
        q.prompt,
      ]),
    ])
    notify(`Exported ${filtered.length} questions`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Question bank"
        title="Question bank"
        description={`${number(data.questionsTotal)} questions across ${data.subjects.length} subjects, used by practice sprints and mock papers.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setImportDialog('ai')}
              className="btn btn-secondary btn-sm"
            >
              <Sparkles size={14} className="text-brand" /> AI PDF / Image Import
            </button>
            <button type="button" onClick={() => setImportDialog('excel')} className="btn btn-secondary btn-sm">
              <Upload size={14} /> Upload Excel
            </button>
            <button type="button" onClick={() => setImportDialog('prompt')} className="btn btn-secondary btn-sm">
              <Sparkles size={14} /> Show AI Prompt
            </button>
            <button type="button" onClick={exportCsv} className="btn btn-secondary btn-sm">
              <Download size={14} /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => setEditing('new')}
              className="btn btn-primary btn-sm"
            >
              <Plus size={15} /> Add Question
            </button>
          </>
        }
      />

      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search stem in English or हिंदी, chapter, ID…"
          />
          <Select
            value={examFilter}
            onChange={setExamFilter}
            options={['All Exams', ...data.exams.map((e) => e.id)]}
            label="Filter by exam"
          />
          <Select
            value={subjectFilter}
            onChange={setSubjectFilter}
            options={['All Subjects', ...data.subjects.map((s) => s.name)]}
            label="Filter by subject"
          />
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            options={['All Status', 'Published', 'Draft', 'Archived']}
            label="Filter by status"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <i
            className={
              source === 'local'
                ? 'h-1.5 w-1.5 rounded-full bg-negative'
                : 'h-1.5 w-1.5 rounded-full bg-positive'
            }
          />
          {sourceLabel}
          {syncing ? ' · syncing…' : ''}
        </span>
        <span>
          {number(filtered.length)} shown of {number(data.questionsTotal)} stored
        </span>
      </div>

      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Question (EN &amp; हिंदी)</th>
                <th>Subject &amp; Chapter</th>
                <th>Exams</th>
                <th>Difficulty</th>
                <th>Live</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="px-4 py-12 text-center">
                      <p className="text-[15px] font-semibold text-ink">
                        {data.questionsTotal === 0
                          ? 'The question bank is empty'
                          : 'No questions match these filters'}
                      </p>
                      <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-muted">
                        {data.questionsTotal === 0
                          ? 'Questions appear here only when they exist in your database. Add one manually or import a PDF/image with AI, or upload an Excel workbook.'
                          : 'Clear the search or reset the exam, subject and status filters to see the rest of the bank.'}
                      </p>
                      {data.questionsTotal === 0 ? (
                        <button
                          type="button"
                          onClick={() => setEditing('new')}
                          className="btn btn-primary btn-sm mt-4"
                        >
                          <Plus size={14} /> Add the first question
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ) : null}
              {filtered.slice(0, 60).map((q) => (
                <tr key={q.id}>
                  <td className="max-w-md">
                    <p className="line-clamp-2 font-medium text-ink">{q.prompt}</p>
                    {q.promptHi && q.promptHi !== q.prompt ? (
                      <p className="mt-0.5 line-clamp-1 text-[12.5px] text-muted">{q.promptHi}</p>
                    ) : null}
                  </td>
                  <td>
                    <div className="font-medium text-ink-soft">{q.chapter}</div>
                    <div className="text-[12px] text-muted">
                      {q.subject} · {q.language}
                    </div>
                  </td>
                  <td>
                    <div className="flex max-w-[180px] flex-wrap gap-1">
                      {q.exams.slice(0, 3).map((ex) => (
                        <Badge key={ex} tone="neutral">
                          {ex}
                        </Badge>
                      ))}
                      {q.exams.length > 3 ? (
                        <span className="text-[11.5px] text-muted">+{q.exams.length - 3}</span>
                      ) : null}
                    </div>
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
                    <Toggle
                      checked={q.status === 'Published'}
                      label="Publish question"
                      onChange={(next) => {
                        setQuestionStatus([q.id], next ? 'Published' : 'Draft')
                        notify(next ? 'Question published' : 'Moved to draft')
                      }}
                    />
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditing(q)}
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
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editing ? (
        <QuestionEditorModal
          initial={editing === 'new' ? undefined : editing}
          subjects={data.subjects}
          defaultExamId={data.exams[0]?.id ?? ''}
          allExams={data.exams.map((e) => e.id)}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            await upsertQuestion(payload)
            setEditing(null)
            notify('Question saved')
          }}
        />
      ) : null}

      {importDialog ? (
        <AiUploadDrawer defaultMode="questions" importType={importDialog === 'ai' ? 'ai' : 'excel'} showPrompt={importDialog === 'prompt'} onClose={() => setImportDialog(null)} />
      ) : null}
    </div>
  )
}
