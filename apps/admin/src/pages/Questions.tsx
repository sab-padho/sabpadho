import { useMemo, useState } from 'react'
import { Download, Edit3, Plus, Sparkles, Trash2 } from 'lucide-react'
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
  const { data, upsertQuestion, setQuestionStatus, deleteQuestions } = useAdmin()
  const notify = useToast()

  const [query, setQuery] = useState('')
  const [examFilter, setExamFilter] = useState('All Exams')
  const [subjectFilter, setSubjectFilter] = useState('All Subjects')
  const [statusFilter, setStatusFilter] = useState('All Status')
  const [editing, setEditing] = useState<Question | 'new' | null>(null)
  const [aiOpen, setAiOpen] = useState(false)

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
        eyebrow="BILINGUAL ASSESSMENT REPOSITORY"
        title="Global Question Bank"
        description={`${number(data.questions.length)} total questions across ${data.subjects.length} subjects · Synced live with SabPadho topic sprints and mock papers.`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="btn btn-secondary btn-sm"
            >
              <Sparkles size={14} className="text-brand" /> AI PDF / Image Import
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
          defaultExamId={data.exams[0]?.id ?? 'SSC CGL'}
          allExams={data.exams.map((e) => e.id)}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            await upsertQuestion(payload)
            setEditing(null)
            notify('Saved bilingual question & synced with SabPadho')
          }}
        />
      ) : null}

      {aiOpen ? (
        <AiUploadDrawer defaultMode="questions" onClose={() => setAiOpen(false)} />
      ) : null}
    </div>
  )
}
